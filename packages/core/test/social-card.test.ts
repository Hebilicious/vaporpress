import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { after, before, describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import type { HeadTag, PageData } from "../src/page.ts";
import { siteHead } from "../src/site-head.ts";
import { defaultCard, prepareCardFonts, renderCard } from "../src/social-card.ts";

const inter400 = fileURLToPath(import.meta.resolve("@fontsource/inter/files/inter-latin-400-normal.woff2"));
const inter700 = fileURLToPath(import.meta.resolve("@fontsource/inter/files/inter-latin-700-normal.woff2"));
const page = (fields: Partial<PageData> & { readonly path: string; readonly title: string }): PageData => ({
  frontmatter: {},
  headings: [],
  ...fields,
});

describe("defaultCard", () => {
  test("omits the site name eyebrow when the page title matches the site name or is empty, and keeps it on subpages", () => {
    const home = defaultCard({ page: page({ path: "/", title: "Blood", description: "Fast schema validator." }), name: "Blood" });
    assert.equal(home.match(/Blood/g)?.length, 1);
    assert.ok(home.includes("Fast schema validator."));
    assert.doesNotMatch(home, /fill="#94a3b8"/);

    const untitled = defaultCard({ page: page({ path: "/empty/", title: "" }), name: "Blood" });
    assert.equal(untitled.match(/Blood/g)?.length, 1);
    assert.doesNotMatch(untitled, /fill="#94a3b8"/);

    const subpage = defaultCard({ page: page({ path: "/guide/", title: "Setup", description: "Install Blood." }), name: "Blood" });
    assert.ok(subpage.includes('fill="#94a3b8"><tspan x="80" y="110">Blood</tspan>'));
    assert.ok(subpage.includes("Setup"));
    assert.ok(subpage.includes("Install Blood."));
  });
});

describe("siteHead OG image metadata", () => {
  const site = "https://docs.test";
  const attrs = (tags: readonly HeadTag[]) =>
    new Map(tags.filter((tag) => tag.tag === "meta").map((tag) => [tag.attrs["property"] ?? tag.attrs["name"] ?? "", tag.attrs["content"] ?? ""]));

  test("emits og:image:width, og:image:height, og:image:alt and twitter:image:alt for generated cards", () => {
    const head = siteHead(true, undefined);
    const full = attrs(head(page({ path: "/guide/", title: "Setup", description: "Install the CLI." }), [], { site }));
    assert.equal(full.get("og:image:width"), "1200");
    assert.equal(full.get("og:image:height"), "630");
    assert.equal(full.get("og:image:alt"), "Setup — Install the CLI.");
    assert.equal(full.get("twitter:image:alt"), "Setup — Install the CLI.");

    const titleOnly = attrs(head(page({ path: "/other/", title: "Other" }), [], { site }));
    assert.equal(titleOnly.get("og:image:alt"), "Other");
    assert.equal(titleOnly.get("twitter:image:alt"), "Other");

    const same = attrs(head(page({ path: "/same/", title: "Same", description: "Same" }), [], { site }));
    assert.equal(same.get("og:image:alt"), "Same");

    const empty = attrs(head(page({ path: "/empty/", title: "" }), [], { site }));
    assert.equal(empty.get("og:image:width"), "1200");
    assert.equal(empty.get("og:image:height"), "630");
    assert.equal(empty.has("og:image:alt"), false);
    assert.equal(empty.has("twitter:image:alt"), false);
  });

  test("respects explicit head overrides and does not attach generated card metadata to a custom og:image", () => {
    const head = siteHead(true, undefined);
    const overrideAlt = attrs(
      head(
        page({ path: "/guide/", title: "Setup", description: "Install." }),
        [{ tag: "meta", attrs: { property: "og:image:alt", content: "Custom alt." } }],
        { site },
      ),
    );
    assert.equal(overrideAlt.has("og:image:alt"), false);
    assert.equal(overrideAlt.get("og:image:width"), "1200");
    assert.equal(overrideAlt.get("twitter:image:alt"), "Setup — Install.");

    const overrideImage = attrs(
      head(
        page({ path: "/guide/", title: "Setup", description: "Install." }),
        [{ tag: "meta", attrs: { property: "og:image", content: "https://docs.test/square.png" } }],
        { site },
      ),
    );
    assert.equal(overrideImage.has("og:image"), false);
    assert.equal(overrideImage.has("og:image:width"), false);
    assert.equal(overrideImage.has("og:image:height"), false);
    assert.equal(overrideImage.has("og:image:alt"), false);
    assert.equal(overrideImage.get("twitter:image"), "https://docs.test/og/guide.png");
    assert.equal(overrideImage.get("twitter:image:alt"), "Setup — Install.");
  });

  test("does not emit generated card dimensions for frontmatter or image-module cards", () => {
    const frontmatter = attrs(siteHead(true, undefined)(page({ path: "/", title: "Home", frontmatter: { image: "/hero.png" } }), [], { site }));
    assert.equal(frontmatter.get("og:image"), "https://docs.test/hero.png");
    assert.equal(frontmatter.has("og:image:width"), false);
    assert.equal(frontmatter.has("og:image:height"), false);

    const custom = attrs(siteHead(true, () => ({ src: "/section.jpg", alt: "Section image." }))(page({ path: "/guide/", title: "Guide" }), [], { site }));
    assert.equal(custom.get("og:image:alt"), "Section image.");
    assert.equal(custom.has("og:image:width"), false);
    assert.equal(custom.has("og:image:height"), false);
  });
});

describe("bundled fonts for social cards", () => {
  let cacheDir = "";

  before(async () => {
    cacheDir = await mkdtemp(join(tmpdir(), "vaporpress-og-fonts-"));
  });

  after(async () => {
    if (cacheDir !== "") await rm(cacheDir, { recursive: true, force: true });
  });

  test("renders WOFF2 paths, TTF buffers, and bold weights into 1200x630 PNGs, invalidates cache when fonts change, resizes mismatched SVGs, and rejects unsupported formats", async () => {
    const svg = defaultCard({ page: page({ path: "/", title: "Blood", description: "Schema validation." }), name: "Blood" });
    const blankSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#0f172a"/></svg>';

    const regularOnly = await prepareCardFonts([basename(inter400)], dirname(inter400), cacheDir);
    const regularPng = await renderCard(svg, cacheDir, regularOnly);
    const regularMeta = await sharp(regularPng).metadata();
    assert.deepEqual([regularMeta.format, regularMeta.width, regularMeta.height], ["png", 1200, 630]);

    const blankPng = await renderCard(blankSvg, cacheDir, regularOnly);
    assert.equal(Buffer.compare(regularPng, blankPng) === 0, false, "The bundled WOFF2 font must visibly draw text.");

    const regularAndBold = await prepareCardFonts([inter400, await readFile(inter700)], process.cwd(), cacheDir);
    const boldPng = await renderCard(svg, cacheDir, regularAndBold);
    assert.equal(Buffer.compare(regularPng, boldPng) === 0, false, "Adding the 700 weight face must change the rendered card and bust the PNG cache.");

    const ttfBuffer = await readFile(regularOnly.files[0] ?? "");
    const fromTtfBuffer = await prepareCardFonts([ttfBuffer], process.cwd(), cacheDir);
    const ttfPng = await renderCard(svg, cacheDir, fromTtfBuffer);
    assert.equal(Buffer.compare(regularPng, ttfPng), 0, "A raw TTF buffer renders identically to its WOFF2 source.");

    const offRatio = await renderCard('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="500"><rect width="1000" height="500" fill="#ff0000"/></svg>', cacheDir, regularOnly);
    const offRatioMeta = await sharp(offRatio).metadata();
    assert.deepEqual([offRatioMeta.format, offRatioMeta.width, offRatioMeta.height], ["png", 1200, 630]);

    await assert.rejects(prepareCardFonts([Buffer.from("not-a-font")], process.cwd(), cacheDir), /unsupported font format/i);
  });
});
