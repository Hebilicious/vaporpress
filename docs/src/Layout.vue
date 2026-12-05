<script setup lang="ts" vapor>
import { RouterView, usePage } from "vaporpress/client";
import SearchDialog from "./SearchDialog.vue";
import { readmePages } from "./readme-pages.ts";

const page = usePage();
</script>

<template>
  <header class="header">
    <a class="brand" href="/">vaporpress</a>
    <nav class="nav" aria-label="Pages">
      <a v-for="link in readmePages" :key="link.path" :href="link.path" :aria-current="page.path === link.path ? 'page' : undefined">{{ link.title }}</a>
    </nav>
    <SearchDialog />
  </header>
  <div class="body">
    <aside v-if="page.headings.length > 0" class="toc" aria-label="On this page">
      <a v-for="heading in page.headings" :key="heading.slug" :class="`level-${heading.level}`" :href="`#${heading.slug}`">{{ heading.title }}</a>
    </aside>
    <main class="content" data-search><RouterView /></main>
  </div>
</template>
