# @vaporpress/core

The framework of vaporpress, with no default plugins. A site installs `vaporpress`, which is this package with the default plugins of vaporpress turned on. [`packages/vaporpress/README.md`](../vaporpress/README.md) tells how to make a site. For links to headings in a plugin, see [Page changes](../vaporpress/README.md#page-changes).

This document is for the authors of plugins and of adapters. A plugin or an adapter installs the package from npm:

```sh
pnpm add @vaporpress/core
```

`vite` and `vue` are peer dependencies: the package uses the Vite and the Vue of the site.

## Plugins

A plugin is an object. A site gives its plugins to the `plugins` option of `vaporpress`:

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { definePlugin, vaporpress } from "vaporpress/vite";

const hello = definePlugin({
  name: "hello",
  enhance: fileURLToPath(new URL("src/enhance.ts", import.meta.url)),
  routes: [{ path: "/api/hello/:name", module: fileURLToPath(new URL("src/hello.ts", import.meta.url)) }],
  files: ({ pages }) => [{ path: "/pages.txt", content: pages.map((page) => `${page.url} ${page.page.title}`).join("\n") }],
});

export default defineConfig({
  plugins: vaporpress({ app: "src/app.ts", plugins: [hello] }),
});
```

| Field | Use |
| --- | --- |
| `name` | The name of the plugin. Two plugins cannot have the same name. `disablePlugins` turns a default plugin off with it |
| `pages(context)` | Pages that the plugin adds to the site: file pages (`{ path, file, markdown? }`), virtual Markdown pages (`{ path, markdown, watch? }`), or virtual Vapor component pages (`{ path, component, props?, page, markdown?, watch? }`). `context.root` is the folder of the site, and `context.site` is the option `site` of `vaporpress`. Virtual pages write no file to disk, and the dev server reloads a virtual page when a file in `watch` changes |
| `head` | A module whose default export is a `PluginHead` function: `(page, tags, context) => HeadTag[]`. `tags` are the elements that `head(page)` of the site and the plugins before it give. `context.site` is the option `site` of `vaporpress`. The function returns the elements to add to the head of the page. It runs on the server for each page, and the build writes its elements into the HTML of the page. In the build, the browser does not run it, so a page change in the browser removes its elements. The dev server renders each page in the browser, so in dev it runs in the browser |
| `enhance` | A module whose default export is a `SiteEnhance` function of `vaporpress/client`: `({ app, router }) => void`. It runs in the browser once, and on the server once for each page, before `enhance` of `defineSite` |
| `routes` | The routes of the `worker` environment: `{ path, module }`. `path` is a pathname pattern of `URLPattern`, such as `/api/:name`. The default export of `module` is a `RouteHandler`. See [The worker environment](#the-worker-environment) |
| `files(context)` | The files that the build writes into the folder of the build, and that the dev server serves: `{ path, content }`, where `path` is a URL such as `/llms.txt`. `context.pages` gives each page that the site renders: `url`, `page` (the data of `usePage()`: `path`, `title`, `description`, `frontmatter`, `headings` and `file`), `html`, the HTML of the page (in the build, the document after `transformHtml` of the site; in dev, the HTML of the layout for the page), `head`, the title and the elements of the head that change with the page, as HTML, `text`, the text of the content that the page marks with `data-search`, as the search indexes it, and `markdown`, the content of the file of the page in the option `pageMarkdownFiles`. `context.root` is the folder of the site, `context.site` is the option `site` of `vaporpress`, the public URL of the site, and `context.llms` lists the `llms` section of each plugin |
| `llms` | A Markdown section that the plugin `site-files` adds to `llms.txt`, after the lists of the pages, such as `"## For agents\n\n- [MCP server](/mcp): the pages of this site as MCP tools."` |
| `vite` | More Vite plugins, such as an adapter, or a virtual module that a route imports |

A route handler takes the request and a context. The context has three fields:

| Field | Value |
| --- | --- |
| `params` | The named groups of the path |
| `env` | The bindings of the platform, such as the `env` of a Cloudflare Worker. The adapter gives them. The type is `unknown`: check the value before you use it. In dev, it is `undefined` |
| `ctx` | The execution context of the platform, such as the `ctx` of a Cloudflare Worker, with `waitUntil`. The type is `unknown`. In dev, it is `undefined` |

The dev server runs the routes in Node, through the module runner of Vite. Node has no platform, so in dev a route gets no binding and no execution context.

```ts
// src/hello.ts
import type { RouteHandler } from "vaporpress/vite";

const hello: RouteHandler = (request, { params }) => Response.json({ hello: params["name"] });

export default hello;
```

A handler that returns `undefined` gives the request to the next route that matches. So a route such as `/*` can answer only some requests, for example the requests with `Accept: text/markdown`.

### The content of a page

`pageContent(html, options)` of `vaporpress/vite` gives the content of a page as a [hast](https://github.com/syntax-tree/hast) element, from the `html` of a rendered page. The search indexes the same content.

- The content is the element with the attribute `data-search`.
- It has no `script`, `style`, `template` and `noscript` elements, and no element with the attribute `data-search-ignore`.
- A page without `data-search` has no content: `pageContent` gives `undefined`, and the search leaves the page out. With `{ fallback: true }`, it gives the `<main>` element of the page instead, or the `<body>` element when the page has no `<main>`.

### The Markdown of a page

`pageMarkdown(page)` of `vaporpress/vite` gives the Markdown of a page of `context.pages`. The plugins `site-files` and `acidcat` use it, and a plugin that needs the Markdown of a page uses it too:

- A page that has a Markdown file in the option `pageMarkdownFiles` of `vaporpress`, such as `{ "/": "src/home.md" }`, uses the content of that file. Otherwise, a `FilePage` or `VirtualComponentPage` that sets `markdown` uses that string. The rules about the title and the description below apply to both. Use this for a page whose HTML gives poor Markdown, such as a designed homepage or a structured reference page. A page with neither follows the rules below. The build fails when `pageMarkdownFiles` names a URL that has no page.
- It converts [the content of the page](#the-content-of-a-page), with the fallback: the element with `data-search`, or `<main>`, or `<body>`. In the build, it reads the HTML after `transformHtml` of the site, so content that `transformHtml` adds is in the Markdown.
- It removes `svg`, `canvas`, `button`, `link` and `meta` elements, and each element with `aria-hidden="true"`.
- It removes each `a` element that has no text and no image after these rules, such as the permalink anchor of a heading: `<h2 id="install">Install<a href="#install" aria-label="Permalink to Install"></a></h2>` gives `## Install`. An `aria-label` is not content.
- It writes tabs as a sequence of panels. It removes each element with `role="tablist"` or `role="tab"`. Each element with `role="tabpanel"` starts with the label of its tab in bold, such as `**npm**`. The tab of a panel is the element with `role="tab"` whose `id` is in the `aria-labelledby` of the panel, or else whose `aria-controls` names the `id` of the panel. A hidden panel is in the Markdown too.
- It writes the title of a code frame before its code block, as inline code, such as `` `install.sh` ``. A code frame is a `figure` element with a `pre` child, and its title is the text of its `figcaption` child. A highlighter that gives a code block a title writes this markup:

  ```html
  <figure>
    <figcaption>install.sh</figcaption>
    <pre><code>npm install vaporpress</code></pre>
  </figure>
  ```

- It writes a callout as a quote: an `aside` element, or an element with `role="note"`.
- It writes the language of a code block after the opening fence, such as ` ```sh `. The language comes from the class `language-<language>` of the `code` element. With no such class, it comes from the attribute `data-language` of the `code` element, of its `pre` element, or of the code frame, in this order. Highlighters such as Shiki and Expressive Code write `data-language`.
- The Markdown starts with the first `h1` of the page, or with the title of the page. The description of the page follows as a quote.
- It converts each page once. Each plugin that asks for the same page gets the same string.

### The site-files plugin

`siteFiles(options)` of `@vaporpress/core/vite` is the plugin that writes the sitemap, `robots.txt`, `llms.txt`, `llms-full.txt`, the Markdown of each page and the social card of each page with no other image, and adds the canonical link and the Open Graph tags to the head. The `vaporpress` package turns it on. [Site files](../vaporpress/README.md#site-files) tells its options and its output.

## The worker environment

When a plugin has a route, the framework adds a third Vite environment, `worker`. Its entry imports the module of each route, and gives a web-standard fetch handler. The entry uses only web APIs, such as `Request`, `Response` and `URLPattern`, so it runs in Node and in a worker runtime.

- `vite build` builds `client`, then `ssr`, and renders the pages. Then it writes the files of the plugins, and builds `worker` into `node_modules/.vaporpress/worker/worker.js`. The module bundles its dependencies and its dynamic imports into this one file.
- `vite` serves each route through the module runner of the `worker` environment, before the pages. Node loads each dependency in `node_modules` whose entry is JavaScript, and the module runner runs the other modules. The dev server serves the files of the plugins too.
- With no route, the framework adds no `worker` environment and builds no `worker.js`.
- In dev, the files of the plugins are ready before the first request to a route, so a route can import what `files` computed from the pages. A change to a file of the site clears the module runner of `worker`, and the next request to a route runs `files` again.

`worker.js` exports:

| Export | Use |
| --- | --- |
| `default` | `{ fetch(request, env, ctx) }`. It answers with the first route that gives a response, or with a 404 response |
| `handle(request, env, ctx)` | The response of the first route that gives one, or `undefined`. `env` and `ctx` go to the context of each route |

Next to `worker.js`, the build writes `routes.json`: the `path` of each route, as a JSON list. An adapter reads it to send only these requests to the worker, and to serve the rest from the folder of the build. The adapter does not need to import `worker.js` in Node, so `worker.js` can import modules that only the platform has.

An adapter is a plugin whose `vite` field adds a Vite plugin. A `buildApp` hook with `order: "post"` runs after the build of `worker`, and packages `worker.js` and the folder of the build for a platform. `builder.environments.worker.config.build.outDir` gives the folder of `worker.js`. The framework builds `worker` with the default resolve conditions of a Vite server environment. An adapter sets the conditions and the built-in modules of its runtime with a `configEnvironment` hook for `worker`.

## Default plugins

`createVaporpress(defaults)` of `@vaporpress/core/vite` gives a `vaporpress` function whose plugins start with `defaults`. A site turns a default plugin off with `disablePlugins: [name]`. A name that is not the name of a default plugin is an error. A plugin in `plugins` with the name of a default plugin replaces it, so a site gives options to a default plugin with a new instance of it. The `vaporpress` package is `createVaporpress` with its default plugins. The `vaporpress` function of `@vaporpress/core` has no default plugin.
