<template>
  <div class="space-y-4">
    <div class="flex items-center justify-between">
      <div>
        <h2 class="text-lg font-semibold">渠道管理</h2>
        <p class="text-sm text-slate-500">多供应商 · 多 Key 健康池 · 优先级与连通测试</p>
      </div>
      <el-button type="primary" @click="openCreate">添加渠道</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading">
        <el-table-column label="渠道" min-width="180">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <BrandLogo :brand="row.brand" :logo-url="row.logoUrl" :name="row.name" />
              <div>
                <div class="font-medium">{{ row.name }}</div>
                <div class="text-xs text-slate-400">{{ row.brandLabel || row.brand || '自动识别' }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="baseUrl" label="Base URL" min-width="220" />
        <el-table-column label="主 Key" width="140">
          <template #default="{ row }">
            <code class="text-xs">{{ mask(row.apiKey) }}</code>
          </template>
        </el-table-column>
        <el-table-column label="Key 池" width="90">
          <template #default="{ row }">
            {{ row.keys?.length ?? row._count?.keys ?? 0 }}
          </template>
        </el-table-column>
        <el-table-column prop="priority" label="优先级" width="90" />
        <el-table-column label="模型数" width="90">
          <template #default="{ row }">{{ row._count?.models ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip />
        <el-table-column label="操作" width="300" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="warning" @click="openKeys(row)">Key 池</el-button>
            <el-button link type="success" :loading="testingId === row.id" @click="test(row.id)">
              测试
            </el-button>
            <el-button link type="danger" @click="remove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="visible" :title="form.id ? '编辑渠道' : '添加渠道'" width="560px">
      <el-form label-width="100px">
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="DeepSeek" />
        </el-form-item>
        <el-form-item label="Base URL">
          <el-input v-model="form.baseUrl" placeholder="https://api.deepseek.com/v1" />
        </el-form-item>
        <el-form-item label="主 API Key">
          <el-input v-model="form.apiKey" type="password" show-password />
        </el-form-item>
        <el-form-item label="品牌 Logo">
          <el-select v-model="form.brand" class="w-full" filterable clearable placeholder="自动识别">
            <el-option v-for="b in BRAND_OPTIONS" :key="b.value" :label="b.label" :value="b.value">
              <div class="flex items-center gap-2">
                <BrandLogo size="sm" :brand="b.value" />
                <span>{{ b.label }}</span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="优先级">
          <el-input-number v-model="form.priority" :min="1" :max="9999" />
          <span class="ml-2 text-xs text-slate-400">数字越小越优先</span>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" class="w-full">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="DISABLED" />
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <!-- 多 Key 健康池 -->
    <el-dialog v-model="keysVisible" :title="`Key 池 · ${keysProvider?.name || ''}`" width="720px">
      <div class="mb-3 flex gap-2">
        <el-input v-model="newKeyName" placeholder="Key 名称" class="!w-40" />
        <el-input v-model="newKeyValue" placeholder="API Key" type="password" show-password class="flex-1" />
        <el-button type="primary" :loading="addingKey" @click="addKey">添加</el-button>
      </div>
      <el-table :data="keysProvider?.keys || []" empty-text="暂无 Key">
        <el-table-column prop="name" label="名称" width="120" />
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="隔离" width="90">
          <template #default="{ row }">
            <el-tag :type="row.isolated ? 'danger' : 'success'" size="small">
              {{ row.isolated ? '已隔离' : '正常' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="consecutiveFailures" label="连续失败" width="90" />
        <el-table-column label="成功/失败" width="100">
          <template #default="{ row }">{{ row.successCount }}/{{ row.failCount }}</template>
        </el-table-column>
        <el-table-column label="延迟" width="90">
          <template #default="{ row }">{{ row.lastLatency ? `${row.lastLatency}ms` : '-' }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.isolated"
              link
              type="primary"
              @click="restoreKey(row.id)"
            >
              解除隔离
            </el-button>
            <el-button link type="warning" @click="toggleKeyStatus(row)">
              {{ row.status === 'ACTIVE' ? '禁用' : '启用' }}
            </el-button>
            <el-button link type="danger" @click="removeKey(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { providersApi } from '@/api'
import type { ProviderItem, ProviderKeyItem } from '@/types'
import { toastError, toastSuccess, toastWarning } from '@/utils/toast'
import BrandLogo from '@/components/BrandLogo.vue'
import { BRAND_OPTIONS } from '@/utils/brand'

const list = ref<ProviderItem[]>([])
const loading = ref(false)
const visible = ref(false)
const saving = ref(false)
const testingId = ref('')
const form = reactive({
  id: '',
  name: '',
  baseUrl: '',
  apiKey: '',
  brand: '',
  priority: 100,
  status: 'ACTIVE' as 'ACTIVE' | 'DISABLED',
  remark: '',
})

const keysVisible = ref(false)
const keysProvider = ref<ProviderItem | null>(null)
const newKeyName = ref('backup')
const newKeyValue = ref('')
const addingKey = ref(false)

function mask(key: string) {
  if (!key) return '-'
  return key.length > 10 ? `${key.slice(0, 6)}...${key.slice(-4)}` : '******'
}

async function load() {
  loading.value = true
  try {
    const { data } = await providersApi.list()
    list.value = data
    // 同步当前 Key 池对话框数据
    if (keysProvider.value) {
      keysProvider.value = data.find((p) => p.id === keysProvider.value!.id) || null
    }
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.id = ''
  form.name = ''
  form.baseUrl = ''
  form.apiKey = ''
  form.brand = ''
  form.priority = 100
  form.status = 'ACTIVE'
  form.remark = ''
}

function openCreate() {
  resetForm()
  visible.value = true
}

function openEdit(row: ProviderItem) {
  form.id = row.id
  form.name = row.name
  form.baseUrl = row.baseUrl
  form.apiKey = row.apiKey
  form.brand = row.brand || ''
  form.priority = row.priority
  form.status = row.status
  form.remark = row.remark || ''
  visible.value = true
}

function openKeys(row: ProviderItem) {
  keysProvider.value = row
  newKeyName.value = 'backup'
  newKeyValue.value = ''
  keysVisible.value = true
}

async function save() {
  if (!form.name || !form.baseUrl || !form.apiKey) {
    toastWarning('请填写名称、Base URL 与 API Key')
    return
  }
  saving.value = true
  try {
    const payload = {
      name: form.name,
      baseUrl: form.baseUrl,
      apiKey: form.apiKey,
      brand: form.brand || undefined,
      priority: form.priority,
      status: form.status,
      remark: form.remark,
    }
    if (form.id) {
      await providersApi.update(form.id, payload)
    } else {
      await providersApi.create(payload)
    }
    toastSuccess('已保存')
    visible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function test(id: string) {
  testingId.value = id
  try {
    const { data } = await providersApi.test(id)
    if (data.success) {
      toastSuccess(`连接成功 · ${data.latencyMs}ms · HTTP ${data.statusCode}`)
    } else {
      toastError(`失败：${data.message} (${data.latencyMs}ms)`)
    }
  } finally {
    testingId.value = ''
  }
}

async function remove(id: string) {
  await ElMessageBox.confirm('删除渠道会同时删除其下模型，确认？', '危险操作', { type: 'warning' })
  await providersApi.remove(id)
  toastSuccess('已删除')
  await load()
}

async function addKey() {
  if (!keysProvider.value || !newKeyValue.value.trim()) {
    toastWarning('请填写 API Key')
    return
  }
  addingKey.value = true
  try {
    await providersApi.addKey(keysProvider.value.id, {
      name: newKeyName.value || 'backup',
      apiKey: newKeyValue.value.trim(),
    })
    toastSuccess('Key 已添加')
    newKeyValue.value = ''
    await load()
  } finally {
    addingKey.value = false
  }
}

async function restoreKey(keyId: string) {
  if (!keysProvider.value) return
  await providersApi.updateKey(keysProvider.value.id, keyId, {
    isolated: false,
    status: 'ACTIVE',
  })
  toastSuccess('已解除隔离')
  await load()
}

async function toggleKeyStatus(row: ProviderKeyItem) {
  if (!keysProvider.value) return
  const next = row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  await providersApi.updateKey(keysProvider.value.id, row.id, { status: next })
  toastSuccess('Key 状态已更新')
  await load()
}

async function removeKey(keyId: string) {
  if (!keysProvider.value) return
  await ElMessageBox.confirm('确定删除该 Key？', '确认')
  await providersApi.removeKey(keysProvider.value.id, keyId)
  toastSuccess('Key 已删除')
  await load()
}

onMounted(load)
</script>