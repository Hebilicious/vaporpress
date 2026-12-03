# vaporpress

A framework for documentation sites:

- Markdown pages, compiled by [Sätteri](https://satteri.bruits.org).
- Every component in Vue 3.6 Vapor mode.
- Routes from files, with Vue Router 5.
- A static HTML file for each page, which hydrates in the browser.
- Page changes with no new document.
- A site owns its layout, its homepage, its components and its styles, and imports the parts of the framework that it needs.
- Plugins that write files from the built pages, add server routes and run code in the page.

| Package | Content |
| --- | --- |
| [`vaporpress`](packages/vaporpress/README.md) | The package that a site installs: `@vaporpress/core` with the default plugins turned on. Its README tells how to use vaporpress |
| [`@vaporpress/core`](packages/core/README.md) | The framework with no default plugin. Its README tells how to write a plugin and an adapter |

The packages are private, and they are not on npm yet.

[`CONTRIBUTING.md`](CONTRIBUTING.md) tells how to contribute.

## License

[MIT](LICENSE)
