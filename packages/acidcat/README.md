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

The build writes `/content.json` into the folder of the build: the title, the description and the Markdown of each page. The WebMCP tools read it. The default plugin `site-files` writes `llms.txt`, `llms-full.txt` and the Markdown of each page: see [Site files](../vaporpress/README.md#site-files).

The plugin adds a section `## For agents` to `llms.txt`. It links the MCP server, its Server Card at `/mcp/server-card`, and the HTTP API. When the site gives `skills`, the section also names each skill, which the MCP server lists with the MCP skills extension.

The worker routes answer these requests:

| Request | Response |
| --- | --- |
| `/mcp`, `/mcp/*` | The MCP server |
| `/api/*` | The HTTP surface |
| `/.well-known/mcp/server-card.json` | The Server Card of the MCP server |
| `/.well-known/api-catalog` | The API Catalog of RFC 9727, with a link to the catalog of the HTTP surface and to the Server Card |
| `/.well-known/ai-catalog.json` | An AI Catalog with one entry: the Server Card |
| A `GET` or `HEAD` request for a page with `Accept: text/markdown` | The Markdown of the page, with `Vary: Accept`, `Cache-Control: public, max-age=0, must-revalidate` and an `ETag` from the SHA-256 digest of the Markdown. A request whose `If-None-Match` has that `ETag` gets `304 Not Modified`. When the client prefers HTML, the route gives the request to the next route |

The routes need an adapter. [The worker environment](../core/README.md#the-worker-environment) tells what an adapter gets.

## The Markdown of a page

The capabilities, `content.json` and the answer to `Accept: text/markdown` take the Markdown of each page from [`pageMarkdown`](../core/README.md#the-markdown-of-a-page) of `@vaporpress/core`. The 404 page has no Markdown.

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

## The MCP server

The options `skills`, `name` and `version` of `acidcat` set the MCP server:

```ts
// vite.config.ts
import { acidcat, readSkill, vaporpress } from "vaporpress/vite";

const tea = await readSkill(new URL("./skills/tea/", import.meta.url));

export default defineConfig({ plugins: vaporpress({ app: "src/app.ts", plugins: [acidcat({ skills: { tea }, name: "tea-docs", version: "2.0.0" })] }) });
```

| Option | Value | Default |
| --- | --- | --- |
| `skills` | The skills that the MCP server serves: the files of each skill, by the name of the skill. This is the `skills` member of an AcidCat app (`Skills` of `@acid-cat/core-ts`). `readSkill(directory)` reads the files of a directory. Each skill has a `SKILL.md` file whose frontmatter gives its `name` and its `description` | No skill |
| `name` | The name of the MCP server. The Server Card makes its name from the host of the site and this name | The title of the site: the title of the homepage |
| `version` | The version of the MCP server and of its Server Card. It must be one version, not a range | The `version` in the `package.json` at the root of the site, or else the version of `@vaporpress/acidcat` |

The MCP server serves the skills with the MCP skills extension: `skills/list`, `skills/get`, `resources/list` and `resources/read`, in the MCP revision `2026-07-28`. The build puts the files of the skills into the worker. The worker fails to start when a skill has no `SKILL.md`, or when the `name` in its frontmatter is not the name of the skill.

## API

| Import | Export | Use |
| --- | --- | --- |
| `@vaporpress/acidcat` (`vaporpress/vite`) | `acidcat(options)` | The plugin. `options.capabilities` is the module of the capabilities of the site, relative to the root of the site. `options.skills`, `options.name` and `options.version` set the MCP server: see [The MCP server](#the-mcp-server) |
| | `readSkill(directory)` | The files of the skill in a directory, for `options.skills`, from `@acid-cat/core-ts/node` |
| `@vaporpress/acidcat/capabilities` (`vaporpress/acidcat`) | `defineCapability(capability)` | A capability whose `run` gets `{ content }`: the title, the description and the pages of the site |
| | `defineCapabilities(list)` | The default export of the module of the capabilities |
| | `agentTarget` | The target of the app, for `audience` |
| | `ok(value)`, `fail(failure)` | The results of `run`, from `@acid-cat/core-ts` |
| | `AgentContext`, `AgentCapability`, `SiteContent`, `Page` | The types |
