<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">充值协议</h2>
        <p class="text-sm text-slate-500">协议发布 · 充值开关 · 用户同意记录</p>
      </div>
      <div class="flex gap-2">
        <el-button :loading="loading" @click="reload">刷新</el-button>
        <el-button type="primary" @click="openCreate">新建协议</el-button>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl" v-loading="statusLoading">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div class="text-sm font-medium text-slate-800">充值功能总开关</div>
          <p class="mt-1 text-xs text-slate-500">
            开启前需已发布充值协议。用户端仅在开启且协议就绪时展示充值入口。
          </p>
          <div v-if="status?.blockers?.length" class="mt-2 text-xs text-amber-600">
            提示：{{ status.blockers.join('；') }}
          </div>
        </div>
        <div class="flex items-center gap-3">
          <el-tag size="small" :type="status?.rechargeEnabled ? 'success' : 'info'">
            {{ status?.rechargeEnabled ? '已开启' : '已关闭' }}
          </el-tag>
          <el-switch
            :model-value="Boolean(status?.rechargeEnabled)"
            :loading="toggling"
            :disabled="!status?.canEnable && !status?.rechargeEnabled"
            @change="onToggleRecharge"
          />
        </div>
      </div>
      <div class="mt-3 grid gap-2 text-xs text-slate-500 sm:grid-cols-3">
        <div>
          当前协议：
          {{ status?.agreement ? `${status.agreement.title} v${status.agreement.version}` : '无' }}
        </div>
        <div>Stripe：{{ status?.payment?.stripeConfigured ? '已配置' : '未配置' }}</div>
        <div>Webhook：{{ status?.payment?.webhookConfigured ? '已配置' : '未配置' }}</div>
      </div>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">协议版本</div>
      </template>
      <el-table :data="list" v-loading="loading" empty-text="暂无协议，请先创建">
        <el-table-column prop="title" label="标题" min-width="140" />
        <el-table-column prop="version" label="版本" width="100" />
        <el-table-column prop="type" label="类型" width="100" />
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag
              size="small"
              :type="
                row.status === 'PUBLISHED'
                  ? 'success'
                  : row.status === 'ARCHIVED'
                    ? 'info'
                    : 'warning'
              "
            >
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="更新时间" width="170">
          <template #default="{ row }">{{ formatTime(row.updatedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button
              v-if="row.status !== 'PUBLISHED'"
              link
              type="success"
              @click="onPublish(row.id)"
            >
              发布
            </el-button>
            <el-button link @click="preview(row)">预览</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">用户同意记录</div>
          <el-button size="small" @click="loadAcceptances">刷新</el-button>
        </div>
      </template>
      <el-table :data="acceptances" v-loading="accLoading" empty-text="暂无记录">
        <el-table-column label="用户" min-width="140">
          <template #default="{ row }">
            {{ row.user?.username || row.userId }}
            <div class="text-xs text-slate-400">{{ row.user?.email }}</div>
          </template>
        </el-table-column>
        <el-table-column prop="version" label="版本" width="100" />
        <el-table-column prop="ip" label="IP" width="130" />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
      <div class="mt-3 flex justify-end">
        <el-pagination
          v-model:current-page="accPage"
          :page-size="20"
          :total="accTotal"
          layout="total, prev, pager, next"
          @current-change="loadAcceptances"
        />
      </div>
    </el-card>

    <el-dialog
      v-model="visible"
      :title="form.id ? '编辑协议' : '新建协议'"
      width="720px"
      destroy-on-close
    >
      <el-form label-width="90px">
        <el-form-item label="标题">
          <el-input v-model="form.title" placeholder="充值服务协议" />
        </el-form-item>
        <el-form-item label="版本">
          <el-input v-model="form.version" placeholder="如 1.0.0" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" class="w-full">
            <el-option label="草稿" value="DRAFT" />
            <el-option label="发布" value="PUBLISHED" />
            <el-option label="归档" value="ARCHIVED" />
          </el-select>
        </el-form-item>
        <el-form-item label="正文">
          <el-input
            v-model="form.content"
            type="textarea"
            :rows="12"
            placeholder="协议全文（纯文本）"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="submit">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="previewVisible" :title="previewTitle" width="640px">
      <div class="max-h-[50vh] overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-slate-700">
        {{ previewContent }}
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { agreementApi } from '@/api'
import { toastError, toastSuccess, toastWarning } from '@/utils/toast'

