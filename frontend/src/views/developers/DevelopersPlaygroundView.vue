<template>
  <div class="max-w-5xl">
    <div class="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 class="text-3xl font-semibold tracking-tight text-slate-950">API Playground</h1>
        <p class="mt-2 text-slate-500">选择模型、输入 Prompt、查看响应（OpenAI 兼容）。</p>
      </div>
      <router-link to="/playground" class="text-sm text-indigo-600 hover:underline">
        控制台完整版
      </router-link>
    </div>
    <PlaygroundView />
  </div>
</template>

<script setup lang="ts">
import PlaygroundView from '@/views/playground/PlaygroundView.vue'
</script>