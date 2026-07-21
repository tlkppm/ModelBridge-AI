<template>
  <div class="max-w-5xl space-y-8">
    <div>
      <h1 class="text-3xl font-semibold tracking-tight text-slate-950">Developer Console</h1>
      <p class="mt-2 text-slate-500">API Key、使用统计、套餐模型权限。</p>
    </div>

    <section class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <div class="rounded-xl border border-slate-200 p-4">
        <div class="text-xs text-slate-400">请求数量</div>
        <div class="mt-1 text-2xl font-semibold">{{ stats?.requests ?? '—' }}</div>
      </div>
      <div class="rounded-xl border border-slate-200 p-4">
        <div class="text-xs text-slate-400">Token 消耗</div>
        <div class="mt-1 text-2xl font-semibold">{{ stats?.totalTokens ?? '—' }}</div>
      </div>
      <div class="rounded-xl border border-slate-200 p-4">
        <div class="text-xs text-slate-400">美元消费</div>
        <div class="mt-1 text-2xl font-semibold">
          ${{ (stats?.totalCost ?? 0).toFixed(4) }}
        </div>
      </div>
      <div class="rounded-xl border border-slate-200 p-4">
        <div class="text-xs text-slate-400">错误次数</div>
        <div class="mt-1 text-2xl font-semibold text-rose-600">{{ stats?.errorCount ?? '—' }}</div>
      </div>
    </section>

    <section class="rounded-xl border border-slate-200 p-5">
      <div class="mb-3 flex items-center justify-between">
        <h2 class="text-lg font-semibold">API Key 管理</h2>
        <router-link to="/api-keys" class="text-sm text-indigo-600 hover:underline">
          完整管理页
        </router-link>
      </div>
      <ApiKeysView />
    </section>

    <section class="grid gap-6 lg:grid-cols-2">
      <div class="rounded-xl border border-slate-200 p-5">
        <h2 class="text-lg font-semibold">模型调用排行</h2>
        <el-table :data="stats?.modelRank || []" class="mt-3" empty-text="暂无数据" size="small">
          <el-table-column prop="model" label="模型" min-width="140" />
          <el-table-column prop="requests" label="请求" width="80" />
          <el-table-column prop="tokens" label="Token" width="100" />
          <el-table-column label="费用" width="100">
            <template #default="{ row }">${{ Number(row.cost || 0).toFixed(4) }}</template>
          </el-table-column>
          <el-table-column prop="errors" label="错误" width="70" />
        </el-table>
      </div>

      <div class="rounded-xl border border-slate-200 p-5">
        <h2 class="text-lg font-semibold">套餐模型权限</h2>
        <p class="mt-1 text-sm text-slate-500">
          当前套餐：
          <span class="font-medium text-slate-800">
            {{ access?.planName || (access?.hasPlan ? '—' : '未订阅') }}
          </span>
        </p>
        <p v-if="access?.note" class="mt-2 text-xs text-slate-400">{{ access.note }}</p>
        <div class="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <div class="mb-2 text-xs font-semibold uppercase text-emerald-600">可访问</div>
            <ul class="max-h-64 space-y-1 overflow-y-auto text-sm text-slate-700">
              <li v-for="m in access?.allowed || []" :key="m.id">
                {{ m.displayName }}
                <code class="text-xs text-slate-400">{{ m.name }}</code>
              </li>
              <li v-if="!(access?.allowed || []).length" class="text-slate-400">—</li>
            </ul>
          </div>
          <div>
            <div class="mb-2 text-xs font-semibold uppercase text-rose-500">不可访问</div>
            <ul class="max-h-64 space-y-1 overflow-y-auto text-sm text-slate-700">
              <li v-for="m in access?.denied || []" :key="m.id">
                {{ m.displayName }}
                <code class="text-xs text-slate-400">{{ m.name }}</code>
              </li>
              <li v-if="!(access?.denied || []).length" class="text-slate-400">无限制 / 空</li>
            </ul>
          </div>
        </div>
      </div>
    </section>

    <section class="rounded-xl border border-slate-200 p-5">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <h2 class="text-lg font-semibold">调用记录</h2>
        <router-link to="/usage" class="text-sm text-indigo-600 hover:underline">查看完整用量</router-link>
      </div>
      <p class="mt-2 text-sm text-slate-500">详细请求日志与 Token 消费请进入使用记录页。</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { developersApi } from '@/api'
import ApiKeysView from '@/views/keys/ApiKeysView.vue'

const stats = ref<{
  requests: number
  totalTokens: number
  totalCost: number
  errorCount: number
  modelRank: Array<{
    model: string
    requests: number
    tokens: number
    cost: number
    errors: number
  }>
} | null>(null)

const access = ref<{
  hasPlan: boolean
  planName?: string | null
  note?: string
  allowed: Array<{ id: string; name: string; displayName: string }>
  denied: Array<{ id: string; name: string; displayName: string }>
} | null>(null)

onMounted(async () => {
  const [s, a] = await Promise.allSettled([
    developersApi.myStats(),
    developersApi.myAccess(),
  ])
  if (s.status === 'fulfilled') stats.value = s.value.data
  if (a.status === 'fulfilled') access.value = a.value.data
})
</script>