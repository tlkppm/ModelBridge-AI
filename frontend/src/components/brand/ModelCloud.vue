<template>
  <section class="border-b border-slate-200 bg-white">
    <div class="mx-auto max-w-6xl px-5 py-12">
      <div class="text-center">
        <p class="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
          Model Ecosystem
        </p>
        <h2 class="mt-2 text-lg font-semibold tracking-tight text-slate-900">
          全球主流模型生态
        </h2>
        <p class="mx-auto mt-2 max-w-2xl text-sm text-slate-500">
          覆盖国际前沿与国内主流大模型，一个 API 连接完整生态
        </p>
      </div>

      <div
        class="mt-8 grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
      >
        <div
          v-for="item in brands"
          :key="item.key"
          class="group flex items-center gap-2.5 rounded-xl px-2 py-1.5 text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
        >
          <span
            class="inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-50 ring-1 ring-slate-200/80 grayscale transition group-hover:grayscale-0"
          >
            <img
              :src="item.src"
              :alt="item.label"
              class="h-full w-full object-contain p-1 opacity-70 transition group-hover:opacity-100"
              loading="lazy"
              referrerpolicy="no-referrer"
              @error="onLogoError"
            />
          </span>
          <span class="truncate text-sm font-medium">{{ item.label }}</span>
        </div>
      </div>

      <p class="mt-6 text-center text-xs text-slate-400">
        共 {{ brands.length }} 家主流模型 / 平台 · 持续扩展中
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { brandLogoUrl, ECOSYSTEM_BRANDS } from '@/utils/brand'

const brands = ECOSYSTEM_BRANDS.map((b) => ({
  ...b,
  src: brandLogoUrl(b.brand),
}))

function onLogoError(e: Event) {
  const img = e.target as HTMLImageElement | null
  if (!img) return
  img.style.visibility = 'hidden'
}
</script>