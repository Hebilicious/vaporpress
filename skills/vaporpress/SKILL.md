---
name: vaporpress
license: MIT
description: |
  Build, check and deploy a documentation site with the published vaporpress packages (vaporpress, @vaporpress/core, @vaporpress/acidcat, @vaporpress/cloudflare): Markdown and Vue pages, the search, the pages for agents over WebMCP, MCP and HTTP, the sitemap, robots.txt, the head links and the social cards of the site option, font subsets, Lighthouse budgets in CI, and a deploy on Cloudflare Workers with cf deploy --prebuilt. Use when a repository depends on vaporpress or @vaporpress/*, or when the user asks to create, change, check or deploy a docs site with vaporpress.
---

# vaporpress

vaporpress is a framework for documentation sites. It is a set of Vite plugins. A site owns its layout, its homepage, its components and its styles, and imports the parts of the framework that it needs. `vite build` writes one static HTML file for each page, and the page hydrates in the browser with Vue 3.6 in Vapor mode.

| Package | Use |
| --- | --- |
| `vaporpress` | The package that a site installs: `@vaporpress/core` with the default plugins `acidcat` and `site-files` turned on |
| `@vaporpress/core` | The framework with no default plugin, and the API of a plugin and of an adapter |
| `@vaporpress/acidcat` | The default plugin that gives the pages to agents. `vaporpress` installs it |
| `@vaporpress/cloudflare` | The adapter that packages the site for Cloudflare Workers |

This skill gives the order of the work, the decisions and the traps. The README of each package gives the API. Each tarball has its README: `node_modules/vaporpress/README.md`, `node_modules/@vaporpress/core/README.md`, `node_modules/@vaporpress/acidcat/README.md` and `node_modules/@vaporpress/cloudflare/README.md`. The links in these files are relative to the repository, so they break under `node_modules`. Follow a link on GitHub, at the tag of the installed version: `https://github.com/Hebilicious/vaporpress/blob/vaporpress@<version>/packages/<package>/README.md`, where `<package>` is `vaporpress`, `core`, `acidcat` or `cloudflare`. This skill calls them "the README of `vaporpress`", and so on.

## Rules

- **Read the README of `vaporpress` in full before the first change.** It has the conventions of the pages, the options of `vaporpress()` and the API of each import.
- **Do not hunt for a theme or a config file.** vaporpress has no theme and no command of its own. The site writes its own layout, and `vite.config.ts` is the only configuration.
- **Use pnpm.** The site must patch Vue with `patchedDependencies`, and that is a setting of pnpm.
- **Install one Vite and one Vue.** `vite` and `vue` are peer dependencies. The framework gives Vite environments and module runners to the dev server of the site. A second copy of Vite makes each page fail with HTTP 500 in the dev server. Add `vite` and `vue` to the site itself, and check `pnpm why vite` when the dev server fails.
- **Give `site` from the first build.** Without the option `site`, the build writes no sitemap, no head links and no social cards, and prints a warning.
- **Give each page a title and a description.** The build checks the head of each page, except the 404 page, and prints a warning for each page with no title or no `meta name="description"`. Make the build fail on these warnings with `siteFiles({ strict: true })`, as [Site files](#6-site-files) tells.
- **Keep the acidcat plugin on.** It is on by default and needs no configuration. Its routes need an adapter. Turn it off only when the user asks.
- **Do not create Cloudflare API tokens to deploy from a machine where `cf` is signed in.** A token is for an unattended system, such as CI.

## 1. Install

1. Read the version: `npm view vaporpress version`. The examples below use `0.1.0`.
2. Read [Install](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#install) in the README of `vaporpress` at that tag. It names the exact version of Vue, the range of Vite, the version of Node.js and the patches of Vue. For `0.1.0`: Vue `3.6.0-rc.17`, Vite 8.3.8 or a later Vite 8, Node.js 26 or later, and two patches.
3. Use Node.js 26 or later, and pnpm. Pin them the way that the repository pins its tools (`.prototools`, `.nvmrc`, `packageManager`, or `engines`).
4. Copy the patches of Vue into `patches/` of the site, from the tag of the installed version:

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

6. Install the packages in the folder of the site:

   ```sh
   pnpm add vaporpress @vaporpress/cloudflare vue@3.6.0-rc.17 vite
   pnpm add -D typescript @types/node cf@$(npm view @vaporpress/cloudflare@0.1.0 dependencies.cf)
   ```

   - `vite.config.ts` imports `node:url`, so `tsc` needs the types of Node.js. Without `@types/node` in the site, `tsc` can fail with `TS2591: Cannot find name 'node:url'`, or pass only because another package brings a copy.
   - `pnpm add vue` with no version installs Vue 3.5, which has no Vapor mode.
   - `@vaporpress/cloudflare` depends on `cf`, but pnpm links only the commands of the direct dependencies into `node_modules/.bin`. Without `cf` in the site, `pnpm exec cf` runs a global `cf` of another version, or nothing. Add the version of `cf` that the adapter depends on.
   - When the repository keeps its versions in a pnpm catalog, put the versions there and `catalog:` in `package.json`.

   `ls node_modules/.pnpm | grep patch_hash` shows the two patched packages.

## 2. The files of the site

[Use](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#use) in the README of `vaporpress` gives the layout of a site, `src/app.ts` with `defineSite`, and `src/Layout.vue` with `RouterView` and `usePage`. Write them, then this configuration:

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import { cloudflare } from "@vaporpress/cloudflare";
import { defineConfig } from "vite";
import { vaporpress } from "vaporpress/vite";

export default defineConfig({
  plugins: vaporpress({
    root: fileURLToPath(new URL(".", import.meta.url)),
    app: "src/app.ts",
    site: "https://docs.example.com",
    search: true,
    plugins: [cloudflare({ worker: { name: "my-docs", compatibilityDate: "2026-11-01" } })],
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

Add `dist/` and `.cloudflare/` to `.gitignore`. The build keeps its caches of images and social cards in `node_modules/.vaporpress/`.

`vite` serves the site with live reload. `vite build` writes `dist/` and, with the adapter, `.cloudflare/output/v1/`. When the repository runs its operations with a task runner, such as Moon or package scripts, add the `dev`, `build` and `typecheck` tasks there.

## 3. Pages

- Each `.md` and `.vue` file in `pages/` is a route. The URL of a page ends with a slash: `pages/guide/setup.md` is `/guide/setup/`. [Conventions](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#conventions) gives each rule.
- Give each Markdown page `title` and `description` in its frontmatter. `head(page)` of `defineSite` writes `description` into the head, as the example of Use shows.
- A `.vue` page, such as the homepage, gives its data with `defineOptions`. Give the four fields: `defineOptions({ __page: { title, description, frontmatter: {}, headings: [] } })`. In `0.1.0`, a `__page` with no `frontmatter` or no `headings` gives no data at all: the page has no title and no description, and `siteFiles({ strict: true })` fails.
- Write `pages/404.md`. The build writes it to `404.html`, and the adapter serves it with the status 404.
- Write plain links: `<a href="/guide/">` and Markdown links change the page with no new document.
- A component in Markdown is an HTML tag, with a blank line around the Markdown inside it. [Markdown pages](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#markdown-pages) tells the rules.
- In `0.1.0`, a `<script>` or `<script setup>` tag inside a fenced code block, such as an example of a Vue component, becomes a script block of the page: the code block loses it, and two such tags fail the build with "has more than one `<script>` or `<script setup>` block". In `transformSource`, write each fenced block that holds `<script` as HTML: `<pre v-pre><code class="language-vue">` with the code escaped (`&`, `<`, `>`), then `</code></pre>`.
- For highlighted code, give a highlighter, such as Shiki, to `markdown.highlight`.
- Content that comes from other files, such as the README files of a repository, comes in through `extraPages` and `markdown.transformSource`. Do not copy it into `pages/`:
  - `extraPages: () => [{ path: "/guide", file: "/abs/repo/README.md" }]`. Write `path` with no slash at the end: `/guide/` gives the route `/guide//`. `file` is an absolute path.
  - Such a file has no frontmatter, so its page has no description, and `siteFiles({ strict: true })` fails. `transformSource(source, file)` gets the absolute path of the file. For each of these files, put frontmatter with `title` and `description` before the source, for example a description from the first paragraph.
  - A relative link between these files, such as `[Install](packages/tool/README.md#install)`, leads to a file that the site does not serve. Rewrite it in `transformSource` to the path of its page, and a link to another file of the repository, such as `LICENSE`, to its URL on the Git host. Leave the code blocks and the inline code as they are.
- An icon and other HTML of every page go in `headHtml`.

## 4. Search

1. Give `search: true` to `vaporpress()`. The build indexes the HTML of each built page.
2. Put `data-search` on the element that holds the content of a page, for example `<main data-search><RouterView /></main>` in the layout. A page with no `data-search` is not in the index. Put `data-search-ignore` on an element inside it to leave that element out.
3. Write the search dialog of the site with `loadSearch`, `loadExcerpt` and `markText` of `vaporpress/search`, as [Search](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#search) shows. Open it with `isSearchShortcut` of `vaporpress/behaviors`.
4. For a search button that answers before hydration, follow [A control that answers before hydration](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#a-control-that-answers-before-hydration).

Check: `ls dist/assets/search.*.json` shows one file, and the dev server answers `/@vaporpress/search.json`.

## 5. Agents

The default plugin `acidcat` gives the pages to agents with no configuration: three capabilities (`site.pages.list`, `site.pages.read`, `site.pages.search`) over WebMCP in the page, over MCP at `/mcp`, and over HTTP at `/api/*`, the discovery files in `/.well-known/`, and the Markdown of a page for `Accept: text/markdown`. [Agents](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#agents) and the README of `acidcat` tell the details.

- Its routes run in a Worker, so the site needs the adapter. A static host serves only the files and the WebMCP tools.
- The dev server answers the routes too. Check them there before the deploy:

  ```sh
  curl -s -X POST http://localhost:5173/mcp -H 'content-type: application/json' -H 'accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
  curl -s -H 'accept: text/markdown' http://localhost:5173/guide/
  ```

- To add a capability of the site, follow [A capability of the site](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/acidcat/README.md#a-capability-of-the-site). It needs `zod` in the site.

## 6. Site files

The default plugin `site-files` writes `/sitemap-index.xml`, `/sitemap-0.xml`, `/robots.txt`, `/og/<path>.png` (a social card of 1200 by 630 pixels for each page), `/llms.txt`, `/llms-full.txt` and `<path>/index.md` for each page. With `site`, it adds the canonical link, the Open Graph tags and the Twitter tags to the head of each page. [Site files](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/vaporpress/README.md#site-files) gives each file and each tag.

- `site` is the public URL of the deployed site, with no path. The sitemap, the canonical links and `og:image` use it. When the URL is not known before the first deploy, as for a new `workers.dev` URL, give a placeholder, such as `https://my-docs.example.workers.dev`, so the first build passes the check of the head. Deploy once, read the URL that `cf` prints, such as `https://my-docs.<subdomain>.workers.dev`, set `site` to it, then build and deploy again.
- To give options, replace the default plugin with a new instance: `import { siteFiles } from "vaporpress/vite"`, then `plugins: [siteFiles({ strict: true }), cloudflare({ … })]`.
- `card({ page, name })` gives the SVG of a social card. The text of a card uses the fonts of the machine that builds the site.
- A file in `public/` replaces the file of the plugin, for example `public/robots.txt`.

Check after `vite build`: `dist/sitemap-index.xml`, `dist/robots.txt` with a `Sitemap:` line, `dist/og/index.png`, `dist/llms.txt`, and `<link rel="canonical"` and `og:image` in `dist/index.html`.

## 7. Fonts

vaporpress does not subset fonts. [references/fonts.md](references/fonts.md) gives a recipe: a small core file of each face, with the characters of the first view, a rest file for the other characters, and a preload link for each core face in each page.

## 8. Lighthouse

[references/lighthouse.md](references/lighthouse.md) gives a script that serves `dist/` as the host does, runs Lighthouse on mobile several times on each page, and fails when a median score or a pass-or-fail audit misses its budget, and a GitHub workflow that runs it on each pull request.

## 9. Deploy on Cloudflare Workers

The adapter writes the Build Output of `cf` into `.cloudflare/output/v1/` at the end of `vite build`. `cf deploy --prebuilt` uploads it. [The README of `cloudflare`](https://github.com/Hebilicious/vaporpress/blob/vaporpress@0.1.0/packages/cloudflare/README.md) gives the options of the Worker, the rules of `runWorkerFirst`, and the bindings of a route.

1. Give the Worker a `name` and a `compatibilityDate` in `cloudflare({ worker })`. `worker` takes the fields of `worker` in a `cloudflare.config.ts` file of `cf`, with no `entrypoint`, such as `domains` for a custom domain.
2. Build and check, in the folder of the site:

   ```sh
   pnpm exec vite build
   pnpm exec cf deploy --prebuilt --dry-run
   ```

   The dry run needs no login. It lists the assets and the binding `env.ASSETS`.
3. Deploy: `pnpm exec cf deploy --prebuilt`. `cf` uses its login (`cf auth whoami` shows it; `cf auth login` signs in), or `CLOUDFLARE_API_TOKEN` in CI. Set `CLOUDFLARE_ACCOUNT_ID` when the login has more than one account.
4. For a Worker Preview, which does not change production: `CLOUDFLARE_PREVIEW_BUILD=true pnpm exec vite build`, then `pnpm exec cf previews deploy --prebuilt`. The name of the Preview is the Git branch, or `--preview-name <name>`. `cf deploy --prebuilt` refuses a Preview build.

## 10. Verify

Run each check, and compare the output:

| Check | Expected output |
| --- | --- |
| `pnpm exec tsc -p .` | No error |
| `pnpm exec vite build` | No warning from `site-files`, and `dist/<path>/index.html` for each page |
| The checks of [Search](#4-search) and [Site files](#6-site-files) | Each file exists |
| `pnpm exec cf deploy --prebuilt --dry-run` | Exit 0 |
| `curl -sI <url>/`, `<url>/sitemap-index.xml`, `<url>/robots.txt`, `<url>/llms.txt`, `<url>/og/index.png`, `<url>/no-such-page/` | 200 for each file, 404 for the unknown path |
| The two `curl` commands of [Agents](#5-agents), on the deployed URL | The three tools, and the Markdown of the page with `Content-Type: text/markdown` |
