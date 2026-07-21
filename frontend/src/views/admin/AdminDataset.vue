<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">数据集中心</h2>
        <p class="text-sm text-slate-500">匿名 AI 使用样本：审核、导出、清理（无完整私聊）</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <el-button @click="load">刷新</el-button>
        <el-button type="primary" plain @click="exportData('jsonl')">导出 JSONL</el-button>
        <el-button type="primary" plain @click="exportData('csv')">导出 CSV</el-button>
        <el-button type="danger" plain @click="purge">清理</el-button>
      </div>
    </div>

    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">样本总量</div>
        <div class="mt-1 text-2xl font-semibold">{{ stats?.total ?? 0 }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">已通过</div>
        <div class="mt-1 text-2xl font-semibold text-emerald-600">{{ stats?.approved ?? 0 }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">待审</div>
        <div class="mt-1 text-2xl font-semibold text-amber-600">{{ stats?.pending ?? 0 }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">可训练</div>
        <div class="mt-1 text-2xl font-semibold">{{ stats?.training ?? 0 }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">累计 Token</div>
        <div class="mt-1 text-2xl font-semibold">{{ formatNum(stats?.totalTokens ?? 0) }}</div>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <div class="mb-3 flex flex-wrap gap-2">
        <el-input v-model="modelName" clearable placeholder="模型" class="max-w-[160px]" @keyup.enter="loadList" />
        <el-select v-model="taskType" clearable placeholder="任务" class="w-36" @change="loadList">
          <el-option label="编程" value="coding" />
          <el-option label="写作" value="writing" />
          <el-option label="翻译" value="translation" />
          <el-option label="数学" value="math" />
          <el-option label="数据分析" value="data_analysis" />
          <el-option label="图片生成" value="image" />
          <el-option label="AI Agent" value="agent" />
          <el-option label="通用" value="general" />
        </el-select>
        <el-select v-model="reviewStatus" clearable placeholder="审核" class="w-32" @change="loadList">
          <el-option label="通过" value="approved" />
          <el-option label="待审" value="pending" />
          <el-option label="拒绝" value="rejected" />
        </el-select>
        <el-button type="primary" @click="loadList">搜索</el-button>
      </div>

      <el-table :data="items" v-loading="loading" max-height="560">
        <el-table-column prop="day" label="日期" width="110" />
        <el-table-column prop="modelName" label="模型" width="140" />
        <el-table-column prop="taskLabel" label="任务" width="100" />
        <el-table-column prop="language" label="语言" width="80" />
        <el-table-column prop="tokens" label="Token" width="90" />
        <el-table-column prop="latencyMs" label="延迟ms" width="90" />
        <el-table-column label="关键词" min-width="160">
          <template #default="{ row }">
            <span class="text-xs text-slate-500">{{ row.keywords || '—' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="训练" width="70">
          <template #default="{ row }">
            <el-tag size="small" :type="row.forTraining ? 'success' : 'info'">
              {{ row.forTraining ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="reviewStatus" label="状态" width="90" />
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button link type="success" @click="setReview(row.id, 'approved')">通过</el-button>
            <el-button link type="warning" @click="setReview(row.id, 'rejected')">拒绝</el-button>
            <el-button link type="danger" @click="remove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="mt-3 flex justify-end">
        <el-pagination
          background
          layout="total, prev, pager, next"
          :total="total"
          :page-size="pageSize"
          v-model:current-page="page"
          @current-change="loadList"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { datasetApi } from '@/api'

const stats = ref<any>(null)
const loading = ref(false)
const items = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const modelName = ref('')
const taskType = ref('')
const reviewStatus = ref('')

function formatNum(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

async function loadStats() {
  const { data } = await datasetApi.stats()
  stats.value = data
}

async function loadList() {
  loading.value = true
  try {
    const { data } = await datasetApi.list({
      page: page.value,
      pageSize,
      modelName: modelName.value || undefined,
      taskType: taskType.value || undefined,
      reviewStatus: reviewStatus.value || undefined,
    })
    items.value = data.items || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

async function load() {
  await Promise.all([loadStats(), loadList()])
}

async function setReview(id: string, status: 'approved' | 'rejected' | 'pending') {
  await datasetApi.review(id, status)
  ElMessage.success('已更新')
  await load()
}

async function remove(id: string) {
  await datasetApi.remove(id)
  ElMessage.success('已删除')
  await load()
}

async function purge() {
  await ElMessageBox.confirm('删除全部「已拒绝」样本？', '清理确认', { type: 'warning' })
  const { data } = await datasetApi.purge({ reviewStatus: 'rejected' })
  ElMessage.success(`已清理 ${data.deleted} 条`)
  await load()
}

async function exportData(format: 'jsonl' | 'csv') {
  const res = await datasetApi.export({ format, limit: 5000 })
  const blob = new Blob([res.data], {
    type: format === 'csv' ? 'text/csv' : 'application/x-ndjson',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ai-dataset.${format}`
  a.click()
  URL.revokeObjectURL(url)
  ElMessage.success('已开始下载')
}

onMounted(load)
</script>