const loading = ref(false)
const statusLoading = ref(false)
const toggling = ref(false)
const saving = ref(false)
const list = ref<any[]>([])
const status = ref<any>(null)
const visible = ref(false)
const previewVisible = ref(false)
const previewTitle = ref('')
const previewContent = ref('')

const accLoading = ref(false)
const acceptances = ref<any[]>([])
const accPage = ref(1)
const accTotal = ref(0)

const form = reactive({
  id: '',
  title: '充值服务协议',
  version: '1.0.0',
  content: '',
  status: 'DRAFT',
})

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function statusLabel(s?: string) {
  if (s === 'PUBLISHED') return '已发布'
  if (s === 'ARCHIVED') return '已归档'
  return '草稿'
}

async function loadStatus() {
  statusLoading.value = true
  try {
    const { data } = await agreementApi.adminStatus()
    status.value = data
  } catch {
    status.value = null
  } finally {
    statusLoading.value = false
  }
}

async function loadList() {
  loading.value = true
  try {
    const { data } = await agreementApi.list('RECHARGE', true)
    list.value = Array.isArray(data) ? data : []
  } finally {
    loading.value = false
  }
}

async function loadAcceptances() {
  accLoading.value = true
  try {
    const { data } = await agreementApi.acceptances('RECHARGE', accPage.value, 20)
    acceptances.value = (data as any).items || []
    accTotal.value = (data as any).total || 0
  } finally {
    accLoading.value = false
  }
}

async function reload() {
  await Promise.all([loadStatus(), loadList(), loadAcceptances()])
}

async function onToggleRecharge(v: boolean | string | number) {
  const enabled = Boolean(v)
  toggling.value = true
  try {
    const { data } = await agreementApi.setEnabled(enabled)
    status.value = data
    toastSuccess(enabled ? '充值已开启' : '充值已关闭')
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || '操作失败'
    toastError(Array.isArray(msg) ? msg.join(', ') : String(msg))
    await loadStatus()
  } finally {
    toggling.value = false
  }
}

function openCreate() {
  form.id = ''
  form.title = '充值服务协议'
  form.version = '1.0.0'
  form.content =
    '一、服务说明\n本协议适用于平台余额充值服务。\n\n二、支付与到账\n充值成功后余额到账，可用于 API 调用扣费。\n\n三、退款\n除法律法规另有规定外，虚拟充值款项一般不予退款。\n\n四、其他\n使用本服务即视为同意本协议。'
  form.status = 'DRAFT'
  visible.value = true
}

function openEdit(row: any) {
  form.id = row.id
  form.title = row.title
  form.version = row.version
  form.content = row.content
  form.status = row.status
  visible.value = true
}

function preview(row: any) {
  previewTitle.value = `${row.title} v${row.version}`
  previewContent.value = row.content || ''
  previewVisible.value = true
}

async function submit() {
  if (!form.title.trim() || !form.version.trim() || !form.content.trim()) {
    toastWarning('请填写标题、版本与正文')
    return
  }
  saving.value = true
  try {
    if (form.id) {
      await agreementApi.update(form.id, {
        title: form.title.trim(),
        version: form.version.trim(),
        content: form.content,
        status: form.status,
      })
      toastSuccess('已更新')
    } else {
      await agreementApi.create({
        type: 'RECHARGE',
        title: form.title.trim(),
        version: form.version.trim(),
        content: form.content,
        status: form.status,
      })
      toastSuccess('已创建')
    }
    visible.value = false
    await reload()
  } finally {
    saving.value = false
  }
}

async function onPublish(id: string) {
  await agreementApi.publish(id)
  toastSuccess('已发布')
  await reload()
}

onMounted(reload)
</script>