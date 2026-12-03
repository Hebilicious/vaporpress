<script setup lang="ts">
import { RouterView, usePage } from "@vaporpress/core/client";

const page = usePage();
</script>

<template>
  <RouterView v-if="page.frontmatter['plain'] === true" />
  <template v-else>
    <nav><a href="/">Home</a> <a href="/guide/">Guide</a></nav>
    <main data-search><RouterView /></main>
  </template>
</template>
