# @vaporpress/cloudflare

The adapter that packages a vaporpress site for Cloudflare Workers. The worker routes of the plugins go in a Worker, and the folder of the build goes in as its static assets. The output is the Build Output of [`cf`](https://www.npmjs.com/package/cf), the Cloudflare CLI, for `cf deploy --prebuilt` and `cf previews deploy --prebuilt`.

## Install

Add `@vaporpress/cloudflare` to the dependencies of the site, and `cf` to its dev dependencies, at the version that the adapter depends on. The adapter depends on `cf`, but pnpm puts only the commands of the direct dependencies of the site in `node_modules/.bin`.

```sh
pnpm add @vaporpress/cloudflare
pnpm add -D cf@$(npm view @vaporpress/cloudflare dependencies.cf)
```

`vite` is a peer dependency: the adapter uses the Vite of the site.

## Configure

Give the adapter to the `plugins` option of `vaporpress`, next to the plugins that add worker routes:

```ts
// vite.config.ts
import { fileURLToPath } from "node:url";
import { cloudflare } from "@vaporpress/cloudflare";
import { defineConfig } from "vite";
import { definePlugin, vaporpress } from "vaporpress/vite";

const greeting = definePlugin({
  name: "greeting",
  routes: [{ path: "/greet/:name?", module: fileURLToPath(new URL("src/greeting.ts", import.meta.url)) }],
});

export default defineConfig({
  plugins: vaporpress({
    root: fileURLToPath(new URL(".", import.meta.url)),
    app: "src/app.ts",
    plugins: [
      greeting,
      cloudflare({
        worker: {
          name: "my-site",
          compatibilityDate: "2026-11-01",
          env: { GREETING: { type: "text", value: "Hello" } },
          assets: { runWorkerFirst: ["/feed.xml"] },
        },
      }),
    ],
  }),
});
```

`worker` takes the fields of `worker` in a `cloudflare.config.ts` file of `cf`, with no `entrypoint`: `name`, `compatibilityDate`, `env` for the bindings, `domains`, `assets` and the others. The adapter adds:

| Field | Value |
| --- | --- |
| `assets.runWorkerFirst` | A rule for the `path` of each worker route, and the rules of the site after them. The requests that match go to the Worker first. The other requests go to the assets, and do not run the Worker. `true` sends every request to the Worker |
| `assets.notFoundHandling` | `"404-page"`, so a path that has no page gets `404.html`. The site can set another value |
| `env.ASSETS` | The binding of the assets |

A rule of Cloudflare is not a `URLPattern`. So the rule of a route ends with `*` at the first part that is not plain text: the route `/greet/:name?` gives the rule `/greet*`. The rule has no `/` before the `*`, so it matches `/greet` and `/greet/ada`. When no worker route answers a request, the Worker gives it to the assets, so a rule can match more paths than the route. Cloudflare refuses a rule that another rule makes redundant, so the adapter removes it: with the rule `/*`, the rule `/greet*` goes away.

`vaporpress` turns on the `acidcat` plugin, whose route is `/*`. So every request goes to the Worker first. The Worker gives each request that no route answers to the assets, and a path that has no page gets `404.html` with the status 404.

A site with no worker route gets an output with the assets only, and no Worker code. This output has no `assets.runWorkerFirst`, because no Worker runs: the adapter ignores the rules of the site.

## Routes on Cloudflare

The Worker gives its `env` and its `ctx` to each route, as the `env` and the `ctx` of [the context of the route](../core/README.md#plugins). Check the type of each one before you use it:

```ts
// src/greeting.ts
import type { RouteHandler } from "vaporpress/vite";

const hasGreeting = (env: unknown): env is { readonly GREETING: string } =>
  typeof env === "object" && env !== null && "GREETING" in env && typeof env.GREETING === "string";

const greeting: RouteHandler = (_request, { env }) => (hasGreeting(env) ? new Response(env.GREETING) : undefined);

export default greeting;
```

Declare the bindings in `worker.env` of the options, as the example of [Configure](#configure) does.

The adapter builds the routes for workerd. A package resolves with the conditions `workerd`, `worker` and `browser`, in the order of its `exports`. An import of `cloudflare:workers` or of another `cloudflare:` module stays in the bundle as an import, and workerd gives the module. The dev server does not have these modules.

## Build

`vite build` builds the site, then writes the Build Output into `.cloudflare/output/v1/` in the folder of the site:

```text
.cloudflare/output/v1/
├── config.json
└── workers/default/
    ├── worker.config.json   # the settings of the Worker
    ├── bundle/
    │   ├── index.js         # the routes first, then the assets
    │   └── worker.js        # the worker routes of the plugins
    └── assets/              # the folder of the build
```

A site with no worker route has no `bundle/` folder.

Add `.cloudflare/` to the `.gitignore` file of the site.

## Deploy

Run the commands in the folder of the site. `cf` signs in with `cf auth login`, or takes an API token from `CLOUDFLARE_API_TOKEN`. Set `CLOUDFLARE_ACCOUNT_ID` when the login has more than one account.

```sh
vite build
cf deploy --prebuilt
```

`cf deploy --prebuilt --dry-run` checks the output, and uploads nothing.

A Worker Preview deploys the site to a URL of its own, and production does not change. Build it with `CLOUDFLARE_PREVIEW_BUILD=true`, the variable that `cf` sets when it builds a Preview:

```sh
CLOUDFLARE_PREVIEW_BUILD=true vite build
cf previews deploy --prebuilt
```

The name of the Preview is the Git branch. `--preview-name` gives another name.
