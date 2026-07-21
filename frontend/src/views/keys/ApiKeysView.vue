<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">API Key 管理</h2>
        <p class="text-sm text-slate-500">
          创建 / 重命名 / 权限 / 过期 / IP 白名单 / 项目绑定
        </p>
      </div>
      <el-button type="primary" @click="openCreate">创建新密钥</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading" empty-text="暂无 API Key">
        <el-table-column prop="name" label="名称" width="120" />
        <el-table-column label="Key" min-width="240">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <code class="text-xs">{{ maskKey(row.key) }}</code>
              <el-button link type="primary" @click="copy(row.key)">复制</el-button>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="项目" width="120">
          <template #default="{ row }">{{ row.project?.name || '-' }}</template>
        </el-table-column>
        <el-table-column label="扣费" width="90">
          <template #default="{ row }">
            <el-tag size="small" :type="row.billingMode === 'PLAN' ? 'warning' : 'success'" effect="light">
              {{ row.billingMode === 'PLAN' ? '套餐' : '余额' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="permissions" label="权限" width="100" show-overflow-tooltip />
        <el-table-column label="过期" width="150">
          <template #default="{ row }">
            {{ row.expiresAt ? formatTime(row.expiresAt) : '永不过期' }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="warning" @click="toggleStatus(row)">
              {{ row.status === 'ACTIVE' ? '禁用' : '启用' }}
            </el-button>
            <el-button link type="danger" @click="onRemove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="visible" :title="form.id ? '编辑 API Key' : '创建 API Key'" width="520px">
      <el-form label-width="100px">
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="production / playground" />
        </el-form-item>
        <el-form-item v-if="!form.id" label="扣费方式">
          <el-radio-group v-model="form.billingMode">
            <el-radio-button value="BALANCE">账户余额</el-radio-button>
            <el-radio-button value="PLAN">套餐额度</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="权限">
          <el-input v-model="form.permissions" placeholder="* 或 chat,embeddings" />
        </el-form-item>
        <el-form-item label="IP 白名单">
          <el-input v-model="form.ipWhitelist" placeholder="逗号分隔，留空不限制" />
        </el-form-item>
        <el-form-item label="过期时间">
          <el-date-picker
            v-model="form.expiresAt"
            type="datetime"
            value-format="YYYY-MM-DDTHH:mm:ss.SSSZ"
            placeholder="可选"
            class="w-full"
          />
        </el-form-item>
        <el-form-item label="绑定项目">
          <el-select v-model="form.projectId" clearable placeholder="可选" class="w-full">
            <el-option v-for="p in projects" :key="p.id" :label="p.name" :value="p.id" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="!form.id" label="人机验证">
          <CaptchaVerify
            ref="captchaRef"
            action="api_key"
            @token="(t) => (captchaToken = t)"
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
import { nextTick, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { apiKeysApi, projectsApi } from '@/api'
import CaptchaVerify from '@/components/CaptchaVerify.vue'
import type { ApiKeyItem, ProjectItem } from '@/types'
import { toastSuccess, toastWarning } from '@/utils/toast'

const list = ref<ApiKeyItem[]>([])
const projects = ref<ProjectItem[]>([])
const loading = ref(false)
const saving = ref(false)
const visible = ref(false)
const captchaRef = ref<InstanceType<typeof CaptchaVerify> | null>(null)
const captchaToken = ref('')
const form = reactive({
  id: '',
  name: 'default',
  billingMode: 'BALANCE' as 'PLAN' | 'BALANCE',
  permissions: '*',
  ipWhitelist: '',
  expiresAt: '' as string | null,
  projectId: '' as string | null,
})

async function load() {
  loading.value = true
  try {
    const [k, p] = await Promise.all([apiKeysApi.list(), projectsApi.list().catch(() => ({ data: [] }))])
    list.value = k.data
    projects.value = p.data as ProjectItem[]
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.id = ''
  form.name = 'default'
  form.billingMode = 'BALANCE'
  form.permissions = '*'
  form.ipWhitelist = ''
  form.expiresAt = null
  form.projectId = null
  captchaToken.value = ''
  visible.value = true
  nextTick(() => captchaRef.value?.refreshPolicy())
}

function openEdit(row: ApiKeyItem) {
  form.id = row.id
  form.name = row.name
  form.billingMode = (row.billingMode as any) || 'BALANCE'
  form.permissions = row.permissions || '*'
  form.ipWhitelist = row.ipWhitelist || ''
  form.expiresAt = row.expiresAt || null
  form.projectId = row.projectId || null
  visible.value = true
}

async function submit() {
  saving.value = true
  try {
    if (form.id) {
      await apiKeysApi.update(form.id, {
        name: form.name,
        permissions: form.permissions,
        ipWhitelist: form.ipWhitelist,
        expiresAt: form.expiresAt || null,
        projectId: form.projectId || null,
      })
      toastSuccess('已更新')
    } else {
      if (captchaRef.value?.required && !captchaToken.value) {
        toastWarning('请完成人机验证')
        return
      }
      const { data } = await apiKeysApi.create({
        name: form.name || 'default',
        billingMode: form.billingMode,
        permissions: form.permissions,
        ipWhitelist: form.ipWhitelist,
        expiresAt: form.expiresAt || undefined,
        projectId: form.projectId || undefined,
        captchaToken: captchaToken.value || undefined,
      })
      toastSuccess('新的连接权限已生成。一段连接未来的能力，现在掌握在你手中。')
      if (data?.key) {
        ElMessage({
          type: 'success',
          duration: 8000,
          showClose: true,
          message: `Key：${data.key}`,
        })
      }
    }
    visible.value = false
    await load()
  } catch {
    if (!form.id) {
      captchaRef.value?.reset()
      captchaToken.value = ''
    }
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row: ApiKeyItem) {
  const next = row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  await apiKeysApi.setStatus(row.id, next)
  toastSuccess('状态已更新')
  await load()
}

async function onRemove(id: string) {
  await ElMessageBox.confirm('确定删除该 API Key？删除后不可恢复。', '确认')
  await apiKeysApi.remove(id)
  toastSuccess('已删除')
  await load()
}

function maskKey(key: string) {
  if (key.length <= 16) return key
  return `${key.slice(0, 12)}...${key.slice(-6)}`
}

function formatTime(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function copy(text: string) {
  await navigator.clipboard.writeText(text)
  toastSuccess('已复制')
}

onMounted(load)
</script>