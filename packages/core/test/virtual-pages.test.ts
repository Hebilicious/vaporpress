import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { createBuilder } from "vite";
import { serve } from "./static-server.ts";

const fixture = fileURLToPath(new URL("./virtual-fixture/", import.meta.url));
const dist = join(fixture, "dist");

let origin = "";
let browser: Browser | undefined;
let close: (() => void) | undefined;

before(async () => {
  const builder = await createBuilder({ configFile: join(fixture, "vite.config.ts"), logLevel: "warn" });
  await builder.buildApp();
  const files = await serve(dist);
  origin = files.origin;
  close = () => files.server.close();
  browser = await chromium.launch();
});

after(async () => {
  await browser?.close();
  close?.();
});

describe("virtual pages and plugin pages, in the build", () => {
  test("prerenders virtual Markdown and virtual component pages with lean chunks, site files, and custom Markdown", async () => {
    assert.match(await readFile(join(dist, "index.html"), "utf8"), /<title>Home \| Virtual Fixture<\/title>/);
    assert.match(await readFile(join(dist, "index/index.html"), "utf8"), /<title>Directory \| Virtual Fixture<\/title>/);
    assert.notDeepEqual(await readFile(join(dist, "og/index.png")), await readFile(join(dist, "og.png")));
    const mdHtml = await readFile(join(dist, "virtual/md/index.html"), "utf8");
    assert.ok(mdHtml.includes("<title>Virtual Markdown | Virtual Fixture</title>"));
    assert.ok(mdHtml.includes("Source: initial-value"));
    assert.ok(mdHtml.includes("data-page-chunk"), "Virtual Markdown page gets a lean chunk.");

    const componentHtml = await readFile(join(dist, "virtual/component/index.html"), "utf8");
    assert.ok(componentHtml.includes("<title>MountService | Virtual Fixture</title>"));
    assert.ok(componentHtml.includes("Operations: 3"));
    assert.ok(componentHtml.includes('href="#slew"'));
    assert.ok(componentHtml.includes("data-page-chunk"), "Virtual component page gets a lean chunk.");

    const extraHtml = await readFile(join(dist, "extra/note/index.html"), "utf8");
    assert.ok(extraHtml.includes("Hello from extraPages."));

    assert.equal(
      await readFile(join(dist, "virtual/component/index.md"), "utf8"),
      "# MountService\n\n> Mount RPC operations.\n\nCustom Markdown for MountService.\n",
    );
    assert.match(await readFile(join(dist, "virtual/md/index.md"), "utf8"), /Source: initial-value/);

    const sitemap = await readFile(join(dist, "sitemap-0.xml"), "utf8");
    for (const url of ["https://virtual.test/virtual/md/", "https://virtual.test/virtual/component/", "https://virtual.test/extra/note/"]) {
      assert.ok(sitemap.includes(`<loc>${url}</loc>`), url);
    }

    const llms = await readFile(join(dist, "llms.txt"), "utf8");
    assert.ok(llms.includes("https://virtual.test/virtual/md/index.md"));
    assert.ok(llms.includes("https://virtual.test/virtual/component/index.md"));

    const searchFile = (await readdir(join(dist, "assets"))).find((file) => file.startsWith("search.") && file.endsWith(".json"));
    assert.ok(searchFile !== undefined);
    const searchJson = await readFile(join(dist, "assets", searchFile), "utf8");
    assert.ok(searchJson.includes("MountService"));
    assert.ok(searchJson.includes("initial"));
  });

  test("hydrates virtual component and virtual Markdown pages in Chromium and navigates between them with no reload", async () => {
    assert.ok(browser);
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(`${origin}/virtual/component/`);
    assert.equal(await page.textContent(".summary"), "Operations: 3");
    assert.equal(await page.textContent("article h1"), "MountService </script>");
    await page.click(".counter");
    assert.equal(await page.textContent(".counter"), "Clicks: 1");

    await page.evaluate(() => {
      Object.defineProperty(window, "__stay", { value: true });
    });
    await page.click('a[href="/virtual/md/"]');
    await page.waitForSelector("h2#details");
    assert.equal(await page.evaluate(() => "__stay" in window), true);
    assert.ok((await page.textContent("main"))?.includes("Source: initial-value"));
    assert.deepEqual(errors, []);
  });
});
