# vaporpress

A framework for documentation sites. A site owns its layout, its homepage, its components and its styles. It imports the parts of the framework that it needs.

The `vaporpress` package is [`@vaporpress/core`](../core/README.md) with the default plugins of vaporpress turned on. See [Plugins](#plugins).

- Markdown pages, parsed and compiled by [Sätteri](https://satteri.bruits.org) in Rust.
- Every component in Vue 3.6 Vapor mode: the pages, the layout and the components of the site.
- Routes from files, with Vue Router 5.
- A static HTML file for each page, which hydrates in the browser.
- Page changes in the browser, with no new document, and the pages of the links in view loaded ahead.
- Plugins that write files from the built pages, add server routes and run code in the page.
- The pages of the site for agents, over WebMCP, MCP and HTTP. See [Agents](#agents).
- A sitemap, `robots.txt`, `llms.txt`, the Markdown of each page, the canonical link and the Open Graph tags of each page, and a social card for each page with no other image, from the public URL of the site. See [Site files](#site-files).

## Install

Add `vaporpress`, `vue` and `vite` to the dependencies of the site:

```sh
pnpm add vaporpress vue@3.6.0-rc.17 vite
```

`vite` and `vue` are peer dependencies of vaporpress: the framework uses the Vite and the Vue of the site. vaporpress accepts Vite 8.3.8 or a later Vite 8. Vue 3.6 is a release candidate, so `pnpm add vue` without a version installs Vue 3.5, which has no Vapor mode. Install the version of Vue that the patches below apply to.

vaporpress needs Node.js 26 or later (with pnpm), or Bun 1.4 or later. The site also applies the patches of Vue that [Patched dependencies](#patched-dependencies) lists.

### Patched dependencies

vaporpress needs two patches of Vue 3.6.0-rc.17 until a Vue release has the fixes. Copy the two files of [`patches/`](https://github.com/Hebilicious/vaporpress/tree/main/patches) into the site, and apply them with `patchedDependencies` of pnpm:

```yaml
# pnpm-workspace.yaml
patchedDependencies:
  "@vue/runtime-vapor@3.6.0-rc.17": patches/@vue__runtime-vapor@3.6.0-rc.17.patch
  "@vue/server-renderer@3.6.0-rc.17": patches/@vue__server-renderer@3.6.0-rc.17.patch
```

With Bun 1.4 or later, use the isolated linker in `bunfig.toml` (`linker = "isolated"`), put the same `patchedDependencies` entries in `package.json`, and run Vite with `bun --bun vite` and `bun --bun vite build`.

- [`@vue__runtime-vapor@3.6.0-rc.17.patch`](https://github.com/Hebilicious/vaporpress/blob/main/patches/@vue__runtime-vapor@3.6.0-rc.17.patch): `defineVaporAsyncComponent` marks its `useId` boundary in `setup()`, and hydration runs that `setup()` only when the loader resolves. So in the browser, the `useId` counter moves in the order that the loaders resolve, and an id in an async component can differ from the id in the HTML of the server. The patch marks the boundary when hydration starts, and in `setup()` only when the component does not hydrate. It changes `dist/runtime-vapor.esm-bundler.js`, the build that Vite bundles for the browser. The [reproduction](https://github.com/Hebilicious/vue-vapor-async-useid-repro) shows the bug. Vue tracks it in [issue 16537](https://github.com/vuejs/core/issues/16537), and [pull request 16538](https://github.com/vuejs/core/pull/16538) fixes it.
- [`@vue__server-renderer@3.6.0-rc.17.patch`](https://github.com/Hebilicious/vaporpress/blob/main/patches/@vue__server-renderer@3.6.0-rc.17.patch): `ssrGetDirectiveProps` calls `getSSRProps` only when a directive is not a function. A Vapor directive is always a function, so the server skips the SSR props of such a directive. The patch calls `getSSRProps` on each directive that has it. The [reproduction](https://github.com/Hebilicious/vue-vapor-ssr-directive-repro) shows the bug, and [pull request 4](https://github.com/Hebilicious/core/pull/4) proposes the fix.

When a Vue release has a fix, remove its patch and its entry in `patchedDependencies`.

## Use

A site is a folder with a Vite configuration, an app module and a folder of pages:

```text
my-site/
├── vite.config.ts
├── src/
│   ├── app.ts          # defineSite: the layout, the title and the head of each page
│   ├── Layout.vue      # the layout of the site, with <RouterView />
│   └── links.data.ts   # data that the build reads once
└── pages/
    ├── index.vue       # the homepage: a component of the site, not Markdown
    ├── 404.md          # the page for every path that has no page
    └── guide/
        ├── index.md    # /guide/
        └── setup.md    # /guide/setup/
```

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { vaporpress } from "vaporpress/vite";

export default defineConfig({
  plugins: vaporpress({ root: fileURLToPath(new URL(".", import.meta.url)), app: "src/app.ts" }),
});
```

```ts
// src/app.ts
import { defineSite } from "vaporpress/client";
import Layout from "./Layout.vue";

export default defineSite({
  layout: Layout,
  title: (page) => (page.title === "" ? "My site" : `${page.title} | My site`),
  head: (page) => [{ tag: "meta", attrs: { name: "description", content: page.description ?? "" } }],
});
```

```vue
<!-- src/Layout.vue -->
<script setup lang="ts" vapor>
import { RouterView, usePage } from "vaporpress/client";

const page = usePage();
</script>

<template>
  <nav><a href="/">Home</a> <a href="/guide/">Guide</a></nav>
  <aside><a v-for="heading in page.headings" :key="heading.slug" :href="`#${heading.slug}`">{{ heading.title }}</a></aside>
  <main><RouterView /></main>
</template>
```

`vite` serves the site with live reload. `vite build` writes the static site into `dist/`: one HTML file for each page, at `<path>/index.html`, and `404.html`.

Write the layout and the homepage of the site as its own components. Import `RouterView` and `usePage` from the framework. Then add the parts that the site needs, such as a highlighter in `markdown.highlight`, data modules, and `extraPages`.

## Conventions

| Convention | Rule |
| --- | --- |
| Pages | Each `.md` and `.vue` file in the folder of the pages (`pages/` by default) is a route, as [the file-based routing of Vue Router](https://router.vuejs.org/file-based-routing/) names it. `index` is the folder itself. The URL of a page ends with a slash: `pages/guide/setup.md` is `/guide/setup/` |
| Files that are not pages | `exclude` lists globs of files in the folder of the pages that are not routes, relative to that folder |
| Pages from other folders or generated data | `extraPages` (and the `pages` field of a plugin) adds pages from files elsewhere (`{ path: "/spec/catalog", file: "/abs/spec/catalog.md" }`), virtual Markdown pages (`{ path, markdown, watch? }`), or virtual Vapor component pages (`{ path, component, props?, page, markdown?, watch? }`) with no file written to disk |
| 404 | `pages/404.md` (or `404.vue`) is written to `404.html`, and the browser shows it for every path that has no page |
| Links | A plain `<a href="/guide/">` changes the page in the browser. A Markdown link needs no component. The browser loads the link itself when it opens in a new tab or window, goes to another origin, has `download`, or leads to a path that has no page, such as `/llms.txt` |
| Page data | `usePage()` gives the page on screen: `path`, `title`, `description`, `frontmatter` and `headings`. A Markdown page gets them from its frontmatter and its headings. A `.vue` page gives its own with `defineOptions({ __page: { title, description } })`. `title` is required. `frontmatter` and `headings` are optional, and are `{}` and `[]` when the page does not give them |
| Data at build time | A module whose name ends with `.data.ts` exports a loader as its default export, from `defineLoader`. The build runs the loader and gives the importer `data`, the JSON result. The browser gets the data, not the loader or what it imports |
| Head | `title(page)` and `head(page)` of `defineSite` write the title and the elements of the head that change with the page. The server writes them in each HTML file, and the browser replaces them after each page change. `headHtml` adds HTML that every page has, such as the icon |
| Images | An image in Markdown with a local file, such as `![A diagram](diagram.png)`, gets WebP files at several widths in `srcset`, and its `width` and `height`. A component imports an image with `?image`. See [Images](#images) |
| Components | Every `.vue` file compiles in Vapor mode, with or without the `vapor` attribute. Vite resolves one copy of `vue` and `vue-router` for the site and the framework. The router registers no global component: import `RouterView` from `vaporpress/client`, and write plain links. The `RouterLink` and `RouterView` of Vue Router render virtual DOM, so the framework removes their registration from `app.use(router)` |
| Lazy layouts | `defineLazyLayout(loader, usedBy)` gives a layout in a chunk of its own, for the pages for which `usedBy(page)` is true. See [Lazy layouts](#lazy-layouts) |
| Search | With `search: true`, the build indexes the content of each built page. A page marks its content with the attribute `data-search`, and an element inside it with `data-search-ignore` to leave it out. A page without `data-search`, such as the 404 page, is not in the index. See [Search](#search) |
| Scripts on the content | `onPageUpdated(fn)` runs `fn` each time the content of a page is in the DOM: after hydration, and after each page change. Use it to start the behaviors of static HTML, such as a code explorer |

### Markdown pages

A Markdown page is a Vue component. It can have frontmatter, a `<script setup>` block, `<style>` blocks, and components, which it writes as HTML tags. Leave a blank line around Markdown in a component:

````md
---
title: Setup
description: How to set up the tool.
---

<script setup>
import Callout from "../../src/Callout.vue";
</script>

# Set up the tool

<Callout kind="tip">

Install it with **pnpm**.

</Callout>

```sh
pnpm add the-tool
```
````

- `page.file` is the file of the page, relative to the root of the site, for example for an "Edit page" link.
- The title is `title` of the frontmatter, or the text of the first `h1`.
- Each heading gets an id: the slug that GitHub writes, or `{#id}` after the text. The headings of the levels in `headingLevels` (2 and 3 by default) are in `page.headings`, for the table of contents.
- Vue does not compile code: `{{` in a code block or in inline code is text. A `<script>` or `<style>` tag in a code block is text too, not a block of the page.
- `{{ expression }}` in the text of a page is a Vue interpolation.
- A plain `<script>` block can export names, but it cannot have a default export.

### Images

The build converts each PNG, JPEG, WebP, AVIF and TIFF image that a page uses, with [sharp](https://sharp.pixelplumbing.com):

- It writes WebP files at the widths 480, 800, 1200, 1600 and 2400 pixels that are smaller than the image, and one at the width of the image. The `srcset` of the image lists them, so the browser loads the smallest file that fills the space on the screen.
- It writes the `width` and the `height` of the image, so the page keeps the space of the image before the image loads, and the content does not move.
- `sizes` is `(min-width: <width>px) <width>px, 100vw`: the image is never wider than its own width, or than the window.
- In Markdown, an image of a local file gets these attributes. The path finds the file as a Markdown reader finds it:

  | Path | File |
  | --- | --- |
  | `diagram.png`, `./diagram.png` | Next to the page |
  | `../images/diagram.png` | Relative to the folder of the page |
  | `/diagram.png` | In the public folder of Vite (`public/`) |

  When the file does not exist, the build fails with the path that it looked for. A URL, such as `https://example.com/diagram.png`, an SVG file and a GIF file keep their `src`.
- The first image of a page loads at once, because it can be the largest element on the screen. Each other image has `loading="lazy"`, and loads when it comes near the screen. Every image has `decoding="async"`.
- A component imports an image with `?image`. The import gives the attributes of the `<img>` element:

```vue
<script setup lang="ts">
import hero from "./hero.png?image"; // { src, srcset, sizes, width, height }
</script>

<template>
  <img v-bind="hero" alt="The hero" fetchpriority="high" />
</template>
```

For the type of the import, add `/// <reference types="vaporpress/image" />` to a declaration file of the site.

The files go to `node_modules/.vaporpress/images/`, under a name from the content of the image and the options, so a second build converts only the new images. The dev server converts them too. The option `images` of the Vite plugin sets the widths and the quality, or turns the conversion off:

| Option | Default | Use |
| --- | --- | --- |
| `widths` | `[480, 800, 1200, 1600, 2400]` | The widths of the WebP files, in pixels |
| `quality` | `80` | The quality of the WebP files, from 1 to 100 |

`markdown` options:

| Option | Use |
| --- | --- |
| `transformSource(source, file)` | Changes the source before it is parsed, for example to expand a component into Markdown at build time |
| `highlight(code, language, meta)` | Returns the HTML of a code block, for example from Shiki. `meta` is the text after the language, such as `title="a.ts"`. [The Markdown of a page](../core/README.md#the-markdown-of-a-page) tells the markup that keeps the title in the Markdown |
| `slugify(text)` | The id of a heading from its text |
| `headingLevels` | The levels of the headings in `page.headings` |
| `mdastPlugins`, `hastPlugins` | [Sätteri plugins](https://satteri.bruits.org/docs/plugins/), on the Markdown tree and on the HTML tree |

## Design tokens

A site gets design tokens from [cssforge](https://github.com/Hebilicious/cssforge) through its Vite plugin, `@hebilicious/cssforge-unplugin`. Add the plugin next to the plugins of the framework, and import its stylesheet in the app module:

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import cssforge from "@hebilicious/cssforge-unplugin/vite";
import { defineConfig } from "vite";
import { vaporpress } from "vaporpress/vite";

export default defineConfig({
  plugins: [
    cssforge({ config: fileURLToPath(new URL("cssforge.config.ts", import.meta.url)) }),
    vaporpress({ root: fileURLToPath(new URL(".", import.meta.url)), app: "src/app.ts" }),
  ],
});
```

```ts
// src/app.ts
import "virtual:cssforge.css";
```

The build writes the tokens into the stylesheet of the site. In the dev server, a change to `cssforge.config.ts`, or to a module that it imports, updates the tokens on the page through hot module replacement, with no restart. For the type of the import, add `/// <reference types="@hebilicious/cssforge-unplugin/client" />` to a declaration file of the site. Import the module from a script: a CSS `@import` cannot load it.

## Lazy layouts

A layout that only some pages use can be a chunk of its own, so the other pages do not load it. For example, the homepage of a site often has a layout of its own, and does not need the layout of the docs:

```vue
<!-- src/Layout.vue -->
<script lang="ts">
import { defineLazyLayout } from "vaporpress/client";

const DocsLayout = defineLazyLayout(() => import("./DocsLayout.vue"), (page) => page.path !== "/");
</script>

<script setup lang="ts" vapor>
import { computed } from "vue";
import { RouterView, usePage } from "vaporpress/client";

const page = usePage();
const home = computed(() => page.value.path === "/");
</script>

<template>
  <RouterView v-if="home" />
  <DocsLayout v-else />
</template>
```

- Call `defineLazyLayout` once, when its module loads: in a plain `<script>` block, or in a module of its own. The router then knows the layout before the first page. A call in `<script setup>` or in any other `setup` throws an error, because it would add a layout for each render.
- Before each page change to a page for which `usedBy(page)` is true, the router loads the chunk of the layout. Then the layout renders in the same task that removes the page before it, so no frame shows an empty page. The first page of a visit waits for it too, so the layout hydrates with the app, and the render on the server waits for it.
- `usedBy(page)` must be true for each page that shows the layout. For a page that shows it while `usedBy` is false, the layout renders nothing until its chunk loads.
- Add the module to `preload(page)` for the same pages, so the HTML of such a page preloads the chunk, and a link to the page fetches it ahead.
- When the chunk does not load, the page change loads the page as a new document, as for the chunk of a page. See [Page changes](#page-changes).

`defineVaporAsyncComponent` of Vue renders nothing until it has loaded its chunk, also when another import loaded the module already. So a page change to a layout from `defineVaporAsyncComponent` removes the page before it, and the browser can paint the empty page before the layout comes.

## Plugins

A plugin adds to the build, to the dev server and to the page: files from the built pages, server routes, and code that runs in the page. Give the plugins of the site to the option `plugins`:

```ts
export default defineConfig({ plugins: vaporpress({ app: "src/app.ts", plugins: [myPlugin] }) });
```

- The `vaporpress` package turns on its default plugins: [`acidcat`](#agents) and [`site-files`](#site-files). `disablePlugins` turns a default plugin off by its name: `vaporpress({ app: "src/app.ts", disablePlugins: ["acidcat"] })`.
- A plugin of the site with the name of a default plugin replaces that default plugin, for example to give it options.
- The server routes of the plugins build into a web-standard fetch handler. An adapter packages it for a platform. A site with no server route is a static site.

[The README of `@vaporpress/core`](../core/README.md) tells how to write a plugin and an adapter.

## Agents

The default plugin `acidcat` ([`@vaporpress/acidcat`](../acidcat/README.md)) gives the pages of the site to agents, with no configuration:

- The capabilities `site.pages.list`, `site.pages.read` and `site.pages.search`, over WebMCP in the page, over MCP at `/mcp`, and over HTTP at `/api/capabilities/<id>`.
- The discovery files: `/.well-known/api-catalog`, `/.well-known/ai-catalog.json` and `/.well-known/mcp/server-card.json`, and a redirect from `/api` to `/api/capabilities`.
- The Markdown of a page for a request with `Accept: text/markdown`, and [the `Link` header](../acidcat/README.md#the-link-header) on an HTML page.
- At build time, `/content.json`, which the WebMCP tools read.

The routes need an adapter. A static host serves only the files and the WebMCP tools.

The plugin [`site-files`](#site-files) writes `llms.txt`, `llms-full.txt` and the Markdown of each page.

To add a capability, write a module of capabilities, and give it to the plugin: [A capability of the site](../acidcat/README.md#a-capability-of-the-site) shows the module and the Vite configuration. To serve agent skills over MCP and with [Agent Skills discovery](../acidcat/README.md#agent-skills-discovery), or to set the name and the version of the MCP server, give them to the plugin: see [The MCP server](../acidcat/README.md#the-mcp-server). To set the documentation links and the entries of the AI Catalog, see [The discovery documents](../acidcat/README.md#the-discovery-documents). To turn the plugin off, use `disablePlugins: ["acidcat"]`. The build then has no agent route, no agent file and no agent script.

## Site files

The default plugin `site-files` writes the files that a search engine, a social network and an agent read. It takes them from the rendered pages, so a site does not write them.

Give the public URL of the site to the option `site` of `vaporpress`:

```ts
// vite.config.ts
import { vaporpress } from "vaporpress/vite";

export default defineConfig({
  plugins: vaporpress({ app: "src/app.ts", site: "https://docs.example.com" }),
});
```

Without `site`, the plugin writes only `robots.txt` with no `Sitemap:` line, `llms.txt`, `llms-full.txt` and the Markdown of each page.

To give options to the plugin, give a new instance of it to `plugins`. The plugin of the site has the name `site-files`, so it replaces the default plugin: `plugins: [siteFiles({ strict: true })]`.

| Option | Default | Use |
| --- | --- | --- |
| `card({ page, name })` | a dark card with the name of the site, the title and the description of the page | Returns the SVG of the social card of a page. `name` is the title of the homepage. The default card omits `name` when the title of the page equals `name` |
| `fonts` | none | Font files (paths relative to the root of Vite, or absolute) or `Uint8Array` buffers in TTF, OTF or WOFF2 format for rendering social cards. See [Social cards](#social-cards) |
| `cards` | `true` | With `false`, the build renders no social card, and a page with no other image has no image tags. See [Social cards](#social-cards) |
| `image` | none | A module, relative to the root of Vite, that gives the image and the alt text of the social card of a page. See [Social cards](#social-cards) |
| `contentSignal` | none | The values of the `Content-Signal` line of `robots.txt`, such as `{ search: true, "ai-input": true, "ai-train": false }` |
| `llmsSections` | none | The heading of each section of `llms.txt`, by the prefix of the section. See [`llms.txt`](#llmstxt) |
| `strict` | `false` | The build fails when the check of the head finds a problem |

The build writes these files into the folder of the build. The dev server serves them too:

| File | Content | Needs `site` |
| --- | --- | --- |
| `/sitemap-index.xml`, `/sitemap-0.xml` | The absolute URL of each page, except the 404 page. Each URL ends with a slash. A sitemap holds 50,000 URLs at most, so a larger site gets `/sitemap-1.xml` and more | Yes |
| `/robots.txt` | `User-agent: *`, `Allow: /`, the `Content-Signal` line, and `Sitemap:` with the URL of `/sitemap-index.xml` | Only for the `Sitemap:` line |
| `/og/<path>.png` | The social card of each page whose `og:image` or `twitter:image` element points to it, a PNG file of 1200 by 630 pixels: `/og/index.png` for `/`, `/og.png` for `/index/`, `/og/guide/setup.png` for `/guide/setup/` | Yes |
| `<path>/index.md` | The Markdown of each page, such as `/guide/index.md`. [The Markdown of a page](../core/README.md#the-markdown-of-a-page) tells how the plugin makes it | No |
| `/llms.txt` | The file of [llmstxt.org](https://llmstxt.org). See [`llms.txt`](#llmstxt) | No |
| `/llms-full.txt` | The Markdown of every page, in one file | No |

A file in the public folder of Vite (`public/`) replaces the file that the plugin writes: `public/robots.txt`, `public/llms.txt`, and `public/sitemap*.xml` for the two sitemap files.

### `llms.txt`

`llms.txt` has these parts, in this order:

1. The summary of the site: the title of the homepage as an `h1`, its description as a quote, then the Markdown of the homepage up to its first `##` heading at the top level, outside a quote, a list or a code block. The Markdown of the homepage comes from its file in `pageMarkdownFiles` when it has one. An `h1` of the homepage that repeats its title is not in the summary. Other content before the first `##` heading stays, such as the text of a hero section. Write the introduction of the site before the first `##` heading of the homepage.
2. One list for each section of the site, in the order of the pages. A section holds the pages whose URL starts with the same first segment, such as `/guide/` and `/guide/setup/`. Its heading is the value of its prefix in the option `llmsSections`, such as `siteFiles({ llmsSections: { "/guide/": "Guides" } })`. Without a value, the heading is the title of its index page, such as the page `/guide/`, or else the segment. The index page comes first. The homepage is in no list. Each item links to the Markdown of the page, with its description.
3. The `llms` section of each plugin, in the order of the plugins, such as the links of [`acidcat`](#agents) to its MCP server and its HTTP API. To add a section of the site, give a plugin with only `name` and `llms` to `plugins`: `definePlugin({ name: "llms-links", llms: "## Links\n\n- [Repository](https://github.com/me/docs)" })`.
4. `## Optional`, with the link to `llms-full.txt`.

With `site`, each relative link is absolute, also in the sections of the plugins: `/guide/index.md` and `./guide/index.md` both become `https://docs.example.com/guide/index.md`, relative to the root of the site, where `llms.txt` is.

### The head of each page

With `site`, the plugin adds these elements to the head of the HTML of each page. Crawlers and social cards read them there. The browser does not get the code of these elements, so a page change in the browser removes them:

| Element | Value |
| --- | --- |
| `<link rel="canonical">`, `og:url` | The absolute URL of the page. For the 404 page, it is `/404`, the URL of the page itself, and not the URL that has no page |
| `og:title`, `og:description` | The title and the description of the page. A page with no description has no `og:description` |
| `og:image`, `twitter:image` | The absolute URL of the image of the page: `image` in its frontmatter, the image of the `image` module, or its social card. The 404 page has no social card. A page with no image has none of the image elements |
| `og:image:width`, `og:image:height` | `1200` and `630`, for a generated social card |
| `og:image:alt`, `twitter:image:alt` | The alt text of the image of the `image` module, or for a generated social card the title and the description of the page (`<title> — <description>`, or `<title>` when the page has no description) |
| `og:type` | `website` |
| `twitter:card` | `summary_large_image`, for a page with an image |

When `head(page)` of the site gives an element with the same `rel`, `property` or `name`, the plugin does not add its own. When `head(page)` gives `og:image`, the plugin also omits `og:image:width`, `og:image:height` and `og:image:alt` (and omits `twitter:image:alt` when `head(page)` gives `twitter:image`).

### Social cards

The build renders the card of each page from an SVG. It renders the card of a page only when the `content` of the `og:image` or the `twitter:image` element of the page points to the card. Other text in the head that names the card does not count. So a page gets no card when another image replaces it in both elements:

- `image` in the frontmatter of the page. Its `og:image` is the URL of that image, relative to `site`.
- An image from the `image` module.
- An `og:image` element and a `twitter:image` element from `head(page)` of the site.

When `head(page)` of the site gives only `og:image`, the plugin adds `twitter:image` with the URL of the card, so the build still renders the card. Give `twitter:image` too, or turn the cards off, to get no card.

The cards go to `node_modules/.vaporpress/og/`, under a name from the content of the SVG and the fonts, so a second build renders only the cards that changed.

With no `fonts` option, the build renders the SVG with [sharp](https://sharp.pixelplumbing.com) and the fonts of the system, through the generic family `sans-serif`. To render cards with the fonts of the site, pass TTF, OTF or WOFF2 files (relative to the root of Vite, or absolute) or `Uint8Array` buffers to `fonts`:

```ts
import { fileURLToPath } from "node:url";

const escape = (text: string) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

siteFiles({
  fonts: [
    fileURLToPath(import.meta.resolve("@fontsource/inter/files/inter-latin-400-normal.woff2")),
    fileURLToPath(import.meta.resolve("@fontsource/inter/files/inter-latin-700-normal.woff2")),
  ],
  card: ({ page, name }) => `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#fff"/><text x="80" y="300" font-family="Inter" font-size="64" font-weight="700">${escape(page.title)}</text><text x="80" y="560" font-family="Inter" font-size="32">${escape(name)}</text></svg>`,
});
```

With `fonts`, the build renders the SVG with `@resvg/resvg-js` and loads only those fonts, so cards render the same on a local machine, in CI and in Cloudflare Workers Builds without installing system fonts. Pass one static font file for each weight (such as regular and bold), because `@resvg/resvg-js` renders a variable font at its default weight. The default card maps `sans-serif` to the first font in `fonts`, and omits `name` when the title of the page equals the title of the homepage. The SVG is XML, so escape the text that it takes from the page. The build resizes an SVG of another size to 1200 by 630 pixels.

To give an image of your own to a group of pages, such as one image for each section of the site, write a module whose default export takes a page and returns `{ src, alt }`, or `undefined` for the card of the plugin. `src` is relative to `site`, or absolute. The head of the page then has `og:image`, `og:image:alt`, `twitter:image` and `twitter:image:alt`. The module runs on the server and in the browser, as the other elements of the head:

```ts
// src/card-image.ts
import type { PageImage } from "vaporpress/vite";

const cardImage: PageImage = (page) => {
  if (page.path.startsWith("/guide/")) return { src: "/og/guide.jpg", alt: "The guide: install, write and deploy a site." };
  return { src: "/og/home.jpg", alt: "The home of the site." };
};

export default cardImage;
```

```ts
siteFiles({ image: "src/card-image.ts", cards: false });
```

With `cards: false`, the build renders no card, whatever the head of a page holds. A page for which the module returns `undefined`, and that has no `image` in its frontmatter, then has no `og:image`, no `twitter:image` and no `twitter:card`.

### The check of the head

After the render, the build checks the head of each page, except the 404 page. It prints one warning for each page with a problem, with the path of the page and what is missing: the title, or a `meta` element with the name `description` and some content. It also prints a warning when `vaporpress` has no `site`. With `strict: true`, the build fails with these lines.

To turn the plugin off, use `disablePlugins: ["site-files"]`. The build then writes none of these files and adds none of these elements.

## Behaviors

`vaporpress/behaviors` gives the logic of the controls that most documentation sites have, with no markup and no styles: each site keeps its own HTML, CSS and policy, and calls these functions. They use only the DOM, so a site can also run them in an inline script before any module script, for example to make a search button respond at once. Each behavior is a module of its own, so the bundler puts each in the chunk of the page or the component that uses it.

| Export | Use |
| --- | --- |
| `copyCodeOnClick({ button, code, copied })` | Copies the text of a code block when the reader clicks its copy button, and gives the button `data-copied` for two seconds |
| `observeActiveHeading(headings, line, change)` | Calls `change` with the id of the last heading above a line under the top of the window, each time it changes. It reads no layout |
| `isSearchShortcut(event)`, `isTextField(target)` | Control+K or Command+K anywhere, or `/` outside a text field |

```ts
import { copyCodeOnClick } from "vaporpress/behaviors";

copyCodeOnClick({ button: ".copy-code", code: (button) => button.parentElement?.querySelector("pre code") });
```

vaporpress has no behavior for dialogs or tabs. Use the components of a library of Vapor components, such as `JokiDialog` and `JokiTabs` of joki-ui, and its inline script, such as `openDialogOnInput` and `selectTabsOnInput` of `joki-ui/early`.

### A control that answers before hydration

On a slow phone, the app of a page hydrates some seconds after the first paint. A control that needs the app does nothing until then. A control can answer at once when its HTML and its CSS are in the page, and when an inline script gives it its behavior:

1. The server renders the control, closed, in the HTML of each page: for example, a component that always renders its `<dialog>`, such as the `JokiDialogContent` of [joki-ui](https://www.npmjs.com/package/joki-ui).
2. `inlineScript(file)` of `vaporpress/vite` bundles a module into an inline `<script>`. Give it to `headHtml`, or add it to some pages with `transformHtml`. The script runs while the HTML parses, before any module script.
3. The module calls a function that uses only the DOM, such as `openDialogOnInput` of `joki-ui/early`. The function changes only the DOM, so the component reads its state from the DOM when it hydrates.
4. When the component hydrates, it takes what the reader did. `fieldValueBeforeHydration(selector)` of `vaporpress/client` gives the text of a field in the HTML, for the ref of its `v-model`, which writes the value of the ref into the field when it hydrates. A `JokiDialog` adopts a dialog that is open when it hydrates: its `v-model:open` becomes `true`, so the app takes the open dialog into its state, for example as an entry of the history, and the focus and the text stay as they are.

```ts
// src/search-input.ts, in an inline script of each page
import { openDialogOnInput } from "joki-ui/early";
import { isSearchShortcut } from "vaporpress/behaviors";
import { preloadSearchIndex } from "vaporpress/search";

openDialogOnInput({
  control: ".search-button",
  dialog: "#search",
  shortcut: isSearchShortcut,
  opened: (dialog) => {
    dialog.querySelector("input")?.focus();
    preloadSearchIndex();
  },
});
```

```ts
// vite.config.ts
import { inlineScript, vaporpress } from "vaporpress/vite";

const searchScript = await inlineScript(fileURLToPath(new URL("src/search-input.ts", import.meta.url)));
export default defineConfig({ plugins: vaporpress({ app: "src/app.ts", search: true, headHtml: searchScript }) });
```

The component of such a control hydrates with the page. So its code is in the scripts that the page loads at once. No chunk loads on the first click.

## Search

The framework gives the index and the engine of a search. The site gives the dialog, in its own style.

- The build reads the HTML of each page after `transformHtml`, takes the content of the element with `data-search`, and splits it into one section for each heading: the title of the heading, the titles of the headings above it, and the text under it. The first heading of a page is the section of the page itself.
- It writes the index to `assets/search.<hash>.json` and names it in a meta element of the head of each page. The browser keeps the file for as long as its name does not change.
- The dev server makes the index from the pages that it renders, at `/@vaporpress/search.json`.

```ts
import { loadExcerpt, loadSearch, markText } from "vaporpress/search";

preloadSearchIndex(); // starts the download of the index at a low priority, with no script, for example in an inline script
const search = await loadSearch(); // loads the engine and the index once
const results = search.search("catalog"); // [{ id: "/guide/catalog/#writing-a-catalog", title, titles, terms, score }]
const html = await loadExcerpt(results[0].id); // the content under the heading, from the HTML file of the page
const title = markText(results[0].title, results[0].terms); // HTML, with each match in <mark>
```

The search finds words by prefix, and with one wrong letter in five. A match in a title counts four times as much as a match in the text.

## Page changes

| Part | Behavior |
| --- | --- |
| A chunk for each page | Each route imports its page dynamically |
| Prefetch | When the browser is idle, the router finds each link in view, and a `prefetch` link fetches the chunk of its page at a low priority. The browser runs none of it until the page change. Each page names the chunks of every page in a JSON element at the end of its body: the chunk of the page, the chunks that it imports, and the chunks of the modules of `preload(page)`. A link under the pointer, under a finger or with the focus loads its page at once, so the page change does not wait |
| Links | A click on a link changes the page with `router.push`. A link to a hash of the same page, such as a skip link, moves the focus to its target. The next Tab goes on from there, as in the browser |
| A failed page change | Each page is a static HTML file. When a page change fails, the browser loads the page as a new document. A page change fails, for example, when the chunk of the page or of its layout does not load, when a deploy removed the chunks that an open tab knows, or when a guard of the site fails. When the first page of a visit fails, the HTML from the server stays on the screen, and its links load new documents |
| Scroll | The router keeps the position when only the query changes, restores the position of a page that the reader comes back to, goes to the heading of a hash, or goes to the top. For a fixed header, set `scroll-padding-top` on `html` to the height of the header. `scrollBehavior` of `defineSite` replaces this |
| Head | The server writes the title and the elements of the head that change with the page. The browser replaces them after a page change |

### The lean chunk of the first page

On the first page of a visit, the script of the page does not hold the static HTML of the page, because the HTML file holds it already. The build writes a second, lean chunk of each page, with no static HTML. The HTML file of a page names its lean chunk, and the page hydrates from it. A page change loads the full chunk, which has the HTML.

- A template stays out of the lean chunk only when hydration always meets it: when the `setup` of the component always renders it.
- A template in a callback keeps its HTML: a branch of `v-if` or `v-else` that the server may not render, an item of `v-for` that comes later, or the content of `<Teleport>`.
- A template in a slot keeps its HTML too, because the compiled page does not tell when the component calls the slot. A component can render a slot only after a click, or never.
- The option `alwaysRenderSlots` names the components that render each slot each time that they render. A template in a slot of such a component stays out of the lean chunk when the slot is not under a condition and the component itself always renders. The build matches the name that the page imports the component with.
- A component that renders a slot more than once can be in `alwaysRenderSlots`: each copy takes its own DOM while the page hydrates, and later copies clone the template that hydration kept.
- Do not name a component that renders a slot zero times at hydration and renders it later. Its template is empty in the lean chunk, so it renders nothing.

## API

| Import | Export | Use |
| --- | --- | --- |
| `vaporpress/vite` | `vaporpress(options)` | The Vite plugins: Markdown pages, Vue in Vapor mode, routes from files, data modules, the dev server and the static build |
| | `definePlugin(plugin)`, `VaporpressPlugin`, `RouteHandler` | A plugin of the site. See [Plugins](#plugins) |
| | `acidcat(options)`, `defaultPlugins` | The default plugin for agents, and the list of the default plugins. See [Agents](#agents) |
| | `readSkill(directory)`, `readSkills(directory)` | For the option `skills` of `acidcat`. See [The MCP server](../acidcat/README.md#the-mcp-server) |
| | `siteFiles(options)` | The default plugin that writes the sitemap, `robots.txt`, `llms.txt`, the Markdown of each page and the social card of each page with no other image, and adds the head links. See [Site files](#site-files) |
| | `inlineScript(file)` | Bundles a module and its imports into one inline `<script>` element, for the head of a page. See [A control that answers before hydration](#a-control-that-answers-before-hydration) |
| `vaporpress/client` | `defineSite(site)` | The site: `layout`, `title`, `head`, `scrollBehavior` and `enhance({ app, router })` |
| | `RouterView` | Shows the page of the current route. It is a Vapor component, so the site loads no virtual DOM renderer |
| | `defineLazyLayout(loader, usedBy)` | A layout in a chunk of its own, which the router loads before a page change to a page that uses it. See [Lazy layouts](#lazy-layouts) |
| | `usePage()` | The data of the page on screen |
| | `onPageUpdated(fn)` | Runs `fn` each time the content of a page is in the DOM |
| | `prefetchPage(router, path)` | Loads the chunk of a page before the reader goes to it |
| | `fieldValueBeforeHydration(selector)` | The text of a field that the reader typed before hydration, for the ref of its `v-model`. See [A control that answers before hydration](#a-control-that-answers-before-hydration) |
| | `Router` | The type of the router of the site, from Vue Router |
| | `SiteEnhance` | The type of `enhance` of `defineSite`, and of the default export of the `enhance` module of a plugin |
| `vaporpress/data` | `defineLoader({ load, watch })`, `LoadedData` | A module of data that the build reads once |
| `vaporpress/behaviors` | `copyCodeOnClick`, `observeActiveHeading`, `isSearchShortcut`, `isTextField` | The logic of copy buttons, the table of contents and the keys of a search, with no markup and no styles. See [Behaviors](#behaviors) |
| `vaporpress/search` | `loadSearch()`, `SiteSearch`, `SearchResult` | Loads the engine and the index of the site, once. `search(query, limit)` gives the sections that match, best first |
| | `preloadSearchIndex()` | Starts the download of the index at a low priority, so that `loadSearch` takes it from the cache. It loads no script |
| | `loadExcerpt(id)`, `sectionHtml(document, id)` | The HTML of the content of a section, with no `id` and no reference to an id, so it can show in another page |
| | `markText(text, terms)`, `markTerms(html, terms)` | HTML with each match of the terms in `<mark>` |
| `vaporpress/image` | — | The type of an import with `?image`, for a declaration file of the site |
| `vaporpress/acidcat` | `defineCapability`, `defineCapabilities`, `agentTarget`, `ok`, `fail` | A capability of the site for agents. See [A capability of the site](../acidcat/README.md#a-capability-of-the-site) |
| `vaporpress/markdown` | `compileMarkdown(source, file, options)`, `githubSlug`, `hastText`, `defineHastPlugin`, `defineMdastPlugin` | The Markdown compiler, for tools that need the page of a file outside the build, such as a search index |

`vaporpress` options:

| Option | Default | Use |
| --- | --- | --- |
| `root` | the folder where Vite runs | The folder of the site |
| `app` | — | The module whose default export is the result of `defineSite`, relative to `root` |
| `pages` | `"pages"` | The folder of the pages |
| `exclude` | none | Globs of files in the folder of the pages that are not pages |
| `extraPages` | none | A function that returns pages from files in other folders, virtual Markdown pages, or virtual component pages |
| `markdown` | — | See [Markdown pages](#markdown-pages) |
| `pageMarkdownFiles` | none | The Markdown file of a page, by the URL of the page, relative to `root`. See [The Markdown of a page](../core/README.md#the-markdown-of-a-page) |
| `lang`, `headHtml` | `"en"`, none | The language of each page, and the HTML that the head of every page has |
| `search` | `false` | Writes the search index of the built pages. See [Search](#search) |
| `transformHtml(html, page, { files })` | none | Changes the HTML file of each page before the build writes it. The search index and the plugins, such as the Markdown of each page, read the HTML that it returns. The Markdown of a page with a file in `pageMarkdownFiles` comes from that file. `files` lists the path of each file of the client build, for example to preload a font |
| `preload(page)` | none | The modules, relative to `root`, that a page needs at once but that the site loads with a dynamic import, such as a [lazy layout](#lazy-layouts). The HTML of the page preloads their chunks, and a link to the page fetches them ahead with the chunk of the page. The build fails when a module has no chunk of its own |
| `scripts` | `"module"` | How each built page starts its scripts. `"module"` writes a module script for the entry and a `modulepreload` link for each chunk that the page needs. `"after-paint"` writes a `<link rel="preload" as="script" crossorigin>` for each of these chunks and one small inline script. The inline script imports the entry after the first paint, or at the `load` event if that comes first. It imports the entry at once on a hidden page or in a browser with no paint timing, and when the back-forward cache restores the page. The browser fetches each chunk with the HTML, and paints the HTML of the server before it runs the scripts. Lighthouse counts no preload in a chain of critical requests, so with inline CSS the page passes the audit "Network dependency tree". The dev server ignores this option |
| `images` | `{}` | The widths and the quality of the image service, or `false` to keep each image as it is. See [Images](#images) |
| `afterBuild(outDir)` | none | Runs after the build has written every page, for example to write more files |
| `vue` | — | Options for `@vitejs/plugin-vue` |
| `site` | none | The public URL of the site, such as `https://docs.example.com`. The plugins read it. See [Site files](#site-files) |
| `plugins` | none | The plugins of the site. They come after the default plugins. A plugin with the name of a default plugin replaces it. See [Plugins](#plugins) |
| `disablePlugins` | none | The names of the default plugins to turn off |
| `alwaysRenderSlots` | none | The names of the components that render each slot that they get, each time that they render, such as the panels of tabs that keep a hidden panel in the HTML. The lean chunk of a page leaves out the static HTML of the slots that the page gives them. See [The lean chunk of the first page](#the-lean-chunk-of-the-first-page) |

The options of Vite apply too. With `build.cssCodeSplit: false`, Vite writes one stylesheet, and every page links it.

## Deploy

Run `vite build`, and serve `dist/` from a static host. `404.html` is the page for the paths that have no page.

When a plugin adds server routes, the site also needs an adapter for its platform:

- Cloudflare Workers: [`@vaporpress/cloudflare`](../cloudflare/README.md) puts the routes in a Worker and the pages in its assets, for `cf deploy --prebuilt` and `cf previews deploy --prebuilt`.

[The worker environment](../core/README.md#the-worker-environment) tells what the build gives to an adapter.

## Roadmap

- Built-in features: the subsets of the font faces.
- A skill that gives the checklist of the verification loop for a site.
