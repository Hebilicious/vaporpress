import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Skills } from "@acid-cat/core-ts";
import { definePlugin } from "@vaporpress/core/vite";
import type { VaporpressPlugin } from "@vaporpress/core/vite";
import { apiBase, apiCatalogLink, contentPath, mcpPath, serverCardLink, skillsIndexPath } from "./app.ts";
import type { AiCatalogOptions, ServiceDocs, SiteContent } from "./app.ts";
import { siteContent } from "./files.ts";
import { agentSkillFiles, skillDescriptions } from "./skills.ts";
import { z } from "zod";

export { readSkill } from "@acid-cat/core-ts/node";
export { readSkills } from "./skills.ts";
export type { AiCatalogEntry, AiCatalogOptions, ServiceDocs } from "./app.ts";

export interface AcidCatOptions {
  /** A module whose default export is the list of the capabilities of the site, from `defineCapabilities`. The path is relative to the root of the site. */
  readonly capabilities?: string;
  /** The skills that the MCP server serves: the files of each skill, by the name of the skill. `readSkill` reads the files of a directory. */
  readonly skills?: Skills;
  /** The name of the MCP server. The default is the title of the site. */
  readonly name?: string;
  /** The version of the MCP server. The default is the version in the `package.json` of the site, or else the version of `@vaporpress/acidcat`. */
  readonly version?: string;
  /** The documentation for humans of the site, of the HTTP API and of the MCP server. The `Link` header and the API Catalog link it with `service-doc`. */
  readonly serviceDocs?: ServiceDocs;
  readonly aiCatalog?: AiCatalogOptions;
}

const capabilitiesModule = "virtual:vaporpress-acidcat/capabilities";
const resolvedCapabilitiesModule = `\0${capabilitiesModule}`;
const contentModule = "virtual:vaporpress-acidcat/content";
const resolvedContentModule = `\0${contentModule}`;
const mcpModule = "virtual:vaporpress-acidcat/mcp";
const resolvedMcpModule = `\0${mcpModule}`;
// The npm package runs this module from dist/, and Vite compiles the modules from the sources in src/.
const source = (file: string): string => fileURLToPath(new URL(`../src/${file}`, import.meta.url));

const packageVersion = (file: string): string | undefined =>
  existsSync(file) ? z.object({ version: z.string().optional() }).parse(JSON.parse(readFileSync(file, "utf8"))).version : undefined;

const fileSource = (data: Uint8Array | string): string => (typeof data === "string" ? JSON.stringify(data) : `Uint8Array.fromBase64(${JSON.stringify(Buffer.from(data).toString("base64"))})`);

const skillsSource = (skills: Skills): string =>
  `{${Object.entries(skills)
    .map(([name, files]) => `${JSON.stringify(name)}: {${Object.entries(files).map(([path, data]) => `${JSON.stringify(path)}: ${fileSource(data)}`).join(", ")}}`)
    .join(", ")}}`;

const agentsSection = (skills: readonly string[]): string =>
  [
    "## For agents",
    "",
    `- [MCP server](${mcpPath}): the pages of this site as MCP tools.`,
    `- [MCP Server Card](${serverCardLink.href}): the name, the version and the endpoint of the MCP server.`,
    ...(skills.length === 0
      ? []
      : [
          `- [Agent skills](${mcpPath}): the skills ${skills.join(", ")}, through the MCP skills extension of the MCP server (\`skills/list\`, \`skills/get\`).`,
          `- [Agent Skills index](${skillsIndexPath}): the same skills as archives, for Agent Skills discovery.`,
        ]),
    `- [HTTP API](${apiBase}/capabilities): the same capabilities over HTTP. The catalog is at ${apiCatalogLink.href}.`,
  ].join("\n");

/** Serves the pages of the site to agents over WebMCP, MCP and HTTP. */
export const acidcat = (options: AcidCatOptions = {}): VaporpressPlugin => {
  let root = process.cwd();
  let content: SiteContent | undefined;
  let sitemap = false;
  let descriptions: Record<string, string> = {};
  const skills = options.skills ?? {};
  return definePlugin({
    name: "acidcat",
    enhance: source("enhance.ts"),
    routes: [{ path: "/*", module: source("worker.ts") }],
    llms: agentsSection(Object.keys(skills)),
    files: async ({ pages, site }) => {
      content = siteContent(pages);
      sitemap = site !== undefined;
      descriptions = await skillDescriptions(skills);
      return [{ path: contentPath, content: JSON.stringify(content) }, ...agentSkillFiles(skills, descriptions)];
    },
    vite: {
      name: "vaporpress:acidcat",
      configResolved(config) {
        root = config.root;
      },
      resolveId(id) {
        if (id === contentModule) return resolvedContentModule;
        if (id === mcpModule) return resolvedMcpModule;
        return id === capabilitiesModule ? resolvedCapabilitiesModule : undefined;
      },
      load(id) {
        if (id === resolvedContentModule) {
          if (content === undefined) throw new Error(`${contentModule} is available only to the worker routes, after the files of the plugins.`);
          return `export default ${JSON.stringify(content)};`;
        }
        if (id === resolvedMcpModule) {
          const version = options.version ?? packageVersion(join(root, "package.json")) ?? packageVersion(fileURLToPath(new URL("../package.json", import.meta.url)));
          const server = {
            name: options.name ?? null,
            version,
            serviceDocs: options.serviceDocs ?? {},
            sitemap,
            aiCatalog: options.aiCatalog ?? {},
            skillDescriptions: descriptions,
          };
          return `export default { ...${JSON.stringify(server)}, skills: ${skillsSource(skills)} };`;
        }
        if (id !== resolvedCapabilitiesModule) return undefined;
        if (options.capabilities === undefined) return "export default [];";
        const file = isAbsolute(options.capabilities) ? options.capabilities : resolve(root, options.capabilities);
        return [`import capabilities from ${JSON.stringify(file)};`, 'if (!Array.isArray(capabilities)) throw new Error("The capabilities module of the site has no array as its default export.");', "export default capabilities;"].join("\n");
      },
    },
  });
};
