<template>
  <div class="space-y-6" v-loading="loading">
    <div v-if="model">
      <div class="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p class="text-xs uppercase tracking-[0.16em] text-slate-400">Model Profile</p>
          <h1 class="mt-1 text-3xl font-semibold tracking-tight">{{ model.name }}</h1>
          <div class="mt-2 text-sm text-slate-500">
            {{ model.vendor }} · 版本 {{ model.version || '-' }} · 发布
            {{ formatDate(model.releaseDate || undefined) }}
          </div>
        </div>
        <div class="flex gap-2">
          <router-link
            :to="model.apiModelName ? '/market' : '/register'"
            class="rounded-lg bg-[#0b1f3a] px-4 py-2 text-sm font-medium text-white"
          >
            立即接入 API
          </router-link>
          <router-link
            :to="{ path: '/models/compare', query: { slugs: model.slug } }"
            class="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-700"
          >
            加入对比
          </router-link>
        </div>
      </div>

      <p class="mt-5 max-w-3xl text-sm leading-7 text-slate-600">
        {{ model.description || '暂无介绍' }}
      </p>

      <div class="mt-6 grid gap-4 md:grid-cols-2">
        <section class="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 class="font-semibold">能力信息</h2>
          <div class="mt-3 flex flex-wrap gap-2">
            <span
              v-for="item in capabilityItems"
              :key="item.key"
              class="rounded-full px-3 py-1 text-xs"
              :class="item.on ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-50 text-slate-400'"
            >
              {{ item.label }}
            </span>
          </div>
          <div class="mt-4 flex flex-wrap gap-1.5">
            <span
              v-for="tag in model.tags || []"
              :key="tag"
              class="rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-600"
            >
              {{ tag }}
            </span>
          </div>
        </section>

        <section class="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 class="font-semibold">价格信息</h2>
          <div class="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div class="rounded-xl bg-slate-50 p-3">
              <div class="text-xs text-slate-400">输入 Token</div>
              <div class="mt-1 font-semibold">${{ model.inputPrice }} / 1M</div>
            </div>
            <div class="rounded-xl bg-slate-50 p-3">
              <div class="text-xs text-slate-400">输出 Token</div>
              <div class="mt-1 font-semibold">${{ model.outputPrice }} / 1M</div>
            </div>
            <div class="rounded-xl bg-slate-50 p-3">
              <div class="text-xs text-slate-400">上下文</div>
              <div class="mt-1 font-semibold">{{ model.contextLength || '-' }}</div>
            </div>
            <div class="rounded-xl bg-slate-50 p-3">
              <div class="text-xs text-slate-400">协议</div>
              <div class="mt-1 font-semibold">{{ model.protocol || '-' }}</div>
            </div>
          </div>
        </section>
      </div>

      <section class="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 class="font-semibold">Benchmark 记录</h2>
        <p class="mt-1 text-xs text-slate-400">仅展示同步的公开来源分数，平台不改写排名</p>
        <div class="mt-4 overflow-x-auto">
          <table class="min-w-full text-left text-sm">
            <thead class="text-xs text-slate-400">
              <tr>
                <th class="pb-2 pr-4">榜单</th>
                <th class="pb-2 pr-4">分数</th>
                <th class="pb-2 pr-4">排名</th>
                <th class="pb-2 pr-4">来源</th>
                <th class="pb-2 pr-4">标准</th>
                <th class="pb-2">更新</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="s in model.scores || []"
                :key="s.id"
                class="border-t border-slate-100 text-slate-700"
              >
                <td class="py-2 pr-4">{{ s.benchmark?.name }}</td>
                <td class="py-2 pr-4 font-semibold text-indigo-600">
                  {{ formatScore(s.score) }}
                </td>
                <td class="py-2 pr-4">{{ s.rank ?? '-' }}</td>
                <td class="py-2 pr-4">{{ s.sourceName }}</td>
                <td class="py-2 pr-4">{{ s.standard || '-' }}</td>
                <td class="py-2">{{ formatDate(s.observedAt) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <section class="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 class="font-semibold">历史变化</h2>
        <p class="mt-1 text-xs text-slate-400">排名 / 评分 / 价格快照</p>
        <div class="mt-4 space-y-2">
          <div
            v-for="h in model.history || []"
            :key="h.id"
            class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-sm"
          >
            <span class="text-slate-500">{{ formatDate(h.recordedAt) }}</span>
            <span>排名 {{ h.rank ?? '-' }}</span>
            <span>评分 {{ h.score == null ? '-' : formatScore(h.score) }}</span>
            <span>
              价格
              {{
                h.inputPrice == null && h.outputPrice == null
                  ? '-'
                  : `$${h.inputPrice ?? '-'}/${h.outputPrice ?? '-'}`
              }}
            </span>
            <span class="text-xs text-slate-400">{{ h.sourceName }}</span>
          </div>
          <el-empty
            v-if="!(model.history || []).length"
            description="暂无历史快照"
            :image-size="60"
          />
        </div>
      </section>

      <section class="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
        <h2 class="font-semibold">适用场景</h2>
        <div class="mt-3 flex flex-wrap gap-2">
          <span
            v-for="s in model.scenarios || []"
            :key="s"
            class="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600"
          >
            {{ s }}
          </span>
          <span v-if="!(model.scenarios || []).length" class="text-sm text-slate-400">暂无</span>
        </div>
      </section>
    </div>
    <el-empty v-else-if="!loading" description="模型不存在" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { modelIntelApi, type EcosystemModelItem } from '@/api'

const route = useRoute()
const loading = ref(true)
const model = ref<EcosystemModelItem | null>(null)

const capabilityItems = computed(() => {
  const caps = model.value?.capabilities || {}
  const keys = [
    { key: 'chat', label: 'Chat' },
    { key: 'vision', label: 'Vision' },
    { key: 'image', label: 'Image' },
    { key: 'audio', label: 'Audio' },
    { key: 'embedding', label: 'Embedding' },
    { key: 'toolCalling', label: 'Tool Calling' },
  ]
  return keys.map((k) => ({ ...k, on: Boolean((caps as any)[k.key]) }))
})

function formatScore(v?: number | null) {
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
    const { data } = await modelIntelApi.model(String(route.params.model))
    model.value = data as any
  } catch {
    model.value = null
  } finally {
    loading.value = false
  }
}

watch(() => route.params.model, load)
onMounted(load)
</script>