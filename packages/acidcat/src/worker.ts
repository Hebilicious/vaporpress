import { httpHandler, mcpHandler, mcpHandshake } from "@acid-cat/core-ts";
import capabilities from "virtual:vaporpress-acidcat/capabilities";
import content from "virtual:vaporpress-acidcat/content";
import server from "virtual:vaporpress-acidcat/mcp";
import type { RouteHandler } from "@vaporpress/core/vite";
import { agentTarget, normalizePath, siteApp } from "./app.ts";

const mcpPath = "/mcp";
const apiBase = "/api";
const serverCardPath = `${mcpPath}/server-card`;

const app = siteApp(content, capabilities, server.skills);
const context = { content };
const mcp = mcpHandshake(mcpHandler(app, { name: server.name ?? content.title, version: server.version, target: agentTarget, allowedOrigins: [], context }));
const http = httpHandler(app, { target: agentTarget, base: apiBase, allowedOrigins: [], context });

const json = (body: object, contentType: string): Response =>
  new Response(`${JSON.stringify(body, null, 2)}\n`, { headers: { "Content-Type": contentType, "Access-Control-Allow-Origin": "*" } });

const apiCatalog = (origin: string): object => ({
  linkset: [
    { anchor: `${origin}${apiBase}`, "service-desc": [{ href: `${origin}${apiBase}/catalog`, type: "application/json" }] },
    { anchor: `${origin}${mcpPath}`, "service-desc": [{ href: `${origin}${serverCardPath}`, type: "application/mcp-server-card+json" }] },
  ],
});

const aiCatalog = (origin: string): object => ({
  specVersion: "1.0",
  host: { displayName: content.title, identifier: origin },
  entries: [
    {
      identifier: `urn:air:${new URL(origin).hostname}:server:site`,
      displayName: content.title,
      description: content.description,
      type: "application/mcp-server-card+json",
      url: `${origin}${serverCardPath}`,
    },
  ],
});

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
  if ((request.method !== "GET" && request.method !== "HEAD") || !prefersMarkdown(request.headers.get("Accept"))) return undefined;
  const page = content.pages.find((candidate) => candidate.path === normalizePath(path));
  if (page === undefined) return undefined;
  const tag = await entityTag(page.markdown);
  const headers = { ETag: tag, "Cache-Control": "public, max-age=0, must-revalidate", Vary: "Accept" };
  if (matchesEntityTag(request.headers.get("If-None-Match"), tag)) return new Response(null, { status: 304, headers });
  return new Response(request.method === "HEAD" ? null : page.markdown, { headers: { ...headers, "Content-Type": "text/markdown; charset=utf-8" } });
};

const handler: RouteHandler = (request) => {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path === mcpPath || path.startsWith(`${mcpPath}/`)) return mcp(request);
  if (path.startsWith(`${apiBase}/`)) return http(request);
  if (path === "/.well-known/mcp/server-card.json") return mcp(new Request(new URL(serverCardPath, url), request));
  if (path === "/.well-known/api-catalog") return json(apiCatalog(url.origin), "application/linkset+json");
  if (path === "/.well-known/ai-catalog.json") return json(aiCatalog(url.origin), "application/ai-catalog+json");
  return markdown(request, path);
};

export default handler;
