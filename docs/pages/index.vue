<script setup lang="ts" vapor>
import { readmePages } from "../src/readme-pages.ts";

defineOptions({
  __page: {
    title: "vaporpress",
    description: "The documentation of vaporpress. Install it, write pages, add plugins, give the pages to agents and deploy the site.",
    frontmatter: {},
    headings: [],
  },
});
</script>

<template>
  <h1>vaporpress</h1>
  <p>Documentation sites with Markdown pages and Vue in Vapor mode.</p>
  <ul>
    <li v-for="link in readmePages" :key="link.path"><a :href="link.path">{{ link.title }}</a></li>
  </ul>
</template>
