<template>
  <div class="space-y-6" v-loading="loading">
    <div>
      <h1 class="text-2xl font-semibold tracking-tight">模型能力对比</h1>
      <p class="mt-1 text-sm text-slate-500">选择 2-4 个模型，对比评分、价格、上下文与能力</p>
    </div>

    <div class="rounded-2xl border border-slate-200 bg-white p-5">
      <el-select
        v-model="picked"
        multiple
        filterable
        collapse-tags
        collapse-tags-tooltip
        :multiple-limit="4"
        placeholder="选择模型"
        class="w-full max-w-2xl"
      >
        <el-option
          v-for="m in catalog"
          :key="m.slug"
          :label="`${m.name} · ${m.vendor}`"
          :value="m.slug"
        />
      </el-select>
      <div class="mt-3">
        <el-button type="primary" :disabled="picked.length < 2" @click="runCompare">
          开始对比
        </el-button>
      </div>
    </div>

    <div v-if="items.length" class="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
      <table class="min-w-full text-left text-sm">
        <thead class="bg-slate-50 text-xs text-slate-500">
          <tr>
            <th class="px-4 py-3">维度</th>
            <th v-for="m in items" :key="m.id" class="px-4 py-3">
              <div class="font-semibold text-slate-900">{{ m.name }}</div>
              <div class="mt-0.5 font-normal">{{ m.vendor }}</div>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr class="border-t border-slate-100">
            <td class="px-4 py-3 text-slate-500">版本</td>
            <td v-for="m in items" :key="m.id + '-v'" class="px-4 py-3">{{ m.version || '-' }}</td>
          </tr>
          <tr class="border-t border-slate-100">
            <td class="px-4 py-3 text-slate-500">发布时间</td>
            <td v-for="m in items" :key="m.id + '-d'" class="px-4 py-3">
              {{ formatDate(m.releaseDate || undefined) }}
            </td>
          </tr>
          <tr class="border-t border-slate-100">
            <td class="px-4 py-3 text-slate-500">上下文</td>
            <td v-for="m in items" :key="m.id + '-c'" class="px-4 py-3">
              {{ m.contextLength || '-' }}
            </td>
          </tr>
          <tr class="border-t border-slate-100">
            <td class="px-4 py-3 text-slate-500">输入/输出价</td>
            <td v-for="m in items" :key="m.id + '-p'" class="px-4 py-3">
              ${{ m.inputPrice }} / ${{ m.outputPrice }}
            </td>
          </tr>
          <tr
            v-for="cap in capKeys"
            :key="cap.key"
            class="border-t border-slate-100"
          >
            <td class="px-4 py-3 text-slate-500">{{ cap.label }}</td>
            <td v-for="m in items" :key="m.id + cap.key" class="px-4 py-3">
              {{ m.capabilities?.[cap.key] ? '支持' : '—' }}
            </td>
          </tr>
          <tr
            v-for="cat in scoreCats"
            :key="cat"
            class="border-t border-slate-100"
          >
            <td class="px-4 py-3 text-slate-500">{{ catLabel(cat) }}</td>
            <td v-for="m in items" :key="m.id + cat" class="px-4 py-3 font-medium text-indigo-600">
              {{ scoreOf(m, cat) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { modelIntelApi, type EcosystemModelItem } from '@/api'

const route = useRoute()
const router = useRouter()
const loading = ref(false)
const catalog = ref<EcosystemModelItem[]>([])
const picked = ref<string[]>([])
const items = ref<EcosystemModelItem[]>([])

const capKeys = [
  { key: 'chat', label: 'Chat' },
  { key: 'vision', label: 'Vision' },
  { key: 'image', label: 'Image' },
  { key: 'audio', label: 'Audio' },
  { key: 'embedding', label: 'Embedding' },
  { key: 'toolCalling', label: 'Tool Calling' },
]
const scoreCats = ['overall', 'coding', 'reasoning', 'multimodal', 'value']

function catLabel(c: string) {
  const map: Record<string, string> = {
    overall: '综合评分',
    coding: '编程评分',
    reasoning: '推理评分',
    multimodal: '多模态评分',
    value: '性价比评分',
  }
  return map[c] || c
}

function scoreOf(m: EcosystemModelItem, cat: string) {
  const hit = (m.scores || []).find((s) => s.benchmark?.category === cat)
  if (!hit) return '-'
  return Number(hit.score).toFixed(1)
}

function formatDate(v?: string) {
  if (!v) return '-'
  return String(v).slice(0, 10)
}

async function runCompare() {
  if (picked.value.length < 2 || picked.value.length > 4) {
    ElMessage.warning('请选择 2-4 个模型')
    return
  }
  loading.value = true
  try {
    const { data } = await modelIntelApi.compare(picked.value)
    items.value = data.items || []
    router.replace({ query: { slugs: picked.value.join(',') } })
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  loading.value = true
  try {
    const { data } = await modelIntelApi.models()
    catalog.value = data as any
    const q = String(route.query.slugs || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4)
    if (q.length) {
      picked.value = q
      if (q.length >= 2) await runCompare()
    }
  } finally {
    loading.value = false
  }
})

watch(
  () => route.query.slugs,
  async (v) => {
    const q = String(v || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 4)
    if (q.length >= 2 && q.join(',') !== picked.value.join(',')) {
      picked.value = q
      await runCompare()
    }
  },
)
</script>