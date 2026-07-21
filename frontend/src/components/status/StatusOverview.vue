<template>
  <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
    <div class="flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 class="text-2xl font-semibold text-slate-900">{{ title }}</h1>
        <p class="mt-1 text-sm text-slate-500">{{ subtitle }}</p>
      </div>
      <div
        class="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium"
        :class="badgeClass"
      >
        <el-icon :size="16">
          <component :is="icon" />
        </el-icon>
        {{ overallLabel }}
      </div>
    </div>

    <div class="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
      <div
        v-for="card in cards"
        :key="card.key"
        class="rounded-xl p-4 text-center"
        :class="card.bg"
      >
        <div class="text-2xl font-semibold" :class="card.num">{{ card.value }}</div>
        <div class="mt-1 text-xs" :class="card.desc">{{ card.label }}</div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  CircleCheckFilled,
  CircleCloseFilled,
  QuestionFilled,
  WarningFilled,
} from '@element-plus/icons-vue'

const props = withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    overall?: string
    overallLabel?: string
    summary?: {
      total?: number
      healthy?: number
      degraded?: number
      offline?: number
      activeIncidents?: number
    }
  }>(),
  {
    title: '系统当前状态',
    subtitle: 'Service Health Overview · 实时探测 · 约 30 秒刷新',
    overall: 'unknown',
    overallLabel: '状态未知',
    summary: () => ({}),
  },
)

const icon = computed(() => {
  if (props.overall === 'operational') return CircleCheckFilled
  if (props.overall === 'degraded') return WarningFilled
  if (props.overall === 'outage') return CircleCloseFilled
  return QuestionFilled
})

const badgeClass = computed(() => {
  if (props.overall === 'operational') return 'bg-emerald-50 text-emerald-700'
  if (props.overall === 'degraded') return 'bg-amber-50 text-amber-700'
  if (props.overall === 'outage') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
})

const cards = computed(() => [
  {
    key: 'total',
    value: props.summary?.total ?? 0,
    label: '全部模型',
    bg: 'bg-slate-50',
    num: 'text-slate-900',
    desc: 'text-slate-500',
  },
  {
    key: 'healthy',
    value: props.summary?.healthy ?? 0,
    label: '正常',
    bg: 'bg-emerald-50',
    num: 'text-emerald-700',
    desc: 'text-emerald-600',
  },
  {
    key: 'degraded',
    value: props.summary?.degraded ?? 0,
    label: '降级',
    bg: 'bg-amber-50',
    num: 'text-amber-700',
    desc: 'text-amber-600',
  },
  {
    key: 'offline',
    value: props.summary?.offline ?? 0,
    label: '异常',
    bg: 'bg-rose-50',
    num: 'text-rose-700',
    desc: 'text-rose-600',
  },
  {
    key: 'incidents',
    value: props.summary?.activeIncidents ?? 0,
    label: '处理中事件',
    bg: 'bg-indigo-50',
    num: 'text-indigo-700',
    desc: 'text-indigo-600',
  },
])
</script>