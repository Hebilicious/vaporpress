import { httpHandler, mcpHandler, mcpHandshake } from "@acid-cat/core-ts";
import capabilities from "virtual:vaporpress-acidcat/capabilities";
import content from "virtual:vaporpress-acidcat/content";
import server from "virtual:vaporpress-acidcat/mcp";
import type { RouteHandler } from "@vaporpress/core/vite";
import { agentTarget, apiBase, apiCatalogLink, apiCatalogPath, capabilitiesPath, mcpPath, normalizePath, serverCardLink, siteApp, skillArchivePath, skillsIndexPath } from "./app.ts";

const app = siteApp(content, capabilities, server.skills);
const context = { content };
const mcp = mcpHandshake(mcpHandler(app, { name: server.name ?? content.title, version: server.version, target: agentTarget, allowedOrigins: [], context }));
const http = httpHandler(app, { target: agentTarget, base: apiBase, allowedOrigins: [], context });

const json = (body: object, contentType: string): Response =>
  new Response(`${JSON.stringify(body, null, 2)}\n`, { headers: { "Content-Type": contentType, "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=3600" } });

const absolute = (origin: string, link: { readonly href: string; readonly type: string }) => ({ href: new URL(link.href, origin).href, type: link.type });

const serviceDoc = (origin: string, doc: string | undefined): object => (doc === undefined ? {} : { "service-doc": [absolute(origin, { href: doc, type: "text/html" })] });

const apiCatalog = (origin: string): object => ({
  linkset: [
    { anchor: `${origin}${apiBase}`, "service-desc": [absolute(origin, apiCatalogLink)], ...serviceDoc(origin, server.serviceDocs.http) },
    { anchor: `${origin}${mcpPath}`, "service-desc": [absolute(origin, serverCardLink)], ...serviceDoc(origin, server.serviceDocs.mcp) },
  ],
});

const aiCatalog = (origin: string): object => {
  const host = new URL(origin).hostname;
  const { aiCatalog: options } = server;
  return {
    specVersion: "1.0",
    host: { displayName: options.host ?? content.title, identifier: origin },
    entries: [
      {
        identifier: `urn:air:${host}:server:${server.name ?? "site"}`,
        displayName: content.title,
        description: content.description,
        ...options.server,
        type: serverCardLink.type,
        url: absolute(origin, serverCardLink).href,
      },
      ...Object.entries(server.skillDescriptions).map(([name, description]) => ({
        identifier: `urn:air:${host}:skill:${name}`,
        displayName: name,
        description,
        ...options.skills?.[name],
        type: "application/gzip",
        url: `${origin}${skillArchivePath(name)}`,
      })),
    ],
  };
};

const hasSkills = Object.keys(server.skills).length > 0;

const linkTarget = (origin: string, href: string): string => {
  const url = new URL(href, origin);
  return url.origin === origin ? `${url.pathname}${url.search}${url.hash}` : url.href;
};

const linkHeader = (origin: string, markdown: string | undefined): string =>
  [
    `<${apiCatalogPath}>; rel="api-catalog"`,
    `<${apiCatalogLink.href}>; rel="service-desc"; type="${apiCatalogLink.type}"`,
    `<${serverCardLink.href}>; rel="service-desc"; type="${serverCardLink.type}"`,
    ...(server.serviceDocs.site === undefined ? [] : [`<${linkTarget(origin, server.serviceDocs.site)}>; rel="service-doc"; type="text/html"`]),
    `</llms.txt>; rel="describedby"; type="text/plain"`,
    ...(hasSkills ? [`<${skillsIndexPath}>; rel="describedby"; type="application/json"`] : []),
    ...(server.sitemap ? [`</sitemap-index.xml>; rel="sitemap"; type="application/xml"`] : []),
    ...(markdown === undefined ? [] : [`<${markdown}>; rel="alternate"; type="text/markdown"`]),
  ].join(", ");

interface Assets {
  readonly fetch: (request: Request) => Promise<Response>;
}

const hasAssets = (env: unknown): env is { readonly ASSETS: Assets } =>
  typeof env === "object" && env !== null && "ASSETS" in env && typeof env.ASSETS === "object" && env.ASSETS !== null && "fetch" in env.ASSETS && typeof env.ASSETS.fetch === "function";

const isPagePath = (path: string): boolean => !/\.[a-z0-9]+$/i.test(path) && !path.startsWith("/.well-known/");

const html = async (request: Request, path: string, env: unknown): Promise<Response | undefined> => {
  if (!hasAssets(env) || !isPagePath(path)) return undefined;
  const markdown = `${path.endsWith("/") ? path : `${path}/`}index.md`;
  const [page, markdownFile] = await Promise.all([env.ASSETS.fetch(request), env.ASSETS.fetch(new Request(new URL(markdown, request.url), { method: "HEAD" }))]);
  if (page.status !== 200 || !(page.headers.get("Content-Type") ?? "").startsWith("text/html")) return undefined;
  const response = new Response(page.body, page);
  response.headers.set("Vary", "Accept");
  response.headers.set("Link", linkHeader(new URL(request.url).origin, markdownFile.ok ? markdown : undefined));
  return response;
};

const prefersMarkdown = (accept: string | null): boolean => {
  const weights = new Map<string, number>();
  for (const part of (accept ?? "").toLowerCase().split(",")) {
    const [range = "", ...parameters] = part.split(";").map((piece) => piece.trim());
    const quality = parameters.find((parameter) => parameter.startsWith("q="));
    const weight = quality === undefined ? 1 : Number(quality.slice(2));
    weights.set(range, Number.isFinite(weight) ? weight : 0);
  }
  const markdown = weights.get("text/markdown") ?? 0;
  return markdown > 0 && markdown >= (weights.get("text/html") ?? 0);
};

const entityTag = async (body: string): Promise<string> => `"${new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body))).toHex()}"`;

const matchesEntityTag = (ifNoneMatch: string | null, tag: string): boolean =>
  (ifNoneMatch ?? "").split(",").some((candidate) => {
    const trimmed = candidate.trim();
    return trimmed === "*" || trimmed.replace(/^W\//, "") === tag;
  });

const markdown = async (request: Request, path: string): Promise<Response | undefined> => {
  if (!prefersMarkdown(request.headers.get("Accept"))) return undefined;
  const page = content.pages.find((candidate) => candidate.path === normalizePath(path));
  if (page === undefined) return undefined;
  const tag = await entityTag(page.markdown);
  const headers = { ETag: tag, "Cache-Control": "public, max-age=0, must-revalidate", Vary: "Accept" };
  if (matchesEntityTag(request.headers.get("If-None-Match"), tag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : page.markdown, { headers: { ...headers, "Content-Type": "text/markdown; charset=utf-8" } });
};

const handler: RouteHandler = async (request, { env }) => {
  const url = new URL(request.url);
  const path = url.pathname;
  const read = request.method === "GET" || request.method === "HEAD";
  if (path === mcpPath || path.startsWith(`${mcpPath}/`)) return mcp(request);
  if (read && (path === apiBase || path === `${apiBase}/`)) return Response.redirect(new URL(capabilitiesPath, url).href, 302);
  if (path.startsWith(`${apiBase}/`)) return http(request);
  if (path === "/.well-known/mcp/server-card.json") return mcp(new Request(new URL(serverCardLink.href, url), request));
  if (path === apiCatalogPath) return json(apiCatalog(url.origin), "application/linkset+json");
  if (path === "/.well-known/ai-catalog.json") return json(aiCatalog(url.origin), "application/ai-catalog+json");
  if (!read) return undefined;
  return (await markdown(request, path)) ?? html(request, path, env);
};

export default handler;
