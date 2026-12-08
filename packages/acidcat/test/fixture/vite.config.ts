import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, siteFiles } from "@vaporpress/core/vite";
import { acidcat, readSkills } from "@vaporpress/acidcat";

const vaporpress = createVaporpress([acidcat(), siteFiles()]);
const root = fileURLToPath(new URL(".", import.meta.url));

const builds = {
  production: { root, app: "src/app.ts" },
  capability: {
    root,
    app: "src/app.ts",
    site: "https://tea.example",
    pageMarkdownFiles: { "/": "home.md" },
    plugins: [
      acidcat({
        capabilities: "src/capabilities.ts",
        skills: await readSkills(new URL("./skills/", import.meta.url)),
        name: "tea-site",
        version: "2.0.0",
        serviceDocs: { site: "guide/", http: "/guide/", mcp: "https://docs.tea.example/mcp/" },
        aiCatalog: { host: "Tea", server: { displayName: "Tea site", representativeQueries: ["How do I brew tea?"] }, skills: { tea: { representativeQueries: ["Brew a cup of tea"] } } },
      }),
    ],
  },
  off: { root, app: "src/app.ts", disablePlugins: ["acidcat"] },
} as const;

export default defineConfig(({ mode }) => ({
  build: { outDir: `dist/${mode}` },
  plugins: vaporpress(mode === "capability" || mode === "off" ? builds[mode] : builds.production),
}));
