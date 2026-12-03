import type { Element, ElementContent, Nodes } from "hast";
import { fromHtml } from "hast-util-from-html";
import { toMdast } from "hast-util-to-mdast";
import { gfmToMarkdown } from "mdast-util-gfm";
import { toMarkdown } from "mdast-util-to-markdown";
import type { PluginFile, RenderedPage } from "@vaporpress/core/vite";
import { contentPath } from "./app.ts";
import type { Page, SiteContent } from "./app.ts";

const dropped = new Set(["script", "style", "template", "svg", "canvas", "button", "noscript", "link", "meta"]);

const isElement = (node: Nodes | ElementContent): node is Element => node.type === "element";

const find = (node: Nodes, test: (element: Element) => boolean): Element | undefined => {
  if (isElement(node) && test(node)) return node;
  if (node.type !== "element" && node.type !== "root") return undefined;
  for (const child of node.children) {
    const found = find(child, test);
    if (found !== undefined) return found;
  }
  return undefined;
};

const isDropped = (node: Element): boolean => dropped.has(node.tagName) || node.properties["ariaHidden"] === "true" || node.properties["dataSearchIgnore"] !== undefined;

const clean = (node: Element): ElementContent[] =>
  node.children.flatMap((child): ElementContent[] => {
    if (child.type === "comment") return [];
    if (!isElement(child)) return [child];
    if (isDropped(child)) return [];
    return [{ ...child, children: clean(child) }];
  });

const pageMarkdown = ({ page, html }: RenderedPage): string => {
  const root = fromHtml(html, { fragment: true });
  const content = find(root, (node) => node.properties["dataSearch"] !== undefined) ?? find(root, (node) => node.tagName === "main");
  const children = content === undefined ? root.children.flatMap((child) => (isElement(child) ? clean({ ...child, tagName: "div" }) : [])) : clean(content);
  const body = toMarkdown(toMdast({ type: "element", tagName: "div", properties: {}, children }), { extensions: [gfmToMarkdown()], bullet: "-", rule: "-" }).trim();
  const [first = "", ...rest] = body.split("\n\n");
  const blocks = first.startsWith("# ") ? [first, ...rest] : [`# ${page.title}`, first, ...rest];
  const lead = page.description === undefined || page.description === "" ? [] : [`> ${page.description}`];
  return `${[blocks[0], ...lead, ...blocks.slice(1)].filter((block) => block !== "").join("\n\n")}\n`;
};

const llmsText = (content: SiteContent): string => {
  const lead = [`# ${content.title}`, ...(content.description === "" ? [] : [`> ${content.description}`])].join("\n\n");
  const pages = content.pages.map((page) => `- [${page.title}](${page.path}index.md)${page.description === "" ? "" : `: ${page.description}`}`);
  const agents = ["- [MCP server](/mcp): the pages of this site as MCP tools.", "- [HTTP API](/api/capabilities): the same capabilities over HTTP. The catalog is at /api/catalog.", "- [Full text](/llms-full.txt): every page of this site as Markdown, in one file."];
  return `${[lead, `## Pages\n\n${pages.join("\n")}`, `## For agents\n\n${agents.join("\n")}`].join("\n\n")}\n`;
};

export const siteContent = (rendered: readonly RenderedPage[]): SiteContent => {
  const pages = rendered.filter((entry) => entry.url !== "/404").map((entry): Page => ({ path: entry.url, title: entry.page.title, description: entry.page.description ?? "", markdown: pageMarkdown(entry) }));
  const home = pages.find((page) => page.path === "/");
  return { title: home?.title ?? "", description: home?.description ?? "", pages };
};

export const agentFiles = (content: SiteContent): readonly PluginFile[] => [
  ...content.pages.map((page) => ({ path: `${page.path}index.md`, content: page.markdown })),
  { path: contentPath, content: JSON.stringify(content) },
  { path: "/llms.txt", content: llmsText(content) },
  { path: "/llms-full.txt", content: content.pages.map((page) => page.markdown).join("\n\n---\n\n") },
];
