<template>
  <span
    class="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg bg-white ring-1 ring-slate-200/80"
    :class="sizeClass"
    :title="title || brandLabel(resolvedBrand)"
  >
    <img
      v-if="!failed"
      :src="src"
      :alt="brandLabel(resolvedBrand)"
      class="h-full w-full object-contain p-1"
      loading="lazy"
      referrerpolicy="no-referrer"
      @error="failed = true"
    />
    <span
      v-else
      class="text-[10px] font-bold uppercase text-slate-500"
    >
      {{ letter }}
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { brandLabel, brandLogoUrl, detectBrand } from '@/utils/brand'

const props = withDefaults(
  defineProps<{
    brand?: string
    logoUrl?: string
    name?: string
    size?: 'sm' | 'md' | 'lg'
    title?: string
  }>(),
  { size: 'md' },
)

const failed = ref(false)

const resolvedBrand = computed(
  () => props.brand || detectBrand(props.name, props.title),
)

const src = computed(() => brandLogoUrl(resolvedBrand.value, props.logoUrl))

const letter = computed(() => (resolvedBrand.value || 'AI').slice(0, 2).toUpperCase())

const sizeClass = computed(() => {
  if (props.size === 'sm') return 'h-6 w-6'
  if (props.size === 'lg') return 'h-10 w-10'
  return 'h-8 w-8'
})

watch(
  () => [props.brand, props.logoUrl, props.name],
  () => {
    failed.value = false
  },
)
</script>