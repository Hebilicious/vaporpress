import assert from "node:assert/strict";
import { test } from "node:test";
import { pageMarkdown } from "../src/page-markdown.ts";

const markdownOf = (content: string): string =>
  pageMarkdown({
    url: "/guide/",
    page: { path: "/guide", title: "Guide", frontmatter: {}, headings: [], file: "guide.md" },
    html: `<main>${content}</main>`,
    head: "",
    text: "",
  });

test("a link with no text writes nothing, and a link with text or with an image stays", () => {
  assert.equal(
    markdownOf(
      [
        '<h1>Guide</h1>',
        '<h2 id="install">Install<a class="header-anchor" href="#install" aria-label="Permalink to “Install”"></a></h2>',
        '<p>Read <a href="/other/">the other page</a> and <a href="/logo/"><img src="/logo.png" alt="Logo"></a>.</p>',
      ].join(""),
    ),
    "# Guide\n\n## Install\n\nRead [the other page](/other/) and [![Logo](/logo.png)](/logo/).\n",
  );
});
