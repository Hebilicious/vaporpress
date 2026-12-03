import { pageMarkdown } from "@vaporpress/core/vite";
import type { RenderedPage } from "@vaporpress/core/vite";
import type { Page, SiteContent } from "./app.ts";

export const siteContent = (rendered: readonly RenderedPage[]): SiteContent => {
  const pages = rendered.filter((entry) => entry.url !== "/404").map((entry): Page => ({ path: entry.url, title: entry.page.title, description: entry.page.description ?? "", markdown: pageMarkdown(entry) }));
  const home = pages.find((page) => page.path === "/");
  return { title: home?.title ?? "", description: home?.description ?? "", pages };
};
