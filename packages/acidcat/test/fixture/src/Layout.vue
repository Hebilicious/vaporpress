<script setup lang="ts">
import { RouterView } from "@vaporpress/core/client";
</script>

<template>
  <nav><a href="/">Home</a> <a href="/guide/">Guide</a></nav>
  <main data-search><RouterView /></main>
</template>
