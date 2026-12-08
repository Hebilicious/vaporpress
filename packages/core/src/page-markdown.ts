import type { Element, ElementContent } from "hast";
import { toMdast } from "hast-util-to-mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import type { PageData } from "./page.ts";
import type { RenderedPage } from "./plugin.ts";
import { elementText, pageContent } from "./search-index.ts";

const dropped = new Set(["svg", "canvas", "button", "link", "meta"]);
const droppedRoles = new Set(["tablist", "tab"]);

const tokens = (value: Element["properties"][string]): string[] => (Array.isArray(value) ? value.map(String) : typeof value === "string" ? value.split(/\s+/) : []);

const roleOf = (node: Element): string | undefined => tokens(node.properties["role"])[0];

const childElement = (node: Element, tagName: string): Element | undefined =>
  node.children.find((child): child is Element => child.type === "element" && child.tagName === tagName);

const isCodeFrame = (node: Element): boolean => node.tagName === "figure" && childElement(node, "pre") !== undefined;

const dataLanguage = (node: Element): string | undefined => {
  const value = node.properties["dataLanguage"];
  return typeof value === "string" && value !== "" ? value : undefined;
};

const withLanguage = (pre: Element, parent: Element): Element => {
  const code = childElement(pre, "code");
  if (code === undefined) return pre;
  const classes = tokens(code.properties["className"]).filter((name) => name !== "");
  if (classes.some((name) => name.startsWith("language-"))) return pre;
  const language = dataLanguage(code) ?? dataLanguage(pre) ?? (isCodeFrame(parent) ? dataLanguage(parent) : undefined);
  if (language === undefined) return pre;
  const tagged: Element = { ...code, properties: { ...code.properties, className: [...classes, `language-${language}`] } };
  return { ...pre, children: pre.children.map((child) => (child === code ? tagged : child)) };
};

const isDropped = (node: Element, parent: Element): boolean =>
  dropped.has(node.tagName) ||
  node.properties["ariaHidden"] === "true" ||
  droppedRoles.has(roleOf(node) ?? "") ||
  (node.tagName === "figcaption" && isCodeFrame(parent));

const findAll = (node: Element, test: (element: Element) => boolean): Element[] =>
  node.children.flatMap((child) => (child.type === "element" ? [...(test(child) ? [child] : []), ...findAll(child, test)] : []));

const paragraph = (tagName: "strong" | "code", text: string): ElementContent[] =>
  text === "" ? [] : [{ type: "element", tagName: "p", properties: {}, children: [{ type: "element", tagName, properties: {}, children: [{ type: "text", value: text }] }] }];

const tabLabel = (panel: Element, tabs: readonly Element[]): string => {
  const labelledBy = tokens(panel.properties["ariaLabelledBy"]);
  const panelId = tokens(panel.properties["id"])[0];
  const labelling = tabs.filter((tab) => labelledBy.includes(String(tab.properties["id"])));
  const controlling = tabs.filter((tab) => panelId !== undefined && tokens(tab.properties["ariaControls"]).includes(panelId));
  return (labelling.length > 0 ? labelling : controlling).map(elementText).join(" ");
};

const lead = (node: Element, tabs: readonly Element[]): ElementContent[] => {
  if (roleOf(node) === "tabpanel") return paragraph("strong", tabLabel(node, tabs));
  const caption = isCodeFrame(node) ? childElement(node, "figcaption") : undefined;
  return caption === undefined ? [] : paragraph("code", elementText(caption));
};

const isCallout = (node: Element): boolean => node.tagName === "aside" || roleOf(node) === "note";

const hasContent = (nodes: readonly ElementContent[]): boolean =>
  nodes.some((node) => (node.type === "text" ? node.value.trim() !== "" : node.type === "element" && (node.tagName === "img" || hasContent(node.children))));

const clean = (node: Element, tabs: readonly Element[]): ElementContent[] =>
  node.children.flatMap((child): ElementContent[] => {
    if (child.type === "comment") return [];
    if (child.type !== "element") return [child];
    if (isDropped(child, node)) return [];
    const element = child.tagName === "pre" ? withLanguage(child, node) : isCallout(child) ? { ...child, tagName: "blockquote" } : child;
    const children = [...lead(element, tabs), ...clean(element, tabs)];
    return element.tagName === "a" && !hasContent(children) ? [] : [{ ...element, children }];
  });

export const descriptionQuote = ({ description }: PageData): string[] => (description === undefined || description === "" ? [] : [`> ${description}`]);

const htmlMarkdown = (html: string): string => {
  const content = pageContent(html, { fallback: true });
  const children = content === undefined ? [] : clean(content, findAll(content, (node) => roleOf(node) === "tab"));
  return toMarkdown(toMdast({ type: "element", tagName: "div", properties: {}, children }), { extensions: [gfmToMarkdown()], bullet: "-", rule: "-" });
};

const convert = ({ page, html, markdown }: RenderedPage): string => {
  const body = (markdown ?? htmlMarkdown(html)).trim();
  const [first = "", ...rest] = body.split("\n\n");
  const blocks = first.startsWith("# ") ? [first, ...rest] : [`# ${page.title}`, first, ...rest];
  return `${[blocks[0], ...descriptionQuote(page), ...blocks.slice(1)].filter((block) => block !== "").join("\n\n")}\n`;
};

const converted = new WeakMap<RenderedPage, string>();

/** The Markdown of a rendered page: its title, its description as a quote, and its content, from its Markdown file or else from its HTML. Each plugin that asks for the same page gets the same string, converted once. */
export const pageMarkdown = (page: RenderedPage): string => {
  const known = converted.get(page);
  if (known !== undefined) return known;
  const markdown = convert(page);
  converted.set(page, markdown);
  return markdown;
};
