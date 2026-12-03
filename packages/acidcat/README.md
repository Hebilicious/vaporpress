# @vaporpress/acidcat

A plugin of vaporpress that gives the pages of a site to agents. It uses [AcidCat](https://www.npmjs.com/package/@acid-cat/core-ts) (`@acid-cat/core-ts`). The `vaporpress` package turns it on by default. [`packages/vaporpress/README.md`](../vaporpress/README.md#agents) tells how a site turns it off or adds a capability.

`vaporpress` installs it. A site that uses `@vaporpress/core` with no default plugins installs it from npm:

```sh
pnpm add @vaporpress/acidcat
```

## What a site gets

An AcidCat app with three capabilities, built from the pages of the site:

| Capability | Input | Output |
| --- | --- | --- |
| `site.pages.list` | `under`, optional: a path such as `/guide/` | The path, the title and the description of each page, or of each page under `under` |
| `site.pages.read` | `path`: the path or the URL of a page | The path, the title and the Markdown of the page, or the failure `NotFound` |
| `site.pages.search` | `query`: one or more words; `limit`, optional, from 1 to 20 (default 5) | The pages that contain each word, best first, each with an excerpt |

The app serves the capabilities to the target `agents` on three surfaces:

| Surface | Where |
| --- | --- |
| WebMCP | In the page, when the browser has `document.modelContext` or `navigator.modelContext`. The page then loads the code of the tools in a chunk of its own. A browser without WebMCP does not load that chunk |
| MCP | `/mcp`, with the Server Card at `/mcp/server-card` |
| HTTP | `POST /api/capabilities/<id>`, and the catalog at `GET /api/catalog` |

The build writes these files into the folder of the build:

| File | Content |
| --- | --- |
| `<path>/index.md` | The Markdown of each page, such as `/guide/index.md` |
| `/content.json` | The title, the description and the Markdown of each page. The WebMCP tools read it |
| `/llms.txt` | The title and the description of the homepage, a link to the Markdown of each page, and the links for agents |
| `/llms-full.txt` | The Markdown of every page, in one file |

The worker routes answer these requests:

| Request | Response |
| --- | --- |
| `/mcp`, `/mcp/*` | The MCP server |
| `/api/*` | The HTTP surface |
| `/.well-known/mcp/server-card.json` | The Server Card of the MCP server |
| `/.well-known/api-catalog` | The API Catalog of RFC 9727, with a link to the catalog of the HTTP surface and to the Server Card |
| `/.well-known/ai-catalog.json` | An AI Catalog with one entry: the Server Card |
| A `GET` or `HEAD` request for a page with `Accept: text/markdown` | The Markdown of the page, with `Vary: Accept`. When the client prefers HTML, the route gives the request to the next route |

The routes need an adapter. [The worker environment](../core/README.md#the-worker-environment) tells what an adapter gets.

## The Markdown of a page

The plugin takes the HTML that the layout renders for each page:

- It uses [the content of the page](../core/README.md#the-content-of-a-page), with the fallback: the element with `data-search`, or `<main>`, or `<body>`.
- It also removes `svg`, `canvas`, `button`, `link` and `meta` elements, and each element with `aria-hidden="true"`.
- The Markdown starts with the first `h1` of the page, or with the title of the page. The description of the page follows as a quote.

The 404 page has no Markdown.

## A capability of the site

A site gives a module whose default export is a list of capabilities. Each capability gets the pages of the site in `context.content`:

```ts
// src/capabilities.ts
import { z } from "zod";
import { agentTarget, defineCapabilities, defineCapability, ok } from "vaporpress/acidcat";

const pageCount = defineCapability({
  id: "site.pages.count",
  description: "Count the pages of the site.",
  audience: [agentTarget],
  readOnly: true,
  output: z.object({ count: z.number() }),
  run: (_input, { context }) => ok({ count: context.content.pages.length }),
});

export default defineCapabilities([pageCount]);
```

```ts
// vite.config.ts
import { acidcat, vaporpress } from "vaporpress/vite";

export default defineConfig({ plugins: vaporpress({ app: "src/app.ts", plugins: [acidcat({ capabilities: "src/capabilities.ts" })] }) });
```

The plugin of the site has the name `acidcat`, so it replaces the default plugin. Add `zod` to the dependencies of the site. The capabilities run in the worker for MCP and HTTP, and in the browser for WebMCP. A schema must give its own JSON Schema, as the schemas of Zod 4.2 and later do (Standard JSON Schema).

## API

| Import | Export | Use |
| --- | --- | --- |
| `@vaporpress/acidcat` (`vaporpress/vite`) | `acidcat(options)` | The plugin. `options.capabilities` is the module of the capabilities of the site, relative to the root of the site |
| `@vaporpress/acidcat/capabilities` (`vaporpress/acidcat`) | `defineCapability(capability)` | A capability whose `run` gets `{ content }`: the title, the description and the pages of the site |
| | `defineCapabilities(list)` | The default export of the module of the capabilities |
| | `agentTarget` | The target of the app, for `audience` |
| | `ok(value)`, `fail(failure)` | The results of `run`, from `@acid-cat/core-ts` |
| | `AgentContext`, `AgentCapability`, `SiteContent`, `Page` | The types |
