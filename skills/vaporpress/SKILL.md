---
name: vaporpress
license: MIT
description: |
  Build, check and deploy a documentation site with the published vaporpress packages (vaporpress, @vaporpress/core, @vaporpress/acidcat, @vaporpress/cloudflare): Markdown and Vue pages, the search, the pages for agents over WebMCP, MCP and HTTP, the sitemap, robots.txt, the head links and the social cards of the site option, font subsets, Lighthouse budgets in CI, a dark and a light theme, and a deploy on Cloudflare Workers with cf deploy --prebuilt. Use when a repository depends on vaporpress or @vaporpress/*, or when the user asks to create, change, check or deploy a docs site with vaporpress.
---

# vaporpress

This skill gives the order of the work to build a docs site with vaporpress, the decisions, the traps, the commands for a new site and the checks with their expected output. The README files of the packages give the features and the API. [The root README](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/README.md) tells what each package is for.

Each tarball has its README: `node_modules/vaporpress/README.md`, `node_modules/@vaporpress/core/README.md`, `node_modules/@vaporpress/acidcat/README.md` and `node_modules/@vaporpress/cloudflare/README.md`. Their links are relative to the repository, so they break under `node_modules`. Follow a link on GitHub, at the tag of the installed version: `https://github.com/Hebilicious/vaporpress/blob/vaporpress@<version>/packages/<package>/README.md`, where `<package>` is `vaporpress`, `core`, `acidcat` or `cloudflare`. This skill calls them "the README of `vaporpress`", and so on. The links below use the tag `vaporpress@0.1.0`.

## Rules

- **Read the README of `vaporpress` in full before the first change.** The steps below link to its sections and do not repeat them.
- **Do not hunt for a theme or a config file.** vaporpress has no theme and no command of its own. The site writes its own layout, and `vite.config.ts` is the only configuration.
- **Use pnpm or Bun 1.4+.** The site must patch Vue with `patchedDependencies` (see step 5 below).
- **Install one Vite and one Vue, in the site itself.** The framework gives Vite environments and module runners to the dev server of the site. A second copy of Vite makes each page fail with HTTP 500 in the dev server. Check `pnpm why vite` when the dev server fails.
- **Give `site` from the first build,** and give each page a title and a description. Turn on `siteFiles({ strict: true })` so that the build fails on a page with no title or no description, as [Site files](#6-site-files) tells.
- **Keep the acidcat plugin on.** It needs no configuration. Turn it off only when the user asks.
- **Do not create Cloudflare API tokens to deploy from a machine where `cf` is signed in.** A token is for an unattended system, such as CI.

## 1. Install

1. Read the version: `npm view vaporpress version`. The commands below use `0.1.0`.
2. Read [Install](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#install) in the README of `vaporpress` at that tag. When the version is not `0.1.0`, take the versions of Vue, Vite and Node.js and the names of the patches from it, and change them in the commands below.
3. Pin Node.js and pnpm the way that the repository pins its tools (`.prototools`, `.nvmrc`, `packageManager`, or `engines`).
4. Download the patches of Vue into `patches/` of the site, from the tag of the installed version:

   ```sh
   mkdir -p patches
   for file in @vue__runtime-vapor@3.6.0-rc.17.patch @vue__server-renderer@3.6.0-rc.17.patch; do
     curl -fsSo "patches/$file" "https://raw.githubusercontent.com/Hebilicious/vaporpress/vaporpress@0.1.0/patches/$file"
   done
   ```

5. Add the patches and the build scripts to `pnpm-workspace.yaml` of the workspace root before the first `pnpm add`. Without `allowBuilds`, `pnpm add` fails with `ERR_PNPM_IGNORED_BUILDS` for `esbuild` and `workerd`. A site that is not in a pnpm workspace gets its own `pnpm-workspace.yaml`, in its folder:

   ```yaml
   allowBuilds:
     esbuild: true
     workerd: true
   patchedDependencies:
     "@vue/runtime-vapor@3.6.0-rc.17": patches/@vue__runtime-vapor@3.6.0-rc.17.patch
     "@vue/server-renderer@3.6.0-rc.17": patches/@vue__server-renderer@3.6.0-rc.17.patch
   ```

   The paths are relative to the workspace root. pnpm may add a new release of a package to `minimumReleaseAgeExclude` by itself. Keep these entries.

   For Bun 1.4+, put `linker = "isolated"` under `[install]` in `bunfig.toml`, put the same `patchedDependencies` entries in `package.json`, and run `bun --bun vite` and `bun --bun vite build`.

6. Install the packages in the folder of the site:

   ```sh
   pnpm add vaporpress @vaporpress/cloudflare vue@3.6.0-rc.17 vite
   pnpm add -D typescript @types/node cf@$(npm view @vaporpress/cloudflare@0.1.0 dependencies.cf)
   ```

   - `vite.config.ts` imports `node:url`, so `tsc` needs the types of Node.js. Without `@types/node` in the site, `tsc` can fail with `TS2591: Cannot find name 'node:url'`, or pass only because another package brings a copy.
   - [Install](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/cloudflare/README.md#install) in the README of `cloudflare` tells why the site adds `cf` itself.
   - When the repository keeps its versions in a pnpm catalog, put the versions there and `catalog:` in `package.json`.

   `ls node_modules/.pnpm | grep patch_hash` shows the two patched packages.

7. Make the package of the site an ES module: `pnpm pkg set type=module`. Without `"type": "module"`, `vite build` fails with `ERR_MODULE_NOT_FOUND` for `node_modules/.vaporpress/server/server.js`.

## 2. The files of the site

Write `src/app.ts` and `src/Layout.vue` as [Use](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#use) in the README of `vaporpress` shows. Put `data-search` on the `<main>` of the layout (see [Search](#4-search)). Then write this configuration, which puts together the options of the steps below:

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import { cloudflare } from "@vaporpress/cloudflare";
import { defineConfig } from "vite";
import { siteFiles, vaporpress } from "vaporpress/vite";

export default defineConfig({
  plugins: vaporpress({
    root: fileURLToPath(new URL(".", import.meta.url)),
    app: "src/app.ts",
    site: "https://docs.example.com",
    search: true,
    plugins: [siteFiles({ strict: true }), cloudflare({ worker: { name: "my-docs", compatibilityDate: "2026-11-01" } })],
  }),
});
```

For a type check with `tsc`, declare the `.vue` modules and the image imports in `src/env.d.ts`:

```ts
/// <reference types="vite/client" />
/// <reference types="vaporpress/image" />
declare module "*.vue" {
  import type { VaporComponent } from "vue";
  const component: VaporComponent;
  export default component;
}
```

Then type-check with this `tsconfig.json`. Add the folders of other TypeScript files, such as `scripts`, to `include`:

```json
{
  "compilerOptions": { "target": "esnext", "module": "esnext", "moduleResolution": "bundler", "strict": true, "noEmit": true, "allowImportingTsExtensions": true, "skipLibCheck": true },
  "include": ["src", "vite.config.ts"]
}
```

Add `dist/` and `.cloudflare/` to `.gitignore`. When the repository runs its operations with a task runner, such as Moon or package scripts, add the `dev`, `build` and `typecheck` tasks there.

## 3. Pages

[Conventions](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#conventions) and [Markdown pages](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#markdown-pages) give the rules of the pages. Write at least `pages/index.md` (or `index.vue`) and `pages/404.md`, each with a title and a description. These traps of `0.1.0` are not in the README files:

- A `.vue` page, such as the homepage, must give the four fields: `defineOptions({ __page: { title, description, frontmatter: {}, headings: [] } })`. A `__page` with no `frontmatter` or no `headings` gives no data at all: the page has no title and no description, and `siteFiles({ strict: true })` fails.
- A `<script>` or `<script setup>` tag inside a fenced code block, such as an example of a Vue component, becomes a script block of the page: the code block loses it, and two such tags fail the build with "has more than one `<script>` or `<script setup>` block". In `transformSource`, write each fenced block that holds `<script` as HTML: `<pre v-pre><code class="language-vue">` with the code escaped (`&`, `<`, `>`), then `</code></pre>`.
- Content that comes from other files, such as the README files of a repository, comes in through `extraPages` and `markdown.transformSource`. Do not copy it into `pages/`:
  - `extraPages: () => [{ path: "/guide", file: "/abs/repo/README.md" }]`. Write `path` with no slash at the end: `/guide/` gives the route `/guide//`. `file` is an absolute path.
  - Such a file has no frontmatter, so its page has no description, and `siteFiles({ strict: true })` fails. `transformSource(source, file)` gets the absolute path of the file. For each of these files, put frontmatter with `title` and `description` before the source, for example a description from the first paragraph.
  - A relative link between these files, such as `[Install](packages/tool/README.md#install)`, leads to a file that the site does not serve. Rewrite it in `transformSource` to the path of its page, and a link to another file of the repository, such as `LICENSE`, to its URL on the Git host. Leave the code blocks and the inline code as they are.

## 4. Search

[Search](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#search) in the README of `vaporpress` gives the index and the API.

1. Keep `search: true` in `vite.config.ts`, and `data-search` on the `<main>` of the layout. With no `data-search`, the index is empty.
2. Write the search dialog of the site with `vaporpress/search`, and open it with `isSearchShortcut` of `vaporpress/behaviors`.
3. For a search button that answers before hydration, follow [A control that answers before hydration](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#a-control-that-answers-before-hydration).

Check: `ls dist/assets/search.*.json` shows one file, and the dev server answers `/@vaporpress/search.json`.

## 5. Agents

[Agents](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#agents) in the README of `vaporpress` tells what the default plugin `acidcat` gives. Its routes need the adapter of step 2. Check them in the dev server before the deploy:

```sh
curl -s -X POST http://localhost:5173/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
curl -s -H 'accept: text/markdown' http://localhost:5173/guide/
```

The first command lists the tools `site.pages.list`, `site.pages.read` and `site.pages.search`. The second gives the Markdown of the page. To add a capability of the site, follow [A capability of the site](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/acidcat/README.md#a-capability-of-the-site).

## 6. Site files

[Site files](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#site-files) in the README of `vaporpress` gives each file, each tag and each option.

- `site` is the public URL of the deployed site, with no path. When the URL is not known before the first deploy, as for a new `workers.dev` URL, give a placeholder, such as `https://my-docs.example.workers.dev`, so the first build passes the check of the head. Deploy once, read the URL that `cf` prints, such as `https://my-docs.<subdomain>.workers.dev`, set `site` to it, then build and deploy again.
- `siteFiles({ strict: true })` in `plugins` replaces the default plugin `site-files`, as the configuration of step 2 does.
- `llms.txt` takes its summary from the homepage, up to its first heading after the title: write the introduction of the site there. It lists the pages by section, under the title of the index page of each section. To add a section of your own, give `definePlugin({ name: "llms-links", llms: "## Links\n\n- …" })` to `plugins`. [`llms.txt`](https://github.com/Hebilicious/vaporpress/blob/main/packages/vaporpress/README.md#llmstxt) gives the rules.
- To render social cards with the fonts of the site in CI and Cloudflare Workers Builds without OS-installed fonts, pass `.ttf`, `.otf` or `.woff2` files or buffers to `siteFiles({ fonts: [...] })`.
- To use images of your own for the social cards, such as one image for each section, give `image`, a module that returns `{ src, alt }` for a page, and `cards: false` so that the build renders no PNG card. [Social cards](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#social-cards) shows the module.

Check after `vite build`: `dist/sitemap-index.xml`, `dist/robots.txt` with a `Sitemap:` line, `dist/og/index.png`, `dist/llms.txt`, and `<link rel="canonical"` and `og:image` in `dist/index.html`.

## 7. Fonts

vaporpress does not subset fonts. [references/fonts.md](references/fonts.md) gives a recipe: a small core file of each face, with the characters of the first view, a rest file for the other characters, and a preload link for each core face in each page.

## 8. Lighthouse

[references/lighthouse.md](references/lighthouse.md) gives a script that serves `dist/` as the host does, runs Lighthouse on mobile several times on each page, and fails when a median score or a pass-or-fail audit misses its budget, and a GitHub workflow that runs it on each pull request.

## 9. Dark and light themes

[references/theme.md](references/theme.md) gives a recipe for a dark and a light theme: the colors as `light-dark()` tokens from cssforge, one inline script in `headHtml` that sets the choice of the reader on `<html>` before the first paint, a toggle button with no Vue state, and the checks in Playwright and Lighthouse for both themes.

## 10. Deploy on Cloudflare Workers

[The README of `cloudflare`](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/cloudflare/README.md) gives the options of the Worker, the output, the deploy and the Worker Preview. Run its commands with `pnpm exec`, so that the `cf` of the site runs.

1. Build and check, in the folder of the site:

   ```sh
   pnpm exec vite build
   pnpm exec cf deploy --prebuilt --dry-run
   ```

   The dry run needs no login. It lists the assets and the binding `env.ASSETS`.
2. Check the login with `pnpm exec cf auth whoami`, then deploy with `pnpm exec cf deploy --prebuilt`.
3. For a Worker Preview, follow [Deploy](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/cloudflare/README.md#deploy) in the README of `cloudflare`. `cf deploy --prebuilt` refuses a Preview build, so build again before a production deploy.

## 11. Verify

Run each check, and compare the output:

| Check | Expected output |
| --- | --- |
| `pnpm exec tsc -p .` | No error |
| `pnpm exec vite build` | No warning from `site-files`, and `dist/<path>/index.html` for each page |
| The checks of [Search](#4-search) and [Site files](#6-site-files) | Each file exists |
| `pnpm exec cf deploy --prebuilt --dry-run` | Exit 0 |
| `curl -sI <url>/`, `<url>/sitemap-index.xml`, `<url>/robots.txt`, `<url>/llms.txt`, `<url>/og/index.png`, `<url>/no-such-page/` | 200 for each file, 404 for the unknown path |
| The two `curl` commands of [Agents](#5-agents), on the deployed URL | The three tools, and the Markdown of the page with `Content-Type: text/markdown` |
