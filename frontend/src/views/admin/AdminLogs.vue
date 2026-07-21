<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">全局使用日志</h2>
        <p class="text-sm text-slate-500">全平台请求审计</p>
      </div>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="items" v-loading="loading">
        <el-table-column label="用户" width="120">
          <template #default="{ row }">{{ row.user?.username || '-' }}</template>
        </el-table-column>
        <el-table-column prop="model" label="模型" min-width="140" />
        <el-table-column prop="providerName" label="渠道" width="120" />
        <el-table-column prop="totalTokens" label="Tokens" width="100" />
        <el-table-column label="费用" width="110">
          <template #default="{ row }">${{ Number(row.cost).toFixed(6) }}</template>
        </el-table-column>
        <el-table-column label="延迟" width="90">
          <template #default="{ row }">{{ row.latencyMs }}ms</template>
        </el-table-column>
        <el-table-column label="流式" width="80">
          <template #default="{ row }">{{ row.stream ? '是' : '否' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.success ? 'success' : 'danger'" size="small">
              {{ row.success ? 'OK' : 'ERR' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ new Date(row.createdAt).toLocaleString() }}</template>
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
import { onMounted, ref } from 'vue'
import { adminApi } from '@/api'
import type { UsageLog } from '@/types'

const items = ref<UsageLog[]>([])
const loading = ref(false)
const page = ref(1)
const pageSize = 50
const total = ref(0)

async function load() {
  loading.value = true
  try {
    const { data } = await adminApi.usageLogs(page.value, pageSize)
    items.value = data.items
    total.value = data.total
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>