import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { access, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { Miniflare } from "miniflare";
import { createBuilder } from "vite";

const fixture = fileURLToPath(new URL("./fixture/", import.meta.url));
const workerDir = join(fixture, ".cloudflare/output/v1/workers/default");
const cf = fileURLToPath(new URL("../node_modules/.bin/cf", import.meta.url));

interface WorkerOutput {
  readonly name: string;
  readonly compatibilityDate: string;
  readonly assets: { readonly notFoundHandling: "404-page"; readonly runWorkerFirst: string[] };
  readonly env: { readonly ASSETS: { readonly type: "assets" } };
  readonly manifest: { readonly mainModule: string; readonly modules: Readonly<Record<string, { readonly type: "esm" }>> };
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> => typeof value === "object" && value !== null && !Array.isArray(value);

const isWorkerOutput = (value: unknown): value is WorkerOutput => {
  if (!isRecord(value) || typeof value["name"] !== "string" || typeof value["compatibilityDate"] !== "string") return false;
  const { assets, env, manifest } = value;
  if (!isRecord(assets) || assets["notFoundHandling"] !== "404-page") return false;
  const rules = assets["runWorkerFirst"];
  if (!Array.isArray(rules) || !rules.every((rule) => typeof rule === "string")) return false;
  if (!isRecord(env) || !isRecord(env["ASSETS"]) || env["ASSETS"]["type"] !== "assets") return false;
  if (!isRecord(manifest) || typeof manifest["mainModule"] !== "string" || !isRecord(manifest["modules"])) return false;
  return Object.values(manifest["modules"]).every((module) => isRecord(module) && module["type"] === "esm");
};

const build = async (mode = "production"): Promise<void> => {
  const builder = await createBuilder({ configFile: join(fixture, "vite.config.ts"), mode, logLevel: "warn" });
  await builder.buildApp();
};

const serve = async (): Promise<{ readonly miniflare: Miniflare; readonly rules: readonly string[] }> => {
  const config: unknown = JSON.parse(await readFile(join(workerDir, "worker.config.json"), "utf8"));
  assert.ok(isWorkerOutput(config));
  const modules = await Promise.all(
    Object.entries(config.manifest.modules).map(async ([name, module]) => [name, { ...module, contents: await readFile(join(workerDir, "bundle", name), "utf8") }] as const),
  );
  const miniflare = new Miniflare({
    workers: [
      {
        config: {
          ...config,
          assets: { ...config.assets, directory: join(workerDir, "assets"), hasUserWorker: true },
          manifest: { mainModule: config.manifest.mainModule, modules: Object.fromEntries(modules) },
        },
      },
    ],
  });
  return { miniflare, rules: config.assets.runWorkerFirst };
};

let home = "";
let miniflare: Miniflare | undefined;
let rules: readonly string[] = [];

before(async () => {
  home = await mkdtemp(join(tmpdir(), "vaporpress-cf-"));
  await build();
  ({ miniflare, rules } = await serve());
});

after(async () => {
  await miniflare?.dispose();
  await rm(home, { recursive: true, force: true });
});

const get = async (path: string, headers: Record<string, string> = {}, server = miniflare): Promise<{ readonly status: number; readonly type: string; readonly body: string }> => {
  assert.ok(server);
  const response = await server.dispatchFetch(`http://site.test${path}`, { headers });
  return { status: response.status, type: response.headers.get("Content-Type") ?? "", body: await response.text() };
};

const dryRun = async (): Promise<string> => {
  const { stdout, stderr } = await promisify(execFile)(cf, ["deploy", "--prebuilt", "--dry-run"], { cwd: fixture, env: { PATH: process.env["PATH"], HOME: home } });
  return `${stdout}${stderr}`;
};

describe("the Cloudflare adapter", () => {
  test("writes an output that cf deploy --prebuilt --dry-run accepts", async () => {
    assert.match(await dryRun(), /--dry-run: exiting now/);
  });

  test("serves a page from the assets, a worker route from the Worker, and the 404 page in workerd, behind the catch-all route of acidcat", async () => {
    assert.deepEqual(rules, ["/*"]);
    const page = await get("/");
    assert.equal(page.status, 200);
    assert.match(page.body, /<h1[^>]*>Home<\/h1>/);
    const missing = await get("/missing/");
    assert.equal(missing.status, 404);
    assert.match(missing.body, /<h1[^>]*>Not found<\/h1>/);
    const catalog = await get("/.well-known/api-catalog");
    assert.equal(catalog.status, 200);
    assert.match(catalog.type, /^application\/linkset\+json/);
    const markdown = await get("/", { Accept: "text/markdown" });
    assert.match(markdown.type, /^text\/markdown/);
    assert.match(markdown.body, /# Home/);
  });

  test("gives a route the env and the execution context of the Worker, and bundles it for workerd", async () => {
    const hello = await get("/hello/ada");
    assert.deepEqual(JSON.parse(hello.body), { hello: "ada", greeting: "Hello from env", sameEnv: true, waitUntil: true, runtime: "workerd" });
  });

  test("sends each path that a route matches to the Worker, with no catch-all route", async () => {
    await build("routes");
    const routes = await serve();
    try {
      assert.equal((await get("/hello", {}, routes.miniflare)).status, 200);
      assert.match((await get("/", {}, routes.miniflare)).body, /<h1[^>]*>Home<\/h1>/);
    } finally {
      await routes.miniflare.dispose();
    }
  });

  test("marks the output as a Preview when cf builds a Preview", async () => {
    process.env["CLOUDFLARE_PREVIEW_BUILD"] = "true";
    try {
      await build();
    } finally {
      delete process.env["CLOUDFLARE_PREVIEW_BUILD"];
    }
    const { stderr } = await promisify(execFile)(cf, ["deploy", "--prebuilt", "--dry-run"], { cwd: fixture, env: { PATH: process.env["PATH"], HOME: home } }).catch((error: unknown) => {
      if (typeof error === "object" && error !== null && "stderr" in error && typeof error.stderr === "string") return { stderr: error.stderr };
      throw error;
    });
    assert.match(stderr, /This build output is for a Preview/);
  });

  test("writes an output of assets only, with no rule of the site, for a site with no worker route", async () => {
    await build("static");
    const config: unknown = JSON.parse(await readFile(join(workerDir, "worker.config.json"), "utf8"));
    assert.ok(isRecord(config) && config["manifest"] === undefined);
    await assert.rejects(access(join(workerDir, "bundle")));
    assert.match(await dryRun(), /--dry-run: exiting now/);
  });
});
