import { createHash, randomUUID } from "node:crypto";
import { existsSync, globSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import type { Logger } from "vite";
import type { PageData } from "./page.ts";
import { descriptionQuote, pageMarkdown } from "./page-markdown.ts";
import { definePlugin } from "./plugin.ts";
import type { PluginFile, RenderedPage, VaporpressPlugin } from "./plugin.ts";
import { cardPath } from "./site-head.ts";

export interface CardInput {
  readonly page: PageData;
  /** The name of the site: the title of the homepage. */
  readonly name: string;
}

export interface SiteFilesOptions {
  /** Returns the SVG of the social card of a page, 1200 by 630 pixels. */
  readonly card?: (input: CardInput) => string;
  /** Renders a social card for each page that has no other image. With `false`, a page with no other image has no image tags. */
  readonly cards?: boolean;
  /** A module, relative to the root of Vite, whose default export is a `PageImage`: it gives the image and the alt text of the social card of a page. */
  readonly image?: string;
  /** The `Content-Signal` values of `robots.txt`, such as `{ "ai-train": false }`. */
  readonly contentSignal?: Readonly<Partial<Record<"search" | "ai-input" | "ai-train", boolean>>>;
  /** The heading of each section of `llms.txt`, by the prefix of the section, such as `{ "/docs/": "Documentation" }`. A section with no heading here has the title of its index page. */
  readonly llmsSections?: Readonly<Record<string, string>>;
  /** Fails the build when a page has no title or no description, or when the option `site` of `vaporpress` is missing. */
  readonly strict?: boolean;
}

// The npm package runs this module from dist/, and Vite compiles the head module from the sources in src/.
const headSource = fileURLToPath(new URL("../src/site-head.ts", import.meta.url));
const headModule = "virtual:vaporpress/site-files-head";
const cardWidth = 1200;
const cardHeight = 630;
const sitemapSize = 50_000;

const headModuleCode = (cards: boolean, imageModule: string | undefined): string =>
  [
    `import { siteHead } from ${JSON.stringify(headSource)};`,
    ...(imageModule === undefined
      ? ["const image = undefined;"]
      : [`import image from ${JSON.stringify(imageModule)};`, 'if (typeof image !== "function") throw new Error("The image module of site-files has no function as its default export.");']),
    `export default siteHead(${JSON.stringify(cards)}, image);`,
  ].join("\n");

const escapeXml = (text: string): string => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

const wrap = (text: string, width: number, lines: number): string[] => {
  const wrapped: string[] = [];
  for (const word of text.split(/\s+/).filter((part) => part !== "")) {
    const last = wrapped.at(-1);
    if (last !== undefined && last.length + word.length < width) wrapped[wrapped.length - 1] = `${last} ${word}`;
    else wrapped.push(word);
  }
  return wrapped.length > lines ? [...wrapped.slice(0, lines - 1), `${wrapped[lines - 1] ?? ""}…`] : wrapped;
};

const textLines = (lines: readonly string[], y: number, size: number): string =>
  lines.map((line, index) => `<tspan x="80" y="${y + index * size * 1.25}">${escapeXml(line)}</tspan>`).join("");

const defaultCard = ({ page, name }: CardInput): string => {
  const title = wrap(page.title === "" ? name : page.title, 28, 3);
  const description = wrap(page.description ?? "", 52, 3);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${cardWidth}" height="${cardHeight}" viewBox="0 0 ${cardWidth} ${cardHeight}">`,
    `<rect width="${cardWidth}" height="${cardHeight}" fill="#0f172a"/>`,
    `<g font-family="sans-serif" fill="#f8fafc">`,
    `<text font-size="32" fill="#94a3b8">${textLines([name], 110, 32)}</text>`,
    `<text font-size="64" font-weight="bold">${textLines(title, 230, 64)}</text>`,
    `<text font-size="32" fill="#cbd5e1">${textLines(description, 230 + title.length * 80 + 40, 32)}</text>`,
    "</g></svg>",
  ].join("");
};

const renderCard = async (svg: string, cacheDir: string): Promise<Uint8Array> => {
  const file = join(cacheDir, `${createHash("sha256").update(svg).digest("base64url").slice(0, 16)}.png`);
  if (existsSync(file)) return readFile(file);
  const png = await sharp(Buffer.from(svg)).resize(cardWidth, cardHeight).png().toBuffer();
  await mkdir(cacheDir, { recursive: true });
  // Two pages, or a dev server and a build, can render the same card at the same time, so each write has its own partial file and the card appears whole or not at all.
  const partial = `${file}.${randomUUID()}.tmp`;
  await writeFile(partial, png);
  await rename(partial, file);
  return png;
};

