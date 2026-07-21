<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">邀请码管理</h2>
        <p class="text-sm text-slate-500">
          可批量创建、停用邀请码。将系统注册模式设为「INVITE_ONLY」或开启「invite_code_required」后生效。
        </p>
      </div>
      <div class="flex gap-2">
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" @click="openCreate">创建邀请码</el-button>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading" empty-text="暂无邀请码，请先创建">
        <el-table-column prop="code" label="邀请码" min-width="140">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <code class="rounded bg-slate-100 px-2 py-0.5 text-sm font-semibold text-indigo-700">
                {{ row.code }}
              </code>
              <el-button link type="primary" @click="copy(row.code)">复制</el-button>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="note" label="备注" min-width="140" show-overflow-tooltip />
        <el-table-column label="使用" width="110">
          <template #default="{ row }">
            {{ row.usedCount }} / {{ row.maxUses === 0 ? '∞' : row.maxUses }}
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ row.status === 'ACTIVE' ? '可用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="过期时间" width="170">
          <template #default="{ row }">
            {{ row.expiresAt ? formatTime(row.expiresAt) : '永不过期' }}
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right">
          <template #default="{ row }">
            <el-button
              link
              type="primary"
              @click="toggleStatus(row)"
            >
              {{ row.status === 'ACTIVE' ? '停用' : '启用' }}
            </el-button>
            <el-button link type="danger" @click="onRemove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="visible" title="创建邀请码" width="480px">
      <el-form label-width="100px">
        <el-form-item label="自定义码">
          <el-input v-model="form.code" placeholder="留空则自动生成" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.note" placeholder="例如：渠道 A / 内部测试" />
        </el-form-item>
        <el-form-item label="可用次数">
          <el-input-number v-model="form.maxUses" :min="0" class="w-full" />
          <div class="mt-1 text-xs text-slate-400">0 = 不限次数</div>
        </el-form-item>
        <el-form-item label="过期时间">
          <el-date-picker
            v-model="form.expiresAt"
            type="datetime"
            class="w-full"
            value-format="YYYY-MM-DDTHH:mm:ss.SSSZ"
            placeholder="可选"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">创建</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { invitesApi } from '@/api'
import { toastSuccess, toastWarning } from '@/utils/toast'

type InviteRow = {
  id: string
  code: string
  note: string
  maxUses: number
  usedCount: number
  status: 'ACTIVE' | 'DISABLED'
  expiresAt?: string | null
  createdAt: string
}

const loading = ref(false)
const saving = ref(false)
const visible = ref(false)
const list = ref<InviteRow[]>([])
const form = reactive({
  code: '',
  note: '',
  maxUses: 1,
  expiresAt: '' as string | null,
})

function formatTime(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function load() {
  loading.value = true
  try {
    const { data } = await invitesApi.list(1, 100)
    list.value = data.items || []
  } finally {
    loading.value = false
  }
}

function openCreate() {
  form.code = ''
  form.note = ''
  form.maxUses = 1
  form.expiresAt = null
  visible.value = true
}

async function save() {
  saving.value = true
  try {
    const row = await invitesApi.create({
      code: form.code.trim() || undefined,
      note: form.note.trim() || undefined,
      maxUses: form.maxUses,
      expiresAt: form.expiresAt || undefined,
    })
    toastSuccess(`已创建：${row.data.code}`)
    visible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function toggleStatus(row: InviteRow) {
  const next = row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE'
  await invitesApi.setStatus(row.id, next)
  toastSuccess(next === 'ACTIVE' ? '已启用' : '已停用')
  await load()
}

async function onRemove(id: string) {
  await ElMessageBox.confirm('删除后不可恢复，确定？', '删除邀请码', { type: 'warning' })
  await invitesApi.remove(id)
  toastSuccess('已删除')
  await load()
}

async function copy(code: string) {
  try {
    await navigator.clipboard.writeText(code)
    toastSuccess('已复制邀请码')
  } catch {
    toastWarning('复制失败，请手动选择')
  }
}

onMounted(load)
</script>