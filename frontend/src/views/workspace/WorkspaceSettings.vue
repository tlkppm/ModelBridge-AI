<template>
  <div class="mx-auto max-w-3xl space-y-4" v-loading="loading">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">工作空间设置</h2>
        <p class="text-sm text-slate-500">修改资料、导出数据或删除工作空间</p>
      </div>
      <el-button @click="router.push('/workspace')">返回概览</el-button>
    </div>

    <el-alert
      v-if="!wsId"
      type="warning"
      :closable="false"
      show-icon
      title="请先切换到某个工作空间后再进行设置。"
    />

    <el-card v-else shadow="never" class="rounded-2xl">
      <div class="mb-4 text-sm font-semibold text-slate-800">基本信息</div>
      <el-form label-width="90px">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" maxlength="64" />
        </el-form-item>
        <el-form-item label="头像 URL">
          <el-input v-model="form.avatar" placeholder="图片链接" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="200" />
        </el-form-item>
        <el-form-item label="时区">
          <el-select v-model="form.timezone" class="w-full" filterable>
            <el-option v-for="tz in timezones" :key="tz" :label="tz" :value="tz" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" @click="onSave">保存更改</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card v-if="wsId" shadow="never" class="rounded-2xl">
      <div class="mb-2 text-sm font-semibold text-slate-800">导出数据</div>
      <p class="mb-3 text-xs text-slate-500">
        导出当前工作空间的成员、用量等数据（JSON）。
      </p>
      <el-button :loading="exporting" @click="onExport">导出</el-button>
    </el-card>

    <el-card v-if="wsId" shadow="never" class="rounded-2xl border border-rose-100">
      <div class="mb-2 text-sm font-semibold text-rose-700">危险操作</div>
      <p class="mb-3 text-xs text-slate-500">
        软删除后工作空间将不可用，成员将失去访问权限。此操作需二次确认。
      </p>
      <el-button type="danger" plain :loading="deleting" @click="onDelete">
        删除工作空间
      </el-button>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { workspaceApi } from '@/api'
import { useWorkspaceStore } from '@/stores/workspace'
import { toastSuccess, toastWarning } from '@/utils/toast'

const router = useRouter()
const ws = useWorkspaceStore()

const loading = ref(false)
const saving = ref(false)
const exporting = ref(false)
const deleting = ref(false)

const form = reactive({
  name: '',
  avatar: '',
  description: '',
  timezone: 'Asia/Shanghai',
})

const timezones = [
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Singapore',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
]

const wsId = computed(() =>
  ws.activeId !== 'personal' ? ws.activeId : '',
)

function fillFromStore() {
  const cur = ws.currentWorkspace
  form.name = cur?.name || ''
  form.avatar = cur?.avatar || ''
  form.description = cur?.description || ''
  form.timezone = cur?.timezone || 'Asia/Shanghai'
}

async function loadDetail() {
  if (!wsId.value) {
    fillFromStore()
    return
  }
  loading.value = true
  try {
    if (!ws.workspaces.length) await ws.loadMine()
    try {
      const { data } = await workspaceApi.get(wsId.value)
      form.name = data.name || ''
      form.avatar = data.avatar || ''
      form.description = data.description || ''
      form.timezone = data.timezone || 'Asia/Shanghai'
    } catch {
      fillFromStore()
    }
  } finally {
    loading.value = false
  }
}

async function onSave() {
  if (!wsId.value) return
  if (!form.name.trim()) {
    toastWarning('名称不能为空')
    return
  }
  saving.value = true
  try {
    await workspaceApi.update(wsId.value, {
      name: form.name.trim(),
      avatar: form.avatar.trim(),
      description: form.description.trim(),
      timezone: form.timezone,
    })
    toastSuccess('已保存')
    await ws.loadMine()
  } finally {
    saving.value = false
  }
}

async function onExport() {
  if (!wsId.value) return
  exporting.value = true
  try {
    const { data } = await workspaceApi.exportData(wsId.value)
    const blob =
      data instanceof Blob
        ? data
        : new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `workspace-${wsId.value}-export.json`
    a.click()
    URL.revokeObjectURL(url)
    toastSuccess('导出已开始')
  } finally {
    exporting.value = false
  }
}

async function onDelete() {
  if (!wsId.value) return
  await ElMessageBox.confirm(
    '确认软删除该工作空间？删除后成员将无法访问，且需联系管理员恢复。',
    '删除确认',
    { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' },
  )
  await ElMessageBox.prompt('请输入工作空间名称以确认删除', '二次确认', {
    confirmButtonText: '删除',
    cancelButtonText: '取消',
    inputPattern: new RegExp(`^${escapeRegExp(form.name)}$`),
    inputErrorMessage: '名称不匹配',
  })
  deleting.value = true
  try {
    await workspaceApi.softDelete(wsId.value)
    toastSuccess('工作空间已删除')
    ws.setActive('personal')
    await ws.loadMine()
    router.push('/workspace')
  } finally {
    deleting.value = false
  }
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

watch(
  () => ws.activeId,
  () => {
    loadDetail()
  },
)

onMounted(loadDetail)
</script>