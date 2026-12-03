import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, definePlugin } from "@vaporpress/core/vite";

const fixturePlugin = definePlugin({
  name: "fixture",
  enhance: fileURLToPath(new URL("src/enhance.ts", import.meta.url)),
  routes: [{ path: "/api/hello/:name", module: fileURLToPath(new URL("src/hello.ts", import.meta.url)) }],
  files: ({ pages }) => [{ path: "/pages.txt", content: pages.map((page) => `${page.url} ${page.page.title}`).join("\n") }],
});

const offPlugin = definePlugin({
  name: "fixture-off",
  files: () => [{ path: "/off.txt", content: "on" }],
});

const vaporpress = createVaporpress([fixturePlugin, offPlugin]);

export default defineConfig({
  plugins: vaporpress({ root: fileURLToPath(new URL(".", import.meta.url)), app: "src/app.ts", disablePlugins: ["fixture-off"] }),
});
