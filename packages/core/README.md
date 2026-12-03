# @vaporpress/core

The framework of vaporpress, with no default plugins. A site installs `vaporpress`, which is this package with the default plugins of vaporpress turned on. [`packages/vaporpress/README.md`](../vaporpress/README.md) tells how to make a site.

This document is for the authors of plugins and of adapters. The package is private, and it is not on npm yet.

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
| `enhance` | A module whose default export is a `SiteEnhance` function of `vaporpress/client`: `({ app, router }) => void`. It runs in the browser once, and on the server once for each page, before `enhance` of `defineSite` |
| `routes` | The routes of the `worker` environment: `{ path, module }`. `path` is a pathname pattern of `URLPattern`, such as `/api/:name`. The default export of `module` is a `RouteHandler`. See [The worker environment](#the-worker-environment) |
| `files(context)` | The files that the build writes into the folder of the build, and that the dev server serves: `{ path, content }`, where `path` is a URL such as `/llms.txt`. `context.pages` gives each page that the site renders: `url`, `page` (the data of `usePage()`: `path`, `title`, `description`, `frontmatter`, `headings` and `file`), `html`, the HTML of the layout for the page, and `text`, the text of the content that the page marks with `data-search`, as the search indexes it. `context.root` is the folder of the site |
| `vite` | More Vite plugins, such as an adapter, or a virtual module that a route imports |

A route handler takes the request and the named groups of the path:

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

## The worker environment

When a plugin has a route, the framework adds a third Vite environment, `worker`. Its entry imports the module of each route, and gives a web-standard fetch handler. The entry uses only web APIs, such as `Request`, `Response` and `URLPattern`, so it runs in Node and in a worker runtime.

- `vite build` builds `client`, then `ssr`, and renders the pages. Then it writes the files of the plugins, and builds `worker` into `node_modules/.vaporpress/worker/worker.js`. The module bundles its dependencies and its dynamic imports into this one file.
- `vite` serves each route through the module runner of the `worker` environment, before the pages. The dev server serves the files of the plugins too.
- With no route, the framework adds no `worker` environment and builds no `worker.js`.
- In dev, the files of the plugins are ready before the first request to a route, so a route can import what `files` computed from the pages. A change to a file of the site clears the module runner of `worker`, and the next request to a route runs `files` again.

`worker.js` exports:

| Export | Use |
| --- | --- |
| `default` | `{ fetch(request) }`. It answers with the first route that gives a response, or with a 404 response |
| `handle(request)` | The response of the first route that gives one, or `undefined` |
| `routePatterns` | The `path` of each route, for an adapter that sends only these requests to the worker and serves the rest from the folder of the build |

An adapter is a plugin whose `vite` field adds a Vite plugin. A `buildApp` hook with `order: "post"` runs after the build of `worker`, and packages `worker.js` and the folder of the build for a platform. `builder.environments.worker.config.build.outDir` gives the folder of `worker.js`.

## Default plugins

`createVaporpress(defaults)` of `@vaporpress/core/vite` gives a `vaporpress` function whose plugins start with `defaults`. A site turns a default plugin off with `disablePlugins: [name]`. A name that is not the name of a default plugin is an error. A plugin in `plugins` with the name of a default plugin replaces it, so a site gives options to a default plugin with a new instance of it. The `vaporpress` package is `createVaporpress` with its default plugins. The `vaporpress` function of `@vaporpress/core` has no default plugin.
