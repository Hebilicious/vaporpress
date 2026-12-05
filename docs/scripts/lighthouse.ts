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
