<template>
  <div class="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
    <header class="mx-auto flex max-w-4xl items-center justify-between px-6 py-6">
      <router-link to="/" class="flex items-center gap-2">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
          MB
        </div>
        <div>
          <div class="text-sm font-semibold text-slate-900">ModelBridge Status</div>
          <div class="text-xs text-slate-400">公开服务状态页</div>
        </div>
      </router-link>
      <div class="flex items-center gap-3 text-sm">
        <span class="text-slate-400">{{ updatedText }}</span>
        <router-link to="/" class="text-indigo-600 hover:underline">返回首页</router-link>
      </div>
    </header>

    <main class="mx-auto max-w-4xl space-y-6 px-6 pb-16">
      <!-- 总览 -->
      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 class="text-2xl font-semibold text-slate-900">系统状态</h1>
            <p class="mt-1 text-sm text-slate-500">实时探测 · 异常事件 · 约 30 秒自动刷新</p>
          </div>
          <div
            class="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium"
            :class="overallBadgeClass"
          >
            <el-icon :size="16">
              <component :is="overallIcon" />
            </el-icon>
            {{ overallLabel }}
          </div>
        </div>

        <div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div class="rounded-xl bg-slate-50 p-4 text-center">
            <div class="text-2xl font-semibold text-slate-900">{{ summary.total }}</div>
            <div class="text-xs text-slate-500">全部模型</div>
          </div>
          <div class="rounded-xl bg-emerald-50 p-4 text-center">
            <div class="text-2xl font-semibold text-emerald-700">{{ summary.healthy }}</div>
            <div class="text-xs text-emerald-600">正常</div>
          </div>
          <div class="rounded-xl bg-amber-50 p-4 text-center">
            <div class="text-2xl font-semibold text-amber-700">{{ summary.degraded }}</div>
            <div class="text-xs text-amber-600">降级</div>
          </div>
          <div class="rounded-xl bg-rose-50 p-4 text-center">
            <div class="text-2xl font-semibold text-rose-700">{{ summary.offline }}</div>
            <div class="text-xs text-rose-600">离线</div>
          </div>
          <div class="rounded-xl bg-indigo-50 p-4 text-center">
            <div class="text-2xl font-semibold text-indigo-700">{{ summary.activeIncidents }}</div>
            <div class="text-xs text-indigo-600">活跃事件</div>
          </div>
        </div>
      </section>

      <!-- 活跃事件 -->
      <section
        v-if="activeIncidents.length"
        class="overflow-hidden rounded-2xl border border-rose-100 bg-white shadow-sm"
      >
        <div class="border-b border-rose-50 bg-rose-50/60 px-5 py-3 text-sm font-medium text-rose-800">
          进行中的事件
        </div>
        <div
          v-for="inc in activeIncidents"
          :key="inc.id"
          class="border-b border-slate-50 px-5 py-4 last:border-0"
        >
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div class="font-medium text-slate-900">{{ inc.title }}</div>
              <p class="mt-1 text-sm leading-6 text-slate-600">
                {{ inc.userMessage || inc.description }}
              </p>
              <div class="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
                <span>{{ formatTime(inc.startedAt) }}</span>
                <span v-if="inc.modelName">· {{ inc.modelName }}</span>
                <span>· {{ inc.affectedFeatureLabel || inc.affectedFeature }}</span>
                <span>· {{ inc.impactScopeLabel || inc.impactScope }}</span>
              </div>
            </div>
            <div class="flex flex-col items-end gap-1">
              <span class="rounded-full px-2.5 py-1 text-xs font-medium" :class="severityClass(inc.severity)">
                {{ inc.severityLabel || inc.severity }}
              </span>
              <span class="text-xs text-slate-500">{{ inc.statusLabel || inc.status }}</span>
            </div>
          </div>
        </div>
      </section>

      <!-- 模型列表 -->
      <section class="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div class="border-b border-slate-50 px-5 py-3 text-sm font-medium text-slate-700">
          AI 模型
        </div>
        <div
          v-for="m in models"
          :key="m.modelId"
          class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-50 px-5 py-4 last:border-0"
        >
          <div class="flex items-center gap-3">
            <BrandLogo :brand="m.brand" :logo-url="m.logoUrl" :name="m.name" />
            <div>
              <div class="font-medium text-slate-900">{{ m.displayName }}</div>
              <div class="mt-0.5 text-xs text-slate-400">
                {{ m.name }} · {{ m.providerName }}
              </div>
              <div
                v-if="m.activeIncident?.userMessage || m.impactDescription"
                class="mt-1 max-w-md text-xs leading-5 text-slate-500"
              >
                {{ m.activeIncident?.userMessage || m.impactDescription }}
              </div>
            </div>
          </div>
          <div class="flex flex-wrap items-center gap-4 text-sm">
            <span v-if="m.averageLatency" class="text-slate-500">{{ m.averageLatency }}ms</span>
            <span
              v-if="m.effectiveSuccessRate != null || m.availability != null"
              class="text-slate-500"
            >
              有效
              {{
                m.effectiveSuccessRate != null ? m.effectiveSuccessRate : m.availability
              }}%
            </span>
            <span
              v-if="m.healthScore != null && m.healthScore > 0"
              class="text-slate-500"
            >
              分 {{ m.healthScore }}
            </span>
            <span
              class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
              :class="badgeClass(m.currentStatus)"
            >
              <el-icon :size="14">
                <component :is="statusIcon(m.currentStatus)" />
              </el-icon>
              {{ m.label || statusLabel(m.currentStatus) }}
            </span>
          </div>
        </div>
        <div v-if="errorMsg" class="p-10 text-center text-sm text-rose-500">{{ errorMsg }}</div>
        <div v-else-if="!loading && models.length === 0" class="p-10 text-center text-sm text-slate-400">
          暂无模型状态数据
        </div>
        <div v-if="loading" class="p-10 text-center text-sm text-slate-400">加载中...</div>
      </section>

      <!-- 历史时间线 -->
      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 class="text-sm font-medium text-slate-800">事件历史</h2>
        <ol class="mt-4 space-y-0 border-l border-slate-200 pl-5">
          <li
            v-for="h in history"
            :key="h.id"
            class="relative pb-5 last:pb-0"
          >
            <span
              class="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white"
              :class="h.status === 'resolved' ? 'bg-emerald-400' : 'bg-rose-400'"
            />
            <div class="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div class="text-sm font-medium text-slate-800">{{ h.title }}</div>
                <p class="mt-0.5 text-xs leading-5 text-slate-500">
                  {{ h.userMessage || h.description || '—' }}
                </p>
                <div class="mt-1 text-[11px] text-slate-400">
                  {{ formatTime(h.startedAt) }}
                  <template v-if="h.resolvedAt"> → {{ formatTime(h.resolvedAt) }}</template>
                  · 持续约 {{ h.durationMinutes }} 分钟
                </div>
              </div>
              <span class="rounded-full bg-slate-50 px-2 py-0.5 text-[11px] text-slate-500">
                {{ h.statusLabel || h.status }}
              </span>
            </div>
          </li>
          <li v-if="!loading && history.length === 0" class="text-sm text-slate-400">
            暂无历史事件
          </li>
        </ol>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import {
  CircleCheckFilled,
  CircleCloseFilled,
  QuestionFilled,
  WarningFilled,
} from '@element-plus/icons-vue'
import http from '@/api/http'
import BrandLogo from '@/components/BrandLogo.vue'

