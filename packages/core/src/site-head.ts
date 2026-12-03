import type { HeadTag, PageData } from "./page.ts";
import type { PluginHead } from "./plugin.ts";

const pagePath = (path: string): string => (path.endsWith("/") ? path : `${path}/`);

export const cardPath = (url: string): string => (url === "/" ? "/og/index.png" : `/og${url.slice(0, -1)}.png`);

export const frontmatterImage = (page: PageData): string | undefined => {
  const image = page.frontmatter["image"];
  return typeof image === "string" && image !== "" ? image : undefined;
};

const key = (tag: HeadTag): string => `${tag.tag}:${tag.attrs["rel"] ?? tag.attrs["property"] ?? tag.attrs["name"] ?? ""}`;

export const siteHead =
  (site: string): PluginHead =>
  (page, tags) => {
    if (page.path === "/404") return [];
    const url = new URL(pagePath(page.path), site).href;
    const image = new URL(frontmatterImage(page) ?? cardPath(pagePath(page.path)), site).href;
    const meta = (attribute: "property" | "name", name: string, content: string): HeadTag => ({ tag: "meta", attrs: { [attribute]: name, content } });
    const own: readonly HeadTag[] = [
      { tag: "link", attrs: { rel: "canonical", href: url } },
      meta("property", "og:url", url),
      meta("property", "og:type", "website"),
      meta("property", "og:title", page.title),
      ...(page.description === undefined || page.description === "" ? [] : [meta("property", "og:description", page.description)]),
      meta("property", "og:image", image),
      meta("name", "twitter:card", "summary_large_image"),
      meta("name", "twitter:image", image),
    ];
    const given = new Set(tags.map(key));
    return own.filter((tag) => !given.has(key(tag)));
  };
