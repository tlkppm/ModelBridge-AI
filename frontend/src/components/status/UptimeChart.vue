<template>
  <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-sm font-semibold text-slate-800">服务可用率趋势</h2>
        <p class="mt-0.5 text-xs text-slate-400">过去 {{ days }} 天服务稳定性</p>
      </div>
      <div v-if="average != null" class="text-right">
        <div class="text-lg font-semibold text-slate-900">{{ average.toFixed(2) }}%</div>
        <div class="text-[11px] text-slate-400">平均可用率</div>
      </div>
    </div>
    <div ref="chartRef" class="h-64 w-full" />
    <div v-if="!hasData" class="py-6 text-center text-sm text-slate-400">暂无足够探测数据</div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

const props = withDefaults(
  defineProps<{
    days?: number
    average?: number | null
    points?: Array<{ date: string; availability: number | null }>
  }>(),
  {
    days: 90,
    average: null,
    points: () => [],
  },
)

const chartRef = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

const hasData = computed(() =>
  (props.points || []).some((p) => p.availability != null),
)

function render() {
  if (!chartRef.value) return
  if (!chart) chart = echarts.init(chartRef.value)
  const rows = props.points || []
  const vals = rows
    .map((d) => d.availability)
    .filter((v): v is number => v != null)
  const minY =
    vals.length > 0 ? Math.max(0, Math.min(...vals, 99) - 0.5) : 99
  chart.setOption({
    grid: { left: 52, right: 16, top: 24, bottom: 28 },
    tooltip: {
      trigger: 'axis',
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params]
        const p = list[0] as { axisValue?: string; data?: number | null }
        const v = p?.data
        return `${p?.axisValue || ''}<br/>可用率 ${v == null ? '无数据' : `${Number(v).toFixed(2)}%`}`
      },
    },
    xAxis: {
      type: 'category',
      data: rows.map((d) => {
        const parts = String(d.date).split('-')
        return parts.length >= 3 ? `${Number(parts[1])}/${Number(parts[2])}` : d.date
      }),
      axisLabel: { color: '#94a3b8', fontSize: 10, interval: 6 },
      boundaryGap: false,
    },
    yAxis: {
      type: 'value',
      min: minY,
      max: 100,
      axisLabel: {
        color: '#94a3b8',
        fontSize: 11,
        formatter: (v: number) => `${v}%`,
      },
      splitLine: { lineStyle: { color: '#f1f5f9' } },
    },
    series: [
      {
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: rows.map((d) => d.availability),
        lineStyle: { color: '#10b981', width: 2 },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(16,185,129,0.25)' },
            { offset: 1, color: 'rgba(16,185,129,0.02)' },
          ]),
        },
      },
    ],
  })
}

function onResize() {
  chart?.resize()
}

onMounted(() => {
  render()
  window.addEventListener('resize', onResize)
})

watch(
  () => props.points,
  () => render(),
  { deep: true },
)

onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})
</script>