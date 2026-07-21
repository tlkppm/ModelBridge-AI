<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">工作空间管理</h2>
        <p class="text-sm text-slate-500">查看 / 恢复软删 · 席位与成员概览</p>
      </div>
      <el-button @click="load">刷新</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading" empty-text="暂无工作空间">
        <el-table-column prop="name" label="名称" min-width="160" />
        <el-table-column label="Owner" min-width="140">
          <template #default="{ row }">
            {{ row.owner?.username || row.ownerId?.slice(0, 8) || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="套餐" width="120">
          <template #default="{ row }">
            {{ row.plan?.name || '-' }}
          </template>
        </el-table-column>
        <el-table-column label="席位" width="100">
          <template #default="{ row }">
            {{ row.activeMembers ?? row._count?.members ?? '-' }} / {{ row.seatCount ?? '-' }}
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100" />
        <el-table-column label="软删" width="90">
          <template #default="{ row }">
            <el-tag v-if="row.softDeletedAt" size="small" type="danger">已删</el-tag>
            <span v-else class="text-slate-400">-</span>
          </template>
        </el-table-column>
        <el-table-column label="创建" width="160">
          <template #default="{ row }">{{ fmt(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.softDeletedAt"
              link
              type="primary"
              @click="restore(row)"
            >
              恢复
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { workspaceApi } from '@/api'
import { toastSuccess } from '@/utils/toast'

const loading = ref(false)
const list = ref<any[]>([])

function fmt(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const { data } = await workspaceApi.adminList()
    list.value = Array.isArray(data) ? data : (data as any).items || []
  } catch {
    list.value = []
  } finally {
    loading.value = false
  }
}

async function restore(row: any) {
  await workspaceApi.adminRestore(row.id)
  toastSuccess('已恢复')
  await load()
}

onMounted(load)
</script>