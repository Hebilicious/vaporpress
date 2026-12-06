import { defineSite } from "vaporpress/client";
import Layout from "./Layout.vue";
import "virtual:cssforge.css";
import "./site.css";

export default defineSite({
  layout: Layout,
  title: (page) => (page.path === "/" ? "vaporpress" : `${page.title} | vaporpress`),
  head: (page) => [{ tag: "meta", attrs: { name: "description", content: page.description ?? "" } }],
});
