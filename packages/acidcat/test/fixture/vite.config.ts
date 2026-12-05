import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, siteFiles } from "@vaporpress/core/vite";
import { acidcat, readSkill } from "@vaporpress/acidcat";

const vaporpress = createVaporpress([acidcat(), siteFiles()]);
const root = fileURLToPath(new URL(".", import.meta.url));

const builds = {
  production: { root, app: "src/app.ts" },
  capability: {
    root,
    app: "src/app.ts",
    plugins: [acidcat({ capabilities: "src/capabilities.ts", skills: { tea: await readSkill(new URL("./skills/tea/", import.meta.url)) }, name: "tea-site", version: "2.0.0" })],
  },
  off: { root, app: "src/app.ts", disablePlugins: ["acidcat"] },
} as const;

export default defineConfig(({ mode }) => ({
  build: { outDir: `dist/${mode}` },
  plugins: vaporpress(mode === "capability" || mode === "off" ? builds[mode] : builds.production),
}));
