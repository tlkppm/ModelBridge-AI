<template>
  <div class="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
    <header class="mx-auto flex max-w-4xl items-center justify-between px-6 py-6">
      <div>
        <div class="text-sm font-semibold text-slate-900">历史事件</div>
        <div class="text-xs text-slate-400">Incident History</div>
      </div>
      <router-link to="/status" class="text-sm text-indigo-600 hover:underline">
        返回 Status
      </router-link>
    </header>

    <main class="mx-auto max-w-4xl space-y-4 px-6 pb-16">
      <div v-if="loading" class="py-16 text-center text-sm text-slate-400">加载中...</div>
      <article
        v-for="inc in items"
        :key="inc.id"
        class="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0 flex-1">
            <div class="text-xs text-slate-400">{{ formatDate(inc.startedAt) }}</div>
            <router-link
              :to="`/incidents/${inc.id}`"
              class="mt-1 block text-lg font-semibold text-slate-900 hover:text-indigo-600"
            >
              {{ inc.title }}
            </router-link>
            <p class="mt-1 text-sm text-slate-600">
              {{ inc.userMessage || inc.description || '—' }}
            </p>
            <div
              v-if="inc.rootCause || inc.rootCauseSummary"
              class="mt-2 rounded-lg bg-orange-50 px-3 py-2 text-xs leading-5 text-orange-900"
            >
              <span class="font-medium">问题定位：</span>
              {{ inc.rootCause || String(inc.rootCauseSummary || '').replace(/^问题定位：/, '') }}
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-2 text-xs">
              <span
                class="rounded-full px-2.5 py-1 font-medium"
                :class="statusClass(inc.status)"
              >
                {{ inc.statusLabel || inc.status }}
                <template v-if="inc.statusLabelZh"> · {{ inc.statusLabelZh }}</template>
              </span>
              <span class="text-slate-500">
                持续 {{ inc.durationLabel || formatDurationFallback(inc) }}
              </span>
              <span v-if="inc.modelName" class="text-slate-400">· {{ inc.modelName }}</span>
              <span class="text-slate-400">
                · {{ inc.impactScopeLabel || inc.impactScope || '部分用户' }}
              </span>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1">
            <span
              class="rounded-full px-2.5 py-1 text-xs font-medium"
              :class="severityClass(inc.severity)"
            >
              {{ inc.severityLabel || inc.severity }}
            </span>
          </div>
        </div>
      </article>
      <div v-if="!loading && !items.length" class="py-16 text-center text-sm text-slate-400">
        暂无事件
      </div>
    </main>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { healthApi } from '@/api'

const loading = ref(true)
const items = ref<any[]>([])

function formatDate(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function formatDurationFallback(inc: any) {
  if (inc.durationMinutes) return `约 ${inc.durationMinutes} 分钟`
  return '—'
}

function statusClass(s?: string) {
  if (s === 'resolved') return 'bg-emerald-100 text-emerald-800'
  if (s === 'monitoring') return 'bg-amber-100 text-amber-800'
  if (s === 'identified') return 'bg-orange-100 text-orange-800'
  if (s === 'investigating') return 'bg-rose-100 text-rose-800'
  return 'bg-slate-100 text-slate-600'
}

function severityClass(s: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'bg-rose-100 text-rose-800'
  if (v === 'MAJOR' || v === 'HIGH') return 'bg-orange-100 text-orange-800'
  if (v === 'MINOR' || v === 'MEDIUM') return 'bg-amber-100 text-amber-800'
  if (v === 'LOW') return 'bg-slate-100 text-slate-600'
  return 'bg-slate-100 text-slate-600'
}

onMounted(async () => {
  try {
    const { data } = await healthApi.incidentHistory(100)
    items.value = Array.isArray(data) ? data : []
  } finally {
    loading.value = false
  }
})
</script>