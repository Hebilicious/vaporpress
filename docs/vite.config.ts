import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import cssforge from "@hebilicious/cssforge-unplugin/vite";
import { cloudflare } from "@vaporpress/cloudflare";
import { defineConfig } from "vite";
import { inlineScript, siteFiles, vaporpress } from "vaporpress/vite";
import { readmes, transformReadme } from "./readmes.ts";

const themeScript = await inlineScript(fileURLToPath(new URL("src/theme.ts", import.meta.url)));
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
  plugins: [
    cssforge({ config: fileURLToPath(new URL("cssforge.config.ts", import.meta.url)) }),
    vaporpress({
      root: fileURLToPath(new URL(".", import.meta.url)),
      app: "src/app.ts",
      site: "https://vaporpress-docs.hebilicious.workers.dev",
      search: true,
      scripts: "after-paint",
      extraPages: () => readmes.map(({ path, file }) => ({ path: path.replace(/\/$/, ""), file })),
      markdown: { transformSource: transformReadme },
      headHtml: `<meta name="color-scheme" content="light dark"><link rel="icon" href="/favicon.svg" type="image/svg+xml">${themeScript}`,
      transformHtml: (html, _page, { files }) => html.replace("</head>", `${fontPreloads(files)}</head>`),
      plugins: [siteFiles({ strict: true }), cloudflare({ worker: { name: "vaporpress-docs", compatibilityDate: "2026-11-01" } })],
    }),
  ],
});
