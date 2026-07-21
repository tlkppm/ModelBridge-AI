<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">API 文档管理</h2>
        <p class="text-sm text-slate-500">配置开发者中心文档内容、分类与发布状态</p>
      </div>
      <div class="flex gap-2">
        <el-button @click="seed">补齐默认文档</el-button>
        <el-button type="primary" @click="openCreate">新建文档</el-button>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading" empty-text="暂无文档">
        <el-table-column prop="title" label="标题" min-width="160" />
        <el-table-column prop="slug" label="Slug" width="160" />
        <el-table-column prop="category" label="分类" width="120" />
        <el-table-column prop="sort" label="排序" width="80" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="row.status === 'PUBLISHED' ? 'success' : row.status === 'DRAFT' ? 'info' : 'warning'"
            >
              {{ row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="danger" @click="onRemove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="visible" :title="form.id ? '编辑文档' : '新建文档'" width="720px">
      <el-form label-width="90px">
        <el-form-item label="标题">
          <el-input v-model="form.title" />
        </el-form-item>
        <el-form-item label="Slug">
          <el-input v-model="form.slug" :disabled="Boolean(form.id)" placeholder="quickstart" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="form.category" class="w-full">
            <el-option
              v-for="c in categories"
              :key="c"
              :label="c"
              :value="c"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="form.sort" :min="0" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" class="w-full">
            <el-option label="PUBLISHED" value="PUBLISHED" />
            <el-option label="DRAFT" value="DRAFT" />
            <el-option label="ARCHIVED" value="ARCHIVED" />
          </el-select>
        </el-form-item>
        <el-form-item label="内容">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="16"
            placeholder="支持 Markdown 标题/列表/代码块/表格"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { developersApi } from '@/api'
import { toastSuccess, toastWarning } from '@/utils/toast'

type DocRow = {
  id: string
  slug: string
  title: string
  content: string
  category: string
  sort: number
  status: string
}

const categories = [
  'overview',
  'quickstart',
  'authentication',
  'api',
  'models',
  'errors',
  'limits',
  'webhooks',
  'sdk',
  'announce',
  'other',
]

const list = ref<DocRow[]>([])
const loading = ref(false)
const saving = ref(false)
const visible = ref(false)
const form = reactive({
  id: '',
  slug: '',
  title: '',
  content: '',
  category: 'other',
  sort: 0,
  status: 'DRAFT',
})

async function load() {
  loading.value = true
  try {
    const { data } = await developersApi.adminList()
    list.value = data
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.id = ''
  form.slug = ''
  form.title = ''
  form.content = ''
  form.category = 'other'
  form.sort = 0
  form.status = 'DRAFT'
  visible.value = true
}

function openEdit(row: DocRow) {
  form.id = row.id
  form.slug = row.slug
  form.title = row.title
  form.content = row.content
  form.category = row.category
  form.sort = row.sort
  form.status = row.status
  visible.value = true
}

async function submit() {
  if (!form.title.trim() || (!form.id && !form.slug.trim())) {
    toastWarning('请填写标题与 slug')
    return
  }
  saving.value = true
  try {
    const payload = {
      slug: form.slug,
      title: form.title,
      content: form.content,
      category: form.category,
      sort: form.sort,
      status: form.status,
    }
    if (form.id) await developersApi.adminUpdate(form.id, payload)
    else await developersApi.adminCreate(payload)
    toastSuccess('已保存')
    visible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function onRemove(id: string) {
  await ElMessageBox.confirm('确认删除该文档？', '提示', { type: 'warning' })
  await developersApi.adminRemove(id)
  toastSuccess('已删除')
  await load()
}

async function seed() {
  const { data } = await developersApi.adminSeed()
  toastSuccess(`补齐 ${data.added} 篇默认文档`)
  await load()
}

onMounted(load)
</script>