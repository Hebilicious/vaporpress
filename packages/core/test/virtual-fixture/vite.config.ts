import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { createVaporpress, definePlugin, siteFiles } from "@vaporpress/core/vite";

const root = fileURLToPath(new URL(".", import.meta.url));
const sourceFile = fileURLToPath(new URL("data/source.txt", import.meta.url));

const routeFile = fileURLToPath(new URL("data/route.txt", import.meta.url));

const virtualPlugin = (dev: boolean) => definePlugin({
  name: "virtual-fixture",
  pages: () => {
    const note = dev ? readFileSync(sourceFile, "utf8").trim() : "initial-value";
    const route = dev ? readFileSync(routeFile, "utf8").trim() : "first";
    return [
      {
        path: `/notes/${route}`,
        markdown: `---\ndescription: Active note.\n---\n\n# ${note}\n`,
        watch: [routeFile, sourceFile],
      },
      {
        path: "/virtual/md",
        markdown: `---\ntitle: Virtual Markdown\ndescription: A virtual Markdown page.\n---\n\n# Virtual Markdown\n\n## Details\n\nSource: ${note}\n`,
        watch: [sourceFile],
      },
      {
        path: "/virtual/component",
        component: "src/OperationPage.vue",
        props: { name: "MountService </script>", count: 3 },
        page: {
          title: "MountService",
          frontmatter: { sample: "</script>" },
          description: "Mount RPC operations.",
          headings: [{ level: 2, slug: "slew", title: "Slew" }],
        },
        markdown: "# MountService\n\nCustom Markdown for MountService.\n",
        watch: [sourceFile],
      },
    ];
  },
});

export default defineConfig(({ command }) => ({
  cacheDir: `${root}node_modules/.vite`,
  build: { outDir: "dist" },
  plugins: createVaporpress([virtualPlugin(command === "serve"), siteFiles({ strict: true })])({
    root,
    app: "src/app.ts",
    site: "https://virtual.test",
    search: true,
    extraPages: () => [
      { path: "/", markdown: "---\ndescription: Virtual home.\n---\n\n# Home\n" },
      { path: "/index", markdown: "---\ndescription: Virtual index.\n---\n\n# Directory\n" },
      {
        path: "/extra/note/",
        markdown: "---\ntitle: Extra Virtual\ndescription: Contributed through extraPages.\n---\n\n# Extra Virtual\n\nHello from extraPages.\n",
      },
    ],
  }),
}));
