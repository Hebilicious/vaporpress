import { createServer } from "node:http";
import lighthouse from "lighthouse";
import type { Result } from "lighthouse";
import { chromium } from "playwright";
import { listen, serveDist } from "./serve-dist.ts";

const runs = Number(process.env["LIGHTHOUSE_RUNS"] ?? "5");
const pages = ["/", "/guide/"];
const budgets: Readonly<Record<string, number>> = { performance: 90, accessibility: 100, "best-practices": 100, seo: 100 };
const gatedAudits = ["cumulative-layout-shift", "image-delivery-insight"];
// The Blink setting preferredColorScheme is 0 for dark and 1 for light.
const schemes = { light: 1, dark: 0 } as const;

const server = await serveDist();
const origin = server.origin;
const probe = createServer();
const port = await listen(probe);
await new Promise((resolve) => probe.close(resolve));

const median = (values: readonly number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const passes = (audit: Result["audits"][string] | undefined) =>
  audit !== undefined && (audit.score === null ? audit.scoreDisplayMode === "notApplicable" : audit.score >= 0.9);
const failures: string[] = [];
try {
  for (const [scheme, setting] of Object.entries(schemes)) {
    const browser = await chromium.launch({ args: [`--remote-debugging-port=${port}`, `--blink-settings=preferredColorScheme=${setting}`] });
    try {
      for (const page of pages) {
        const label = `${page} (${scheme})`;
        const results: Result[] = [];
        for (let run = 0; run < runs; run += 1) {
          const result = await lighthouse(`${origin}${page}`, { port, logLevel: "error" });
          if (result === undefined) throw new Error(`Lighthouse gave no result for ${label}.`);
          results.push(result.lhr);
        }
        for (const [category, minimum] of Object.entries(budgets)) {
          const scores = results.map((result) => Math.round((result.categories[category]?.score ?? 0) * 100));
          console.log(`${label} ${category}: median ${median(scores)} of ${scores.join(", ")}, budget ${minimum}`);
          if (median(scores) < minimum) failures.push(`${label}: ${category} has a median of ${median(scores)}, under ${minimum}.`);
        }
        for (const id of gatedAudits) {
          const failed = results.filter((result) => !passes(result.audits[id])).length;
          if (failed > 0) failures.push(`${label}: the audit ${id} fails in ${failed} of ${runs} runs.`);
        }
        const shifts = results.find((result) => !passes(result.audits["cumulative-layout-shift"]))?.audits["layout-shifts"]?.details;
        if (shifts?.type === "table") console.log(`${label} layout shifts: ${JSON.stringify(shifts.items)}`);
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
}
