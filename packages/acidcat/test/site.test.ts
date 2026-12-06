import assert from "node:assert/strict";
import { access, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills";
import { chromium } from "playwright";
import { createBuilder } from "vite";
import { serve } from "../../core/test/static-server.ts";

const fixture = fileURLToPath(new URL("./fixture/", import.meta.url));
const pageTools = ["site.pages.list", "site.pages.read", "site.pages.search"];

type Fetch = (request: Request) => Promise<Response>;

const isFetchHandler = (value: unknown): value is { readonly fetch: Fetch } => typeof value === "object" && value !== null && "fetch" in value && typeof value.fetch === "function";

const build = async (mode: string): Promise<{ readonly fetch: Fetch | undefined; readonly hasWorker: boolean }> => {
  const builder = await createBuilder({ configFile: join(fixture, "vite.config.ts"), mode, logLevel: "warn" });
  await builder.buildApp();
  const hasWorker = builder.environments["worker"] !== undefined;
  if (!hasWorker) return { fetch: undefined, hasWorker };
  const worker: unknown = await import(`${pathToFileURL(join(fixture, "node_modules/.vaporpress/worker/worker.js")).href}?${mode}`);
  const handler: unknown = typeof worker === "object" && worker !== null && "default" in worker ? worker.default : undefined;
  assert.ok(isFetchHandler(handler));
  return { fetch: (request) => handler.fetch(request), hasWorker };
};

const mcpClient = async (fetch: Fetch): Promise<Client> => {
  const client = new Client({ name: "acidcat-test", version: "0.0.0" }, { versionNegotiation: { mode: { pin: "2026-07-28" } } });
  await client.connect(new StreamableHTTPClientTransport(new URL("http://site.test/mcp"), { fetch: (url, init) => fetch(new Request(url, init)) }));
  return client;
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

const serverCard = async (fetch: Fetch): Promise<unknown> => {
  const card: unknown = await (await fetch(new Request("http://site.test/.well-known/mcp/server-card.json"))).json();
  assert.ok(isRecord(card));
  return { name: card["name"], version: card["version"] };
};

let site: Fetch | undefined;
let withCapability: Fetch | undefined;
let off: { readonly hasWorker: boolean } | undefined;

before(async () => {
  site = (await build("production")).fetch;
  withCapability = (await build("capability")).fetch;
  off = await build("off");
});

describe("a site with the default plugin and no configuration", () => {
  test("an MCP client lists the three tools of the pages and reads a page", async () => {
    assert.ok(site);
    const client = await mcpClient(site);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), pageTools);
    const read = await client.callTool({ name: "site.pages.read", arguments: { path: "/guide/" } });
    assert.match(JSON.stringify(read.structuredContent), /Brew the tea for three minutes/);
    const found = await client.callTool({ name: "site.pages.search", arguments: { query: "water" } });
    assert.match(JSON.stringify(found.structuredContent), /"path":"\/guide\/"/);
    await client.close();
  });

  test("the HTTP API lists the pages", async () => {
    assert.ok(site);
    const response = await site(new Request("http://site.test/api/capabilities/site.pages.list", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }));
    const outcome: unknown = await response.json();
    assert.ok(isRecord(outcome) && outcome["ok"] === true);
    assert.deepEqual(outcome["value"], {
      pages: [
        { path: "/", title: "Fixture", description: "A site that tests the agent plugin." },
        { path: "/guide/", title: "Guide", description: "How to brew tea." },
        { path: "/plain/", title: "Actual heading", description: "A page whose layout marks no content." },
      ],
    });
  });

  test("answers with the discovery files, and with Markdown to a client that prefers it", async () => {
    assert.ok(site);
    const get = (path: string, accept = "*/*") => site?.(new Request(`http://site.test${path}`, { headers: { Accept: accept } }));
    const catalog = await get("/.well-known/api-catalog");
    assert.equal(catalog?.headers.get("Content-Type"), "application/linkset+json");
    assert.match(await catalog.text(), /"anchor": "http:\/\/site.test\/mcp"/);
    const ai = await get("/.well-known/ai-catalog.json");
    assert.match((await ai?.text()) ?? "", /"url": "http:\/\/site.test\/mcp\/server-card"/);
    const acidcatPackage: unknown = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));
    assert.ok(isRecord(acidcatPackage));
    assert.deepEqual(await serverCard(site), { name: "test.site/Fixture", version: acidcatPackage["version"] });
    const markdown = await get("/guide/", "text/markdown");
    assert.equal(markdown?.headers.get("Content-Type"), "text/markdown; charset=utf-8");
    assert.equal(markdown.headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
    assert.equal(await markdown.text(), "# Guide\n\n> How to brew tea.\n\nBrew the tea for three minutes.\n\n## Water\n\nUse water at 80 degrees.\n");
    const tag = markdown.headers.get("ETag");
    assert.match(tag ?? "", /^"[0-9a-f]{64}"$/);
    const unchanged = await site(new Request("http://site.test/guide/", { headers: { Accept: "text/markdown", "If-None-Match": `W/${tag}` } }));
    assert.equal(unchanged.status, 304);
    assert.equal(unchanged.headers.get("ETag"), tag);
    assert.equal((await get("/guide/", "text/html"))?.status, 404);
    const plain = await get("/plain/", "text/markdown");
    assert.equal(await plain?.text(), "# Actual heading\n\n> A page whose layout marks no content.\n\nA paragraph with **bold** text.\n\n## Second heading\n\nThe end of the page.\n");
  });

  test("llms.txt of the site links the MCP server, its Server Card and the HTTP API", async () => {
    assert.match(await readFile(join(fixture, "dist/production/llms.txt"), "utf8"), /\n## For agents\n\n- \[MCP server\]\(\/mcp\): .*\n- \[MCP Server Card\]\(\/mcp\/server-card\): .*\n- \[HTTP API\]\(\/api\/capabilities\)/);
  });

  test("a browser with WebMCP gets the three tools of the pages", async (t) => {
    const files = await serve(join(fixture, "dist/production"));
    t.after(() => files.server.close());
    const browser = await chromium.launch({ args: ["--enable-features=WebMCP"] });
    t.after(() => browser.close());
    const page = await browser.newPage();
    await page.goto(`${files.origin}/guide/`);
    const names = await page.evaluate(async (count) => {
      for (;;) {
        const host: unknown = Reflect.get(document, "modelContext") ?? Reflect.get(navigator, "modelContext");
        const getTools: unknown = typeof host === "object" && host !== null ? Reflect.get(host, "getTools") : undefined;
        const tools: unknown = typeof getTools === "function" ? await Reflect.apply(getTools, host, []) : [];
        if (Array.isArray(tools) && tools.length === count) return tools.map((tool: unknown) => String(Reflect.get(Object(tool), "name"))).sort();
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    }, pageTools.length);
    assert.deepEqual(names, pageTools);
  });
});