interface StatusModel {
  modelId: string
  name: string
  displayName: string
  providerName: string
  brand?: string
  logoUrl?: string
  currentStatus: string
  averageLatency: number
  availability: number
  lastCheck?: string
  label?: string
  impactDescription?: string
  activeIncident?: {
    id: string
    title: string
    userMessage?: string
    severity?: string
  } | null
}

interface IncidentItem {
  id: string
  title: string
  description?: string
  userMessage?: string
  severity: string
  severityLabel?: string
  status: string
  statusLabel?: string
  modelName?: string
  affectedFeature?: string
  affectedFeatureLabel?: string
  impactScope?: string
  impactScopeLabel?: string
  startedAt: string
  resolvedAt?: string | null
  durationMinutes?: number
}

const loading = ref(true)
const models = ref<StatusModel[]>([])
const activeIncidents = ref<IncidentItem[]>([])
const history = ref<IncidentItem[]>([])
const summary = ref({
  total: 0,
  healthy: 0,
  degraded: 0,
  offline: 0,
  activeIncidents: 0,
})
const overall = ref('unknown')
const overallLabel = ref('状态未知')
const updatedAt = ref('')
const errorMsg = ref('')
let timer: ReturnType<typeof setInterval> | null = null
let es: EventSource | null = null

const updatedText = computed(() =>
  updatedAt.value ? `更新于 ${new Date(updatedAt.value).toLocaleString()}` : '',
)