const sitemapFiles = (site: string, pages: readonly RenderedPage[]): PluginFile[] => {
  const urls = pages.map((page) => new URL(page.url, site).href);
  const chunks = Array.from({ length: Math.max(1, Math.ceil(urls.length / sitemapSize)) }, (_, index) => urls.slice(index * sitemapSize, (index + 1) * sitemapSize));
  const xml = (root: string, entries: string): string => `<?xml version="1.0" encoding="UTF-8"?>\n<${root} xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}</${root}>\n`;
  return [
    { path: "/sitemap-index.xml", content: xml("sitemapindex", chunks.map((_, index) => `<sitemap><loc>${escapeXml(new URL(`/sitemap-${index}.xml`, site).href)}</loc></sitemap>\n`).join("")) },
    ...chunks.map((chunk, index) => ({ path: `/sitemap-${index}.xml`, content: xml("urlset", chunk.map((url) => `<url><loc>${escapeXml(url)}</loc></url>\n`).join("")) })),
  ];
};

const robotsText = (site: string | undefined, contentSignal: SiteFilesOptions["contentSignal"]): string => {
  const signals = Object.entries(contentSignal ?? {}).map(([name, value]) => `${name}=${value ? "yes" : "no"}`);
  return [
    "User-agent: *",
    ...(signals.length === 0 ? [] : [`Content-Signal: ${signals.join(", ")}`]),
    "Allow: /",
    ...(site === undefined ? [] : ["", `Sitemap: ${new URL("/sitemap-index.xml", site).href}`]),
    "",
  ].join("\n");
};

const fenceOf = (line: string): string | undefined => /^(`{3,}|~{3,})/.exec(line)?.[1];

const nextFence = (fence: string | undefined, line: string): string | undefined => {
  const marker = fenceOf(line);
  if (fence === undefined) return marker;
  const closes = marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length && line.trim() === marker;
  return closes ? undefined : fence;
};

const homeSummary = (home: RenderedPage | undefined): string => {
  if (home === undefined) return "# ";
  const head = [`# ${home.page.title}`, ...descriptionQuote(home.page)];
  const introduction: string[] = [];
  let fence: string | undefined;
  for (const block of pageMarkdown(home).trim().split("\n\n")) {
    if (fence === undefined && head.includes(block)) continue;
    const lines: string[] = [];
    for (const line of block.split("\n")) {
      if (fence === undefined && line.startsWith("## ")) return [...head, ...introduction, ...(lines.length === 0 ? [] : [lines.join("\n")])].join("\n\n");
      lines.push(line);
      fence = nextFence(fence, line);
    }
    introduction.push(lines.join("\n"));
  }
  return [...head, ...introduction].join("\n\n");
};

const sectionOf = (url: string): string => /^\/[^/]+\//.exec(url)?.[0] ?? url;

