<template>
  <div class="rounded-2xl border border-slate-100 bg-gradient-to-br from-slate-50 to-white p-5">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div class="text-sm font-semibold text-slate-800">{{ title }}</div>
        <div v-if="subtitle" class="mt-0.5 text-xs text-slate-400">{{ subtitle }}</div>
      </div>
      <el-tag v-if="statusLabel" size="small" :type="statusTagType" effect="light">
        {{ statusLabel }}
      </el-tag>
    </div>

    <div class="mt-4 flex flex-wrap items-end gap-2">
      <div class="text-3xl font-semibold tracking-tight text-slate-900">
        {{ remainingLabel }}
      </div>
      <div class="pb-1 text-sm text-slate-400">/ {{ totalLabel }}</div>
    </div>

    <el-progress
      class="mt-4"
      :percentage="progressPercent"
      :stroke-width="12"
      :status="progressStatus"
      :format="() => progressText"
    />

    <div class="mt-3 grid gap-2 text-xs text-slate-500 sm:grid-cols-3">
      <div>
        <span class="text-slate-400">剩余</span>
        <div class="mt-0.5 font-medium text-slate-800">{{ remainingLabel }}</div>
      </div>
      <div>
        <span class="text-slate-400">已使用</span>
        <div class="mt-0.5 font-medium text-slate-800">{{ usedLabel }}</div>
      </div>
      <div>
        <span class="text-slate-400">总额度</span>
        <div class="mt-0.5 font-medium text-slate-800">{{ totalLabel }}</div>
      </div>
    </div>

    <div v-if="resetText || estimateText" class="mt-3 space-y-1 text-xs text-slate-400">
      <div v-if="resetText">恢复时间：{{ resetText }}</div>
      <div v-if="estimateText">{{ estimateText }}</div>
    </div>

    <p v-if="note" class="mt-3 text-[11px] leading-5 text-slate-400">{{ note }}</p>

    <div v-if="showDetailLink" class="mt-4">
      <router-link to="/usage" class="text-xs font-medium text-indigo-600 hover:underline">
        查看消费明细
      </router-link>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    remainingLabel: string
    totalLabel: string
    usedLabel: string
    remainingPercent?: number
    usedPercent?: number
    status?: 'healthy' | 'normal' | 'low' | 'critical' | string
    statusLabel?: string
    resetText?: string
    estimateText?: string
    note?: string
    showDetailLink?: boolean
  }>(),
  {
    title: '本月 AI 余额',
    subtitle: '',
    remainingPercent: 100,
    usedPercent: 0,
    showDetailLink: true,
  },
)

const progressPercent = computed(() => {
  const n = Number(props.remainingPercent)
  if (!Number.isFinite(n)) return 0
  return Math.max(0, Math.min(100, Math.round(n)))
})

const progressText = computed(() => {
  if (props.totalLabel === '不限') return '不限'
  return `剩余 ${progressPercent.value}%`
})

const progressStatus = computed(() => {
  if (props.status === 'critical' || progressPercent.value < 10) return 'exception'
  if (props.status === 'low' || progressPercent.value < 30) return 'warning'
  return 'success'
})

const statusTagType = computed(() => {
  if (props.status === 'critical') return 'danger'
  if (props.status === 'low') return 'warning'
  if (props.status === 'healthy') return 'success'
  return 'info'
})
</script>