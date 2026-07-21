<template>
  <div class="min-h-screen bg-white text-slate-900">
    <header class="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <div class="flex items-center gap-4">
          <router-link to="/" class="flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              MB
            </div>
            <span class="text-sm font-semibold">Developer Center</span>
          </router-link>
          <span class="hidden text-slate-300 sm:inline">/</span>
          <span class="hidden text-sm text-slate-500 sm:inline">API Docs</span>
        </div>
        <div class="flex items-center gap-3 text-sm">
          <a
            href="https://github.com/tlkppm/ModelBridge-AI"
            target="_blank"
            rel="noopener noreferrer"
            class="text-slate-500 hover:text-slate-800"
          >
            GitHub
          </a>
          <router-link to="/status" class="text-slate-500 hover:text-slate-800">状态</router-link>
          <router-link
            :to="auth.isLoggedIn ? '/developers/console' : '/login?redirect=/developers/console'"
            class="rounded-lg bg-slate-900 px-3 py-1.5 text-white hover:bg-slate-800"
          >
            {{ auth.isLoggedIn ? '控制台' : '登录' }}
          </router-link>
        </div>
      </div>
    </header>

    <div class="mx-auto flex max-w-7xl">
      <aside class="hidden w-64 shrink-0 border-r border-slate-100 md:block">
        <nav class="sticky top-14 max-h-[calc(100vh-3.5rem)] space-y-5 overflow-y-auto px-4 py-6 text-sm">
          <div v-for="group in navGroups" :key="group.title">
            <div class="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              {{ group.title }}
            </div>
            <ul class="space-y-0.5">
              <li v-for="item in group.items" :key="item.to">
                <router-link
                  :to="item.to"
                  class="block rounded-md px-2.5 py-1.5 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  active-class="!bg-slate-100 !font-medium !text-slate-900"
                >
                  {{ item.label }}
                </router-link>
              </li>
            </ul>
          </div>
        </nav>
      </aside>

      <main class="min-w-0 flex-1 px-4 py-8 sm:px-8">
        <div class="mb-4 flex flex-wrap gap-2 md:hidden">
          <router-link
            v-for="item in flatNav"
            :key="item.to"
            :to="item.to"
            class="rounded-full border border-slate-200 px-2.5 py-1 text-xs text-slate-600"
            active-class="!border-slate-900 !bg-slate-900 !text-white"
          >
            {{ item.label }}
          </router-link>
        </div>
        <router-view />
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'

const auth = useAuthStore()

const navGroups = [
  {
    title: '开始',
    items: [
      { label: '概览', to: '/developers' },
      { label: '快速开始', to: '/developers/quickstart' },
      { label: '认证', to: '/developers/authentication' },
    ],
  },
  {
    title: 'API 参考',
    items: [
      { label: 'Chat Completions', to: '/developers/chat' },
      { label: 'Streaming', to: '/developers/streaming' },
      { label: 'Vision', to: '/developers/vision' },
      { label: 'Image Generation', to: '/developers/images' },
      { label: 'Embeddings', to: '/developers/embeddings' },
      { label: 'Tools', to: '/developers/tools' },
      { label: 'Audio / Files', to: '/developers/audio-files-assistants' },
    ],
  },
  {
    title: '资源',
    items: [
      { label: '模型列表', to: '/developers/models' },
      { label: 'SDK 示例', to: '/developers/sdk' },
      { label: '错误码', to: '/developers/errors' },
      { label: '限流说明', to: '/developers/limits' },
      { label: 'Webhooks', to: '/developers/webhooks' },
    ],
  },
  {
    title: '开发者',
    items: [
      { label: 'Playground', to: '/developers/playground' },
      { label: 'API Key / 统计', to: '/developers/console' },
    ],
  },
]

const flatNav = computed(() => navGroups.flatMap((g) => g.items))
</script>