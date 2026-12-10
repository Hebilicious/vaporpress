import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { vaporpress } from "@vaporpress/core/vite";

const root = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => ({
  cacheDir: `${root}node_modules/.vite`,
  define: { __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: true },
  build: { outDir: mode === "after-paint" ? "dist/after-paint" : "dist" },
  plugins: vaporpress({
    root,
    app: "src/app.ts",
    exclude: ["draft.md", "drafts/**"],
    extraPages: () => [{ path: "/more/outside", file: fileURLToPath(new URL("content/outside.md", import.meta.url)) }],
    search: true,
    preload: (page) => (page.frontmatter["toc"] === true ? ["src/Toc.vue"] : []),
    alwaysRenderSlots: ["Counter"],
    headHtml: '<meta name="theme-color" content="#000000">',
    ...(mode === "after-paint" ? { scripts: "after-paint" } : {}),
    markdown: { highlight: (code, language, meta) => `<pre class="highlighted" data-language="${language}" data-meta="${meta.replaceAll('"', "&quot;")}"><code>${code.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</code></pre>` },
  }),
}));
