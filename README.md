# vaporpress

A framework for documentation sites:

- Markdown pages, compiled by [Sätteri](https://satteri.bruits.org).
- Every component in Vue 3.6 Vapor mode.
- Routes from files, with Vue Router 5.
- A static HTML file for each page, which hydrates in the browser.
- [Page changes](packages/vaporpress/README.md#page-changes) with no new document.
- A site owns its layout, its homepage, its components and its styles, and imports the parts of the framework that it needs.
- [Plugins](packages/vaporpress/README.md#plugins).
- [The pages of the site for agents](packages/vaporpress/README.md#agents).
- [A sitemap, `robots.txt`, `llms.txt`, the head links and a social card for each page with no other image](packages/vaporpress/README.md#site-files), from the public URL of the site.

| Package | Content |
| --- | --- |
| [`vaporpress`](packages/vaporpress/README.md) | The package that a site installs: `@vaporpress/core` with the default plugins turned on. Its README tells how to use vaporpress |
| [`@vaporpress/core`](packages/core/README.md) | The framework with no default plugin. Its README tells how to write a plugin and an adapter |
| [`@vaporpress/acidcat`](packages/acidcat/README.md) | The default plugin that gives the pages of a site to agents |
| [`@vaporpress/cloudflare`](packages/cloudflare/README.md) | The adapter for Cloudflare Workers: the worker routes in a Worker, and the pages as its assets, for `cf deploy --prebuilt`. Its README tells how to deploy |

The documentation is at [vaporpress-docs.hebilicious.workers.dev](https://vaporpress-docs.hebilicious.workers.dev).

The packages are on npm. A site installs `vaporpress`, as [Install](packages/vaporpress/README.md#install) tells.

The agent skill [`vaporpress`](skills/vaporpress/SKILL.md) tells an agent how to build, check and deploy a docs site with the npm packages. Install it with `gh skill install Hebilicious/vaporpress vaporpress`.

[`CONTRIBUTING.md`](CONTRIBUTING.md) tells how to contribute.

## License

[MIT](LICENSE)
