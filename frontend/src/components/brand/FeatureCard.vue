<template>
  <article
    class="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
  >
    <div
      class="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-semibold tracking-wide text-white"
    >
      {{ indexLabel }}
    </div>
    <h3 class="mt-4 text-sm font-semibold tracking-tight text-slate-900">
      {{ title }}
    </h3>
    <p class="mt-2 text-sm leading-6 text-slate-500 whitespace-pre-line">
      {{ description }}
    </p>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  title: string
  description: string
  index?: number
}>()

const indexLabel = computed(() =>
  String((props.index ?? 0) + 1).padStart(2, '0'),
)
</script>