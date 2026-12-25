import { globSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { markdownToMdast } from "satteri";
import type { Logger } from "vite";
import { descriptionQuote, pageMarkdown } from "./page-markdown.ts";
import { definePlugin } from "./plugin.ts";
import type { PluginFile, RenderedPage, VaporpressPlugin } from "./plugin.ts";
import { cardPath } from "./site-head.ts";
import { defaultCard, escapeXml, prepareCardFonts, renderCard } from "./social-card.ts";
import type { CardInput } from "./social-card.ts";

export type { CardInput } from "./social-card.ts";

export interface SiteFilesOptions {
  /** Returns the SVG of the social card of a page, 1200 by 630 pixels. */
  readonly card?: (input: CardInput) => string;
  /** Font files (paths relative to the root of Vite, or absolute) or font buffers (TTF, OTF or WOFF2) for rendering social cards. */
  readonly fonts?: readonly (string | Uint8Array)[];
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

// Node runs this module from dist/ in the npm package, while Vite compiles the head module from src/.
const headSource = fileURLToPath(new URL("../src/site-head.ts", import.meta.url));
const headModule = "virtual:vaporpress/site-files-head";
const sitemapSize = 50_000;

const headModuleCode = (cards: boolean, imageModule: string | undefined): string =>
  [
    `import { siteHead } from ${JSON.stringify(headSource)};`,
    ...(imageModule === undefined
      ? ["const image = undefined;"]
      : [`import image from ${JSON.stringify(imageModule)};`, 'if (typeof image !== "function") throw new Error("The image module of site-files has no function as its default export.");']),
    `export default siteHead(${JSON.stringify(cards)}, image);`,
  ].join("\n");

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

const homeSummary = (home: RenderedPage | undefined): string => {
  if (home === undefined) return "# ";
  const head = [`# ${home.page.title}`, ...descriptionQuote(home.page)];
  const markdown = pageMarkdown(home);
  const { children } = markdownToMdast(markdown, { features: { gfm: true } });
  const sectionAt = children.findIndex((node) => node.type === "heading" && node.depth === 2);
  const introduction = children.slice(0, sectionAt === -1 ? children.length : sectionAt).flatMap((node) => {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    return start === undefined || end === undefined ? [] : [markdown.slice(start, end)];
  });
  return [...head, ...introduction.filter((block) => !head.includes(block))].join("\n\n");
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

  const cardFiles = async (site: string, root: string, pages: readonly RenderedPage[]): Promise<PluginFile[]> => {
    const usesCard = ({ url, head }: RenderedPage): boolean => imageUrls(head, site).includes(new URL(cardPath(url), site).href);
    const targets = pages.filter(usesCard);
    if (targets.length === 0) return [];
    const name = pages.find((page) => page.url === "/")?.page.title ?? "";
    const template = options.card ?? defaultCard;
    const fonts = options.fonts !== undefined && options.fonts.length > 0 ? await prepareCardFonts(options.fonts, root, cacheDir) : undefined;
    return Promise.all(targets.map(async ({ url, page }) => ({ path: cardPath(url), content: await renderCard(template({ page, name }), cacheDir, fonts) })));
  };

  return definePlugin({
    name: "site-files",
    head: headModule,
    files: async ({ site, root, pages: rendered, llms }) => {
      const pages = rendered.filter((page) => page.url !== "/404");
      if (build) check(site, pages);
      const markdown = pages.map((page) => ({ path: `${page.url}index.md`, content: pageMarkdown(page) }));
      return [
        ...markdown,
        ...(inPublic("llms.txt") ? [] : [{ path: "/llms.txt", content: llmsText(site, pages, llms, options.llmsSections) }]),
        { path: "/llms-full.txt", content: markdown.map((file) => file.content).join("\n\n---\n\n") },
        ...(inPublic("robots.txt") ? [] : [{ path: "/robots.txt", content: robotsText(site, options.contentSignal) }]),
        ...(site === undefined || inPublic("sitemap*.xml") ? [] : sitemapFiles(site, pages)),
        ...(site === undefined || !cards ? [] : await cardFiles(site, root, pages)),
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
