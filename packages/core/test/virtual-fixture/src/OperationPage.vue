<script setup lang="ts" vapor>
import { ref } from "vue";

const props = defineProps<{ readonly name: string; readonly count: number }>();
const clicks = ref(0);
</script>

<template>
  <article>
    <h1>{{ props.name }}</h1>
    <h2 id="slew">Slew</h2>
    <p class="summary">Operations: {{ props.count }}</p>
    <button type="button" class="counter" @click="clicks++">Clicks: {{ clicks }}</button>
  </article>
</template>
