<template>
  <div class="max-w-5xl">
    <h1 class="text-3xl font-semibold tracking-tight text-slate-950">模型列表</h1>
    <p class="mt-2 text-slate-500">按系列浏览可用模型、上下文长度、能力与价格。</p>

    <div class="mt-6 flex flex-wrap gap-2">
      <button
        type="button"
        class="rounded-full px-3 py-1 text-xs font-medium"
        :class="filter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'"
        @click="filter = 'all'"
      >
        全部 ({{ data?.total || 0 }})
      </button>
      <button
        v-for="g in data?.groups || []"
        :key="g.key"
        type="button"
        class="rounded-full px-3 py-1 text-xs font-medium"
        :class="filter === g.key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600'"
        @click="filter = g.key"
      >
        {{ g.label }} ({{ g.items.length }})
      </button>
    </div>

    <div v-if="loading" class="mt-8 text-sm text-slate-400">加载中…</div>
    <div v-else-if="error" class="mt-8 rounded-lg border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-600">
      {{ error }}
    </div>
    <div v-else class="mt-8 space-y-8">
      <section v-for="g in visibleGroups" :key="g.key">
        <h2 class="mb-3 text-lg font-semibold text-slate-900">{{ g.label }}</h2>
        <div class="overflow-hidden rounded-xl border border-slate-200">
          <table class="min-w-full text-sm">
            <thead class="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400">
              <tr>
                <th class="px-4 py-3 font-medium">模型</th>
                <th class="px-4 py-3 font-medium">上下文</th>
                <th class="px-4 py-3 font-medium">能力</th>
                <th class="px-4 py-3 font-medium">价格 ($/1M)</th>
                <th class="px-4 py-3 font-medium">状态</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="m in g.items"
                :key="m.id"
                class="border-t border-slate-100 hover:bg-slate-50/80"
              >
                <td class="px-4 py-3">
                  <div class="font-medium text-slate-900">{{ m.displayName }}</div>
                  <code class="text-xs text-slate-500">{{ m.name }}</code>
                </td>
                <td class="px-4 py-3 text-slate-600">{{ m.contextLength || m.maxTokens }}</td>
                <td class="px-4 py-3">
                  <div class="flex flex-wrap gap-1">
                    <span
                      v-for="c in m.capabilityLabels"
                      :key="c"
                      class="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] text-slate-600"
                    >
                      {{ c }}
                    </span>
                  </div>
                </td>
                <td class="px-4 py-3 text-slate-600">
                  in {{ m.inputPrice }} / out {{ m.outputPrice }}
                </td>
                <td class="px-4 py-3">
                  <span
                    class="rounded-full px-2 py-0.5 text-xs font-medium"
                    :class="statusClass(m.status)"
                  >
                    {{ m.statusLabel }}
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
      <el-empty v-if="!visibleGroups.length" description="暂无模型" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { developersApi } from '@/api'

type ModelRow = {
  id: string
  name: string
  displayName: string
  maxTokens: number
  contextLength?: number
  inputPrice: number
  outputPrice: number
  capabilityLabels: string[]
  status: string
  statusLabel: string
  group: string
}

type Group = { key: string; label: string; items: ModelRow[] }

const loading = ref(true)
const error = ref('')
const filter = ref('all')
const data = ref<{ total: number; groups: Group[] } | null>(null)

const visibleGroups = computed(() => {
  if (!data.value) return []
  if (filter.value === 'all') return data.value.groups
  return data.value.groups.filter((g) => g.key === filter.value)
})

function statusClass(s: string) {
  if (s === 'HEALTHY') return 'bg-emerald-50 text-emerald-700'
  if (s === 'DEGRADED') return 'bg-amber-50 text-amber-800'
  if (s === 'OFFLINE') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
}

onMounted(async () => {
  try {
    const { data: res } = await developersApi.models()
    data.value = res
  } catch (e: unknown) {
    error.value =
      (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
      '加载失败'
  } finally {
    loading.value = false
  }
})
</script>