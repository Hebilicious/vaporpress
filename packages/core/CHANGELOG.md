# Changelog

## [0.8.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.7.0...@vaporpress/core@0.8.0) (2026-12-25)


### Features

* **core:** support bundled fonts, deduplicated home titles, and OG image metadata for social cards ([#49](https://github.com/Hebilicious/vaporpress/issues/49)) ([6bbe1b5](https://github.com/Hebilicious/vaporpress/commit/6bbe1b54e659e1f38aba9cac00fc6a8fe79581b8))

## [0.7.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.6.2...@vaporpress/core@0.7.0) (2026-12-12)


### Features

* **core:** support virtual pages and plugin pages ([#42](https://github.com/Hebilicious/vaporpress/issues/42)) ([b4d935c](https://github.com/Hebilicious/vaporpress/commit/b4d935c1d40c7df8ed77591c1ace0f650745471b))


### Bug Fixes

* **core:** filter excluded page globs after globSync and document Bun install ([#43](https://github.com/Hebilicious/vaporpress/issues/43)) ([d202541](https://github.com/Hebilicious/vaporpress/commit/d202541c62e6955262e4d72e2d9e7a397f25150b))

## [0.6.2](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.6.1...@vaporpress/core@0.6.2) (2026-12-12)


### Bug Fixes

* **router:** respect scroll padding on heading links ([#44](https://github.com/Hebilicious/vaporpress/issues/44)) ([6ef248f](https://github.com/Hebilicious/vaporpress/commit/6ef248f24251af18a3424b528cdae561a096b68e))

## [0.6.1](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.6.0...@vaporpress/core@0.6.1) (2026-12-08)


### Bug Fixes

* **core:** write no link that has no text in the Markdown of a page ([#40](https://github.com/Hebilicious/vaporpress/issues/40)) ([700186a](https://github.com/Hebilicious/vaporpress/commit/700186aa51b65fbf983dc8a2ab8ff9838c8a5aa1))

## [0.6.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.5.0...@vaporpress/core@0.6.0) (2026-12-08)


### Features

* **core:** start the scripts of a page after the first paint with scripts: "after-paint" ([#37](https://github.com/Hebilicious/vaporpress/issues/37)) ([b22213c](https://github.com/Hebilicious/vaporpress/commit/b22213c41dfbf3506b101aec67d4e6558118c3b8))


### Bug Fixes

* **core:** send no plugin module checks and no plugin heads to the browser ([#36](https://github.com/Hebilicious/vaporpress/issues/36)) ([5e3e337](https://github.com/Hebilicious/vaporpress/commit/5e3e337d2678cc3bcfc2094d0bd649169db8309c))

## [0.5.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.4.1...@vaporpress/core@0.5.0) (2026-12-08)


### Features

* **core:** let a page give its own Markdown with pageMarkdownFiles ([#34](https://github.com/Hebilicious/vaporpress/issues/34)) ([abca746](https://github.com/Hebilicious/vaporpress/commit/abca746d6c0fb17ae7d1023f68b493ae9b0085e4))

## [0.4.1](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.4.0...@vaporpress/core@0.4.1) (2026-12-07)


### Bug Fixes

* **core:** keep the homepage introduction in the llms.txt summary, and name its sections with llmsSections ([#30](https://github.com/Hebilicious/vaporpress/issues/30)) ([ef6761f](https://github.com/Hebilicious/vaporpress/commit/ef6761f0a57cd8091f1a55b5b08ba4e0dfcd4300))

## [0.4.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.3.0...@vaporpress/core@0.4.0) (2026-12-06)


### Features

* **core:** match the page Markdown, llms.txt and the 404 head to what a docs site serves ([#27](https://github.com/Hebilicious/vaporpress/issues/27)) ([f8434ba](https://github.com/Hebilicious/vaporpress/commit/f8434ba285a50cf9eb036a91f804894b370228d0))

## [0.3.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.2.0...@vaporpress/core@0.3.0) (2026-12-06)


### Features

* **acidcat:** give the MCP skills and the name and version of the MCP server through the options of acidcat ([#20](https://github.com/Hebilicious/vaporpress/issues/20)) ([d88d5d6](https://github.com/Hebilicious/vaporpress/commit/d88d5d611594d02049f55c23b7623a0eb312699b))
* **core:** keep the labels of tab panels and the titles of code frames in the page Markdown ([#21](https://github.com/Hebilicious/vaporpress/issues/21)) ([0f78e66](https://github.com/Hebilicious/vaporpress/commit/0f78e66db4e0e5308968c24bfea15d558dd6189c))
* **core:** let site-files turn the social cards off, or take the image of a page from a module ([#22](https://github.com/Hebilicious/vaporpress/issues/22)) ([fef0393](https://github.com/Hebilicious/vaporpress/commit/fef0393564e267f6761168ed84b33a1d320b9b18))

## [0.2.0](https://github.com/Hebilicious/vaporpress/compare/@vaporpress/core@0.1.0...@vaporpress/core@0.2.0) (2026-12-05)


### Bug Fixes

* **core:** build a site whose package.json has no "type": "module" ([#19](https://github.com/Hebilicious/vaporpress/issues/19)) ([01e0be9](https://github.com/Hebilicious/vaporpress/commit/01e0be9959d264eac3096ea40a4373e17b1a23ab))
* **core:** give a .vue page with a partial __page its title and description ([#17](https://github.com/Hebilicious/vaporpress/issues/17)) ([78081fb](https://github.com/Hebilicious/vaporpress/commit/78081fbf5c6e9e92e8e1c1c20afb5bc3c15bda9b))
* **core:** keep a &lt;script&gt; or &lt;style&gt; tag in a fenced code block of a Markdown page as code ([#18](https://github.com/Hebilicious/vaporpress/issues/18)) ([a158d57](https://github.com/Hebilicious/vaporpress/commit/a158d5708f2544b72fb303b522b0a8406a1868aa))

## 0.1.0 (2026-12-03)


### Features

* **acidcat:** serve the pages of a site to agents over WebMCP, MCP and HTTP, on by default ([#6](https://github.com/Hebilicious/vaporpress/issues/6)) ([b44b416](https://github.com/Hebilicious/vaporpress/commit/b44b416ba2cc5f4b9a839561afeec99ca6702ab0))
* **cloudflare:** package a site for cf deploy --prebuilt, with the worker routes in a Worker and the pages as its assets ([#7](https://github.com/Hebilicious/vaporpress/issues/7)) ([376a62a](https://github.com/Hebilicious/vaporpress/commit/376a62aac3a357a7b16c1eae27b3949e75dbc348))
* **core:** split @vaporpress/core from vaporpress, with plugins and a worker environment of Vite ([#5](https://github.com/Hebilicious/vaporpress/issues/5)) ([683d36f](https://github.com/Hebilicious/vaporpress/commit/683d36f8c5daf8587e5871b2e4f414ae1ada92c5))
* **core:** write the sitemap, robots.txt, the head links, social cards and the Markdown files of a site with the default plugin site-files ([#10](https://github.com/Hebilicious/vaporpress/issues/10)) ([d3b047c](https://github.com/Hebilicious/vaporpress/commit/d3b047c2bf61ebc9cfa0168eab671d4832fe2333))
