import type { HeadTag, PageData } from "./page.ts";
import type { PluginHead } from "./plugin.ts";

/** The image of the social card of a page. `src` is relative to the option `site` of `vaporpress`, or absolute. */
export interface CardImage {
  readonly src: string;
  readonly alt: string;
}

/** The default export of the `image` module of `site-files`. `undefined` gives the page the card of the plugin. */
export type PageImage = (page: PageData) => CardImage | undefined;

export const cardWidth = 1200;
export const cardHeight = 630;

interface ResolvedCard {
  readonly src: string;
  readonly alt: string;
  readonly generated: boolean;
}

const pagePath = (path: string): string => (path.endsWith("/") ? path : `${path}/`);

export const cardPath = (url: string): string => (url === "/" ? "/og/index.png" : url === "/index/" ? "/og.png" : `/og${url.slice(0, -1)}.png`);

const cardAlt = (page: PageData): string => {
  const title = page.title.trim();
  const description = (page.description ?? "").trim();
  if (title === "") return description;
  if (description === "" || description === title) return title;
  return `${title} — ${description}`;
};

const frontmatterImage = (page: PageData): ResolvedCard | undefined => {
  const image = page.frontmatter["image"];
  return typeof image === "string" && image !== "" ? { src: image, alt: "", generated: false } : undefined;
};

const customImage = (page: PageData, image: PageImage | undefined): ResolvedCard | undefined => {
  const result = image?.(page);
  return result === undefined ? undefined : { ...result, generated: false };
};

const key = (tag: HeadTag): string => `${tag.tag}:${tag.attrs["rel"] ?? tag.attrs["property"] ?? tag.attrs["name"] ?? ""}`;

export const siteHead = (cards: boolean, image: PageImage | undefined): PluginHead => (page, tags, { site }) => {
  if (site === undefined) return [];
  const notFound = page.path === "/404";
  const path = notFound ? page.path : pagePath(page.path);
  const url = new URL(path, site).href;
  const card: ResolvedCard | undefined =
    frontmatterImage(page) ?? customImage(page, image) ?? (cards && !notFound ? { src: cardPath(path), alt: cardAlt(page), generated: true } : undefined);
  const given = new Set(tags.map(key));
  const meta = (attribute: "property" | "name", name: string, content: string): HeadTag => ({ tag: "meta", attrs: { [attribute]: name, content } });
  const imageTags = (resolved: ResolvedCard, src: string): HeadTag[] => [
    ...(given.has("meta:og:image")
      ? []
      : [
          meta("property", "og:image", src),
          ...(resolved.generated ? [meta("property", "og:image:width", String(cardWidth)), meta("property", "og:image:height", String(cardHeight))] : []),
          ...(resolved.alt === "" ? [] : [meta("property", "og:image:alt", resolved.alt)]),
        ]),
    meta("name", "twitter:card", "summary_large_image"),
    ...(given.has("meta:twitter:image")
      ? []
      : [meta("name", "twitter:image", src), ...(resolved.alt === "" ? [] : [meta("name", "twitter:image:alt", resolved.alt)])]),
  ];
  const own: readonly HeadTag[] = [
    { tag: "link", attrs: { rel: "canonical", href: url } },
    meta("property", "og:url", url),
    meta("property", "og:type", "website"),
    meta("property", "og:title", page.title),
    ...(page.description === undefined || page.description === "" ? [] : [meta("property", "og:description", page.description)]),
    ...(card === undefined ? [] : imageTags(card, new URL(card.src, site).href)),
  ];
  return own.filter((tag) => !given.has(key(tag)));
};
