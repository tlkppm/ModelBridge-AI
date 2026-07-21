<template>
  <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
    <div class="text-sm text-slate-500">{{ title }}</div>
    <div class="mt-2 text-2xl font-semibold tracking-tight" :class="valueClass">
      {{ value }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  title: string
  value: string
  color?: 'indigo' | 'sky' | 'emerald' | 'amber'
}>()

const valueClass = computed(() => {
  const map = {
    indigo: 'text-indigo-600',
    sky: 'text-sky-600',
    emerald: 'text-emerald-600',
    amber: 'text-amber-600',
  }
  return map[props.color || 'indigo']
})
</script>