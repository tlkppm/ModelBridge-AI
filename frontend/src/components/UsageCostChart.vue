<template>
  <div class="rounded-2xl border border-slate-100 bg-white p-4">
    <div class="mb-3 flex items-center justify-between gap-2">
      <div class="text-sm font-semibold text-slate-800">{{ title }}</div>
      <div class="text-xs text-slate-400">近 7 日 AI 成本</div>
    </div>
    <div ref="chartRef" class="h-56 w-full" />
    <div v-if="!hasData" class="py-8 text-center text-sm text-slate-400">暂无消费数据</div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

const props = withDefaults(
  defineProps<{
    title?: string
    daily?: Array<{ date: string; cost?: number; requests?: number; tokens?: number }>
  }>(),
  {
    title: '消费趋势',
    daily: () => [],
  },
)

const chartRef = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

const hasData = computed(() => (props.daily || []).some((d) => Number(d.cost || 0) > 0))

function render() {
  if (!chartRef.value) return
  if (!chart) chart = echarts.init(chartRef.value)
  const rows = props.daily || []
  chart.setOption({
    grid: { left: 48, right: 16, top: 24, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params]
        const p = list[0] as { axisValue?: string; data?: number }
        const cost = Number(p?.data || 0)
        return `${p?.axisValue || ''}<br/>费用 $${cost.toFixed(4)}`
      },
    },
    xAxis: {
      type: 'category',
      data: rows.map((d) => {
        const parts = String(d.date).split('-')
        return parts.length >= 3 ? `${Number(parts[1])}月${Number(parts[2])}日` : d.date
      }),
      axisLabel: { color: '#94a3b8', fontSize: 11 },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#94a3b8',
        fontSize: 11,
        formatter: (v: number) => `$${v}`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((d) => Number(d.cost || 0)),
        itemStyle: {
          color: '#6366f1',
          borderRadius: [6, 6, 0, 0],
        },
        barMaxWidth: 28,
      },
    ],
  })
}

function onResize() {
  chart?.resize()
}

watch(
  () => props.daily,
  () => render(),
  { deep: true },
)

onMounted(() => {
  render()
  window.addEventListener('resize', onResize)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})
</script>