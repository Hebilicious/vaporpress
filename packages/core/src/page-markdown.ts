import type { Element, ElementContent } from "hast";
import { toMdast } from "hast-util-to-mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import type { RenderedPage } from "./plugin.ts";
import { pageContent } from "./search-index.ts";

const dropped = new Set(["svg", "canvas", "button", "link", "meta"]);

const isDropped = (node: Element): boolean => dropped.has(node.tagName) || node.properties["ariaHidden"] === "true";

const clean = (node: Element): ElementContent[] =>
  node.children.flatMap((child): ElementContent[] => {
    if (child.type === "comment") return [];
    if (child.type !== "element") return [child];
    if (isDropped(child)) return [];
    return [{ ...child, children: clean(child) }];
  });

const convert = ({ page, html }: RenderedPage): string => {
  const content = pageContent(html, { fallback: true });
  const children = content === undefined ? [] : clean(content);
  const body = toMarkdown(toMdast({ type: "element", tagName: "div", properties: {}, children }), { extensions: [gfmToMarkdown()], bullet: "-", rule: "-" }).trim();
  const [first = "", ...rest] = body.split("\n\n");
  const blocks = first.startsWith("# ") ? [first, ...rest] : [`# ${page.title}`, first, ...rest];
  const lead = page.description === undefined || page.description === "" ? [] : [`> ${page.description}`];
  return `${[blocks[0], ...lead, ...blocks.slice(1)].filter((block) => block !== "").join("\n\n")}\n`;
};

const converted = new WeakMap<RenderedPage, string>();

/** The Markdown of a rendered page: its title, its description as a quote, and its content. Each plugin that asks for the same page gets the same string, converted once. */
export const pageMarkdown = (page: RenderedPage): string => {
  const known = converted.get(page);
  if (known !== undefined) return known;
  const markdown = convert(page);
  converted.set(page, markdown);
  return markdown;
};
