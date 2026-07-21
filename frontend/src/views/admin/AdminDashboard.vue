<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-lg font-semibold">管理看板</h2>
      <p class="text-sm text-slate-500">平台全局统计</p>
    </div>

    <div class="grid gap-4 md:grid-cols-3 xl:grid-cols-6">
      <StatCard title="用户" :value="String(stats.userCount)" />
      <StatCard title="模型" :value="String(stats.modelCount)" color="sky" />
      <StatCard title="渠道" :value="String(stats.providerCount)" color="emerald" />
      <StatCard title="请求" :value="String(stats.requestCount)" color="amber" />
      <StatCard title="Token" :value="formatNum(stats.totalTokens)" color="indigo" />
      <StatCard title="Credit 消耗" :value="`$${(stats.creditConsumption || stats.totalCost).toFixed(4)}`" color="amber" />
    </div>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <StatCard title="总收入" :value="`$${(stats.totalRevenue || 0).toFixed(2)}`" color="emerald" />
      <StatCard title="模型成本" :value="`$${(stats.modelCost || stats.totalCost).toFixed(4)}`" color="amber" />
      <StatCard title="利润" :value="`$${(stats.profit || 0).toFixed(2)}`" color="sky" />
      <StatCard title="利润率" :value="`${(stats.profitMargin || 0).toFixed(1)}%`" color="indigo" />
    </div>

    <!-- 缓存统计 -->
    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <StatCard
        title="今日缓存命中"
        :value="String(cacheToday.hits)"
        color="emerald"
      />
      <StatCard title="今日命中率" :value="`${cacheToday.hitRate}%`" color="sky" />
      <StatCard
        title="今日节省 Token"
        :value="formatNum(cacheToday.savedTokens)"
        color="indigo"
      />
      <StatCard
        title="今日节省费用"
        :value="`$${cacheToday.savedCost.toFixed(4)}`"
        color="amber"
      />
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">近 7 日请求趋势</div>
          <router-link to="/admin/cache" class="text-xs text-indigo-600 hover:underline">
            缓存管理
          </router-link>
        </div>
      </template>
      <div ref="chartRef" class="h-80 w-full"></div>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">模型成本排行</div>
      </template>
      <el-table :data="stats.modelCostRanking || []" empty-text="暂无数据">
        <el-table-column prop="model" label="模型" min-width="180" />
        <el-table-column label="成本" width="120">
          <template #default="{ row }">${{ Number(row.cost || 0).toFixed(4) }}</template>
        </el-table-column>
        <el-table-column label="Token" width="120">
          <template #default="{ row }">{{ formatNum(Number(row.tokens || 0)) }}</template>
        </el-table-column>
        <el-table-column prop="requests" label="请求" width="100" />
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import * as echarts from 'echarts'
import { adminApi, cacheApi } from '@/api'
import StatCard from '@/components/StatCard.vue'
import type { DashboardStats } from '@/types'

const stats = reactive<DashboardStats>({
  userCount: 0,
  modelCount: 0,
  providerCount: 0,
  requestCount: 0,
  totalTokens: 0,
  totalCost: 0,
  modelCost: 0,
  creditConsumption: 0,
  totalRevenue: 0,
  profit: 0,
  profitMargin: 0,
  modelCostRanking: [],
  daily: [],
})

const cacheToday = reactive({
  hits: 0,
  hitRate: 0,
  savedTokens: 0,
  savedCost: 0,
})

const chartRef = ref<HTMLElement | null>(null)
let chart: echarts.ECharts | null = null

function formatNum(n: number) {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)
}

function renderChart() {
  if (!chartRef.value) return
  if (!chart) chart = echarts.init(chartRef.value)
  chart.setOption(
    {
      tooltip: { trigger: 'axis' },
      legend: {
        data: ['请求数', 'Token'],
        top: 4,
        left: 'center',
        icon: 'circle',
        itemWidth: 8,
        itemHeight: 8,
        textStyle: { color: '#64748b', fontSize: 12 },
      },
      grid: { left: 16, right: 16, top: 44, bottom: 12, containLabel: true },
      xAxis: {
        type: 'category',
        data: stats.daily.map((d) => d.date),
        axisLabel: { hideOverlap: true, fontSize: 11 },
      },
      yAxis: [
        { type: 'value', name: '请求', minInterval: 1, splitLine: { lineStyle: { type: 'dashed' } } },
        { type: 'value', name: 'Token', minInterval: 1, splitLine: { show: false } },
      ],
      series: [
        {
          name: '请求数',
          type: 'bar',
          data: stats.daily.map((d) => d.requests),
          itemStyle: { color: '#6366f1', borderRadius: [3, 3, 0, 0] },
          barMaxWidth: 28,
        },
        {
          name: 'Token',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          showSymbol: true,
          symbolSize: 6,
          data: stats.daily.map((d) => d.tokens),
          itemStyle: { color: '#10b981' },
        },
      ],
    },
    { notMerge: true },
  )
}

onMounted(async () => {
  const [{ data }, cacheRes] = await Promise.all([
    adminApi.dashboard(),
    cacheApi.stats().catch(() => null),
  ])
  Object.assign(stats, data)
  if (cacheRes?.data?.today) {
    Object.assign(cacheToday, cacheRes.data.today)
  }
  await nextTick()
  renderChart()
  window.addEventListener('resize', () => chart?.resize())
})

onUnmounted(() => {
  chart?.dispose()
  chart = null
})
</script>