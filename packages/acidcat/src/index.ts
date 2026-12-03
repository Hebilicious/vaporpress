import { isAbsolute, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { definePlugin } from "@vaporpress/core/vite";
import type { VaporpressPlugin } from "@vaporpress/core/vite";
import { contentPath } from "./app.ts";
import type { SiteContent } from "./app.ts";
import { siteContent } from "./files.ts";

export interface AcidCatOptions {
  /** A module whose default export is the list of the capabilities of the site, from `defineCapabilities`. The path is relative to the root of the site. */
  readonly capabilities?: string;
}

const capabilitiesModule = "virtual:vaporpress-acidcat/capabilities";
const resolvedCapabilitiesModule = `\0${capabilitiesModule}`;
const contentModule = "virtual:vaporpress-acidcat/content";
const resolvedContentModule = `\0${contentModule}`;
// The npm package runs this module from dist/, and Vite compiles the modules from the sources in src/.
const source = (file: string): string => fileURLToPath(new URL(`../src/${file}`, import.meta.url));

/** Serves the pages of the site to agents over WebMCP, MCP and HTTP. */
export const acidcat = (options: AcidCatOptions = {}): VaporpressPlugin => {
  let root = process.cwd();
  let content: SiteContent | undefined;
  return definePlugin({
    name: "acidcat",
    enhance: source("enhance.ts"),
    routes: [{ path: "/*", module: source("worker.ts") }],
    llms: "## For agents\n\n- [MCP server](/mcp): the pages of this site as MCP tools.\n- [HTTP API](/api/capabilities): the same capabilities over HTTP. The catalog is at /api/catalog.",
    files: ({ pages }) => {
      content = siteContent(pages);
      return [{ path: contentPath, content: JSON.stringify(content) }];
    },
    vite: {
      name: "vaporpress:acidcat",
      configResolved(config) {
        root = config.root;
      },
      resolveId(id) {
        if (id === contentModule) return resolvedContentModule;
        return id === capabilitiesModule ? resolvedCapabilitiesModule : undefined;
      },
      load(id) {
        if (id === resolvedContentModule) {
          if (content === undefined) throw new Error(`${contentModule} is available only to the worker routes, after the files of the plugins.`);
          return `export default ${JSON.stringify(content)};`;
        }
        if (id !== resolvedCapabilitiesModule) return undefined;
        if (options.capabilities === undefined) return "export default [];";
        const file = isAbsolute(options.capabilities) ? options.capabilities : resolve(root, options.capabilities);
        return [`import capabilities from ${JSON.stringify(file)};`, 'if (!Array.isArray(capabilities)) throw new Error("The capabilities module of the site has no array as its default export.");', "export default capabilities;"].join("\n");
      },
    },
  });
};
