<template>
  <div class="space-y-6" v-loading="loading">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">AI 模型发布时间线</h1>
        <p class="mt-1 text-sm text-slate-500">展示全球 AI 模型发展历史</p>
      </div>
      <el-select v-model="eventType" clearable placeholder="事件类型" class="w-40" @change="load">
        <el-option label="模型发布" value="RELEASE" />
        <el-option label="模型升级" value="UPGRADE" />
        <el-option label="能力更新" value="CAPABILITY" />
        <el-option label="价格调整" value="PRICE" />
        <el-option label="API 开放" value="API_OPEN" />
      </el-select>
    </div>

    <div class="relative space-y-0 border-l border-slate-200 pl-6">
      <div
        v-for="e in items"
        :key="e.id"
        class="relative pb-8 last:pb-0"
      >
        <div class="absolute -left-[31px] top-1 h-3 w-3 rounded-full border-2 border-white bg-[#0b1f3a] shadow" />
        <div class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div class="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span class="font-medium text-slate-700">{{ formatDate(e.eventDate) }}</span>
            <span>·</span>
            <span>{{ e.provider }}</span>
            <span v-if="e.modelName">· {{ e.modelName }}</span>
            <span v-if="e.version">· {{ e.version }}</span>
            <span class="rounded-full bg-slate-100 px-2 py-0.5 text-slate-600">
              {{ eventTypeLabel(e.eventType) }}
            </span>
          </div>
          <div class="mt-2 text-base font-semibold text-slate-900">{{ e.title }}</div>
          <p class="mt-2 text-sm leading-6 text-slate-600">{{ e.description }}</p>
          <div v-if="e.imageUrl" class="mt-3 overflow-hidden rounded-xl border border-slate-100">
            <img :src="e.imageUrl" :alt="e.title" class="max-h-56 w-full object-cover" />
          </div>
          <div class="mt-3 flex flex-wrap gap-3 text-xs">
            <a
              v-if="e.sourceUrl"
              :href="e.sourceUrl"
              target="_blank"
              rel="noopener noreferrer"
              class="text-indigo-600 hover:underline"
            >
              官方公告
            </a>
            <span v-if="paramText(e)" class="text-slate-400">{{ paramText(e) }}</span>
          </div>
        </div>
      </div>
    </div>

    <el-empty v-if="!loading && items.length === 0" description="暂无时间线事件" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { modelIntelApi, type EcosystemTimelineEvent } from '@/api'

const loading = ref(true)
const eventType = ref('')
const items = ref<EcosystemTimelineEvent[]>([])

function formatDate(v?: string) {
  if (!v) return '-'
  return String(v).slice(0, 10)
}

function eventTypeLabel(t?: string) {
  const map: Record<string, string> = {
    RELEASE: '模型发布',
    UPGRADE: '模型升级',
    CAPABILITY: '能力更新',
    PRICE: '价格调整',
    API_OPEN: 'API 开放',
  }
  return map[t || ''] || t || '-'
}

function paramText(e: EcosystemTimelineEvent) {
  const delta = e.paramDelta || {}
  const keys = Object.keys(delta)
  if (!keys.length) return ''
  return `参数变化：${keys
    .slice(0, 4)
    .map((k) => `${k}=${String((delta as any)[k])}`)
    .join(' · ')}`
}

async function load() {
  loading.value = true
  try {
    const { data } = await modelIntelApi.timeline({
      eventType: eventType.value || undefined,
      limit: 100,
    })
    items.value = data.items || []
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>