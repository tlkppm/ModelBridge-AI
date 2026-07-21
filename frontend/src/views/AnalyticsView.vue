<template>
  <div class="min-h-screen bg-[#f7f7f8] text-slate-900">
    <header class="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <router-link to="/" class="flex items-center gap-2">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            MB
          </div>
          <span class="text-sm font-semibold tracking-tight">ModelBridge AI</span>
        </router-link>
        <nav class="hidden items-center gap-6 text-sm text-slate-600 md:flex">
          <router-link to="/" class="hover:text-slate-900">首页</router-link>
          <router-link to="/status" class="hover:text-slate-900">状态</router-link>
          <span class="font-medium text-slate-900">AI Trends</span>
        </nav>
        <router-link
          to="/dashboard"
          class="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
        >
          控制台
        </router-link>
      </div>
    </header>

    <main class="mx-auto max-w-6xl space-y-8 px-5 py-10">
      <div>
        <p class="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">AI Usage Trends</p>
        <h1 class="mt-2 text-3xl font-semibold tracking-tight">公开 AI 数据分析</h1>
        <p class="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
          基于用户授权的匿名统计：关键词、模型与任务趋势。不含密码、API Key、完整私聊内容。
        </p>
      </div>

      <!-- 摘要 -->
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" v-loading="loading">
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="text-xs text-slate-400">近 {{ rangeDays }} 日请求</div>
          <div class="mt-1 text-2xl font-semibold">{{ overview?.summary?.totalRequests ?? 0 }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="text-xs text-slate-400">Token 消耗</div>
          <div class="mt-1 text-2xl font-semibold">{{ formatNum(overview?.summary?.totalTokens ?? 0) }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="text-xs text-slate-400">活跃模型</div>
          <div class="mt-1 text-2xl font-semibold">{{ overview?.summary?.modelCount ?? 0 }}</div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="text-xs text-slate-400">任务类型</div>
          <div class="mt-1 text-2xl font-semibold">{{ overview?.summary?.taskCount ?? 0 }}</div>
        </div>
      </div>

      <!-- 洞察 -->
      <div v-if="trends?.insights?.length" class="rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4">
        <div class="text-sm font-medium text-indigo-900">趋势洞察（近 7 日）</div>
        <ul class="mt-2 space-y-1 text-sm text-indigo-800">
          <li v-for="(t, i) in trends.insights" :key="i">· {{ t }}</li>
        </ul>
      </div>

      <!-- 图表 -->
      <div class="grid gap-4 lg:grid-cols-2">
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="mb-2 text-sm font-medium">每日 Token 增长</div>
          <div ref="lineRef" class="h-72 w-full"></div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="mb-2 text-sm font-medium">模型使用排行</div>
          <div ref="barRef" class="h-72 w-full"></div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="mb-2 text-sm font-medium">任务分类比例</div>
          <div ref="pieRef" class="h-72 w-full"></div>
        </div>
        <div class="rounded-2xl border border-slate-200 bg-white p-4">
          <div class="mb-2 text-sm font-medium">关键词热力（Token）</div>
          <div ref="heatRef" class="h-72 w-full"></div>
        </div>
      </div>

      <!-- 关键词 TOP -->
      <section class="rounded-2xl border border-slate-200 bg-white p-5">
        <div class="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 class="text-lg font-semibold">热门关键词 TOP 100</h2>
            <p class="text-xs text-slate-400">按 Token 消耗排序 · 已脱敏</p>
          </div>
          <el-select v-model="kwDays" size="small" class="w-28" @change="loadKeywords">
            <el-option label="7 天" :value="7" />
            <el-option label="30 天" :value="30" />
            <el-option label="90 天" :value="90" />
          </el-select>
        </div>
        <el-table :data="keywords" v-loading="kwLoading" max-height="480" size="small">
          <el-table-column type="index" label="#" width="50" />
          <el-table-column prop="keyword" label="关键词" min-width="140" />
          <el-table-column prop="language" label="语言" width="80" />
          <el-table-column prop="categoryLabel" label="分类" width="100" />
          <el-table-column label="Token" width="120">
            <template #default="{ row }">{{ formatNum(row.tokenCount) }}</template>
          </el-table-column>
          <el-table-column prop="requestCount" label="请求" width="90" />
          <el-table-column label="增长" width="100">
            <template #default="{ row }">
              <span :class="row.growthRate >= 0 ? 'text-emerald-600' : 'text-rose-500'">
                {{ row.growthRate >= 0 ? '+' : '' }}{{ row.growthRate }}%
              </span>
            </template>
          </el-table-column>
        </el-table>
      </section>

      <!-- 模型 / 任务表 -->
      <div class="grid gap-4 lg:grid-cols-2">
        <section class="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 class="mb-3 text-lg font-semibold">热门模型</h2>
          <el-table :data="overview?.models || []" size="small" max-height="360">
            <el-table-column type="index" width="50" />
            <el-table-column prop="model" label="模型" min-width="140" />
            <el-table-column label="Token" width="100">
              <template #default="{ row }">{{ formatNum(row.tokens) }}</template>
            </el-table-column>
            <el-table-column prop="requests" label="次数" width="80" />
            <el-table-column label="延迟" width="90">
              <template #default="{ row }">{{ row.avgLatency }}ms</template>
            </el-table-column>
          </el-table>
        </section>
        <section class="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 class="mb-3 text-lg font-semibold">热门 AI 任务</h2>
          <el-table :data="overview?.tasks || []" size="small" max-height="360">
            <el-table-column type="index" width="50" />
            <el-table-column prop="label" label="任务" min-width="120" />
            <el-table-column prop="requests" label="请求" width="90" />
            <el-table-column label="Token" width="100">
              <template #default="{ row }">{{ formatNum(row.tokens) }}</template>
            </el-table-column>
          </el-table>
        </section>
      </div>

      <p class="pb-8 text-center text-xs text-slate-400">
        数据仅在用户开启「允许匿名数据分析」后采集 ·
        <router-link to="/profile" class="text-indigo-600 hover:underline">管理我的数据贡献</router-link>
      </p>
    </main>
  </div>
</template>

<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import * as echarts from 'echarts'
import { analyticsApi } from '@/api'

const loading = ref(true)
const kwLoading = ref(false)
const rangeDays = ref(30)
const kwDays = ref(30)
const overview = ref<any>(null)
const keywords = ref<any[]>([])
const trends = ref<any>(null)
const heatmap = ref<any>(null)

const lineRef = ref<HTMLElement | null>(null)
const barRef = ref<HTMLElement | null>(null)
const pieRef = ref<HTMLElement | null>(null)
const heatRef = ref<HTMLElement | null>(null)
let charts: echarts.ECharts[] = []

function formatNum(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function disposeCharts() {
  for (const c of charts) c.dispose()
  charts = []
}

function emptyOption(text: string) {
  return {
    title: {
      text,
      left: 'center',
      top: 'middle',
      textStyle: { color: '#94a3b8', fontSize: 13, fontWeight: 400 },
    },
    xAxis: { show: false },
    yAxis: { show: false },
    series: [],
  }
}

function renderCharts() {
  disposeCharts()

  if (lineRef.value) {
    const c = echarts.init(lineRef.value)
    const daily = overview.value?.daily || []
    if (!daily.length) {
      c.setOption(emptyOption('暂无 Token 趋势数据'))
    } else {
      c.setOption({
        tooltip: { trigger: 'axis' },
        grid: { left: 16, right: 16, top: 24, bottom: 8, containLabel: true },
        xAxis: {
          type: 'category',
          data: daily.map((d: any) => d.date.slice(5)),
          axisLabel: { hideOverlap: true },
        },
        yAxis: { type: 'value', minInterval: 1 },
        series: [
          {
            type: 'line',
            smooth: true,
            showSymbol: daily.length <= 14,
            areaStyle: { color: 'rgba(99,102,241,0.12)' },
            itemStyle: { color: '#6366f1' },
            data: daily.map((d: any) => d.tokens),
          },
        ],
      })
    }
    charts.push(c)
  }

  if (barRef.value) {
    const c = echarts.init(barRef.value)
    const top = [...(overview.value?.models || [])].slice(0, 10).reverse()
    if (!top.length) {
      c.setOption(emptyOption('暂无模型使用数据'))
    } else {
      c.setOption({
        tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
        grid: { left: 16, right: 24, top: 16, bottom: 8, containLabel: true },
        xAxis: { type: 'value', minInterval: 1 },
        yAxis: {
          type: 'category',
          data: top.map((m: any) => m.model),
          axisLabel: { width: 96, overflow: 'truncate' },
        },
        series: [
          {
            type: 'bar',
            data: top.map((m: any) => m.tokens),
            itemStyle: { color: '#10b981', borderRadius: [0, 4, 4, 0] },
            barMaxWidth: 22,
          },
        ],
      })
    }
    charts.push(c)
  }

  if (pieRef.value) {
    const c = echarts.init(pieRef.value)
    const tasks = (overview.value?.tasks || []).filter((t: any) => t.requests > 0)
    if (!tasks.length) {
      c.setOption(emptyOption('暂无任务分类数据'))
    } else {
      c.setOption({
        tooltip: { trigger: 'item' },
        legend: {
          type: 'scroll',
          bottom: 0,
          left: 'center',
          icon: 'circle',
          itemWidth: 8,
          itemHeight: 8,
          textStyle: { fontSize: 11, color: '#64748b' },
        },
        series: [
          {
            type: 'pie',
            radius: ['34%', '62%'],
            center: ['50%', '46%'],
            avoidLabelOverlap: true,
            label: { formatter: '{b}\n{d}%', fontSize: 11 },
            data: tasks.map((t: any) => ({
              name: t.label,
              value: t.requests,
            })),
          },
        ],
      })
    }
    charts.push(c)
  }

  if (heatRef.value) {
    const c = echarts.init(heatRef.value)
    const days: string[] = heatmap.value?.days || []
    const kws: string[] = heatmap.value?.keywords || []
    const matrix: number[][] = heatmap.value?.matrix || []

    // 无关键词时不要画空 heatmap：否则 visualMap 会压在 X 轴上，看起来像「重叠」
    if (!days.length || !kws.length) {
      c.setOption(emptyOption('暂无关键词热力（有授权请求后出现）'))
      charts.push(c)
      return
    }

    const data: Array<[number, number, number | string]> = []
    let maxV = 0
    for (let i = 0; i < kws.length; i++) {
      for (let j = 0; j < days.length; j++) {
        const v = Number(matrix[i]?.[j] || 0)
        if (v > maxV) maxV = v
        // 0 用 '-' 避免整片同色格子糊成一块
        data.push([j, i, v > 0 ? v : '-'])
      }
    }

    c.setOption({
      tooltip: {
        position: 'top',
        formatter: (p: any) => {
          const v = p.value?.[2]
          if (v == null || v === '-') return `${kws[p.value[1]]}<br/>${days[p.value[0]]}: 0`
          return `${kws[p.value[1]]}<br/>${days[p.value[0]]}: ${v} tokens`
        },
      },
      // 右侧放色条，底部只留给日期标签，避免叠在一起
      grid: {
        left: 12,
        right: 72,
        top: 12,
        bottom: 28,
        containLabel: true,
      },
      xAxis: {
        type: 'category',
        data: days.map((d) => d.slice(5)),
        splitArea: { show: true },
        axisLabel: { hideOverlap: true, fontSize: 11, color: '#64748b' },
        axisTick: { show: false },
      },
      yAxis: {
        type: 'category',
        data: kws,
        splitArea: { show: true },
        axisLabel: { fontSize: 11, color: '#475569', width: 72, overflow: 'truncate' },
        axisTick: { show: false },
      },
      visualMap: {
        min: 0,
        max: Math.max(1, maxV),
        calculable: false,
        orient: 'vertical',
        right: 8,
        top: 'middle',
        itemWidth: 10,
        itemHeight: 120,
        text: ['高', '低'],
        textStyle: { color: '#94a3b8', fontSize: 11 },
        inRange: { color: ['#eef2ff', '#818cf8', '#4338ca'] },
      },
      series: [
        {
          type: 'heatmap',
          data,
          progressive: 0,
          emphasis: {
            itemStyle: {
              shadowBlur: 6,
              shadowColor: 'rgba(0,0,0,0.18)',
            },
          },
        },
      ],
    })
    charts.push(c)
  }
}

async function loadKeywords() {
  kwLoading.value = true
  try {
    const { data } = await analyticsApi.keywords({ limit: 100, days: kwDays.value })
    keywords.value = data.items || []
  } finally {
    kwLoading.value = false
  }
}

async function load() {
  loading.value = true
  try {
    const [ov, tr, hm] = await Promise.all([
      analyticsApi.overview(rangeDays.value),
      analyticsApi.trends(),
      analyticsApi.heatmap({ days: 14, top: 12 }),
      loadKeywords(),
    ])
    overview.value = ov.data
    trends.value = tr.data
    heatmap.value = hm.data
    await nextTick()
    renderCharts()
  } finally {
    loading.value = false
  }
}

function onResize() {
  charts.forEach((c) => c.resize())
}

onMounted(() => {
  load()
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  window.removeEventListener('resize', onResize)
  disposeCharts()
})
</script>