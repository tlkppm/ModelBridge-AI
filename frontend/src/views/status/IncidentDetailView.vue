<template>
  <div class="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
    <header class="mx-auto flex max-w-3xl items-center justify-between px-6 py-6">
      <router-link to="/incidents" class="text-sm text-indigo-600 hover:underline">
        返回事件列表
      </router-link>
      <router-link to="/status" class="text-sm text-slate-500 hover:text-indigo-600">
        Status
      </router-link>
    </header>

    <main v-if="loading" class="mx-auto max-w-3xl px-6 py-16 text-center text-sm text-slate-400">
      加载中...
    </main>
    <main v-else-if="error" class="mx-auto max-w-3xl px-6 py-16 text-center text-sm text-rose-500">
      {{ error }}
    </main>
    <main v-else-if="incident" class="mx-auto max-w-3xl space-y-6 px-6 pb-16">
      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 class="text-2xl font-semibold text-slate-900">{{ incident.title }}</h1>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <span
                class="rounded-full px-3 py-1 text-xs font-medium"
                :class="statusClass(incident.status)"
              >
                {{ incident.statusLabel || incident.status }}
                <span v-if="incident.statusLabelZh" class="opacity-80">
                  · {{ incident.statusLabelZh }}
                </span>
              </span>
              <span
                class="rounded-full px-3 py-1 text-xs font-medium"
                :class="severityClass(incident.severity)"
              >
                {{ incident.severityLabel || incident.severity }}
              </span>
            </div>
          </div>
        </div>

        <div class="mt-5 grid gap-3 sm:grid-cols-2">
          <div class="rounded-xl bg-slate-50 p-4">
            <div class="text-xs text-slate-400">影响范围</div>
            <div class="mt-1 text-sm text-slate-800">
              {{ incident.impactScopeLabel || incident.impactScope || '—' }}
              <span v-if="incident.modelName || incident.displayName" class="text-slate-500">
                · {{ incident.displayName || incident.modelName }}
              </span>
            </div>
          </div>
          <div class="rounded-xl bg-slate-50 p-4">
            <div class="text-xs text-slate-400">影响等级</div>
            <div class="mt-1 text-sm font-medium text-slate-800">
              {{ incident.impactLevelLabel || incident.severityLabel || incident.severity }}
            </div>
          </div>
          <div class="rounded-xl bg-slate-50 p-4">
            <div class="text-xs text-slate-400">开始时间</div>
            <div class="mt-1 text-sm text-slate-800">{{ formatTime(incident.startedAt) }}</div>
          </div>
          <div class="rounded-xl bg-slate-50 p-4">
            <div class="text-xs text-slate-400">结束时间</div>
            <div class="mt-1 text-sm text-slate-800">
              {{
                incident.resolvedAt || incident.endedAt
                  ? formatTime(incident.resolvedAt || incident.endedAt)
                  : '进行中'
              }}
            </div>
          </div>
          <div class="rounded-xl bg-slate-50 p-4 sm:col-span-2">
            <div class="text-xs text-slate-400">持续时间</div>
            <div class="mt-1 text-sm font-medium text-slate-800">
              {{ incident.durationLabel || formatDurationFallback(incident) }}
            </div>
          </div>
        </div>

        <div class="mt-4 grid gap-3 sm:grid-cols-3">
          <div class="rounded-xl border border-slate-100 p-4 text-sm leading-6 text-slate-700">
            <div class="text-xs text-slate-400">问题原因</div>
            <div class="mt-1 whitespace-pre-wrap">{{ incident.rootCause || '—' }}</div>
          </div>
          <div class="rounded-xl border border-slate-100 p-4 text-sm leading-6 text-slate-700">
            <div class="text-xs text-slate-400">调查过程</div>
            <div class="mt-1 whitespace-pre-wrap">{{ incident.investigationNotes || '—' }}</div>
          </div>
          <div class="rounded-xl border border-slate-100 p-4 text-sm leading-6 text-slate-700">
            <div class="text-xs text-slate-400">解决方案</div>
            <div class="mt-1 whitespace-pre-wrap">{{ incident.resolutionNotes || '—' }}</div>
          </div>
        </div>

        <div class="mt-4 rounded-xl border border-slate-100 p-4 text-sm leading-6 text-slate-700">
          <div class="text-xs text-slate-400">描述</div>
          <div class="mt-1 whitespace-pre-wrap">
            {{ incident.userMessage || incident.description || '—' }}
          </div>
        </div>
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 class="mb-4 text-sm font-medium text-slate-800">事件生命周期</h2>
        <ol class="space-y-0 border-l border-slate-200 pl-5">
          <li
            v-for="phase in lifecycle"
            :key="phase.key"
            class="relative pb-5 last:pb-0"
          >
            <span
              class="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white"
              :class="phaseDotClass(phase)"
            />
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div
                  class="text-sm font-medium"
                  :class="phase.done || phase.current ? 'text-slate-800' : 'text-slate-400'"
                >
                  {{ phase.title }}
                </div>
                <p class="mt-0.5 text-xs leading-5 text-slate-500">
                  {{ phase.message }}
                </p>
                <div class="mt-1 text-[11px] text-slate-400">
                  {{ phase.at ? formatTime(phase.at) : '—' }}
                </div>
              </div>
              <span
                class="rounded-full px-2 py-0.5 text-[11px] font-medium"
                :class="phase.current
                  ? 'bg-indigo-100 text-indigo-700'
                  : phase.done
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-slate-100 text-slate-400'"
              >
                {{ phase.current ? '当前' : phase.done ? '完成' : '待处理' }}
              </span>
            </div>
          </li>
        </ol>
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 class="mb-4 text-sm font-medium text-slate-800">更新时间线</h2>
        <IncidentTimeline
          :items="updateItems"
          empty-text="暂无更新记录"
        />
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { healthApi } from '@/api'
import IncidentTimeline from '@/components/status/IncidentTimeline.vue'

const route = useRoute()
const loading = ref(true)
const error = ref('')
const incident = ref<any>(null)

const lifecycle = computed(() => incident.value?.lifecycle || [])

const updateItems = computed(() =>
  (incident.value?.updates || []).map((u: any) => ({
    id: u.id,
    title: u.statusLabel || u.status || '更新',
    message: u.message,
    status: u.status,
    statusLabel: u.statusLabelZh
      ? `${u.statusLabel} · ${u.statusLabelZh}`
      : u.statusLabel,
    createdAt: u.createdAt,
  })),
)

function formatTime(v?: string | Date | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function formatDurationFallback(inc: any) {
  if (inc?.durationMinutes) return `约 ${inc.durationMinutes} 分钟`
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

function phaseDotClass(phase: { done?: boolean; current?: boolean; status?: string }) {
  if (phase.current) return 'bg-indigo-500'
  if (phase.done) {
    if (phase.status === 'resolved') return 'bg-emerald-500'
    if (phase.status === 'monitoring') return 'bg-amber-400'
    if (phase.status === 'identified') return 'bg-orange-500'
    return 'bg-rose-400'
  }
  return 'bg-slate-300'
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const { data } = await healthApi.incidentDetail(String(route.params.id || ''))
    incident.value = data
  } catch (e: any) {
    error.value = e?.response?.data?.message || e?.message || '加载失败'
    incident.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => route.params.id, load)
</script>