import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { before, describe, test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { SkillsClient } from "@modelcontextprotocol/client/ext/skills";
import { chromium } from "playwright";
import { createBuilder } from "vite";
import { serve } from "../../core/test/static-server.ts";

const fixture = fileURLToPath(new URL("./fixture/", import.meta.url));
const pageTools = ["site.pages.list", "site.pages.read", "site.pages.search"];

type Fetch = (request: Request, env?: unknown) => Promise<Response>;

const isFetchHandler = (value: unknown): value is { readonly fetch: Fetch } => typeof value === "object" && value !== null && "fetch" in value && typeof value.fetch === "function";

const build = async (mode: string): Promise<{ readonly fetch: Fetch | undefined; readonly hasWorker: boolean }> => {
  const builder = await createBuilder({ configFile: join(fixture, "vite.config.ts"), mode, logLevel: "warn" });
  await builder.buildApp();
  const hasWorker = builder.environments["worker"] !== undefined;
  if (!hasWorker) return { fetch: undefined, hasWorker };
  const worker: unknown = await import(`${pathToFileURL(join(fixture, "node_modules/.vaporpress/worker/worker.js")).href}?${mode}`);
  const handler: unknown = typeof worker === "object" && worker !== null && "default" in worker ? worker.default : undefined;
  assert.ok(isFetchHandler(handler));
  return { fetch: (request, env) => handler.fetch(request, env), hasWorker };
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

const isFile = async (path: string): Promise<boolean> => (await stat(path).catch(() => undefined))?.isFile() ?? false;

const assets = (mode: string) => ({
  ASSETS: {
    fetch: async (request: Request): Promise<Response> => {
      const path = join(fixture, "dist", mode, new URL(request.url).pathname);
      for (const file of [path, join(path, "index.html"), `${path}.html`]) if (await isFile(file)) return new Response(request.method === "HEAD" ? null : await readFile(file), { headers: { "Content-Type": "text/html" } });
      return new Response("Not Found", { status: 404 });
    },
  },
});

const pageHeaders = async (fetch: Fetch, mode: string, path: string): Promise<{ readonly vary: string | null; readonly link: string[] }> => {
  const response = await fetch(new Request(`http://site.test${path}`, { headers: { Accept: "text/html" } }), assets(mode));
  assert.equal(response.status, 200);
  return { vary: response.headers.get("Vary"), link: (response.headers.get("Link") ?? "").split(", ") };
};

const documentLinks = ['</.well-known/api-catalog>; rel="api-catalog"', '</api/catalog>; rel="service-desc"; type="application/json"', '</mcp/server-card>; rel="service-desc"; type="application/mcp-server-card+json"'];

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
    assert.equal(catalog.headers.get("Access-Control-Allow-Origin"), "*");
    assert.equal(catalog.headers.get("Cache-Control"), "public, max-age=3600");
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

  test("an HTML page varies on Accept and links the discovery documents and its Markdown, and /api redirects to the capabilities", async () => {
    assert.ok(site);
    assert.deepEqual(await pageHeaders(site, "production", "/guide/"), {
      vary: "Accept",
      link: [...documentLinks, '</llms.txt>; rel="describedby"; type="text/plain"', '</guide/index.md>; rel="alternate"; type="text/markdown"'],
    });
    assert.deepEqual((await pageHeaders(site, "production", "/404")).link, [...documentLinks, '</llms.txt>; rel="describedby"; type="text/plain"']);
    for (const path of ["/api", "/api/"]) {
      const redirect = await site(new Request(`http://site.test${path}`));
      assert.equal(redirect.status, 302);
      assert.equal(redirect.headers.get("Location"), "http://site.test/api/capabilities");
    }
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
  assert.deepEqual(listed.map((skill) => skill.frontmatter.name).sort(), ["coffee", "tea"]);
  const skill = listed.find((candidate) => candidate.frontmatter.name === "tea");
  assert.ok(skill !== undefined);
  assert.equal(new TextDecoder().decode((await skills.read(skill, "SKILL.md")).bytes), await readFile(join(fixture, "skills/tea/SKILL.md"), "utf8"));
  assert.deepEqual(await serverCard(withCapability), { name: "test.site/tea-site", version: "2.0.0" });
  assert.match(await readFile(join(fixture, "dist/capability/llms.txt"), "utf8"), /\n- \[Agent skills\]\(https:\/\/tea\.example\/mcp\): the skills coffee, tea, through the MCP skills extension.*\n- \[Agent Skills index\]\(https:\/\/tea\.example\/\.well-known\/agent-skills\/index\.json\)/);
  await client.close();
});

test("the Agent Skills index, the Link header, the API Catalog and the AI Catalog, from the options of the site", async () => {
  assert.ok(withCapability);
  const dist = join(fixture, "dist/capability");
  const archive = await readFile(join(dist, ".well-known/agent-skills/tea.tar.gz"));
  assert.deepEqual(JSON.parse(await readFile(join(dist, ".well-known/agent-skills/index.json"), "utf8")), {
    $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
    skills: [
      { name: "coffee", type: "archive", description: "Brew coffee with the pages of the fixture site.", url: "/.well-known/agent-skills/coffee.tar.gz", digest: `sha256:${createHash("sha256").update(await readFile(join(dist, ".well-known/agent-skills/coffee.tar.gz"))).digest("hex")}` },
      { name: "tea", type: "archive", description: "Brew tea with the pages of the fixture site.", url: "/.well-known/agent-skills/tea.tar.gz", digest: `sha256:${createHash("sha256").update(archive).digest("hex")}` },
    ],
  });
  const tar = gunzipSync(archive);
  const skill = await readFile(join(fixture, "skills/tea/SKILL.md"));
  assert.equal(new TextDecoder().decode(tar.subarray(0, 8)), "SKILL.md");
  assert.deepEqual(tar.subarray(512, 512 + skill.length), skill);

  assert.deepEqual((await pageHeaders(withCapability, "capability", "/guide/")).link, [
    ...documentLinks,
    '</guide/>; rel="service-doc"; type="text/html"',
    '</llms.txt>; rel="describedby"; type="text/plain"',
    '</.well-known/agent-skills/index.json>; rel="describedby"; type="application/json"',
    '</sitemap-index.xml>; rel="sitemap"; type="application/xml"',
    '</guide/index.md>; rel="alternate"; type="text/markdown"',
  ]);

  const document = async (path: string): Promise<unknown> => (await withCapability?.(new Request(`http://site.test${path}`)))?.json();
  assert.deepEqual(await document("/.well-known/api-catalog"), {
    linkset: [
      { anchor: "http://site.test/api", "service-desc": [{ href: "http://site.test/api/catalog", type: "application/json" }], "service-doc": [{ href: "http://site.test/guide/", type: "text/html" }] },
      { anchor: "http://site.test/mcp", "service-desc": [{ href: "http://site.test/mcp/server-card", type: "application/mcp-server-card+json" }], "service-doc": [{ href: "https://docs.tea.example/mcp/", type: "text/html" }] },
    ],
  });
  assert.deepEqual(await document("/.well-known/ai-catalog.json"), {
    specVersion: "1.0",
    host: { displayName: "Tea", identifier: "http://site.test" },
    entries: [
      { identifier: "urn:air:site.test:server:tea-site", displayName: "Tea site", description: "A site that tests the agent plugin.", representativeQueries: ["How do I brew tea?"], type: "application/mcp-server-card+json", url: "http://site.test/mcp/server-card" },
      { identifier: "urn:air:site.test:skill:coffee", displayName: "coffee", description: "Brew coffee with the pages of the fixture site.", type: "application/gzip", url: "http://site.test/.well-known/agent-skills/coffee.tar.gz" },
      { identifier: "urn:air:site.test:skill:tea", displayName: "tea", description: "Brew tea with the pages of the fixture site.", representativeQueries: ["Brew a cup of tea"], type: "application/gzip", url: "http://site.test/.well-known/agent-skills/tea.tar.gz" },
    ],
  });
});

test("a page with its own Markdown file gives that Markdown to index.md, llms-full.txt, llms.txt and an agent, and a page with none is unchanged", async () => {
  assert.ok(withCapability);
  const home = "# Fixture\n\n> A site that tests the agent plugin.\n\nThe own Markdown of the home of the fixture.\n\n## Pages\n\n- [Guide](/guide/)\n";
  const dist = join(fixture, "dist/capability");
  assert.equal(await readFile(join(dist, "index.md"), "utf8"), home);
  assert.ok((await readFile(join(dist, "llms-full.txt"), "utf8")).startsWith(home));
  assert.ok((await readFile(join(dist, "llms.txt"), "utf8")).startsWith("# Fixture\n\n> A site that tests the agent plugin.\n\nThe own Markdown of the home of the fixture.\n\n## Guide\n"));
  assert.equal(await (await withCapability(new Request("http://site.test/", { headers: { Accept: "text/markdown" } }))).text(), home);
  assert.equal(await readFile(join(dist, "guide/index.md"), "utf8"), await readFile(join(fixture, "dist/production/guide/index.md"), "utf8"));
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
