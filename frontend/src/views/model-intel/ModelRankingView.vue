<template>
  <div class="space-y-6" v-loading="loading">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">全球 AI 模型排行榜</h1>
        <p class="mt-1 text-sm text-slate-500">
          同步公开 Benchmark · 每条评分保留来源、更新时间与测试标准
        </p>
      </div>
      <el-select v-model="category" class="w-48" @change="load">
        <el-option
          v-for="c in categories"
          :key="c.code"
          :label="c.label"
          :value="c.code"
        />
      </el-select>
    </div>

    <div
      v-if="data?.benchmark"
      class="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600"
    >
      <div class="font-medium text-slate-900">{{ data.label }}</div>
      <div class="mt-1">来源：{{ data.benchmark.source }}</div>
      <div class="mt-1">标准：{{ data.benchmark.standard || '见来源说明' }}</div>
      <div class="mt-1 text-xs text-slate-400">{{ data.benchmark.description }}</div>
    </div>

    <div class="grid gap-4 md:grid-cols-2">
      <article
        v-for="m in data?.items || []"
        :key="m.id"
        class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div class="flex items-start justify-between gap-3">
          <div>
            <div class="text-lg font-semibold">{{ m.name }}</div>
            <div class="mt-1 text-sm text-slate-500">
              {{ m.vendor }} · 版本 {{ m.version || '-' }}
            </div>
          </div>
          <div class="text-right">
            <div class="text-xs font-medium text-slate-400">全球排名</div>
            <div class="text-xl font-bold text-slate-900">NO.{{ m.globalRank ?? '-' }}</div>
          </div>
        </div>

        <div class="mt-4 flex items-end justify-between gap-3">
          <div>
            <div class="text-xs text-slate-400">Benchmark 评分</div>
            <div class="text-3xl font-semibold text-indigo-600">
              {{ formatScore(m.benchmarkScore) }}
            </div>
          </div>
          <div class="text-right text-xs text-slate-400">
            <div>{{ m.sourceName }}</div>
            <div>{{ formatDate(m.observedAt) }}</div>
          </div>
        </div>

        <div class="mt-3 flex flex-wrap gap-1.5">
          <span
            v-for="tag in m.tags || []"
            :key="tag"
            class="rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-600"
          >
            {{ tag }}
          </span>
        </div>

        <div class="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600">
          <div class="rounded-lg bg-slate-50 p-2">
            发布 {{ formatDate(m.releaseDate || undefined) }}
          </div>
          <div class="rounded-lg bg-slate-50 p-2">上下文 {{ m.contextLength || '-' }}</div>
          <div class="rounded-lg bg-slate-50 p-2">协议 {{ m.protocol || '-' }}</div>
          <div class="rounded-lg bg-slate-50 p-2">
            ${{ m.inputPrice }}/${{ m.outputPrice }} /1M
          </div>
        </div>

        <div class="mt-4 flex gap-2">
          <router-link
            :to="`/models/${m.slug}`"
            class="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white"
          >
            查看模型详情
          </router-link>
          <router-link
            :to="m.apiModelName ? '/market' : '/register'"
            class="rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-700"
          >
            立即接入 API
          </router-link>
        </div>
      </article>
    </div>

    <el-empty v-if="!loading && !(data?.items || []).length" description="暂无排行数据" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { modelIntelApi, type EcosystemModelItem } from '@/api'

const loading = ref(true)
const category = ref('overall')
const categories = [
  { code: 'overall', label: '综合能力排行' },
  { code: 'coding', label: '编程能力排行' },
  { code: 'reasoning', label: '推理能力排行' },
  { code: 'multimodal', label: '多模态能力排行' },
  { code: 'value', label: '性价比排行' },
]
const data = ref<{
  label: string
  benchmark: any
  items: EcosystemModelItem[]
} | null>(null)

function formatScore(v?: number) {
  if (v == null || Number.isNaN(Number(v))) return '-'
  return Number(v).toFixed(1)
}
function formatDate(v?: string) {
  if (!v) return '-'
  return String(v).slice(0, 10)
}

async function load() {
  loading.value = true
  try {
    const { data: res } = await modelIntelApi.ranking({
      category: category.value,
      limit: 50,
    })
    data.value = res as any
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>