import type { HeadTag, PageData } from "./page.ts";
import type { PluginHead } from "./plugin.ts";

/** The image of the social card of a page. `src` is relative to the option `site` of `vaporpress`, or absolute. */
export interface CardImage {
  readonly src: string;
  readonly alt: string;
}

/** The default export of the `image` module of `site-files`. `undefined` gives the page the card of the plugin. */
export type PageImage = (page: PageData) => CardImage | undefined;

const pagePath = (path: string): string => (path.endsWith("/") ? path : `${path}/`);

export const cardPath = (url: string): string => (url === "/" ? "/og/index.png" : url === "/index/" ? "/og.png" : `/og${url.slice(0, -1)}.png`);

const frontmatterImage = (page: PageData): CardImage | undefined => {
  const image = page.frontmatter["image"];
  return typeof image === "string" && image !== "" ? { src: image, alt: "" } : undefined;
};

const key = (tag: HeadTag): string => `${tag.tag}:${tag.attrs["rel"] ?? tag.attrs["property"] ?? tag.attrs["name"] ?? ""}`;

export const siteHead = (cards: boolean, image: PageImage | undefined): PluginHead => (page, tags, { site }) => {
  if (site === undefined) return [];
  const notFound = page.path === "/404";
  const path = notFound ? page.path : pagePath(page.path);
  const url = new URL(path, site).href;
  const card = frontmatterImage(page) ?? image?.(page) ?? (cards && !notFound ? { src: cardPath(path), alt: "" } : undefined);
  const meta = (attribute: "property" | "name", name: string, content: string): HeadTag => ({ tag: "meta", attrs: { [attribute]: name, content } });
  const imageTags = (src: string, alt: string): HeadTag[] => [
    meta("property", "og:image", src),
    ...(alt === "" ? [] : [meta("property", "og:image:alt", alt)]),
    meta("name", "twitter:card", "summary_large_image"),
    meta("name", "twitter:image", src),
    ...(alt === "" ? [] : [meta("name", "twitter:image:alt", alt)]),
  ];
  const own: readonly HeadTag[] = [
    { tag: "link", attrs: { rel: "canonical", href: url } },
    meta("property", "og:url", url),
    meta("property", "og:type", "website"),
    meta("property", "og:title", page.title),
    ...(page.description === undefined || page.description === "" ? [] : [meta("property", "og:description", page.description)]),
    ...(card === undefined ? [] : imageTags(new URL(card.src, site).href, card.alt)),
  ];
  const given = new Set(tags.map(key));
  return own.filter((tag) => !given.has(key(tag)));
};
