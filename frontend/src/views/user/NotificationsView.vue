<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">通知中心</h2>
        <p class="text-sm text-slate-500">系统 · 套餐 · 额度 · 安全 · 模型异常</p>
      </div>
      <div class="flex gap-2">
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" plain :loading="marking" @click="markAll">
          全部已读
        </el-button>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading" empty-text="暂无通知">
        <el-table-column label="状态" width="80">
          <template #default="{ row }">
            <el-tag size="small" :type="row.read ? 'info' : 'warning'" effect="light">
              {{ row.read ? '已读' : '未读' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="type" label="类型" width="100" />
        <el-table-column prop="title" label="标题" min-width="160" show-overflow-tooltip />
        <el-table-column prop="content" label="内容" min-width="240" show-overflow-tooltip />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="100" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="!row.read"
              link
              type="primary"
              @click="markOne(row.id)"
            >
              标为已读
            </el-button>
            <span v-else class="text-xs text-slate-400">—</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { notificationsApi } from '@/api'
import { toastSuccess } from '@/utils/toast'

const loading = ref(false)
const marking = ref(false)
const list = ref<any[]>([])

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const { data } = await notificationsApi.list(50)
    list.value = Array.isArray(data) ? data : (data as any)?.items || []
  } finally {
    loading.value = false
  }
}

async function markOne(id: string) {
  await notificationsApi.markRead(id)
  toastSuccess('已标记已读')
  await load()
}

async function markAll() {
  marking.value = true
  try {
    await notificationsApi.markAllRead()
    toastSuccess('已全部标为已读')
    await load()
  } finally {
    marking.value = false
  }
}

onMounted(load)
</script>