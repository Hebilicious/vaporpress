<script setup lang="ts" vapor>
import { RouterView, usePage } from "@vaporpress/core/client";

const page = usePage();
</script>

<template>
  <nav>
    <a href="/">Home</a>
    <a href="/virtual/md/">Virtual MD</a>
    <a href="/virtual/component/">MountService</a>
    <a href="/extra/note/">Extra Virtual</a>
  </nav>
  <aside>
    <a v-for="heading in page.headings" :key="heading.slug" :href="`#${heading.slug}`">{{ heading.title }}</a>
  </aside>
  <main data-search><RouterView /></main>
</template>
