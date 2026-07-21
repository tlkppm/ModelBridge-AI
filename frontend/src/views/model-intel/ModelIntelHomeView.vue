<template>
  <div class="space-y-8" v-loading="loading">
    <section class="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
      <p class="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
        Model Intelligence Center
      </p>
      <h1 class="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
        AI 模型生态中心
      </h1>
      <p class="mt-3 max-w-2xl text-sm leading-7 text-slate-600">
        追踪全球智能发展，发现下一代 AI 核心。发现模型、比较模型、选择模型、调用模型、管理模型。
      </p>
      <p class="mt-2 max-w-3xl text-xs leading-6 text-slate-400">
        {{ overview?.disclaimer }}
      </p>
      <div class="mt-6 grid gap-3 sm:grid-cols-3">
        <div class="rounded-2xl bg-slate-50 p-4">
          <div class="text-2xl font-semibold">{{ overview?.stats?.models ?? '-' }}</div>
          <div class="mt-1 text-xs text-slate-500">公开模型</div>
        </div>
        <div class="rounded-2xl bg-slate-50 p-4">
          <div class="text-2xl font-semibold">{{ overview?.stats?.benchmarks ?? '-' }}</div>
          <div class="mt-1 text-xs text-slate-500">Benchmark 来源</div>
        </div>
        <div class="rounded-2xl bg-slate-50 p-4">
          <div class="text-2xl font-semibold">{{ overview?.stats?.timelineEvents ?? '-' }}</div>
          <div class="mt-1 text-xs text-slate-500">时间线事件</div>
        </div>
      </div>
      <div class="mt-6 flex flex-wrap gap-2">
        <router-link
          v-for="item in modules"
          :key="item.to"
          :to="item.to"
          class="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-700 hover:border-slate-300 hover:bg-slate-50"
        >
          {{ item.label }}
        </router-link>
      </div>
    </section>

    <section>
      <div class="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold">全球综合排行 · Top 5</h2>
          <p class="text-sm text-slate-500">来源公开 Benchmark，保留出处与更新时间</p>
        </div>
        <router-link to="/models/ranking" class="text-sm text-indigo-600 hover:underline">
          查看全部排行
        </router-link>
      </div>
      <div class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <article
          v-for="m in overview?.topOverall || []"
          :key="m.id"
          class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <div class="flex items-start justify-between gap-3">
            <div>
              <div class="text-base font-semibold">{{ m.name }}</div>
              <div class="mt-1 text-xs text-slate-500">{{ m.vendor }} · {{ m.version || '-' }}</div>
            </div>
            <div class="rounded-full bg-[#0b1f3a] px-2.5 py-1 text-xs font-semibold text-white">
              NO.{{ m.globalRank ?? '-' }}
            </div>
          </div>
          <div class="mt-4 text-2xl font-semibold text-indigo-600">
            {{ formatScore(m.benchmarkScore) }}
          </div>
          <div class="mt-1 text-xs text-slate-400">{{ m.sourceName || '公开来源' }}</div>
          <div class="mt-3 flex flex-wrap gap-1.5">
            <span
              v-for="tag in m.tags || []"
              :key="tag"
              class="rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-600"
            >
              {{ tag }}
            </span>
          </div>
          <div class="mt-4 flex gap-2">
            <router-link
              :to="`/models/${m.slug}`"
              class="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
            >
              查看详情
            </router-link>
            <router-link
              to="/register"
              class="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-700"
            >
              立即接入 API
            </router-link>
          </div>
        </article>
      </div>
    </section>

    <section>
      <div class="mb-4 flex items-end justify-between gap-3">
        <div>
          <h2 class="text-lg font-semibold">最新发展时间线</h2>
          <p class="text-sm text-slate-500">模型发布、升级、能力与价格变化</p>
        </div>
        <router-link to="/models/timeline" class="text-sm text-indigo-600 hover:underline">
          完整时间线
        </router-link>
      </div>
      <div class="space-y-3">
        <div
          v-for="e in overview?.recentTimeline || []"
          :key="e.id"
          class="rounded-2xl border border-slate-200 bg-white px-5 py-4"
        >
          <div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>{{ formatDate(e.eventDate) }}</span>
            <span>·</span>
            <span>{{ e.provider }}</span>
            <span>·</span>
            <span>{{ eventTypeLabel(e.eventType) }}</span>
          </div>
          <div class="mt-1 font-medium text-slate-900">{{ e.title }}</div>
          <p class="mt-1 text-sm text-slate-500">{{ e.description }}</p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { modelIntelApi, type EcosystemModelItem, type EcosystemTimelineEvent } from '@/api'

const loading = ref(true)
const overview = ref<{
  disclaimer?: string
  stats?: { models: number; benchmarks: number; timelineEvents: number }
  topOverall?: EcosystemModelItem[]
  recentTimeline?: EcosystemTimelineEvent[]
} | null>(null)

const modules = [
  { label: '全球模型排行榜', to: '/models/ranking' },
  { label: '模型发布时间线', to: '/models/timeline' },
  { label: '模型数据库', to: '/models/database' },
  { label: '模型能力对比', to: '/models/compare' },
]

function formatScore(v?: number) {
  if (v == null || Number.isNaN(Number(v))) return '-'
  return Number(v).toFixed(1)
}

function formatDate(v?: string) {
  if (!v) return '-'
  return String(v).slice(0, 10)
}

function eventTypeLabel(t?: string) {
  const map: Record<string, string> = {
    RELEASE: '模型发布',
    UPGRADE: '模型升级',
    CAPABILITY: '能力更新',
    PRICE: '价格调整',
    API_OPEN: 'API 开放',
  }
  return map[t || ''] || t || '-'
}

onMounted(async () => {
  try {
    const { data } = await modelIntelApi.overview()
    overview.value = data as any
  } finally {
    loading.value = false
  }
})
</script>