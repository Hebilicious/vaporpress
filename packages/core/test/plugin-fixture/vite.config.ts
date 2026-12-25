import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, definePlugin, siteFiles } from "@vaporpress/core/vite";

const textsModule = "virtual:fixture/texts";
let texts: Record<string, string> = {};

const fixturePlugin = definePlugin({
  name: "fixture",
  enhance: fileURLToPath(new URL("src/enhance.ts", import.meta.url)),
  routes: [
    { path: "/api/hello/:name", module: fileURLToPath(new URL("src/hello.ts", import.meta.url)) },
    { path: "/api/text/:page", module: fileURLToPath(new URL("src/text.ts", import.meta.url)) },
  ],
  llms: "## Fixture\n\n- [Hello](/api/hello/ada): a route of the fixture.\n- [Robots](./robots.txt): a link relative to llms.txt.",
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

const vaporpress = createVaporpress([fixturePlugin, offPlugin, siteFiles()]);
const root = fileURLToPath(new URL(".", import.meta.url));
const site = "https://plugins.test";
const redCard = () => '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="315"><rect width="600" height="315" fill="#ff0000"/></svg>';

const notAFunction = fileURLToPath(new URL("src/not-a-function.ts", import.meta.url));
const inter400 = fileURLToPath(import.meta.resolve("@fontsource/inter/files/inter-latin-400-normal.woff2"));
const inter700 = fileURLToPath(import.meta.resolve("@fontsource/inter/files/inter-latin-700-normal.woff2"));

const sitePlugins = {
  custom: [siteFiles({ card: redCard, image: "src/card-image.ts" })],
  fonts: [siteFiles({ fonts: [inter400, inter700] })],
  "no-enhance-function": [definePlugin({ name: "no-enhance-function", enhance: notAFunction })],
  "no-head-function": [definePlugin({ name: "no-head-function", head: notAFunction })],
  strict: [siteFiles({ strict: true })],
  images: [siteFiles({ cards: false, image: "src/card-image.ts" })],
  off: [],
} as const;

const isSitePluginsMode = (mode: string): mode is keyof typeof sitePlugins => Object.hasOwn(sitePlugins, mode);

const extraPage = (path: string, file = "extra/same-card.md") => ({ path, file: fileURLToPath(new URL(file, import.meta.url)) });
const extraPages: Partial<Record<string, ReturnType<typeof extraPage>[]>> = {
  production: [extraPage("/guide", "extra/guide.md"), extraPage("/guide/callout", "extra/callout.md"), extraPage("/404", "extra/not-found.md")],
  custom: [...Array.from({ length: 8 }, (_, index) => extraPage(`/same-card-${index}`)), extraPage("/section-old-card", "extra/old-card.md")],
  images: [extraPage("/section-page"), extraPage("/old-card", "extra/old-card.md")],
};

export default defineConfig(({ mode }) => ({
  cacheDir: `${root}node_modules/.vite`,
  publicDir: mode === "custom" ? "public-custom" : "public",
  build: { outDir: `dist/${mode}` },
  plugins: vaporpress({
    root,
    app: "src/app.ts",
    ...(mode === "strict" ? {} : { site }),
    extraPages: () => extraPages[mode] ?? [],
    transformHtml: (html, page) => (page.path.startsWith("/guide/callout") ? html.replace("</main>", "<p>Written by transformHtml.</p></main>") : html),
    plugins: isSitePluginsMode(mode) ? sitePlugins[mode] : [siteFiles({ contentSignal: { search: true, "ai-train": false }, llmsSections: { "/guide/": "Guides" } })],
    disablePlugins: mode === "off" ? ["fixture-off", "site-files"] : ["fixture-off"],
  }),
}));
