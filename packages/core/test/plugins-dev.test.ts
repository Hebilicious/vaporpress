import assert from "node:assert/strict";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const fixture = fileURLToPath(new URL("./plugin-fixture/", import.meta.url));

describe("the plugins of a site, in the dev server", () => {
  test("answers a worker route through the module runner with the data of the rendered pages, serves the files of a plugin with their content type and answers HEAD for them, runs its enhance module, and adds the head tags of a plugin", async () => {
    const browser = await chromium.launch();
    const server = await createServer({ configFile: join(fixture, "vite.config.ts"), server: { port: 0 }, logLevel: "warn" });
    await server.listen();
    try {
      const url = server.resolvedUrls?.local[0];
      assert.ok(url !== undefined);
      const hello = await fetch(`${url}api/hello/ada`, { method: "POST", body: "{}" });
      assert.deepEqual(await hello.json(), { hello: "ada", method: "POST" });
      assert.equal(await (await fetch(`${url}api/text/other`)).text(), "Other Text of the other page.");
      assert.equal(await (await fetch(`${url}pages.txt`)).text(), "/ Home\n/other/ Other");
      assert.equal((await fetch(`${url}off.txt`, { headers: { accept: "text/plain" } })).status, 404);
      assert.match(await (await fetch(`${url}robots.txt`)).text(), /Sitemap: https:\/\/plugins.test\/sitemap-index.xml/);
      const robots = await fetch(`${url}robots.txt`, { method: "HEAD" });
      assert.deepEqual([robots.status, robots.headers.get("Content-Type")], [200, "text/plain; charset=utf-8"]);
      const page = await browser.newPage();
      await page.goto(url);
      await page.waitForSelector('html[data-plugin-saw="/"]');
      assert.equal(await page.getAttribute('link[rel="canonical"]', "href"), "https://plugins.test/");
    } finally {
      await browser.close();
      await server.close();
    }
  });
});
