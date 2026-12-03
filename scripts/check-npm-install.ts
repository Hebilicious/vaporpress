import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

const lockedVersions = Object.fromEntries(
  packages.flatMap(({ directory, file, manifest }) =>
    Object.keys(stringRecord(manifest, "dependencies", file))
      .filter((name) => !(name in tarballs))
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
    type: "module",
    dependencies: {
      vaporpress: tarballs["vaporpress"],
      "@vaporpress/cloudflare": tarballs["@vaporpress/cloudflare"],
      vite: lockedVersions["vite"],
      vue: lockedVersions["vue"],
      typescript: installedVersion(".", "typescript"),
    },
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
    plugins: [cloudflare({ worker: { name: "npm-install", compatibilityDate: "2026-11-01" } })],
  }),
});
`,
  "src/env.d.ts": `/// <reference types="vite/client" />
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
  "src/Layout.vue": `<script setup lang="ts">
import { RouterView } from "vaporpress/client";
</script>

<template>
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
};
for (const [name, content] of Object.entries(files)) {
  mkdirSync(path.dirname(path.join(site, name)), { recursive: true });
  writeFileSync(path.join(site, name), content);
}

const run = (command: string, args: readonly string[]) => execFileSync(command, args, { cwd: site, stdio: "inherit" });

run("pnpm", ["install", "--prefer-offline"]);
run(path.join(site, "node_modules", ".bin", "tsc"), ["-p", "."]);
run(path.join(site, "node_modules", ".bin", "vite"), ["build"]);

const expected: Record<string, string> = {
  "dist/index.html": "Count: 3",
  "dist/llms.txt": "Installed",
  ".cloudflare/output/v1/workers/default/bundle/worker.js": "",
  ".cloudflare/output/v1/workers/default/assets/index.html": "Installed from the tarballs",
};
const failures = Object.entries(expected).flatMap(([name, text]) => {
  const file = path.join(site, name);
  if (!existsSync(file)) return [`${name} does not exist.`];
  return readFileSync(file, "utf8").includes(text) ? [] : [`${name} does not contain "${text}".`];
});
if (failures.length > 0) throw new Error(`The site that installs the tarballs did not build as expected:\n${failures.join("\n")}`);
console.log(`The tarballs install, type-check and build a site in ${path.relative(root, site)}.`);
