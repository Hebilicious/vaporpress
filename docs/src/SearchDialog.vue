<script setup lang="ts" vapor>
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from "vue";
import { isSearchShortcut } from "vaporpress/behaviors";
import { loadSearch, markText, type SearchResult } from "vaporpress/search";

const dialog = useTemplateRef<HTMLDialogElement>("dialog");
const query = ref("");
const results = ref<SearchResult[]>([]);

const open = () => {
  dialog.value?.showModal();
  dialog.value?.querySelector("input")?.focus();
};

const onKey = (event: KeyboardEvent) => {
  if (!isSearchShortcut(event)) return;
  event.preventDefault();
  open();
};

watch(query, async (text) => {
  const search = await loadSearch();
  results.value = text.trim() === "" ? [] : search.search(text, 10);
});

onMounted(() => document.addEventListener("keydown", onKey));
onUnmounted(() => document.removeEventListener("keydown", onKey));
</script>

<template>
  <button class="search-button" type="button" @click="open">Search <kbd>/</kbd></button>
  <dialog ref="dialog" class="search" aria-label="Search" @click.self="dialog?.close()">
    <input v-model="query" type="search" placeholder="Search the docs" aria-label="Search the docs" />
    <ul>
      <li v-for="result in results" :key="result.id">
        <a :href="result.id" @click="dialog?.close()">
          <span class="titles">{{ result.titles.join(" > ") }}</span>
          <span v-html="markText(result.title, result.terms)"></span>
        </a>
      </li>
    </ul>
  </dialog>
</template>
