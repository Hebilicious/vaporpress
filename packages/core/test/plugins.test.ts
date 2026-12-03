import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";
import type { Browser } from "playwright";
import { createBuilder } from "vite";
import { serve } from "./static-server.ts";

const fixture = fileURLToPath(new URL("./plugin-fixture/", import.meta.url));
const dist = join(fixture, "dist");

let origin = "";
let browser: Browser | undefined;
let close: (() => void) | undefined;

before(async () => {
  const builder = await createBuilder({ configFile: join(fixture, "vite.config.ts"), logLevel: "warn" });
  await builder.buildApp();
  const site = await serve(dist);
  origin = site.origin;
  close = () => site.server.close();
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
    assert.equal(await readFile(join(dist, "pages.txt"), "utf8"), "/ Home\n/other/ Other");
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

  test("runs the enhance module of a plugin in the page", async () => {
    assert.ok(browser);
    const page = await browser.newPage();
    await page.goto(`${origin}/`);
    await page.waitForSelector('html[data-plugin-saw="/"]');
    await page.click("text=Other");
    await page.waitForSelector('html[data-plugin-saw="/other/"]');
  });
});
