import { defineSite } from "@vaporpress/core/client";
import Layout from "./Layout.vue";

export default defineSite({ layout: Layout, title: (page) => page.title });
