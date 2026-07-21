<template>
  <div class="min-h-screen bg-gradient-to-b from-slate-50 via-white to-slate-50">
    <header class="mx-auto flex max-w-4xl items-center justify-between px-6 py-6">
      <router-link to="/status" class="text-sm text-indigo-600 hover:underline">
        返回 Status
      </router-link>
      <router-link to="/incidents" class="text-sm text-slate-500 hover:text-indigo-600">
        历史事件
      </router-link>
    </header>

    <main v-if="loading" class="mx-auto max-w-4xl px-6 py-16 text-center text-sm text-slate-400">
      加载中...
    </main>
    <main v-else-if="error" class="mx-auto max-w-4xl px-6 py-16 text-center text-sm text-rose-500">
      {{ error }}
    </main>
    <main v-else-if="detail" class="mx-auto max-w-4xl space-y-6 px-6 pb-16">
      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div class="flex items-center gap-3">
            <BrandLogo :brand="detail.brand" :logo-url="detail.logoUrl" :name="detail.name" />
            <div>
              <h1 class="text-2xl font-semibold text-slate-900">{{ detail.displayName }}</h1>
              <p class="mt-1 text-sm text-slate-400">
                {{ detail.name }} · {{ detail.providerName }}
              </p>
            </div>
          </div>
          <span
            class="inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-medium"
            :class="badgeClass(detail.currentStatus)"
          >
            <el-icon :size="16">
              <component :is="statusIcon(detail.currentStatus)" />
            </el-icon>
            {{ detail.label || detail.impactLabel }}
          </span>
        </div>
      </section>

      <section class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div class="text-xs text-slate-400">响应时间</div>
          <div class="mt-1 text-2xl font-semibold text-slate-900">
            {{ detail.metrics?.averageLatency ?? 0 }}ms
          </div>
        </div>
        <div class="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div class="text-xs text-slate-400">成功率</div>
          <div class="mt-1 text-2xl font-semibold text-slate-900">
            {{ Number(detail.metrics?.effectiveSuccessRate ?? 0).toFixed(2) }}%
          </div>
        </div>
        <div class="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
          <div class="text-xs text-slate-400">近 1 小时请求</div>
          <div class="mt-1 text-2xl font-semibold text-slate-900">
            {{ detail.metrics?.requestsLastHour ?? 0 }}
            <span class="text-sm font-normal text-slate-400">
              ({{ detail.metrics?.requestsPerMinute ?? 0 }}/min)
            </span>
          </div>
        </div>
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <div class="flex items-center justify-between">
          <h2 class="text-sm font-medium text-slate-800">90 天可用率</h2>
          <div class="text-xl font-semibold text-emerald-700">
            {{
              detail.availability90 == null
                ? '—'
                : `${Number(detail.availability90).toFixed(2)}%`
            }}
          </div>
        </div>
        <UptimeChart
          class="mt-4 !border-0 !p-0 !shadow-none"
          :days="90"
          :average="detail.availability90"
          :points="detail.uptimePoints || []"
        />
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 class="mb-4 text-sm font-medium text-slate-800">历史事件</h2>
        <IncidentTimeline :items="incidentItems" empty-text="该组件暂无事件" />
      </section>

      <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
        <h2 class="mb-3 text-sm font-medium text-slate-800">最近探测</h2>
        <el-table :data="detail.recentChecks || []" size="small" empty-text="暂无探测记录">
          <el-table-column label="时间" min-width="160">
            <template #default="{ row }">{{ formatTime(row.checkedAt) }}</template>
          </el-table-column>
          <el-table-column prop="status" label="状态" width="100" />
          <el-table-column label="延迟" width="90">
            <template #default="{ row }">{{ row.responseTime }}ms</template>
          </el-table-column>
          <el-table-column prop="statusCode" label="HTTP" width="80" />
          <el-table-column prop="errorMessage" label="错误" min-width="160" show-overflow-tooltip />
        </el-table>
      </section>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import {
  CircleCheckFilled,
  CircleCloseFilled,
  QuestionFilled,
  WarningFilled,
} from '@element-plus/icons-vue'
import { healthApi } from '@/api'
import BrandLogo from '@/components/BrandLogo.vue'
import UptimeChart from '@/components/status/UptimeChart.vue'
import IncidentTimeline from '@/components/status/IncidentTimeline.vue'

const route = useRoute()
const loading = ref(true)
const error = ref('')
const detail = ref<any>(null)

const incidentItems = computed(() =>
  (detail.value?.incidents || []).map((h: any) => ({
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

function badgeClass(s: string) {
  if (s === 'HEALTHY') return 'bg-emerald-50 text-emerald-700'
  if (s === 'DEGRADED') return 'bg-amber-50 text-amber-700'
  if (s === 'OFFLINE') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
}

function statusIcon(s: string) {
  if (s === 'HEALTHY') return CircleCheckFilled
  if (s === 'DEGRADED') return WarningFilled
  if (s === 'OFFLINE') return CircleCloseFilled
  return QuestionFilled
}

function formatTime(v?: string | Date | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const slug = String(route.params.slug || '')
    const { data } = await healthApi.componentDetail(slug)
    detail.value = data
  } catch (e: any) {
    error.value = e?.response?.data?.message || e?.message || '加载失败'
    detail.value = null
  } finally {
    loading.value = false
  }
}

onMounted(load)
watch(() => route.params.slug, load)
</script>