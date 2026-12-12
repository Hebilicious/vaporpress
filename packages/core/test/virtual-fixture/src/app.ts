import { defineSite } from "@vaporpress/core/client";
import Layout from "./Layout.vue";

export default defineSite({
  layout: Layout,
  title: (page) => (page.title === "" ? "Virtual Fixture" : `${page.title} | Virtual Fixture`),
  head: (page) => (page.description === undefined ? [] : [{ tag: "meta", attrs: { name: "description", content: page.description } }]),
});