test("a capability, a skill in the MCP server and in llms.txt, and the name and version of the MCP server, from the options of the site", async () => {
  assert.ok(withCapability);
  const client = await mcpClient(withCapability);
  const result = await client.callTool({ name: "site.hello", arguments: { name: "Ada" } });
  assert.deepEqual(result.structuredContent, { greeting: "Hello Ada, the site has 3 pages." });
  const skills = new SkillsClient(client);
  const { skills: listed } = await skills.list();
  assert.deepEqual(listed.map((skill) => skill.frontmatter.name), ["tea"]);
  const [skill] = listed;
  assert.ok(skill !== undefined);
  assert.equal(new TextDecoder().decode((await skills.read(skill, "SKILL.md")).bytes), await readFile(join(fixture, "skills/tea/SKILL.md"), "utf8"));
  assert.deepEqual(await serverCard(withCapability), { name: "test.site/tea-site", version: "2.0.0" });
  assert.match(await readFile(join(fixture, "dist/capability/llms.txt"), "utf8"), /\n- \[Agent skills\]\(\/mcp\): the skills tea, through the MCP skills extension/);
  await client.close();
});

test("a site that turns the plugin off has no agent route, no agent file and no agent script", async () => {
  assert.equal(off?.hasWorker, false);
  const dist = join(fixture, "dist/off");
  await assert.rejects(access(join(dist, "content.json")));
  const scripts = async (folder: string): Promise<string[]> => {
    const assets = join(fixture, folder, "assets");
    return Promise.all((await readdir(assets)).filter((file) => file.endsWith(".js")).map((file) => readFile(join(assets, file), "utf8")));
  };
  assert.ok((await scripts("dist/production")).some((script) => script.includes("modelContext")));
  assert.ok(!(await scripts("dist/off")).some((script) => script.includes("modelContext")));
});
