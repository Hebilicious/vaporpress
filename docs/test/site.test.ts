import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { readmePages } from "../src/readme-pages.ts";

const site = fileURLToPath(new URL("..", import.meta.url));
const dist = `${site}dist/`;
const pages = ["/", ...readmePages.map((page) => page.path)];
const file = (path: string) => `${dist}${path.slice(1)}index.html`;
const html = (path: string) => readFileSync(file(path), "utf8");

test("the build writes a page for the homepage and for each README file, and the 404 page", () => {
  for (const path of pages) assert.ok(existsSync(file(path)), path);
  assert.ok(existsSync(`${dist}404.html`));
});

test("each page has a title, a description, a canonical link, a social card and the font preloads", () => {
  for (const path of pages) {
    const page = html(path);
    assert.match(page, /<title>[^<]+<\/title>/, path);
    assert.match(page, /<meta name="description" content="[^"]+"/, path);
    assert.match(page, /<link rel="canonical" href="https:\/\/[^"]+"/, path);
    assert.match(page, /<meta property="og:image" content="https:\/\/[^"]+\.png"/, path);
    assert.equal(page.match(/<link rel="preload" as="font"[^>]*>/g)?.length, 2, path);
  }
});

test("the links between the README files lead to the pages of the site", () => {
  for (const path of pages) assert.doesNotMatch(html(path), /href="[^"]*README\.md/, path);
  assert.match(html("/overview/"), /href="\/guide\/#install"/);
});

test("the build writes the search index and the site files", () => {
  assert.equal(readdirSync(`${dist}assets`).filter((file) => /^search\..+\.json$/.test(file)).length, 1);
  for (const file of ["sitemap-index.xml", "og/index.png", "llms.txt", "llms-full.txt", "guide/index.md"]) assert.ok(existsSync(`${dist}${file}`), file);
  assert.match(readFileSync(`${dist}robots.txt`, "utf8"), /^Sitemap: https:\/\/.+\/sitemap-index\.xml$/m);
});

test("cf accepts the Build Output of the adapter", () => {
  execFileSync(`${site}node_modules/.bin/cf`, ["deploy", "--prebuilt", "--dry-run"], { cwd: site, stdio: "pipe" });
});
