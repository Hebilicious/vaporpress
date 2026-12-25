import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { npmPackages, pack, parseObject, root, stringMember, stringRecord } from "./npm-packages.ts";

const site = path.join(root, ".out", "npm-install");
rmSync(site, { recursive: true, force: true });
mkdirSync(site, { recursive: true });

const readManifest = (file: string) => parseObject(readFileSync(file, "utf8"), file);

const installedVersion = (directory: string, name: string) => {
  const file = path.join(root, directory, "node_modules", name, "package.json");
  return stringMember(readManifest(file), "version", file);
};

const packages = npmPackages.map((npmPackage) => {
  const file = path.join(root, npmPackage.directory, "package.json");
  return { ...npmPackage, file, manifest: readManifest(file), tarball: `file:${pack(npmPackage, site).tarball}` };
});

const tarballs = Object.fromEntries(packages.map(({ name, tarball }) => [name, tarball]));

const catalogVite = installedVersion("packages/core", "vite");

const siteDependencies = {
  vaporpress: tarballs["vaporpress"],
  "@vaporpress/cloudflare": tarballs["@vaporpress/cloudflare"],
  vite: `^${catalogVite} >${catalogVite}`,
  vue: installedVersion("packages/core", "vue"),
  typescript: installedVersion(".", "typescript"),
};

const lockedVersions = Object.fromEntries(
  packages.flatMap(({ directory, file, manifest }) =>
    Object.keys(stringRecord(manifest, "dependencies", file))
      .filter((name) => !(name in tarballs) && !(name in siteDependencies))
      .map((name) => [name, installedVersion(directory, name)]),
  ),
);

// pnpm writes to pnpm-workspace.yaml, and it cannot edit a flow collection, such as JSON, in place.
const blockYaml = (sections: Record<string, Record<string, string | boolean>>) =>
  Object.entries(sections)
    .map(([section, entries]) => [`${section}:`, ...Object.entries(entries).map(([key, value]) => `  ${JSON.stringify(key)}: ${JSON.stringify(value)}`)].join("\n"))
    .join("\n");

const files: Record<string, string> = {
  "package.json": JSON.stringify({
    private: true,
    dependencies: siteDependencies,
  }),
  "pnpm-workspace.yaml": blockYaml({ overrides: { ...tarballs, ...lockedVersions }, allowBuilds: { esbuild: true, workerd: true } }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: { target: "esnext", module: "esnext", moduleResolution: "bundler", strict: true, noEmit: true, allowImportingTsExtensions: true, skipLibCheck: true },
    include: ["src", "vite.config.ts"],
  }),
  "vite.config.ts": `import { fileURLToPath } from "node:url";
import { cloudflare } from "@vaporpress/cloudflare";
import { defineConfig } from "vite";
import { vaporpress } from "vaporpress/vite";

export default defineConfig({
  plugins: vaporpress({
    root: fileURLToPath(new URL(".", import.meta.url)),
    app: "src/app.ts",
    site: "https://npm-install.test",
    plugins: [cloudflare({ worker: { name: "npm-install", compatibilityDate: "2026-11-01" } })],
  }),
});
`,
  "src/env.d.ts": `/// <reference types="vite/client" />
/// <reference types="vaporpress/image" />
declare module "*.vue" {
  import type { VaporComponent } from "vue";
  const component: VaporComponent;
  export default component;
}
`,
  "src/app.ts": `import { defineSite } from "vaporpress/client";
import Layout from "./Layout.vue";

export default defineSite({ layout: Layout, title: (page) => page.title });
`,
  "src/hero.ts": `import hero from "./hero.png?image";

export const heroImage: { readonly src: string; readonly width: number } = hero;
`,
  "src/Layout.vue": `<script setup lang="ts">
import { RouterView } from "vaporpress/client";
import { heroImage } from "./hero.ts";
</script>

<template>
  <img v-bind="heroImage" alt="" />
  <main data-search><RouterView /></main>
</template>
`,
  "src/count.data.ts": `import { defineLoader } from "vaporpress/data";

export default defineLoader({ load: () => ({ count: 3 }) });
`,
  "pages/index.md": `---
title: Installed
---

<script setup>
import { data } from "../src/count.data.ts";
</script>

# Installed from the tarballs

Count: {{ data.count }}
`,
  "pages/404.md": "# Not found\n",
  "serve.mjs": `import { createServer } from "vite";

const server = await createServer({ logLevel: "warn", server: { port: 0 } });
await server.listen();
const page = await fetch(server.resolvedUrls.local[0], { headers: { accept: "text/html" } });
const llms = await fetch(new URL("llms.txt", server.resolvedUrls.local[0]));
console.log(JSON.stringify({ page: page.status, llms: llms.status, body: await llms.text() }));
await server.close();
`,
};
for (const [name, content] of Object.entries(files)) {
  mkdirSync(path.dirname(path.join(site, name)), { recursive: true });
  writeFileSync(path.join(site, name), content);
}
copyFileSync(path.join(root, "packages/core/test/fixture/pages/guide/diagram.png"), path.join(site, "src/hero.png"));

const run = (command: string, args: readonly string[]) => execFileSync(command, args, { cwd: site, stdio: "inherit" });

run("pnpm", ["install", "--prefer-offline"]);
run(path.join(site, "node_modules", ".bin", "tsc"), ["-p", "."]);
run(path.join(site, "node_modules", ".bin", "vite"), ["build"]);

const siteVite = installedVersion(path.relative(root, site), "vite");
if (siteVite === catalogVite) throw new Error(`The site installed Vite ${siteVite}, the version of the catalog. It must install a later version.`);
const served = parseObject(execFileSync("node", ["serve.mjs"], { cwd: site, encoding: "utf8" }), "The output of serve.mjs");
if (served["page"] !== 200 || served["llms"] !== 200 || !stringMember(served, "body", "The output of serve.mjs").includes("Installed")) {
  throw new Error(`The dev server of Vite ${siteVite} did not serve the site: HTTP ${String(served["page"])} for /, HTTP ${String(served["llms"])} for /llms.txt.\n${String(served["body"])}`);
}

const expected: readonly (readonly [string, string])[] = [
  ["dist/index.html", "Count: 3"],
  ["dist/index.html", '<meta property="og:image" content="https://npm-install.test/og/index.png" data-page-head>'],
  ["dist/index.html", '<meta property="og:image:width" content="1200" data-page-head>'],
  ["dist/index.html", '<meta property="og:image:height" content="630" data-page-head>'],
  ["dist/index.html", '<meta property="og:image:alt" content="Installed" data-page-head>'],
  ["dist/index.html", '<meta name="twitter:image:alt" content="Installed" data-page-head>'],
  ["dist/llms.txt", "Installed"],
  ["dist/sitemap-0.xml", "<loc>https://npm-install.test/</loc>"],
  ["dist/og/index.png", "PNG"],
  [".cloudflare/output/v1/workers/default/bundle/worker.js", ""],
  [".cloudflare/output/v1/workers/default/assets/index.html", "Installed from the tarballs"],
];
const failures = expected.flatMap(([name, text]) => {
  const file = path.join(site, name);
  if (!existsSync(file)) return [`${name} does not exist.`];
  return readFileSync(file, "utf8").includes(text) ? [] : [`${name} does not contain "${text}".`];
});
if (failures.length > 0) throw new Error(`The site that installs the tarballs did not build as expected:\n${failures.join("\n")}`);
console.log(`The tarballs install, type-check, serve and build a site with Vite ${siteVite} in ${path.relative(root, site)}.`);