const llmsText = (site: string | undefined, pages: readonly RenderedPage[], extra: readonly string[], names: SiteFilesOptions["llmsSections"] = {}): string => {
  const absolute = (markdown: string): string => (site === undefined ? markdown : markdown.replaceAll(/\]\((?![a-z][a-z\d+.-]*:|#)([^)\s]+)\)/gi, (_, path: string) => `](${new URL(path, new URL("/", site)).href})`));
  const sections = Map.groupBy(
    pages.filter((page) => page.url !== "/"),
    (page) => sectionOf(page.url),
  );
  const lists = [...sections].map(([prefix, members]) => {
    const title = names[prefix] ?? pages.find((page) => page.url === prefix)?.page.title ?? prefix.slice(1, -1);
    const links = members
      .toSorted((a, b) => Number(b.url === prefix) - Number(a.url === prefix))
      .map(({ url, page }) => `- [${page.title}](${url}index.md)${page.description === undefined || page.description === "" ? "" : `: ${page.description}`}`);
    return `## ${title}\n\n${links.join("\n")}`;
  });
  const optional = "## Optional\n\n- [Full text](/llms-full.txt): every page of this site as Markdown, in one file.";
  return `${absolute([homeSummary(pages.find((page) => page.url === "/")), ...lists, ...extra, optional].join("\n\n"))}\n`;
};

const missingHead = (page: RenderedPage): string[] => [
  ...(page.page.title === "" ? ["no title"] : []),
  ...(/<meta(?=[^>]*\bname="description")(?=[^>]*\bcontent="[^"])[^>]*>/.test(page.head) ? [] : ["no meta description"]),
];

const imageNames = new Set(["og:image", "twitter:image"]);
const unescapeAttribute = (text: string): string => text.replaceAll("&quot;", '"').replaceAll("&lt;", "<").replaceAll("&gt;", ">").replaceAll("&amp;", "&");

const imageUrls = (head: string, site: string): string[] =>
  [...head.matchAll(/<meta\b[^>]*>/g)].flatMap(([element]) => {
    const attrs = new Map([...element.matchAll(/\s([\w:-]+)="([^"]*)"/g)].map(([, name = "", value = ""]) => [name, unescapeAttribute(value)]));
    const content = attrs.get("content");
    const isImage = imageNames.has(attrs.get("property") ?? attrs.get("name") ?? "");
    const url = isImage && content !== undefined ? URL.parse(content, site) : null;
    return url === null ? [] : [url.href];
  });

/** Writes the sitemap, `robots.txt`, `llms.txt`, `llms-full.txt`, the Markdown of each page and the social card of each page with no other image, and adds the canonical link and the Open Graph tags to the head of each page. */
export const siteFiles = (options: SiteFilesOptions = {}): VaporpressPlugin => {
  let publicDir = "";
  let cacheDir = "";
  let build = false;
  let logger: Logger | undefined;
  let imageModule: string | undefined;
  const { cards = true, strict = false } = options;
  const inPublic = (pattern: string): boolean => publicDir !== "" && globSync(pattern, { cwd: publicDir }).length > 0;

  const check = (site: string | undefined, pages: readonly RenderedPage[]): void => {
    const problems = [
      ...(site === undefined ? ["site-files: vaporpress has no site option, so the build writes no sitemap, no head links and no social cards."] : []),
      ...pages.flatMap((page) => {
        const missing = missingHead(page);
        return missing.length === 0 ? [] : [`site-files: ${page.url} has ${missing.join(" and ")}.`];
      }),
    ];
    if (problems.length === 0) return;
    if (strict) throw new Error(problems.join("\n"));
    for (const problem of problems) logger?.warn(problem);
  };

  const cardFiles = (site: string, pages: readonly RenderedPage[]): Promise<PluginFile[]> => {
    const name = pages.find((page) => page.url === "/")?.page.title ?? "";
    const template = options.card ?? defaultCard;
    const usesCard = ({ url, head }: RenderedPage): boolean => imageUrls(head, site).includes(new URL(cardPath(url), site).href);
    return Promise.all(pages.filter(usesCard).map(async ({ url, page }) => ({ path: cardPath(url), content: await renderCard(template({ page, name }), cacheDir) })));
  };

  return definePlugin({
    name: "site-files",
    head: headModule,
    files: async ({ site, pages: rendered, llms }) => {
      const pages = rendered.filter((page) => page.url !== "/404");
      if (build) check(site, pages);
      const markdown = pages.map((page) => ({ path: `${page.url}index.md`, content: pageMarkdown(page) }));
      return [
        ...markdown,
        ...(inPublic("llms.txt") ? [] : [{ path: "/llms.txt", content: llmsText(site, pages, llms, options.llmsSections) }]),
        { path: "/llms-full.txt", content: markdown.map((file) => file.content).join("\n\n---\n\n") },
        ...(inPublic("robots.txt") ? [] : [{ path: "/robots.txt", content: robotsText(site, options.contentSignal) }]),
        ...(site === undefined || inPublic("sitemap*.xml") ? [] : sitemapFiles(site, pages)),
        ...(site === undefined || !cards ? [] : await cardFiles(site, pages)),
      ];
    },
    vite: {
      name: "vaporpress:site-files",
      resolveId: (id) => (id === headModule ? `\0${headModule}` : undefined),
      load: (id) => (id === `\0${headModule}` ? headModuleCode(cards, imageModule) : undefined),
      configResolved(config) {
        publicDir = config.publicDir;
        cacheDir = join(config.root, "node_modules/.vaporpress/og");
        build = config.command === "build";
        logger = config.logger;
        imageModule = options.image === undefined ? undefined : resolve(config.root, options.image);
      },
    },
  });
};
