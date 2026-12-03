import { defineSite } from "@vaporpress/core/client";
import Layout from "./Layout.vue";

export default defineSite({
  layout: Layout,
  title: (page) => page.title,
  head: (page) => [
    ...(page.description === undefined ? [] : [{ tag: "meta", attrs: { name: "description", content: page.description } } as const]),
    { tag: "meta", attrs: { property: "og:type", content: "article" } },
  ],
});
