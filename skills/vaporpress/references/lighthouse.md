# Lighthouse budgets for a vaporpress site

This recipe runs [Lighthouse](https://developer.chrome.com/docs/lighthouse) on the built site in CI, and fails when a page misses its budget.

A Lighthouse score changes from run to run, also on the same machine, because it depends on the load of the CPU. A check that compares one run with a fixed number is flaky. So the check:

- runs each page several times, and compares the **median** of each score with its budget;
- sets each budget of a median **below** the lowest median that it measured on the CI runners, with a margin;
- fails on an audit that passes or fails only when that audit passed in **every** measured run, because its result does not depend on the speed of the machine;
- serves `dist/` from memory, on the loopback, with no request to the internet.

Local results are not comparable with the runners. Measure the budgets on the runners.

## 1. Install

```sh
pnpm add -D lighthouse playwright @types/node
pnpm exec playwright install chromium
```

## 2. The script

`scripts/lighthouse.ts` serves `dist/` as the host does: Brotli for text files, which Cloudflare also serves compressed, and a cache of one year for `/assets/`, whose file names have a hash. Then it runs Lighthouse in the Chromium of Playwright. Lighthouse runs on mobile, with simulated throttling, by default.

```ts
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, relative } from "node:path";
import { brotliCompressSync } from "node:zlib";
import lighthouse from "lighthouse";
import type { Result } from "lighthouse";
import { chromium } from "playwright";

const runs = Number(process.env["LIGHTHOUSE_RUNS"] ?? "5");
const pages = ["/", "/guide/"];
const budgets: Readonly<Record<string, number>> = { performance: 90, accessibility: 100, "best-practices": 100, seo: 100 };
const gatedAudits = ["cumulative-layout-shift", "image-delivery-insight"];

const types: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8", ".md": "text/markdown; charset=utf-8", ".xml": "application/xml",
};
const dist = new URL("../dist/", import.meta.url).pathname;
const files = new Map<string, Buffer>();
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (entry.isFile()) files.set(`/${relative(dist, join(entry.parentPath, entry.name))}`, await readFile(join(entry.parentPath, entry.name)));
}

const server = createServer((request, response) => {
  const pathname = new URL(request.url ?? "/", "http://site").pathname;
  const path = [pathname, `${pathname.replace(/\/$/, "")}/index.html`].find((candidate) => files.has(candidate)) ?? "/404.html";
  const body = files.get(path) ?? Buffer.alloc(0);
  const type = types[extname(path)] ?? "application/octet-stream";
  const compress = /^(text|application)\/|svg/.test(type) && (request.headers["accept-encoding"] ?? "").includes("br");
  response.writeHead(path === "/404.html" ? 404 : 200, {
    "Content-Type": type,
    "Cache-Control": path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
    ...(compress ? { "Content-Encoding": "br", Vary: "Accept-Encoding" } : {}),
  });
  response.end(compress ? brotliCompressSync(body) : body);
});
const listen = async (target: ReturnType<typeof createServer>) => {
  await new Promise<void>((resolve) => target.listen(0, "127.0.0.1", resolve));
  const address: AddressInfo | string | null = target.address();
  if (address === null || typeof address === "string") throw new Error("The server has no port.");
  return address.port;
};
const origin = `http://localhost:${await listen(server)}`;
const probe = createServer();
const port = await listen(probe);
await new Promise((resolve) => probe.close(resolve));

const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`] });
const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const passes = (audit: Result["audits"][string] | undefined) =>
  audit !== undefined && (audit.score === null ? audit.scoreDisplayMode === "notApplicable" : audit.score >= 0.9);
const failures: string[] = [];
try {
  for (const page of pages) {
    const results: Result[] = [];
    for (let run = 0; run < runs; run += 1) {
      const result = await lighthouse(`${origin}${page}`, { port, logLevel: "error" });
      if (result === undefined) throw new Error(`Lighthouse gave no result for ${page}.`);
      results.push(result.lhr);
    }
    for (const [category, minimum] of Object.entries(budgets)) {
      const scores = results.map((result) => Math.round((result.categories[category]?.score ?? 0) * 100));
      console.log(`${page} ${category}: median ${median(scores)} of ${scores.join(", ")}, budget ${minimum}`);
      if (median(scores) < minimum) failures.push(`${page}: ${category} has a median of ${median(scores)}, under ${minimum}.`);
    }
    for (const id of gatedAudits) {
      const failed = results.filter((result) => !passes(result.audits[id])).length;
      if (failed > 0) failures.push(`${page}: the audit ${id} fails in ${failed} of ${runs} runs.`);
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
}
```

- `pages`: the homepage and one typical docs page. Each page costs `runs` Lighthouse runs.
- `gatedAudits`: audits that pass or fail. Add an audit only when it passes in each measured run. On a plain vaporpress site, `render-blocking-insight` fails because each page links its stylesheet in its head, and `network-dependency-tree-insight` fails because the stylesheet and the module script of the page are critical requests after the HTML. Gate them only after the site changes that: inline critical CSS, and the option `scripts: "after-paint"` of `vaporpress`, which preloads each script and starts them after the first paint. A font that the first view draws and that has no preload adds to that chain (see [fonts.md](fonts.md)).
- When the server of the host sends other headers, such as the rules of `public/_headers`, send them here too.

## 3. Set the budgets

1. Start with low budgets, and run the workflow below on a pull request three or more times.
2. Read the medians in the log of each job.
3. Set each budget of a median to the lowest median of the jobs, less 5 points. Accessibility, best practices and SEO do not depend on the speed of the machine: keep them at the median that every job measured, usually 100.
4. Write the measured spread next to the budgets, in the document of the site for contributors, so a later change of a budget has a reason.

## 4. The workflow

Run the check on each pull request that changes a file of the site, after `vite build`. A sketch for a pnpm repository, with the site in `docs/`:

```yaml
name: Lighthouse

on:
  pull_request:
    paths: ["docs/**", "pnpm-lock.yaml", ".github/workflows/lighthouse.yml"]

permissions:
  contents: read

jobs:
  lighthouse:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: pnpm/action-setup@v6
      - uses: actions/setup-node@v7
        with:
          node-version: 26
          cache: pnpm
      - run: pnpm install --frozen-lockfile
      - run: pnpm --dir docs exec playwright install --with-deps chromium
      - run: pnpm --dir docs exec vite build
      - run: node docs/scripts/lighthouse.ts
```

- When the repository installs its tools with proto and runs them with Moon, use `moonrepo/setup-toolchain` in place of the two setup actions, and run the Moon task of the check.
- When the workflow runs the check with Moon, give `fetch-depth: 0` to `actions/checkout`. Moon compares the branch with the base of the pull request, and a shallow checkout has no base: the job fails with `fatal: ambiguous argument '<base>': unknown revision`.
- `pnpm/action-setup` reads the version of pnpm from `packageManager` in `package.json`.
- Pin each action the way that the other workflows of the repository pin them, for example to a commit SHA.
- A failed run is a finding: find what changed in the page. Do not run the job again to get a green result, and do not lower a budget without a new measurement.
