import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import { cloudflare } from "@vaporpress/cloudflare";
import { defineConfig } from "vite";
import { siteFiles, vaporpress } from "vaporpress/vite";
import { readmes, transformReadme } from "./readmes.ts";

const preloadedFonts = ["inter-400-core", "inter-700-core"];

const fontPreloads = (files: readonly string[]) =>
  preloadedFonts
    .map((stem) => {
      const href = files.find((file) => file.endsWith(".woff2") && basename(file).startsWith(`${stem}-`));
      if (href === undefined) throw new Error(`The build has no file for ${stem}.woff2.`);
      return `<link rel="preload" as="font" type="font/woff2" href="${href}" crossorigin>`;
    })
    .join("");

export default defineConfig({
  build: { assetsInlineLimit: 0 },
  plugins: vaporpress({
    root: fileURLToPath(new URL(".", import.meta.url)),
    app: "src/app.ts",
    site: "https://vaporpress-docs.hebilicious.workers.dev",
    search: true,
    extraPages: () => readmes.map(({ path, file }) => ({ path: path.replace(/\/$/, ""), file })),
    markdown: { transformSource: transformReadme },
    headHtml: '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    transformHtml: (html, _page, { files }) => html.replace("</head>", `${fontPreloads(files)}</head>`),
    plugins: [siteFiles({ strict: true }), cloudflare({ worker: { name: "vaporpress-docs", compatibilityDate: "2026-11-01" } })],
  }),
});
