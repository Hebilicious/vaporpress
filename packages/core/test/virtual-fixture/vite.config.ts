import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, definePlugin, siteFiles } from "@vaporpress/core/vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const sourceFile = fileURLToPath(new URL("data/source.txt", import.meta.url));

const virtualPlugin = definePlugin({
  name: "virtual-fixture",
  pages: () => {
    const note = readFileSync(sourceFile, "utf8").trim();
    return [
      {
        path: "/virtual/md",
        markdown: `---\ntitle: Virtual Markdown\ndescription: A virtual Markdown page.\n---\n\n# Virtual Markdown\n\n## Details\n\nSource: ${note}\n`,
        watch: [sourceFile],
      },
      {
        path: "/virtual/component",
        component: "src/OperationPage.vue",
        props: { name: "MountService", count: 3 },
        page: {
          title: "MountService",
          description: "Mount RPC operations.",
          headings: [{ level: 2, slug: "slew", title: "Slew" }],
        },
        markdown: "# MountService\n\nCustom Markdown for MountService.\n",
        watch: [sourceFile],
      },
    ];
  },
});

const vaporpress = createVaporpress([virtualPlugin, siteFiles({ strict: true })]);

export default defineConfig({
  cacheDir: `${root}node_modules/.vite`,
  build: { outDir: "dist" },
  plugins: vaporpress({
    root,
    app: "src/app.ts",
    site: "https://virtual.test",
    search: true,
    extraPages: () => [
      {
        path: "/extra/note/",
        markdown: "---\ntitle: Extra Virtual\ndescription: Contributed through extraPages.\n---\n\n# Extra Virtual\n\nHello from extraPages.\n",
      },
    ],
  }),
});
