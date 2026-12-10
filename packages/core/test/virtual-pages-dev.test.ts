import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

// Vite and @vitejs/plugin-vue keep caches for the process, so the dev server runs in a process apart from the build of virtual-pages.test.ts.
const fixture = fileURLToPath(new URL("./virtual-fixture/", import.meta.url));
const sourceFile = join(fixture, "data/source.txt");

describe("virtual pages and plugin pages, in the dev server", () => {
  test("serves virtual Markdown and component pages and updates them when a watched file changes", async () => {
    const browser = await chromium.launch();
    const server = await createServer({ configFile: join(fixture, "vite.config.ts"), server: { port: 0 }, logLevel: "warn" });
    await server.listen();
    const original = await readFile(sourceFile, "utf8");
    try {
      const url = server.resolvedUrls?.local[0];
      assert.ok(url !== undefined);
      const page = await browser.newPage();
      const connected = page.waitForEvent("console", (message) => message.text().includes("[vite] connected."));
      await page.goto(`${url}virtual/md/`);
      await page.waitForFunction(() => document.body.textContent?.includes("Source: initial-value") === true);
      await connected;

      await writeFile(sourceFile, "updated-value\n");
      await page.waitForFunction(() => document.body.textContent?.includes("Source: updated-value") === true);

      const md = await (await fetch(`${url}virtual/md/index.md`)).text();
      assert.match(md, /Source: updated-value/);

      await page.goto(`${url}virtual/component/`);
      await page.waitForFunction(() => document.body.textContent?.includes("Operations: 3") === true);
      const componentMd = await (await fetch(`${url}virtual/component/index.md`)).text();
      assert.equal(componentMd, "# MountService\n\n> Mount RPC operations.\n\nCustom Markdown for MountService.\n");
    } finally {
      await writeFile(sourceFile, original);
      await browser.close();
      await server.close();
    }
  });
});
