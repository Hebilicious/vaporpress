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
    <button class="theme-toggle" type="button" data-theme-toggle>
      <span class="to-dark"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg><span class="visually-hidden">Dark theme</span></span>
      <span class="to-light"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg><span class="visually-hidden">Light theme</span></span>
    </button>
  </header>
  <div class="body">
    <aside v-if="page.headings.length > 0" class="toc" aria-label="On this page">
      <a v-for="heading in page.headings" :key="heading.slug" :class="`level-${heading.level}`" :href="`#${heading.slug}`">{{ heading.title }}</a>
    </aside>
    <main class="content" data-search><RouterView /></main>
  </div>
</template>
