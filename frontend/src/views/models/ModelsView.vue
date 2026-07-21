<template>
  <div class="space-y-4">
    <div class="flex items-end justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">模型市场</h2>
        <p class="text-sm text-slate-500">管理端已上架模型 · 能力标签 · 健康状态</p>
      </div>
      <router-link to="/status" class="text-sm text-indigo-600 hover:underline">公开状态页</router-link>
    </div>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" v-loading="loading">
      <el-card
        v-for="m in list"
        :key="m.id"
        shadow="hover"
        class="rounded-2xl border-slate-200"
      >
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-start gap-3">
            <BrandLogo
              size="lg"
              :brand="m.brand || m.provider?.brand"
              :logo-url="m.logoUrl || m.provider?.logoUrl"
              :name="m.name"
            />
            <div>
              <div class="text-base font-semibold text-slate-900">{{ m.displayName }}</div>
              <code class="mt-1 block text-xs text-indigo-600">{{ m.name }}</code>
              <div v-if="m.role || m.roleLabel" class="mt-1 text-xs text-slate-500">
                角色：{{ m.role || m.roleLabel }}
              </div>
            </div>
          </div>
          <div class="flex flex-col items-end gap-1">
            <div class="flex items-center gap-1">
              <BrandLogo
                size="sm"
                :brand="m.provider?.brand || m.brand"
                :logo-url="m.provider?.logoUrl"
                :name="m.provider?.name"
              />
              <el-tag size="small" type="info">{{ m.provider?.name || m.brandLabel || '-' }}</el-tag>
            </div>
            <span class="rounded-full px-2 py-0.5 text-xs" :class="statusClass(m.healthStatus)">
              {{ statusLabel(m.healthStatus) }}
            </span>
          </div>
        </div>
        <p class="mt-3 min-h-10 text-sm text-slate-500">
          {{ m.description || 'OpenAI Compatible 模型' }}
        </p>
        <div v-if="capLabels(m).length" class="mt-3 flex flex-wrap gap-1.5">
          <el-tag
            v-for="c in capLabels(m)"
            :key="c"
            size="small"
            effect="plain"
            type="success"
          >
            ✓ {{ c }}
          </el-tag>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600">
          <div class="rounded-lg bg-slate-50 p-2">输入 $ {{ m.inputPrice }}/1M</div>
          <div class="rounded-lg bg-slate-50 p-2">输出 $ {{ m.outputPrice || m.price }}/1M</div>
          <div class="rounded-lg bg-slate-50 p-2">Max Tokens {{ m.maxTokens }}</div>
          <div class="rounded-lg bg-slate-50 p-2">
            {{ m.averageLatency != null ? `${m.averageLatency}ms` : '延迟 -' }}
          </div>
        </div>
        <el-button class="mt-4 w-full" type="primary" plain @click="goPlay(m.name)">
          在线测试
        </el-button>
      </el-card>
    </div>

    <el-empty v-if="!loading && list.length === 0" description="暂无可用模型，请联系管理员配置" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { healthApi, modelsApi } from '@/api'
import type { ModelItem } from '@/types'
import BrandLogo from '@/components/BrandLogo.vue'

type MarketModel = ModelItem & {
  healthStatus?: string
  averageLatency?: number | null
}

const router = useRouter()
const list = ref<MarketModel[]>([])
const loading = ref(false)

function goPlay(model: string) {
  router.push({ path: '/playground', query: { model } })
}

function capLabels(m: MarketModel) {
  if (m.capabilityLabels?.length) return m.capabilityLabels
  const c = m.capabilities
  if (!c) return []
  const out: string[] = []
  if (c.textSupport !== false) out.push('Text')
  if (c.visionSupport) out.push('Vision')
  if (c.imageGeneration) out.push('Image')
  if (c.functionCalling) out.push('Tools')
  if (c.embedding) out.push('Embedding')
  if (c.streaming !== false) out.push('Stream')
  return out
}

function statusLabel(s?: string) {
  if (s === 'HEALTHY') return '正常'
  if (s === 'DEGRADED') return '降级'
  if (s === 'OFFLINE') return '离线'
  return '未知'
}

function statusClass(s?: string) {
  if (s === 'HEALTHY') return 'bg-emerald-50 text-emerald-700'
  if (s === 'DEGRADED') return 'bg-amber-50 text-amber-700'
  if (s === 'OFFLINE') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
}

onMounted(async () => {
  loading.value = true
  try {
    const [{ data }, statusRes] = await Promise.all([
      modelsApi.listPublic(),
      healthApi.publicStatus().catch(() => null),
    ])
    const rows = ((statusRes as { data?: { models?: Array<{ modelId: string; currentStatus?: string; averageLatency?: number }> } } | null)?.data?.models ||
      []) as Array<{ modelId: string; currentStatus?: string; averageLatency?: number }>
    const statusMap = new Map(rows.map((x) => [x.modelId, x]))
    list.value = data.map((m) => {
      const st = statusMap.get(m.id)
      return {
        ...m,
        healthStatus: st?.currentStatus,
        averageLatency: st?.averageLatency,
      }
    })
  } finally {
    loading.value = false
  }
})
</script>