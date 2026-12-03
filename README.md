# vaporpress

A framework for documentation sites: Markdown pages through [Sätteri](https://satteri.bruits.org), every component in Vue 3.6 Vapor mode, routes from files with Vue Router 5, a static HTML file for each page that hydrates in the browser, and page changes with no new document. A site owns its layout, its homepage, its components and its styles, and it imports the parts of the framework that it needs.

[`packages/vaporpress/README.md`](packages/vaporpress/README.md) tells how to use it.

## Layout

| Path | Content |
| --- | --- |
| `packages/vaporpress/` | The framework, its tests and the fixture site that the tests build |
| `patches/` | The patches of Vue that `patchedDependencies` in `pnpm-workspace.yaml` applies. [Patched dependencies](packages/vaporpress/README.md#patched-dependencies) tells why |
| `scripts/` | The checks of the repository that are not a package |

## Checks

[proto](https://moonrepo.dev/proto) installs Node, pnpm and Moon at the versions in `.prototools`. [Moon](https://moonrepo.dev/moon) runs the checks.

```sh
proto use
pnpm install
moon run verify
```

`moon run verify` runs every check:

- `moon run lint`: oxlint with type information, and a check that no code turns the type checks off.
- `moon run typecheck`: the type check of `scripts/`.
- `moon run vaporpress:typecheck`: the type check of the framework and its tests.
- `moon run vaporpress:test`: the tests of the framework. The browser tests run in a headless Chromium, which `moon run vaporpress:browser` installs.

CI runs `moon run verify` on each pull request and on each push to `main`.

## License

[MIT](LICENSE)
