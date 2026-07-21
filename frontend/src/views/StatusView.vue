<template>
  <div class="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
    <header class="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
      <router-link to="/" class="flex items-center gap-2">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
          MB
        </div>
        <div>
          <div class="text-sm font-semibold text-slate-900">ModelBridge Status</div>
          <div class="text-xs text-slate-400">企业级 AI 服务状态页</div>
        </div>
      </router-link>
      <div class="flex items-center gap-3 text-sm">
        <span class="text-slate-400">{{ updatedText }}</span>
        <router-link to="/incidents" class="text-slate-600 hover:text-indigo-600">历史事件</router-link>
        <a
          href="https://github.com/tlkppm/ModelBridge-AI"
          target="_blank"
          rel="noopener noreferrer"
          class="text-slate-600 hover:text-indigo-600"
        >
          GitHub
        </a>
        <router-link to="/" class="text-indigo-600 hover:underline">返回首页</router-link>
      </div>
    </header>

    <main class="mx-auto max-w-5xl space-y-6 px-6 pb-16">
      <div v-if="errorMsg" class="rounded-xl border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-600">
        {{ errorMsg }}
      </div>

      <StatusOverview
        title="系统当前状态"
        :overall="overall"
        :overall-label="overallLabel"
        :summary="summary"
      />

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
              <router-link
                :to="`/incidents/${inc.id}`"
                class="font-medium text-slate-900 hover:text-indigo-600"
              >
                {{ inc.title }}
              </router-link>
              <p class="mt-1 text-sm leading-6 text-slate-600">
                {{ inc.userMessage || inc.description }}
              </p>
              <div
                v-if="inc.rootCause || inc.rootCauseSummary"
                class="mt-2 rounded-lg bg-orange-50 px-3 py-2 text-xs leading-5 text-orange-900"
              >
                <span class="font-medium">问题定位：</span>
                {{
                  inc.rootCause ||
                  String(inc.rootCauseSummary || '').replace(/^问题定位：/, '')
                }}
              </div>
              <div class="mt-2 flex flex-wrap gap-2 text-xs text-slate-400">
                <span
                  class="rounded-full px-2 py-0.5 font-medium"
                  :class="statusClass(inc.status)"
                >
                  {{ inc.statusLabel || inc.status }}
                  <template v-if="inc.statusLabelZh"> · {{ inc.statusLabelZh }}</template>
                </span>
                <span>{{ formatTime(inc.startedAt) }}</span>
                <span v-if="inc.durationLabel">· {{ inc.durationLabel }}</span>
                <span v-if="inc.modelName">· {{ inc.modelName }}</span>
                <span>· {{ inc.impactScopeLabel || inc.impactScope }}</span>
              </div>
            </div>
            <div class="flex flex-col items-end gap-1">
              <span class="rounded-full px-2.5 py-1 text-xs font-medium" :class="severityClass(inc.severity)">
                {{ inc.severityLabel || inc.severity }}
              </span>
            </div>
          </div>
        </div>
      </section>

      <UptimeChart
        :days="90"
        :average="uptimeAverage"
        :points="uptimePoints"
      />

      <StatusCalendar :cells="calendarCells" />

      <section class="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
        <div class="flex items-center justify-between border-b border-slate-50 px-5 py-3">
          <div class="text-sm font-medium text-slate-700">Service Components</div>
          <div class="text-xs text-slate-400">点击查看详情</div>
        </div>
        <div v-if="loading" class="p-10 text-center text-sm text-slate-400">加载中...</div>
        <div v-else-if="!components.length" class="p-10 text-center text-sm text-slate-400">
          暂无模型状态数据
        </div>
        <ServiceCard
          v-for="m in components"
          :key="m.modelId"
          :model-id="m.modelId"
          :name="m.name"
          :display-name="m.displayName"
          :brand="m.brand"
          :logo-url="m.logoUrl"
          :provider-name="m.providerName"
          :current-status="m.currentStatus"
          :average-latency="m.averageLatency"
          :success-rate="m.effectiveSuccessRate ?? m.availability"
          :last-check="m.lastCheck"
          :description="m.activeIncident?.userMessage || m.impactDescription"
          :operational-label="m.operationalLabel || m.label"
          :label="m.label"
          :href="m.href"
          :incident="m.activeIncident"
        />
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div class="mb-4 flex items-center justify-between">
          <h2 class="text-sm font-medium text-slate-800">事件历史</h2>
          <router-link to="/incidents" class="text-xs text-indigo-600 hover:underline">
            查看全部
          </router-link>
        </div>
        <IncidentTimeline
          :items="historyItems"
          empty-text="暂无历史事件"
        />
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 class="text-sm font-medium text-slate-800">Subscribe Updates</h2>
        <p class="mt-1 text-xs text-slate-400">事件发生时自动通知（邮箱 / Webhook / 站内）</p>
        <div class="mt-4 flex flex-wrap gap-2">
          <el-select v-model="subChannel" class="w-32">
            <el-option label="邮箱" value="email" />
            <el-option label="Webhook" value="webhook" />
            <el-option label="站内通知" value="inapp" />
          </el-select>
          <el-input
            v-model="subTarget"
            class="min-w-[220px] flex-1"
            :placeholder="subPlaceholder"
          />
          <el-button type="primary" :loading="submitting" @click="subscribe">
            订阅
          </el-button>
        </div>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import http from '@/api/http'
