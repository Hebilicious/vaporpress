import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { definePlugin } from "@vaporpress/core/vite";
import type { VaporpressPlugin } from "@vaporpress/core/vite";
import type { WorkerConfig } from "cf/config";
import type { ViteBuilder } from "vite";

export interface CloudflareOptions {
  /** The settings of the Worker, as `worker` of `cloudflare.config.ts` gives them, with no `entrypoint`. */
  readonly worker: Omit<WorkerConfig, "entrypoint">;
}

const entryModule = `import { handle } from "./worker.js";
export default { fetch: async (request, env, ctx) => (await handle(request, env, ctx)) ?? env.ASSETS.fetch(request) };
`;

const isPatternList = (value: unknown): value is readonly string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

const readRoutePatterns = async (file: string): Promise<readonly string[]> => {
  const patterns: unknown = JSON.parse(await readFile(file, "utf8"));
  if (!isPatternList(patterns)) throw new Error(`${file} is not a list of route patterns.`);
  return patterns;
};

/** A `run_worker_first` rule that matches at least every path that the `URLPattern` pathname matches. The Worker gives the other paths to the assets. An optional part can match the path with no `/` before it, such as `/greet` for `/greet/:name?`. */
const workerFirstRule = (pattern: string): string => {
  const special = pattern.search(/[:*(){}?+\\]/);
  if (special === -1) return pattern;
  const prefix = pattern.slice(0, special);
  return `${prefix.length > 1 && prefix.endsWith("/") ? prefix.slice(0, -1) : prefix}*`;
};

const coveredBy = (rule: string, other: string): boolean => other !== rule && other.endsWith("*") && !other.startsWith("!") && !rule.startsWith("!") && rule.startsWith(other.slice(0, -1));

/** Cloudflare refuses a rule that another rule makes redundant. */
const withoutRedundantRules = (rules: readonly string[]): readonly string[] => rules.filter((rule) => !rules.some((other) => coveredBy(rule, other)));

/** Packages the site for `cf deploy --prebuilt`: the worker routes in a Worker, and the folder of the build as its assets. */
export const cloudflare = (options: CloudflareOptions): VaporpressPlugin =>
  definePlugin({
    name: "cloudflare",
    vite: {
      name: "vaporpress:cloudflare",
      apply: "build",
      configEnvironment(name) {
        if (name !== "worker") return undefined;
        return { resolve: { conditions: ["workerd", "worker", "browser"], builtins: [/^cloudflare:/] } };
      },
      buildApp: {
        order: "post",
        async handler(builder: ViteBuilder) {
          const { client, worker } = builder.environments;
          if (client === undefined) throw new Error("The site needs the client environment of Vite.");
          const root = client.config.root;
          const output = join(root, ".cloudflare/output");
          const workerDir = join(output, "v1/workers/default");
          const site = options.worker;
          const assets = { notFoundHandling: "404-page", ...site.assets };
          await rm(output, { recursive: true, force: true });
          await mkdir(workerDir, { recursive: true });
          await cp(resolve(root, client.config.build.outDir), join(workerDir, "assets"), { recursive: true });
          if (worker === undefined) {
            await writeFile(join(workerDir, "worker.config.json"), JSON.stringify({ ...site, assets: { ...assets, runWorkerFirst: undefined } }));
          } else {
            const workerOutDir = resolve(root, worker.config.build.outDir);
            const siteRules = Array.isArray(site.assets?.runWorkerFirst) ? site.assets.runWorkerFirst : [];
            const rules = withoutRedundantRules([...new Set([...(await readRoutePatterns(join(workerOutDir, "routes.json"))).map(workerFirstRule), ...siteRules])]);
            const config = {
              ...site,
              assets: { ...assets, runWorkerFirst: site.assets?.runWorkerFirst === true || rules },
              env: { ASSETS: { type: "assets" }, ...site.env },
              manifest: { type: "complete", mainModule: "index.js", modules: { "index.js": { type: "esm" }, "worker.js": { type: "esm" } } },
            };
            await mkdir(join(workerDir, "bundle"));
            await cp(join(workerOutDir, "worker.js"), join(workerDir, "bundle/worker.js"));
            await writeFile(join(workerDir, "bundle/index.js"), entryModule);
            await writeFile(join(workerDir, "worker.config.json"), JSON.stringify(config));
          }
          await writeFile(
            join(output, "v1/config.json"),
            JSON.stringify({ producer: { name: "@vaporpress/cloudflare", version: "0.3.0" }, buildContext: { isPreview: process.env["CLOUDFLARE_PREVIEW_BUILD"] === "true" } }), // x-release-please-version
          );
        },
      },
    },
  });
