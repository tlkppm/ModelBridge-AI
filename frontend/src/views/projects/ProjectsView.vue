<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">项目管理</h2>
        <p class="text-sm text-slate-500">参考 OpenAI Projects：按应用隔离 API Key</p>
      </div>
      <el-button type="primary" @click="openCreate">新建项目</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading" empty-text="暂无项目">
        <el-table-column prop="name" label="名称" min-width="160" />
        <el-table-column prop="description" label="描述" min-width="220" show-overflow-tooltip />
        <el-table-column label="API Key 数" width="110">
          <template #default="{ row }">{{ row._count?.apiKeys ?? '-' }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="danger" @click="onRemove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="visible" :title="form.id ? '编辑项目' : '新建项目'" width="460px">
      <el-form label-width="80px">
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="例如：我的 AI 应用" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="3" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { projectsApi } from '@/api'
import type { ProjectItem } from '@/types'
import { toastSuccess } from '@/utils/toast'

const list = ref<ProjectItem[]>([])
const loading = ref(false)
const saving = ref(false)
const visible = ref(false)
const form = reactive({ id: '', name: '', description: '' })

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const { data } = await projectsApi.list()
    list.value = data
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.id = ''
  form.name = '我的 AI 应用'
  form.description = ''
  visible.value = true
}

function openEdit(row: ProjectItem) {
  form.id = row.id
  form.name = row.name
  form.description = row.description || ''
  visible.value = true
}

async function save() {
  saving.value = true
  try {
    if (form.id) {
      await projectsApi.update(form.id, {
        name: form.name,
        description: form.description,
      })
    } else {
      await projectsApi.create({ name: form.name, description: form.description })
    }
    toastSuccess('已保存')
    visible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function onRemove(id: string) {
  await ElMessageBox.confirm('删除项目不会删除 API Key，仅解除绑定。', '确认删除')
  await projectsApi.remove(id)
  toastSuccess('已删除')
  await load()
}

onMounted(load)
</script>