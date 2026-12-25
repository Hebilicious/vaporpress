import assert from "node:assert/strict";
import { access, readdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import sharp from "sharp";
import { createBuilder, createLogger } from "vite";
import { serve } from "./static-server.ts";

const fixture = fileURLToPath(new URL("./plugin-fixture/", import.meta.url));
const dist = join(fixture, "dist/production");
const site = "https://plugins.test";
const warnings: string[] = [];
let strictBuild: Promise<void> | undefined;

const build = async (mode: string): Promise<void> => {
  const logger = createLogger("warn");
  logger.warn = (message) => warnings.push(message);
  const builder = await createBuilder({ configFile: join(fixture, "vite.config.ts"), mode, logLevel: "warn", customLogger: logger });
  await builder.buildApp();
};

let origin = "";
let browser: Browser | undefined;
let close: (() => void) | undefined;

before(async () => {
  await build("production");
  const files = await serve(dist);
  origin = files.origin;
  close = () => files.server.close();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  close?.();
});

const isFetchHandler = (value: unknown): value is { readonly fetch: (request: Request) => Promise<Response> } =>
  typeof value === "object" && value !== null && "fetch" in value && typeof value.fetch === "function";

describe("the plugins of a site, in the build", () => {
  test("writes the files of a plugin from the rendered pages, and none of a default plugin that the site turns off", async () => {
    assert.equal(await readFile(join(dist, "pages.txt"), "utf8"), "/guide/callout/ Callout\n/ Home\n/404 Not found\n/guide/ Guide\n/other/ Other");
    await assert.rejects(access(join(dist, "off.txt")));
  });

  test("builds the routes of the plugins into one worker module that exports a fetch handler, and writes the patterns of the routes next to it", async () => {
    const workerDir = join(fixture, "node_modules/.vaporpress/worker");
    assert.deepEqual(await readdir(workerDir), ["routes.json", "worker.js"]);
    assert.deepEqual(JSON.parse(await readFile(join(workerDir, "routes.json"), "utf8")), ["/api/hello/:name", "/api/text/:page"]);
    const worker: unknown = await import(pathToFileURL(join(workerDir, "worker.js")).href);
    assert.ok(typeof worker === "object" && worker !== null && "default" in worker && isFetchHandler(worker.default));
    const hello = await worker.default.fetch(new Request("http://site.test/api/hello/ada"));
    assert.deepEqual(await hello.json(), { hello: "ada", method: "GET" });
    assert.equal(await (await worker.default.fetch(new Request("http://site.test/api/text/other"))).text(), "Other Text of the other page.");
    assert.equal((await worker.default.fetch(new Request("http://site.test/other/"))).status, 404);
  });

  test("sends neither the checks of the plugin modules nor the head functions of the plugins to the browser", async () => {
    const assets = join(dist, "assets");
    const [chunk] = (await readdir(assets)).filter((file) => file.startsWith("vaporpress-") && file.endsWith(".js"));
    assert.ok(chunk !== undefined);
    const code = await readFile(join(assets, chunk), "utf8");
    assert.doesNotMatch(code, /no function as its default export/);
    assert.doesNotMatch(code, /canonical|og:url/);
  });

  test("fails the build when the enhance or the head module of a plugin has no function as its default export", async () => {
    await assert.rejects(build("no-enhance-function"), /^Error: The enhance module of a plugin has no function as its default export\.$/m);
    await assert.rejects(build("no-head-function"), /^Error: The head module of a plugin has no function as its default export\.$/m);
  });

  test("runs the enhance module of a plugin in the page", async () => {
    assert.ok(browser);
    const page = await browser.newPage();
    await page.goto(`${origin}/`);
    await page.waitForSelector('html[data-plugin-saw="/"]');
    await page.click("text=Other");
    await page.waitForSelector('html[data-plugin-saw="/other/"]');
  });
});

const readDist = (mode: string, path: string): Promise<string> => readFile(join(fixture, "dist", mode, path), "utf8");
const exists = (path: string): Promise<boolean> => access(path).then(() => true, () => false);

describe("the site-files plugin", () => {
  before(async () => {
    await rm(join(fixture, "node_modules/.vaporpress/og"), { recursive: true, force: true });
    await build("custom");
    await build("fonts");
    await build("off");
    await build("images");
    strictBuild = build("strict");
    await strictBuild.catch(() => undefined);
  });

  test("writes the sitemap with an absolute URL for each page but the 404 page, and robots.txt with the Sitemap line", async () => {
    assert.equal(await readDist("production", "sitemap-index.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<sitemap><loc>${site}/sitemap-0.xml</loc></sitemap>\n</sitemapindex>\n`);
    assert.equal(await readDist("production", "sitemap-0.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n<url><loc>${site}/guide/callout/</loc></url>\n<url><loc>${site}/</loc></url>\n<url><loc>${site}/guide/</loc></url>\n<url><loc>${site}/other/</loc></url>\n</urlset>\n`);
    assert.equal(await readDist("production", "robots.txt"), `User-agent: *\nContent-Signal: search=yes, ai-train=no\nAllow: /\n\nSitemap: ${site}/sitemap-index.xml\n`);
  });

  test("a robots.txt in the public folder replaces the generated one", async () => {
    assert.equal(await readDist("custom", "robots.txt"), "User-agent: *\nDisallow: /\n");
  });

  test("adds the canonical link and the Open Graph tags to the head of each page, after the tags of the site", async () => {
    const other = await readDist("production", "other/index.html");
    for (const tag of [
      `<link rel="canonical" href="${site}/other/" data-page-head>`,
      `<meta property="og:url" content="${site}/other/" data-page-head>`,
      '<meta property="og:title" content="Other" data-page-head>',
      `<meta property="og:image" content="${site}/og/other.png" data-page-head>`,
      '<meta property="og:image:width" content="1200" data-page-head>',
      '<meta property="og:image:height" content="630" data-page-head>',
      '<meta property="og:image:alt" content="Other" data-page-head>',
      `<meta name="twitter:image" content="${site}/og/other.png" data-page-head>`,
      '<meta name="twitter:image:alt" content="Other" data-page-head>',
    ]) assert.ok(other.includes(tag), tag);
    assert.equal(other.match(/property="og:type"/g)?.length, 1, "The og:type of the site wins.");
    const guide = await readDist("production", "guide/index.html");
    assert.ok(guide.includes('<meta property="og:image:alt" content="Guide — How to use the plugin fixture." data-page-head>'));
    assert.ok(guide.includes('<meta name="twitter:image:alt" content="Guide — How to use the plugin fixture." data-page-head>'));
    const home = await readDist("production", "index.html");
    assert.ok(home.includes('<meta property="og:description" content="The home of the plugin fixture." data-page-head>'));
    assert.ok(home.includes(`<meta property="og:image" content="${site}/home-card.png" data-page-head>`), "The image of the frontmatter wins.");
    assert.doesNotMatch(home, /og:image:width|og:image:height/);
  });

  test("gives the 404 page the canonical link and the Open Graph tags of its own URL, and no social card", async () => {
    const notFound = await readDist("production", "404.html");
    for (const tag of [
      `<link rel="canonical" href="${site}/404" data-page-head>`,
      `<meta property="og:url" content="${site}/404" data-page-head>`,
      '<meta property="og:title" content="Not found" data-page-head>',
      '<meta property="og:description" content="No page has this address." data-page-head>',
    ]) assert.ok(notFound.includes(tag), tag);
    assert.doesNotMatch(notFound, /og:image|twitter:/);
  });

  test("renders a social card of 1200 by 630 pixels for each page with no image in its frontmatter, from the template of the site when it gives one, also when several pages have the same card and the cache is empty", async () => {
    const card = await sharp(join(dist, "og/other.png")).metadata();
    assert.deepEqual([card.format, card.width, card.height], ["png", 1200, 630]);
    assert.equal(await exists(join(dist, "og/index.png")), false);
    assert.ok((await readDist("custom", "section-old-card/index.html")).includes(`<meta property="og:image" content="${site}/og/section.jpg" data-page-head>`));
    assert.equal(await exists(join(fixture, "dist/custom/og/section-old-card.png")), false, "A page with the image of the image module has no card, also when its head names the path of the card.");
    for (const file of ["other.png", "same-card-0.png", "same-card-7.png"]) {
      const { dominant } = await sharp(join(fixture, "dist/custom/og", file)).stats();
      assert.ok(dominant.r > 200 && dominant.g < 50 && dominant.b < 50, `The card ${file} of the custom build is the red card of the template.`);
    }
    const fontCard = sharp(join(fixture, "dist/fonts/og/other.png"));
    const fontMeta = await fontCard.metadata();
    assert.deepEqual([fontMeta.format, fontMeta.width, fontMeta.height], ["png", 1200, 630]);
    assert.ok((await fontCard.stats()).channels.some((channel) => channel.stdev > 0), "The bundled-font card renders text pixels.");
  });

  test("gives a page the image and the alt text of the image module, and no card and no image tags to a page with no image when the cards are off", async () => {
    const section = await readDist("images", "section-page/index.html");
    for (const tag of [
      `<meta property="og:image" content="${site}/og/section.jpg" data-page-head>`,
      '<meta property="og:image:alt" content="The card of the section." data-page-head>',
      '<meta name="twitter:card" content="summary_large_image" data-page-head>',
      `<meta name="twitter:image" content="${site}/og/section.jpg" data-page-head>`,
      '<meta name="twitter:image:alt" content="The card of the section." data-page-head>',
    ]) assert.ok(section.includes(tag), tag);
    assert.doesNotMatch(section, /og:image:width|og:image:height/);
    const other = await readDist("images", "other/index.html");
    assert.ok(other.includes(`<link rel="canonical" href="${site}/other/" data-page-head>`));
    assert.doesNotMatch(other, /og:image|twitter:/);
    assert.ok((await readDist("images", "old-card/index.html")).includes("/og/old-card.png"));
    assert.equal(await exists(join(fixture, "dist/images/og")), false, "With the cards off, the build writes no card, also when a head names the path of a card.");
  });

  test("writes llms.txt, llms-full.txt and the Markdown of each page from the HTML after transformHtml, with the label of each tab panel and the title of each code frame before its content, the language of each code block and each callout as a quote, and llms.txt with the introduction of the homepage up to its first ## heading outside a code block, with a repeated title kept inside a code block, and the section names of the option", async () => {
    assert.equal(await readDist("production", "other/index.md"), "# Other\n\nText of the other page.\n");
    assert.equal(
      await readDist("production", "index.md"),
      "# Home\n\n> The home of the plugin fixture.\n\nFixture\n\n# Home\n\n[Other](/other/)\n\nThe introduction of the fixture.\n\n```markdown\nAn example.\n\n# Home\n\n## Example heading\n```\n\nThe end of the introduction.\n\n## Install\n\n**npm**\n\n`install.sh`\n\n```sh\nnpm install vaporpress\n```\n\n**pnpm**\n\nRun pnpm.\n\n```ts\nimport { vaporpress } from \"vaporpress/vite\";\n```\n",
    );
    assert.equal(await readDist("production", "guide/callout/index.md"), "# Callout\n\n> A page with a callout.\n\n> Read this first.\n\n> A note with a role.\n\nWritten by transformHtml.\n");
    assert.equal(
      await readDist("production", "llms.txt"),
      [
        "# Home\n\n> The home of the plugin fixture.\n\nFixture\n\n[Other](https://plugins.test/other/)\n\nThe introduction of the fixture.\n\n```markdown\nAn example.\n\n# Home\n\n## Example heading\n```\n\nThe end of the introduction.",
        "## Guides\n\n- [Guide](https://plugins.test/guide/index.md): How to use the plugin fixture.\n- [Callout](https://plugins.test/guide/callout/index.md): A page with a callout.",
        "## Other\n\n- [Other](https://plugins.test/other/index.md)",
        "## Fixture\n\n- [Hello](https://plugins.test/api/hello/ada): a route of the fixture.\n- [Robots](https://plugins.test/robots.txt): a link relative to llms.txt.",
        "## Optional\n\n- [Full text](https://plugins.test/llms-full.txt): every page of this site as Markdown, in one file.\n",
      ].join("\n\n"),
    );
    assert.match(await readDist("production", "llms-full.txt"), /# Home[\s\S]*---\n\n# Other/);
  });

  test("warns about a page with no description, and fails the build with the strict option", async () => {
    assert.ok(warnings.includes("site-files: /other/ has no meta description."), warnings.join("\n"));
    await assert.rejects(strictBuild ?? Promise.resolve(), /site-files: vaporpress has no site option[\s\S]*site-files: \/other\/ has no meta description\./);
  });

  test("a site that turns the plugin off has none of its files and none of its links", async () => {
    for (const file of ["robots.txt", "sitemap-index.xml", "sitemap-0.xml", "llms.txt", "llms-full.txt", "other/index.md", "og/other.png"]) assert.equal(await exists(join(fixture, "dist/off", file)), false, file);
    assert.doesNotMatch(await readDist("off", "other/index.html"), /canonical|og:url/);
  });
});
