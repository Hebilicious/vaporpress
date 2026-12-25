# Contributing to vaporpress

This document is for the contributors of vaporpress. [`packages/vaporpress/README.md`](packages/vaporpress/README.md) tells how to use vaporpress in a site.

## Setup

[proto](https://moonrepo.dev/proto) installs Node, pnpm and Moon at the versions in `.prototools`. pnpm installs the dependencies. [Moon](https://moonrepo.dev/moon) runs the checks.

```sh
proto use
pnpm install
moon run verify
```

## Layout

| Path | Content |
| --- | --- |
| `packages/core/` | `@vaporpress/core`: the framework, the default plugin `site-files` (`src/site-files.ts`, `src/site-head.ts` for the head and `src/social-card.ts` for social cards), the Markdown of a page (`src/page-markdown.ts`), its tests and the fixture sites that the tests build |
| `packages/acidcat/` | `@vaporpress/acidcat`: the default plugin that gives the pages to agents with AcidCat, its test and its fixture site |
| `packages/cloudflare/` | `@vaporpress/cloudflare`: the adapter for Cloudflare Workers, its test and the fixture site that the test builds |
| `packages/vaporpress/` | `vaporpress`: `@vaporpress/core` with the default plugins, and its test |
| `skills/vaporpress/` | The agent skill for the users of vaporpress: how to build, check and deploy a docs site with the npm packages. `.agents/skills/vaporpress` is a link to it, so the agents of the repository load it too. `gh skill publish` and `gh skill install` do not read `.agents/skills/` by default, so the files are in `skills/` |
| `docs/` | `@vaporpress/docs`, the docs site of vaporpress. It is private, and it is not on npm. It installs `vaporpress` and `@vaporpress/cloudflare` from npm, at the versions of the catalog, not from the workspace. Its pages are the README files of the repository (`src/readme-pages.ts` lists them, `readmes.ts` brings them in), so their text has one copy. Its colors come from `cssforge.config.ts`, and `src/theme.ts` is the inline script of the dark and light themes. The site follows the skill `vaporpress` |
| `patches/` | The patches of Vue that `patchedDependencies` in `pnpm-workspace.yaml` applies. [Patched dependencies](packages/vaporpress/README.md#patched-dependencies) tells why |
| `scripts/` | The checks of the repository that are not a package, the install check of the npm packages (`check-npm-install.ts`), and the publish script (`publish-npm.ts`) |
| `.moon/tasks/npm-package.yml` | The `build` task of each npm package |
| `tsconfig.npm.json`, `packages/*/tsconfig.build.json` | The options of `tsc` for the build of the npm packages |
| `release-please-config.json`, `.release-please-manifest.json` | The configuration and the versions of release-please |
| `.github/workflows/` | CI (`ci.yml`), the title check (`semantic.yml`), the Lighthouse check of the docs site (`lighthouse.yml`), and the release (`release.yml`, `release-npm.yml`) |

## Checks

`moon run verify` runs every check:

- `moon run lint`: oxlint with type information, and a check that no code turns the type checks off.
- `moon run typecheck`: the type check of `scripts/`.
- `moon run core:typecheck`: the type check of the framework and its tests.
- `moon run core:test`: the tests of the framework. The browser tests run in a headless Chromium, which `moon run core:browser` installs.
- `moon run acidcat:typecheck` and `moon run acidcat:test`: the type check and the tests of `@vaporpress/acidcat`. The browser test uses the Chromium of `moon run core:browser`.
- `moon run vaporpress:typecheck` and `moon run vaporpress:test`: the type check and the test of the `vaporpress` package.
- `moon run cloudflare:typecheck` and `moon run cloudflare:test`: the type check and the test of the Cloudflare adapter. The test needs no Cloudflare account: `cf` and Miniflare come from the catalog, and Miniflare downloads workerd when pnpm installs it.
- `moon run docs:typecheck` and `moon run docs:test`: the type check and the tests of the docs site. `docs:test` builds the site with `moon run docs:build`, and uses the Chromium of `moon run core:browser`.
- `moon run npm-install`: the check of the npm packages as npm receives them. `moon run :build` compiles each package into its `dist/`. Then the check packs the four packages with `pnpm pack`, installs the tarballs into a new site in `.out/npm-install/`, type-checks the site, starts the dev server of Vite, and builds the site with `vite build`. The site installs a later Vite than the catalog, so the dev server fails when a package uses a second copy of Vite. The `package.json` of the site has no `"type"` field, as `pnpm add` writes it, so the build fails when the framework reads a file that Vite names `.mjs`. The site uses `vaporpress/vite`, `vaporpress/client`, `vaporpress/data` in a data module, `vaporpress/image` with an import of `?image`, the option `site`, and the Cloudflare adapter. The check reads the page and `llms.txt` from the dev server, then a page with its `og:image`, `llms.txt`, `sitemap-0.xml`, the social card of the homepage and the Worker of the adapter from the build. It fails when a tarball misses a file that the site needs.

CI runs `moon run verify` on each pull request and on each push to `main`.

`moon run docs:lighthouse` is not in `moon run verify`. It builds the docs site, serves `dist/` on the loopback (`docs/scripts/serve-dist.ts`), runs Lighthouse on mobile five times on `/` and on `/guide/`, once with the light setting of the system and once with the dark setting, and fails when the median of a score is under its budget, or when the audit `cumulative-layout-shift` or `image-delivery-insight` fails in one run. The budgets are in `docs/scripts/lighthouse.ts`: performance 90, accessibility 100, best practices 100 and SEO 100. Three runs on a laptop measured 100 for each score of each page. The workflow `lighthouse.yml` runs the check on each pull request that changes the docs site, a README file or the dependencies. A failed run is a finding: do not run the job again, and do not lower a budget without a new measurement on the runners.

`moon run docs:dev` serves the docs site. The site is deployed on Cloudflare Workers from the folder `docs/`, with `pnpm exec cf deploy --prebuilt` after `moon run docs:build`.

## Tests

`moon run core:test` runs `packages/core/test/`:

- `page-markdown.test.ts`: `pageMarkdown` writes no link that has no text, such as the permalink anchor of a heading, and keeps a link with text and a link around an image.
- `markdown.test.ts`: the page data, the heading ids and the table of contents, components and `<script setup>` in Markdown, a `<script>` or `<style>` tag in a fenced code block, code that Vue does not compile, the highlighter, `transformSource`, and the lean copy of a component, which empties the slots of a component of `alwaysRenderSlots` and keeps the templates that hydration may not meet.
- `behaviors.test.ts`: in Chromium, the search shortcuts, a slash in a text field and the focus that comes back when a modal closes, a copy button, and the active heading as the page scrolls.
- `site-definition.test.ts`: the checks of a site definition and of a component, and that `defineLazyLayout` throws in the setup of a component.
- `social-card.test.ts`: `defaultCard` omits the site name eyebrow when the title equals the site name or is empty, `siteHead` emits `og:image:width`, `og:image:height`, `og:image:alt` and `twitter:image:alt` for generated cards while respecting explicit `head` overrides and skipping dimensions for frontmatter or `image`-module cards, and `prepareCardFonts` with `renderCard` renders bundled WOFF2 paths and TTF buffers into 1200 by 630 PNGs, invalidates the cache when fonts change, resizes mismatched SVGs and rejects unsupported font formats.
- `site.test.ts`: builds `test/fixture/` and serves `dist/`. It builds the fixture again with the Vite mode `after-paint`, which sets the option `scripts: "after-paint"`, into `dist/after-paint/`, and serves it too. `test/fixture/` is a small site that uses each part of the framework.
  - With `after-paint`, it checks that the head of a page has a `preload` link for each script, in the order of the module script and the `modulepreload` links of the default build, with the marker of the lean chunk, no module script and one inline starter that imports the entry, and in Chromium that the page hydrates and its components respond.
  - It checks the HTML, the head and the lean chunk of each page, that the build checks each lazy layout once for each page, the data of a data module, and the search index: its name, its meta element, and the content that it leaves out.
  - In Chromium, it checks that the search finds a section under its headings, marks the words that match, gives the excerpt of the section, and goes to a result with no new document.
  - In Chromium, it checks that hydration changes no element of the DOM and logs no mismatch, that components respond, that a click changes the page with no new document and updates the head, that a lazy layout renders in the same task as the page that uses it and hydrates with the first page, that a page change loads a new document when the chunk of its page or of its layout does not load, that the first page keeps its HTML and its links when a chunk of the page does not load, that a prefetch link fetches the chunk of a link in view before the click and the page change takes it from the cache, that the chunk of a link under the pointer loads at once, that the scroll position comes back on Back and on Forward, that a hash puts its heading below the scroll padding, that the skip link moves the focus past the header, that the lean chunk leaves out the slot of a component of `alwaysRenderSlots` and a page change renders it, that a branch of `v-if`, `v-else` or `v-for`, or a slot, that the server did not render shows after hydration and after a page change, that two async components keep the `useId` of the server when their loaders resolve in the reverse order, and that an unknown path shows the 404 page.
- `dev.test.ts`: the dev server serves a page, a click changes the page, and the search finds a section and its excerpt.
- `plugins.test.ts`: builds `test/plugin-fixture/`, a site whose `vaporpress` function has three default plugins, `fixture`, `fixture-off` and `site-files`, and that turns `fixture-off` off. It builds the fixture with the Vite modes `production`, `custom`, `fonts`, `strict`, `images`, `off`, `no-enhance-function` and `no-head-function`, one after the other, into `dist/<mode>/`.
  - It checks the file that a plugin writes from the rendered pages, that the plugin that the site turns off writes no file, that `worker.js` answers a route, gives 404 for other paths, that the build writes the patterns of the routes into `routes.json`, that the client chunk has no check of the plugin modules and no head function of a plugin, that the build fails when the `enhance` or the `head` module of a plugin has no function as its default export (`no-enhance-function`, `no-head-function`, with `src/not-a-function.ts`), and in Chromium that the `enhance` module of the plugin runs on the first page and after a page change.
  - For `site-files`: the sitemap and `robots.txt` with `site`, the `robots.txt` of `public-custom/` in its place (`custom`), the head tags of each page, the `og:type` of the site in place of the tag of the plugin, the `image` of the frontmatter, the canonical link and the Open Graph tags of the 404 page, with no card, the size of a social card and the card of the template of the site (`custom`), `llms.txt` with the summary of the homepage up to its first `##` heading outside a code block, with the eyebrow and the introduction around its `h1` but not the `h1`, a list for each section, the heading of `/guide/` from `llmsSections`, the `llms` section of the plugin `fixture` and absolute links, `llms-full.txt` and the Markdown of a page, with the label of each tab panel, the title of a code frame, a callout as a quote and the block that `transformHtml` adds (`extra/callout.md`), the cards of eight pages from one template on an empty cache (`custom`, the pages of `extra/same-card.md`), no card for a page of the `image` module whose description names its card (`custom`, `extra/old-card.md`), the image and the alt text of the `image` module, and no card and no image tags with `cards: false`, also for a page whose description names its card (`images`), the warning for a page with no description, the failure of a `strict` build with no `site`, and no file and no head tag with the plugin turned off (`off`).
- `plugins-dev.test.ts`: the dev server of `test/plugin-fixture/` answers a route through the module runner of `worker`, serves the file of the plugin and the `robots.txt` of `site-files`, with its `Content-Type`, also for `HEAD`, runs its `enhance` module, and adds the canonical link of `site-files` to the head.
- `virtual-pages.test.ts` and `virtual-pages-dev.test.ts`: build and serve `test/virtual-fixture/`, which contributes virtual Markdown pages and a virtual Vapor component page through `plugin.pages` and `extraPages`. They check SSR HTML, lean chunks, `site-files` output (`sitemap-0.xml`, `llms.txt`, per-page `index.md` with custom `markdown` override), search indexing, hydration and SPA navigation in Chromium, and HMR updates in dev when a file in `watch` changes.

`moon run acidcat:test` runs `packages/acidcat/test/site.test.ts`. It builds `test/fixture/`, a site whose default plugins are `acidcat` and `site-files`, three times, with the Vite modes `production`, `capability` and `off`:

- With no configuration: an MCP client lists the three tools of the pages, reads a page and searches. The HTTP surface lists the pages. The worker gives the discovery files with their CORS and `Cache-Control` headers, a 302 redirect from `/api` and `/api/`, and the Markdown of a page for `Accept: text/markdown` with its `ETag` and `Cache-Control`, and a 304 response for `If-None-Match`. With a test `ASSETS` binding that reads the folder of the build, an HTML page has `Vary: Accept` and the `Link` header with its Markdown, and `/404` has no Markdown link. `llms.txt` links the MCP server, its Server Card and the HTTP API. In Chromium with `--enable-features=WebMCP`, the page registers the three tools.
- With the options of the site: an MCP client calls a capability of the site, lists the two skills that `readSkills` reads from `test/fixture/skills/` and reads a `SKILL.md`, `llms.txt` names the skills and links the Agent Skills index, and the Server Card has the name and the version of the options. The index has the digest of each archive, and the archive holds the `SKILL.md`. The `Link` header has the `service-doc`, the skills index and the sitemap, and the API Catalog and the AI Catalog have the values of `serviceDocs` and `aiCatalog`, and the identifier of the server from `name`. With no options, the Server Card has the title of the site and the version of `@vaporpress/acidcat`.
- With `pageMarkdownFiles` for the homepage (`capability`): `index.md`, the start of `llms-full.txt`, the summary of `llms.txt` and the answer to `Accept: text/markdown` have the content of `test/fixture/home.md`, and `/guide/index.md` is the same as without the option.
- With the plugin turned off: the build has no `worker` environment, no `content.json` and no script that uses `modelContext`.

`moon run core:typecheck` type-checks the sources and the tests. `moon run vaporpress:test` checks that the default plugins are `acidcat` and `site-files`, and that `disablePlugins` accepts only the names of the default plugins of the package.

`moon run docs:test` runs `docs/test/` on the built docs site. `site.test.ts` It checks a page for the homepage and for each README file, the title, the description, the canonical link, the social card and the font preloads of each page, the links between the README files, the search index, the site files, and the Build Output with `cf deploy --prebuilt --dry-run`. `theme.test.ts` serves `dist/` and checks in Chromium the background of a page for the light and the dark setting of the system, with no choice, a light choice and a dark choice, and that a click on the theme toggle changes the theme once, before and after hydration.

`moon run cloudflare:test` runs `packages/cloudflare/test/cloudflare.test.ts`. It builds `test/fixture/`, a site of `vaporpress` with its default plugin `acidcat`, one more worker route and the adapter, and checks that:

- `cf deploy --prebuilt --dry-run` accepts the Build Output.
- workerd, through Miniflare, serves a page from the assets, a route of `acidcat` from the Worker, and the 404 page for an unknown path, with the single rule `/*` of `runWorkerFirst`. Miniflare takes the settings of `worker.config.json`.
- The route of the fixture gets the binding `GREETING` from `env`, and `waitUntil` on `ctx`. It imports `cloudflare:workers`, and `#runtime`, a subpath import of `test/fixture/package.json` with a `workerd` condition.
- A build with `CLOUDFLARE_PREVIEW_BUILD=true` writes a Preview, which `cf deploy --prebuilt` refuses.
- A build with the Vite mode `routes`, with no `acidcat`, sends `/hello` to the Worker for the route `/hello/:name?`, and serves `/` from the assets.
- A build with the Vite mode `static`, with no worker route and a `runWorkerFirst` rule of the site, writes an output of assets only, which `cf deploy --prebuilt --dry-run` accepts.

## Design

The framework follows the page model of VitePress. Each page is a component of one client-side app. The router changes the page in the browser, and the pages of the links in view load ahead. The framework has no islands, no partial hydration and no router that swaps HTML fragments.

### Markdown to a page

**Chosen: Sätteri writes HTML, and the Vue compiler compiles it as the template of a Vapor component.** `compileMarkdown` (`src/markdown.ts`) gives the source to Sätteri. Markdown parses a `<script>` or `<style>` block as HTML, and never inside code, so an mdast plugin takes these blocks out of the HTML nodes of the page. The hast plugins give each heading an id, collect the table of contents, call the highlighter, and put `v-pre` on code. Raw HTML stays as it is, so a component tag such as `<Callout>` reaches the template, and Markdown inside it between blank lines is Markdown. The result is a single-file component: a `<script>` block with the page data, the `<script setup vapor>` block of the page, `<template>` with the HTML, and the styles. `@vitejs/plugin-vue` compiles it like any other component. So the router, the server renderer and hydration treat a Markdown page and a `.vue` page the same way.

**Rejected: Sätteri compiles Markdown to JavaScript (`markdownToJs`), with a Vue JSX runtime.** The output is JSX calls. Vapor has no JSX runtime: the calls would make virtual DOM nodes, and the site would ship the virtual DOM renderer for every page. It would also need a second way to put components in Markdown (MDX), next to the one that `.vue` files use.

### Build and render

**Chosen: one Vite configuration, and a `buildApp` hook.** `vaporpress` returns the Vite plugins: the Markdown plugin, `vue-router/vite` for the routes, `@vitejs/plugin-vue` in Vapor mode, the data plugin, the core plugin, and the Vite plugins of the vaporpress plugins. `vite build` builds the client environment, then the ssr environment. Then the hook renders each route with `renderToString` from Vue 3.6 and writes its HTML file (`src/prerender.ts`). The browser hydrates the page with `createVaporSSRApp`. In development, `vite` serves one HTML document for every page, and the browser renders it with `createVaporApp`. The dev server renders the pages on the server, for the search and for the files of the plugins, through the module runner of the ssr environment. A site adds its own Vite plugins next to these.

**Rejected: a command of its own that drives Vite twice, with its own configuration file (the shape of VitePress).** It gives a second configuration format to learn and to keep in step with Vite, and a site cannot add a Vite plugin to its configuration.

The routes are the routes of `vue-router/unplugin`: each page is a dynamic import, so each page has its own chunk. `extraPages` and `plugin.pages` insert more routes into its tree. Virtual Markdown and virtual component pages resolve to synthetic paths under `node_modules/.vaporpress/virtual-pages/` served from memory by `resolveId` and `load`, so `@vitejs/plugin-vue` compiles them like files on disk, Vite keys them normally in the manifest for lean chunks and prefetching, and no temporary page file is written to disk. Data that the build reads once comes from `.data.ts` modules: the plugin runs the loader in Node and gives the browser the JSON. A page imports a data module, so the data is in the chunk of the page that needs it. The experimental data loaders of Vue Router (`vue-router/experimental`) load data on each navigation. A documentation site needs no data at run time, so the framework does not use them.

### Plugins and the worker environment

**Chosen: a vaporpress plugin is a plain object in the option `plugins` of `vaporpress()`** (`src/plugin.ts`). The fields are `name`, `enhance`, `routes`, `files` and `vite`. The framework knows every plugin when `vaporpress()` runs, so:

- It adds the `worker` environment in the `config` hook only when a plugin has a route. With no route, the framework builds no `worker` environment.
- `virtual:vaporpress/app` imports the `enhance` module of each plugin, and gives the site with an `enhance` that runs them before `enhance` of the site. With no `enhance` module, the virtual module is the same re-export as with no plugin, so the client chunks do not change.
- `virtual:vaporpress/routes` imports the module of each route. The entry of `worker` (`src/worker/entry.ts`) matches each request with `URLPattern`.
- `buildApp` builds `client` and `ssr`, renders the pages, writes the files of the plugins, then builds `worker`. The files of a plugin come from the rendered pages, and a route can import what a plugin computed from them, for example through a virtual module. In dev, a route request waits for the files of the plugins before it imports the entry of `worker`, and a change in the watcher clears the module graph and the runner of `worker`. So the route reads the same data in dev as in the build, with no second hook.
- The dev server imports the entries of `ssr` and `worker` through their module runners (`environment.runner.import`). A middleware turns a request of Node into a `Request` before the pages. The `vaporpress` package is `createVaporpress(defaultPlugins)`, and `disablePlugins` removes a default plugin by its name.

**Rejected: a vaporpress plugin is a Vite plugin with an `api.vaporpress` object.** The framework sees the Vite plugins only in `configResolved`, after the `config` hook must declare the `worker` environment. So the framework must walk the raw, nested and async `plugins` list of the Vite configuration to know if a route exists, and a site turns a default plugin off by a filter on an array of Vite plugins. The code fights the order of the hooks of Vite.

**Chosen: the worker routes are a third environment of Vite, with a web-standard fetch handler.** The Environment API builds and runs each environment with its own conditions and its own module graph. The build turns code splitting off for `worker`, so `worker.js` is one file. Its only imports are the built-in modules of the runtime that an adapter keeps, such as `cloudflare:workers`. An adapter takes it as it is. The dev server runs the same entry through the module runner, with hot updates. Only the build bundles every dependency (`resolve.noExternal: true`). In dev, Vite leaves the JavaScript of `node_modules` to Node, because the module runner evaluates only ES modules and a dependency such as `yaml` is CommonJS.

**Chosen: `handle(request, env, ctx)` gives the bindings and the execution context of the platform to each route, with the type `unknown`.** The framework does not know a platform, so the adapter or the site checks the values. [Plugins](packages/core/README.md#plugins) tells the values in dev.

**Chosen: a plugin of the site replaces the default plugin with the same name.** A default plugin that needs options, such as the capabilities of `acidcat`, gets them from a new instance in `plugins`. `selectPlugins` drops the default with that name. It is one condition, and each plugin keeps its own options type.

**Rejected: an option of `vaporpress` for each default plugin, such as `acidcat: { capabilities }`.** `@vaporpress/core` would have to know the options of each default plugin, or take an untyped map from a name to options.

### Agents

**Chosen: `@vaporpress/acidcat` is one plugin with one catch-all route (`/*`).** The route answers `/mcp`, `/api/*`, the discovery files, and a request for Markdown, and gives every other request to the next route with `undefined`. The capabilities read the pages from the content that `files` computes. `files` writes it to `content.json`, which the page fetches for WebMCP, and keeps it for the virtual module `virtual:vaporpress-acidcat/content`, which the worker bundles. The module of the capabilities of the site comes through the virtual module `virtual:vaporpress-acidcat/capabilities`, which the worker and the WebMCP chunk both import.

**Rejected: one route for each path, and a context that fetches `content.json` at run time.** It gives the same behavior with more routes, and the worker needs a way to read the static files, such as the `ASSETS` binding of Cloudflare.

**Chosen: the route adds `Vary: Accept` and the `Link` header to the HTML that the `ASSETS` binding gives.** The route already answers a page with Markdown or HTML by `Accept`, so the HTML answer must vary too, and only the worker can add headers. With no `ASSETS`, or when `ASSETS` gives no `200` HTML answer, the route gives the request to the next route, so the routes of the other plugins still run. A `HEAD` request to `ASSETS` tells if the Markdown of the page exists, so the `Link` header has no `alternate` for the 404 page or when `site-files` is off.

**Rejected: bundle the HTML of each page into the worker.** The worker gets bigger with each page, and it duplicates the files that the host serves.

**Chosen: flat options next to `skills`, `name` and `version`: `serviceDocs` and `aiCatalog`.** Each option names the document or the link relation that it sets, and each value that the plugin can take from the site (the title, the description, the description of a skill) is a default.

**Rejected: one `discovery` option that holds the values of each document.** It nests one more level for the same values, and a site that sets only the links of the documentation writes the extra level too.

### Site files

**Chosen: one default plugin, `site-files`, in `@vaporpress/core`, with a new plugin field `head`.** The field names a module whose default export adds elements to the head of a page. `virtual:vaporpress/app` imports the `head` module of each plugin, and gives the site a `head(page)` that calls `head(page)` of the site, then each plugin with the elements so far. So the server writes the tags into each HTML file, with the code of the head that exists. In the build, the client chunk has no `head` module of a plugin: the tags are for crawlers and social cards, which read the HTML of the server and do not change the page in the browser. So a page change in the browser removes the tags of the plugins. The dev server renders each page in the browser, so in dev the browser runs the `head` modules of the plugins. Core gives the option `site` of `vaporpress` to the head module of each plugin, in its third argument. The files come from `files(context)`, as for any plugin, so the dev server serves them too. The check of the head reads `head` of each rendered page.

**Rejected: the plugin changes the HTML files after the render, and an `enhance` module changes the head in the browser.** The same tags then come from two pieces of code, one for the server and one for the browser, and the tags of the browser must find and replace the tags of the server.

**Chosen: the public URL is the option `site` of `vaporpress`.** Core gives it to every plugin, in the context of `files` and of `head`, so `site-files` and another plugin read the same URL. With the URL as an option of `site-files`, a site would give it again to each other plugin that needs it.

**Chosen: a plugin adds to `llms.txt` with the field `llms`, a Markdown section.** Core collects the section of each plugin into `context.llms` of `files`, and `site-files` writes the sections after the lists of the pages. `acidcat` gives the links to its MCP server and its HTTP API this way, and a site adds a section with a plugin that has only `name` and `llms`. A plugin that wrote its own `llms.txt` would replace the file of `site-files`.

**Chosen: `site-files` groups the pages of `llms.txt` by the first segment of their URL, and names each group with the title of its index page, or with the heading that the option `llmsSections` gives for its prefix.** The URL is the only structure that every site has. `llmsSections` only renames a group that the URLs make, so it adds no second way to list pages, and a prefix with no page has no effect. `site-files` makes each link that starts with `/` absolute with `site`, also in the sections of the plugins, so a plugin needs no `site` to write its section.

**Rejected: an option of `site-files` that lists the sections, with a title and a prefix for each.** It is a second way to add to `llms.txt`, next to `llms`, and each site must keep it in step with its pages.

**Chosen: the option `pageMarkdownFiles` of `vaporpress`, which maps the URL of a page to a Markdown file.** Core reads each file before it gives the pages to the plugins, and `pageMarkdown` uses the file in place of the HTML. So `index.md`, `llms-full.txt`, `llms.txt` and the agent surfaces of `acidcat` all get it with no change in the plugins.

**Rejected: a Markdown file next to the source of the page, with a naming rule.** Each `.md` file in the folder of the pages is a route, so the rule needs an exception in the glob of the pages and in the routes, and a page of `extraPages` has no folder of its own.

**Chosen: `pageMarkdown` in core, converted once for each page.** `site-files` and `acidcat` both need the Markdown of each page. In the build, the pages of `context.pages` have the HTML after `transformHtml`, so the Markdown, the search index and the written file hold the same content. A `WeakMap` keeps the Markdown of each rendered page, so the second plugin gets the same string with no second conversion.

**Chosen: social cards render from an SVG with sharp by default, and with `@resvg/resvg-js` when the site passes `fonts`.** sharp is a dependency of the image service and resolves system fonts through Pango on every OS, so sites with no custom fonts pay no extra startup cost and keep system `sans-serif` resolution on minimal Linux runners. When a site gives `fonts` (TTF, OTF or WOFF2 files or buffers), `social-card.ts` decompresses WOFF2 fonts with `woff2-encoder` into `node_modules/.vaporpress/og/fonts/` and renders the SVG through `@resvg/resvg-js` with `loadSystemFonts: false` so cards render deterministically without OS-installed fonts. An SVG whose rendered dimensions differ from 1200 by 630 falls back to sharp for resizing.

**Rejected: pass custom fonts to sharp through `FONTCONFIG_FILE`.** libvips initializes Fontconfig once per process, and sharp uses CoreText on macOS and DirectWrite on Windows rather than Fontconfig, so `FONTCONFIG_FILE` is neither portable nor safe across multiple builds in one process.

**Rejected: replace SVG templates with Satori.** Sites already write SVG strings in `card({ page, name })`, and Satori requires a JSX/element tree plus manual per-face font metadata instead of reading font tables directly.

**Chosen: the image of a page from code is a module, the option `image` of `site-files`.** Vite compiles the head into the app module, which runs in the server build and in the browser of the dev server, so a function in `vite.config.ts` cannot reach it. The `head` module of the plugin is the virtual module `virtual:vaporpress/site-files-head`. It imports `src/site-head.ts` and the module of the site, and gives them the option `cards`. The build renders a card only for a page whose rendered `og:image` or `twitter:image` element points to it, and renders none with `cards: false`, so the files and the head cannot disagree.

**Rejected: a function in `vite.config.ts` that the build calls for each page.** The browser bundle would need a map of the images of all the pages, and the build would need the pages before it bundles the head.

### The Cloudflare adapter

**Chosen: a vaporpress plugin whose `buildApp` hook writes the Build Output of `cf` with plain file operations** (`packages/cloudflare/src/index.ts`). The Build Output is a folder of JSON files, the modules and the assets. `cf deploy --prebuilt` reads it, checks it, and uploads it. The bundle has two modules: `worker.js` of the `worker` environment, as Vite builds it, and an `index.js` of two lines, which gives a request to the assets when no route answers. So the adapter runs no bundler. The adapter reads the route patterns from `routes.json`, which the framework writes next to `worker.js`, and turns each pattern into a rule of `runWorkerFirst`. A `configEnvironment` hook gives the `worker` environment the resolve conditions of workerd, and keeps the `cloudflare:` modules as built-in modules. The site gives the settings of the Worker as an option, with the types of `cf/config`.

**Rejected: the adapter imports `worker.js` in Node to read an export with the route patterns.** A bundle for workerd can import `cloudflare:workers` or code for the `workerd` condition, and Node cannot load it.

**Rejected: the adapter reads the route patterns from the plugins.** A plugin does not see the other plugins, so the framework must give them to it through a new field. A JSON file is one line in the framework.

**Rejected: read the `cloudflare.config.ts` file of the site.** It is the file of `cf`, but the adapter must then load a TypeScript module and resolve each form of the configuration: a value, a promise or a function of the build context. An option of the plugin gives the same settings with less code.

**Rejected: `@cloudflare/vite-plugin` or Wrangler.** Each is a second tool that builds or configures the Worker. `cf` deploys a Build Output that any tool writes, so the adapter needs only `cf`.

### npm packages

**Chosen: each tarball has the JavaScript of `tsc` in `dist/`, and the sources in `src/`.** Node does not strip the types of a file under `node_modules`: it fails with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`. So each module that Node loads comes from `dist/`: `vaporpress/vite`, which the Vite configuration of a site imports, `vaporpress/data`, which a data module imports, `vaporpress/markdown`, `@vaporpress/acidcat` and `@vaporpress/cloudflare`. Vite compiles TypeScript and `.vue` files, also under `node_modules`, so each module that Vite bundles comes from `src/`: `vaporpress/client`, `vaporpress/behaviors`, `vaporpress/search` and `vaporpress/acidcat`, and the entries of the client, the server and the worker. A page and the client entry import the same modules of `src/`, so the browser gets one router and one copy of the page state. The `publishConfig.exports` of each package give these paths, and the declarations of `dist/` for each export. In the repository, `exports` give the sources, so the tests need no build. The modules of `dist/` find the entries with `new URL("../src/…", import.meta.url)`, which gives the same file from `src/` and from `dist/`.

**Chosen: `vite` and `vue` are peer dependencies of the packages that import them.** The framework gives Vite environments and module runners to the dev server of the site. A module runner of a second copy of Vite is not a module runner for the dev server, and each page fails with HTTP 500. The ranges of the peer dependencies are in the named catalog `peers` of `pnpm-workspace.yaml`, and `pnpm pack` writes them into the tarball. The packages have the exact versions of `catalog:` as dev dependencies, for the tests.

**Rejected: a tsdown bundle of each export, as AcidCat does.** The framework gives Vite the paths of its entries and of the `RouterView.vue` component. A bundle moves the code away from these files, and the bundled client modules would be a second copy of the modules that the client entry imports.

**Rejected: the sources only.** The Vite configuration of a site cannot import `vaporpress/vite`, for the reason above.

### Releases

**Chosen: release-please, and npm trusted publishing.** The four packages have one version, because the tarball of `vaporpress` depends on the exact versions of the other three. The token of the GitHub App `heb-release` opens the release pull request and makes the tags: GitHub holds the checks of a pull request that `GITHUB_TOKEN` opens, and starts no workflow for a tag that `GITHUB_TOKEN` makes. npm trusts the publish workflow through OIDC, so CI has no npm token, and each version gets provenance. The [`npm-release` skill](.agents/skills/npm-release/SKILL.md) tells the steps: how to release, how to fix a failed release, and how to add a package.

### Page changes

[Page changes](packages/vaporpress/README.md#page-changes) tells what a site gets. The code:

| Part | Code |
| --- | --- |
| Prefetch | `src/client/prefetch.ts`. An `IntersectionObserver` finds each link in view. When a link under the pointer, under a finger or with the focus loads its page, the loaded component replaces the loader in the route record |
| Links | `src/client/links.ts`: one click listener on the document |
| A failed page change | `router.onError` in `src/client/entry-client.ts` |
| Head | `src/client/head.ts`. The server marks the elements of the head that change with the page |

**The lean chunk.** The Vapor compiler writes each static part of a template as a string: `template("<p>Static text…", 2)`. The flag 2 says that the template has no dynamic part. While it hydrates, Vapor takes a static template from the DOM when its string is empty, and keeps a copy of it for the next render. So the build emits a second, lean chunk of each page, with the strings of its static templates empty (`src/lean.ts`). The client gives the lean component to the route of the first page, and hydrates it. The rules of [The lean chunk of the first page](packages/vaporpress/README.md#the-lean-chunk-of-the-first-page) tell which templates stay empty. The result is the same as the lean chunks of VitePress, with no change to Vue.

**Chosen for a failed page change: one error handler of the router loads the page as a new document.** The router reports each error of a page change to `router.onError`: a chunk of a page, a lazy layout, or a guard of the site that fails. The handler covers all of them in a few lines, and a reader with a tab from before a deploy gets the new page.

**Rejected: a wrapper around each loader of a route and of a lazy layout, which loads the document when its import fails.** It needs a change to each route that `vue-router/auto-routes` writes, and it does not cover the guards of the site.

**Rejected: fetch the HTML file of the next page and take its content.** It is a router that swaps HTML fragments, and it loses the state of the components of the page.

### Search

**Chosen: index the built pages, as Pagefind does, with MiniSearch in the browser.** The index holds what the reader sees: the output of the components of the docs, the pages from other folders, and the headings with their final ids. The site marks the content with an attribute, so the search does not depend on the layout. The index does not hold the text of the sections. An excerpt comes from the HTML file of its page, which the browser often has in its cache already.

**Rejected: index the Markdown sources.** A component that writes content at build time, such as a table of packages, has no text in the source. A heading id in the source can differ from the id in the page.

**Rejected: Pagefind itself.** It is a binary with its own interface and its own index format, and it does not run in the dev server. The site would load a second set of scripts and styles next to its own dialog.

### Design tokens

**Chosen: the site adds the Vite plugin of cssforge next to the plugins of the framework.** The plugin works in a vaporpress site with no change, and a site that uses no tokens does not install cssforge.

**Rejected: an option of `vaporpress` that adds the plugin.** It gives every site a dependency on cssforge, and a second set of options to keep in step with the options of the plugin. It saves the site only one entry in `plugins` and one import.

### The site and the framework

**Chosen: building blocks that a site imports.** The framework owns the build, the routes, the render and hydration, the data modules, the head, links, prefetch, and the scroll. The site owns its app module (`defineSite`), its layout, its homepage, its components and its styles. To change a part of the framework, a site does not import that part, and writes its own: its own layout around `RouterView`, its own `head(page)`, its own `scrollBehavior`, or its own component in place of a built-in one. A page of one site can be a Markdown file, and the homepage can be a `.vue` file with a different design from the rest of the site.

**Rejected: a theme with slots and configuration (the shape of VitePress themes).** A theme puts the layout behind options and slots. Each change that the theme did not plan for needs a new slot, or a copy of the whole theme.

## Issues and pull requests

[Quadratique](.agents/skills/quadratique/SKILL.md) holds the issues: each task is an issue there. [AGENTS.md](AGENTS.md) gives the workflow of branches, worktrees, commits and pull requests, and the documentation rules. A human reviews each pull request before it merges.
