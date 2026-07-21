<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">AI 消费记录</h2>
        <p class="text-sm text-slate-500">按模型展示消费金额与 Token，不含上游成本</p>
      </div>
      <el-button @click="load">刷新</el-button>
    </div>

    <div class="grid gap-4 md:grid-cols-4">
      <StatCard title="请求" :value="String(summary.requests)" color="sky" />
      <StatCard title="输入 Token" :value="String(summary.promptTokens)" color="indigo" />
      <StatCard title="输出 Token" :value="String(summary.completionTokens)" color="emerald" />
      <StatCard title="消费金额" :value="`$${summary.totalCost.toFixed(4)}`" color="amber" />
    </div>

    <UsageCostChart :daily="daily" />

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">明细列表</div>
      </template>
      <el-table :data="items" v-loading="loading">
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
        </el-table-column>
        <el-table-column prop="model" label="模型" min-width="140" />
        <el-table-column label="请求类型" width="100">
          <template #default="{ row }">
            {{ row.stream ? '流式生成' : '文本生成' }}
          </template>
        </el-table-column>
        <el-table-column label="输入" width="100">
          <template #default="{ row }">{{ row.promptTokens }} Tokens</template>
        </el-table-column>
        <el-table-column label="输出" width="100">
          <template #default="{ row }">{{ row.completionTokens }} Tokens</template>
        </el-table-column>
        <el-table-column label="费用" width="110">
          <template #default="{ row }">${{ formatCost(row.cost) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.success ? 'success' : 'danger'" size="small">
              {{ row.success ? '成功' : '失败' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
      <div class="mt-4 flex justify-end">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="load"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { usageApi } from '@/api'
import type { UsageLog } from '@/types'
import StatCard from '@/components/StatCard.vue'
import UsageCostChart from '@/components/UsageCostChart.vue'

const items = ref<UsageLog[]>([])
const loading = ref(false)
const page = ref(1)
const pageSize = 20
const total = ref(0)
const daily = ref<Array<{ date: string; requests: number; tokens: number; cost: number }>>([])
const summary = reactive({
  requests: 0,
  promptTokens: 0,
  completionTokens: 0,
  totalCost: 0,
})

function formatCost(n: number) {
  const v = Number(n || 0)
  if (v > 0 && v < 0.01) return v.toFixed(4)
  return v.toFixed(2)
}

async function load() {
  loading.value = true
  try {
    const [logs, stats] = await Promise.all([
      usageApi.logs(page.value, pageSize),
      usageApi.stats(),
    ])
    items.value = logs.data.items
    total.value = logs.data.total
    summary.requests = stats.data.requests
    summary.promptTokens = stats.data.promptTokens
    summary.completionTokens = stats.data.completionTokens
    summary.totalCost = stats.data.totalCost
    daily.value = stats.data.daily || []
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>