const overallBadgeClass = computed(() => {
  if (overall.value === 'operational') return 'bg-emerald-50 text-emerald-700'
  if (overall.value === 'degraded') return 'bg-amber-50 text-amber-700'
  if (overall.value === 'outage') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
})

const overallIcon = computed(() => {
  if (overall.value === 'operational') return CircleCheckFilled
  if (overall.value === 'degraded') return WarningFilled
  if (overall.value === 'outage') return CircleCloseFilled
  return QuestionFilled
})

function statusLabel(s: string) {
  if (s === 'HEALTHY') return '正常运行'
  if (s === 'DEGRADED') return '性能降级'
  if (s === 'OFFLINE') return '服务不可用'
  return '未知'
}

function statusIcon(s: string) {
  if (s === 'HEALTHY') return CircleCheckFilled
  if (s === 'DEGRADED') return WarningFilled
  if (s === 'OFFLINE') return CircleCloseFilled
  return QuestionFilled
}

function badgeClass(s: string) {
  if (s === 'HEALTHY') return 'bg-emerald-50 text-emerald-700'
  if (s === 'DEGRADED') return 'bg-amber-50 text-amber-700'
  if (s === 'OFFLINE') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
}

function severityClass(s: string) {
  if (s === 'CRITICAL') return 'bg-rose-100 text-rose-800'
  if (s === 'HIGH') return 'bg-orange-100 text-orange-800'
  if (s === 'MEDIUM') return 'bg-amber-100 text-amber-800'
  return 'bg-slate-100 text-slate-600'
}

function formatTime(v?: string | Date | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  try {
    const { data } = await http.get('/api/status', { silent: true } as any)
    models.value = data.models || []
    summary.value = {
      total: 0,
      healthy: 0,
      degraded: 0,
      offline: 0,
      activeIncidents: 0,
      ...(data.summary || {}),
    }
    overall.value = data.overall || 'unknown'
    overallLabel.value = data.overallLabel || '状态未知'
    activeIncidents.value = data.incidents?.active || []
    history.value = data.incidents?.history || []
    updatedAt.value = data.updatedAt || new Date().toISOString()
    errorMsg.value = ''
  } catch (e: unknown) {
    errorMsg.value =
      e && typeof e === 'object' && 'message' in e
        ? String((e as Error).message)
        : '无法加载状态（请确认后端已重启并迁移数据库）'
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  load()
  timer = setInterval(load, 30000)
  try {
    es = new EventSource('/api/status/stream')
    es.addEventListener('incident', () => {
      load()
    })
    es.onerror = () => {
      es?.close()
      es = null
    }
  } catch {
    // 回退轮询即可
  }
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
  es?.close()
})
</script>