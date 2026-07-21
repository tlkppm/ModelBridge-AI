<template>
  <div class="min-h-screen bg-[#f8fafc] text-slate-900">
    <header class="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <router-link to="/" class="flex items-center gap-2">
          <div
            class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0b1f3a] text-xs font-bold text-white"
          >
            MB
          </div>
          <div>
            <div class="text-sm font-semibold tracking-tight">ModelBridge</div>
            <div class="text-[11px] text-slate-400">AI Model Intelligence Center</div>
          </div>
        </router-link>
        <nav class="hidden items-center gap-5 text-sm text-slate-600 md:flex">
          <router-link
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="hover:text-slate-900"
            :class="isActive(item.to) ? 'font-medium text-slate-900' : ''"
          >
            {{ item.label }}
          </router-link>
        </nav>
        <div class="flex items-center gap-2">
          <router-link to="/market" class="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100">
            API 市场
          </router-link>
          <router-link
            to="/register"
            class="rounded-lg bg-[#0b1f3a] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[#132a4a]"
          >
            立即接入
          </router-link>
        </div>
      </div>
      <div class="border-t border-slate-100 md:hidden">
        <div class="mx-auto flex max-w-6xl gap-3 overflow-x-auto px-5 py-2 text-xs text-slate-600">
          <router-link
            v-for="item in nav"
            :key="item.to"
            :to="item.to"
            class="shrink-0 rounded-full px-3 py-1"
            :class="isActive(item.to) ? 'bg-slate-900 text-white' : 'bg-slate-100'"
          >
            {{ item.label }}
          </router-link>
        </div>
      </div>
    </header>
    <main class="mx-auto max-w-6xl px-5 py-8">
      <router-view />
    </main>
    <footer class="border-t border-slate-200 bg-white">
      <div class="mx-auto max-w-6xl px-5 py-6 text-center text-xs text-slate-400">
        ModelBridge 不是评测机构 · 不训练模型 · 不自造 Benchmark ·
        模型与价格同步 OpenRouter · 能力指数透传 Artificial Analysis
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { useRoute } from 'vue-router'

const route = useRoute()
const nav = [
  { label: '生态中心', to: '/models' },
  { label: '排行榜', to: '/models/ranking' },
  { label: '时间线', to: '/models/timeline' },
  { label: '模型库', to: '/models/database' },
  { label: '对比', to: '/models/compare' },
]

function isActive(to: string) {
  if (to === '/models') return route.path === '/models'
  return route.path === to || route.path.startsWith(`${to}/`)
}
</script>