import { healthApi } from '@/api'
import StatusOverview from '@/components/status/StatusOverview.vue'
import UptimeChart from '@/components/status/UptimeChart.vue'
import StatusCalendar from '@/components/status/StatusCalendar.vue'
import ServiceCard from '@/components/status/ServiceCard.vue'
import IncidentTimeline from '@/components/status/IncidentTimeline.vue'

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
  effectiveSuccessRate?: number
  lastCheck?: string
  label?: string
  operationalLabel?: string
  impactDescription?: string
  href?: string
  activeIncident?: {
    id: string
    title: string
    userMessage?: string
    severity?: string
    status?: string
    statusLabel?: string
    statusLabelZh?: string
    recoveryStatus?: string
    impactScope?: string
    impactScopeLabel?: string
    rootCause?: string
    rootCauseSummary?: string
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
  statusLabelZh?: string
  modelName?: string
  impactScope?: string
  impactScopeLabel?: string
  rootCause?: string
  rootCauseSummary?: string
  startedAt: string
  resolvedAt?: string | null
  durationMinutes?: number
  durationLabel?: string
}

const loading = ref(true)
const components = ref<StatusModel[]>([])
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
const uptimeAverage = ref<number | null>(null)
const uptimePoints = ref<Array<{ date: string; availability: number | null }>>([])
const calendarCells = ref<any[]>([])

const subChannel = ref<'email' | 'webhook' | 'inapp'>('email')
const subTarget = ref('')
const submitting = ref(false)

let timer: ReturnType<typeof setInterval> | null = null
let es: EventSource | null = null

const updatedText = computed(() =>
  updatedAt.value ? `更新于 ${new Date(updatedAt.value).toLocaleString()}` : '',
)

const historyItems = computed(() =>
  history.value.map((h) => ({
    id: h.id,
    title: h.title,
    message: h.rootCause
      ? `问题定位：${h.rootCause}`
      : `${h.statusLabel || h.status}${h.statusLabelZh ? ` · ${h.statusLabelZh}` : ''} · ${h.durationLabel || (h.durationMinutes ? `约 ${h.durationMinutes} 分钟` : '')}`.trim(),
    status: h.status,
    statusLabel: h.statusLabelZh
      ? `${h.statusLabel} · ${h.statusLabelZh}`
      : h.statusLabel,
    severity: h.severity,
    severityLabel: h.severityLabel,
    startedAt: h.startedAt,
    resolvedAt: h.resolvedAt,
    durationMinutes: h.durationMinutes,
    durationLabel: h.durationLabel,
    link: `/incidents/${h.id}`,
  })),
)

const subPlaceholder = computed(() => {
  if (subChannel.value === 'email') return 'you@example.com'
  if (subChannel.value === 'webhook') return 'https://example.com/hooks/status'
  return 'userId 或任意标识'
})

function severityClass(s: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'bg-rose-100 text-rose-800'
  if (v === 'MAJOR' || v === 'HIGH') return 'bg-orange-100 text-orange-800'
  if (v === 'MINOR' || v === 'MEDIUM') return 'bg-amber-100 text-amber-800'
  if (v === 'LOW') return 'bg-slate-100 text-slate-600'
  return 'bg-slate-100 text-slate-600'
}

function statusClass(s?: string) {
  if (s === 'resolved') return 'bg-emerald-100 text-emerald-800'
  if (s === 'monitoring') return 'bg-amber-100 text-amber-800'
  if (s === 'identified') return 'bg-orange-100 text-orange-800'
  if (s === 'investigating') return 'bg-rose-100 text-rose-800'
  return 'bg-slate-100 text-slate-600'
}

function formatTime(v?: string | Date | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  try {
    const { data } = await http.get('/api/status', { silent: true } as any)
    components.value = data.components || data.models || []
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
    uptimeAverage.value = data.uptime90?.averageAvailability ?? null
    uptimePoints.value = data.uptime90?.points || []
    calendarCells.value = data.calendar90 || []
    errorMsg.value = ''
  } catch (e: unknown) {
    errorMsg.value =
      e && typeof e === 'object' && 'message' in e
        ? String((e as Error).message)
        : '无法加载状态（请确认后端已迁移并重启）'
  } finally {
    loading.value = false
  }
}

async function subscribe() {
  if (!subTarget.value.trim()) {
    ElMessage.warning('请填写订阅目标')
    return
  }
  submitting.value = true
  try {
    await healthApi.subscribe({
      channel: subChannel.value,
      target: subTarget.value.trim(),
    })
    ElMessage.success('订阅成功')
    subTarget.value = ''
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || '订阅失败'
    ElMessage.error(Array.isArray(msg) ? msg.join(', ') : String(msg))
  } finally {
    submitting.value = false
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
    // 回退轮询
  }
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
  es?.close()
})
</script>