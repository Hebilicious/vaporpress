import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, definePlugin } from "@vaporpress/core/vite";

const textsModule = "virtual:fixture/texts";
let texts: Record<string, string> = {};

const fixturePlugin = definePlugin({
  name: "fixture",
  enhance: fileURLToPath(new URL("src/enhance.ts", import.meta.url)),
  routes: [
    { path: "/api/hello/:name", module: fileURLToPath(new URL("src/hello.ts", import.meta.url)) },
    { path: "/api/text/:page", module: fileURLToPath(new URL("src/text.ts", import.meta.url)) },
  ],
  files: ({ pages }) => {
    texts = Object.fromEntries(pages.map((page) => [page.url, page.text]));
    return [{ path: "/pages.txt", content: pages.map((page) => `${page.url} ${page.page.title}`).join("\n") }];
  },
  vite: {
    name: "fixture-texts",
    resolveId: (id) => (id === textsModule ? `\0${textsModule}` : undefined),
    load: (id) => (id === `\0${textsModule}` ? `export const texts = ${JSON.stringify(texts)};` : undefined),
  },
});

const offPlugin = definePlugin({
  name: "fixture-off",
  files: () => [{ path: "/off.txt", content: "on" }],
});

const vaporpress = createVaporpress([fixturePlugin, offPlugin]);
const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  cacheDir: `${root}node_modules/.vite`,
  plugins: vaporpress({ root, app: "src/app.ts", disablePlugins: ["fixture-off"] }),
});
