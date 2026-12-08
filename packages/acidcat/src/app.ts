import { capabilitiesFor, defineApp, fail, ok } from "@acid-cat/core-ts";
import type { AnyCapability, App, Skills } from "@acid-cat/core-ts";
import { z } from "zod";

export { fail, ok };

/** The target of the agent capabilities. Each capability of the site has `audience: [agentTarget]`. */
export const agentTarget = "agents";

export const Page = z.object({
  path: z.string().describe("The path of the page on the site, for example /guide/."),
  title: z.string(),
  description: z.string(),
  markdown: z.string().describe("The content of the page as Markdown."),
});

export const SiteContent = z.object({ title: z.string(), description: z.string(), pages: z.array(Page) });
export type SiteContent = z.infer<typeof SiteContent>;
export type Page = z.infer<typeof Page>;

export const contentPath = "/content.json";

export const skillsIndexPath = "/.well-known/agent-skills/index.json";

export const skillArchivePath = (name: string): string => `/.well-known/agent-skills/${name}.tar.gz`;

export const mcpPath = "/mcp";
export const apiBase = "/api";
export const capabilitiesPath = `${apiBase}/capabilities`;
export const apiCatalogPath = "/.well-known/api-catalog";
export const apiCatalogLink = { href: `${apiBase}/catalog`, type: "application/json" } as const;
export const serverCardLink = { href: `${mcpPath}/server-card`, type: "application/mcp-server-card+json" } as const;

export interface AiCatalogEntry {
  readonly displayName?: string;
  readonly description?: string;
  /** Questions or tasks that the entry answers, for example "How do I brew tea?". */
  readonly representativeQueries?: readonly string[];
}

export interface AiCatalogOptions {
  readonly host?: string;
  readonly server?: AiCatalogEntry;
  readonly skills?: Readonly<Record<string, AiCatalogEntry>>;
}

/** The URLs of the documentation for humans of the site, of the HTTP API and of the MCP server. A path is relative to the origin of the site. */
export interface ServiceDocs {
  readonly site?: string;
  readonly http?: string;
  readonly mcp?: string;
}

export interface AgentContext {
  readonly content: SiteContent;
}

export type AgentCapability = AnyCapability<AgentContext>;

export const defineCapability = capabilitiesFor<AgentContext>();

/** The default export of the capabilities module of a site. */
export const defineCapabilities = (capabilities: readonly AgentCapability[]): readonly AgentCapability[] => capabilities;

export const normalizePath = (path: string): string => {
  const pathname = URL.canParse(path) ? new URL(path).pathname : (path.split(/[?#]/, 1)[0] ?? "");
  const trimmed = pathname.replace(/\/index\.(md|html)$/, "/").replace(/^\/*/, "/");
  return trimmed.endsWith("/") ? trimmed : `${trimmed}/`;
};

const count = (text: string, term: string): number => text.split(term).length - 1;

const weight = { title: 10, description: 3, markdown: 1 } as const;

const excerpt = (markdown: string, term: string): string => {
  const at = Math.max(0, markdown.toLowerCase().indexOf(term));
  const start = Math.max(0, at - 80);
  const text = markdown.slice(start, at + 160).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${text}${at + 160 < markdown.length ? "…" : ""}`;
};

const search = (pages: readonly Page[], query: string, limit: number) => {
  const words = query.toLowerCase().split(/\s+/).filter((word) => word !== "");
  const [first] = words;
  if (first === undefined) return [];
  return pages
    .map((page) => {
      const fields = { title: page.title.toLowerCase(), description: page.description.toLowerCase(), markdown: page.markdown.toLowerCase() };
      const found = words.every((word) => Object.values(fields).some((field) => field.includes(word)));
      const score = words.reduce((total, word) => total + weight.title * count(fields.title, word) + weight.description * count(fields.description, word) + weight.markdown * count(fields.markdown, word), 0);
      return { page, score: found ? score : 0 };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || a.page.path.localeCompare(b.page.path))
    .slice(0, limit)
    .map(({ page }) => ({ path: page.path, title: page.title, excerpt: excerpt(page.markdown, first) }));
};

const pagesList = defineCapability({
  id: "site.pages.list",
  description: "List the pages of the site, or the pages under one path.",
  audience: [agentTarget],
  readOnly: true,
  idempotent: true,
  input: z.object({ under: z.string().optional().describe("Only the pages whose path starts with this path, for example /guide/.") }),
  output: z.object({ pages: z.array(Page.omit({ markdown: true })) }),
  run: ({ under }, { context }) =>
    ok({ pages: context.content.pages.filter((page) => under === undefined || page.path.startsWith(normalizePath(under))).map(({ path, title, description }) => ({ path, title, description })) }),
});

const pageRead = defineCapability({
  id: "site.pages.read",
  description: "Give the content of one page of the site as Markdown.",
  audience: [agentTarget],
  readOnly: true,
  idempotent: true,
  input: z.object({ path: z.string().min(1).describe("The path or the URL of the page, for example /guide/.") }),
  output: z.object({ path: z.string(), title: z.string(), markdown: z.string() }),
  failures: { NotFound: z.object({ _tag: z.literal("NotFound"), path: z.string() }) },
  run: ({ path }, { context }) => {
    const wanted = normalizePath(path);
    const page = context.content.pages.find((candidate) => candidate.path === wanted);
    return page === undefined ? fail({ _tag: "NotFound", path: wanted }) : ok({ path: page.path, title: page.title, markdown: page.markdown });
  },
});

const pagesSearch = defineCapability({
  id: "site.pages.search",
  description: "Find the pages of the site that contain each word of a query.",
  audience: [agentTarget],
  readOnly: true,
  idempotent: true,
  input: z.object({
    query: z.string().min(1).max(200).describe("One or more words."),
    limit: z.int().min(1).max(20).optional().describe("The maximum number of results. The default is 5."),
  }),
  output: z.object({ results: z.array(z.object({ path: z.string(), title: z.string(), excerpt: z.string() })) }),
  run: ({ query, limit }, { context }) => ok({ results: search(context.content.pages, query, limit ?? 5) }),
});

export const siteApp = (content: SiteContent, capabilities: readonly AgentCapability[], skills: Skills = {}): App<AgentContext> => {
  const names = Object.keys(skills);
  return defineApp<AgentContext>({
    title: content.title,
    description: content.description,
    targets: {
      [agentTarget]: {
        surfaces: ["http", "mcp", "webmcp"],
        description: "Agents that read the site: MCP clients, HTTP clients and WebMCP hosts in a browser.",
        ...(names.length === 0 ? {} : { options: { mcp: { skills: names } } }),
      },
    },
    capabilities: [pagesList, pageRead, pagesSearch, ...capabilities],
    skills,
  });
};
