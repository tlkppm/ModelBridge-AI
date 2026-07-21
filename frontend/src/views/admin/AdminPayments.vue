<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">支付管理</h2>
        <p class="text-sm text-slate-500">商户配置 · Stripe OAuth · 订单 · 退款 · 支付日志</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <el-button type="success" plain :loading="oauthLoading" @click="openOAuthDlg">
          连接 Stripe 账户
        </el-button>
        <el-button type="primary" @click="openCreate">手动添加商户</el-button>
      </div>
    </div>

    <!-- Stripe OAuth 状态条 -->
    <div
      class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3"
      :class="
        oauthConnectedCount
          ? 'border-emerald-200 bg-emerald-50/80'
          : 'border-slate-200 bg-slate-50'
      "
    >
      <div class="min-w-0">
        <div class="text-sm font-medium text-slate-800">
          Stripe Connect
          <el-tag
            size="small"
            class="ml-2"
            :type="oauthConnectedCount ? 'success' : 'info'"
          >
            {{ oauthConnectedCount ? `已连接 ${oauthConnectedCount} 个账户` : '未通过 OAuth 连接' }}
          </el-tag>
        </div>
        <p class="mt-1 text-xs text-slate-500">
          授权后自动写入 PaymentAccount（access_token 加密存储）。需先在
          <router-link class="text-indigo-600 hover:underline" to="/admin/settings">
            系统设置 · 计费
          </router-link>
          配置
          <code class="rounded bg-white px-1">stripe_connect_client_id</code>
          与
          <code class="rounded bg-white px-1">stripe_connect_secret</code>。
        </p>
      </div>
      <el-button size="small" :loading="oauthLoading" @click="openOAuthDlg">
        {{ oauthConnectedCount ? '再连接一个' : '开始授权' }}
      </el-button>
    </div>

    <div class="grid gap-3 sm:grid-cols-4">
      <div class="rounded-2xl border border-slate-200 bg-white p-4">
        <div class="text-xs text-slate-400">商户数</div>
        <div class="mt-1 text-2xl font-semibold">{{ accounts.length }}</div>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4">
        <div class="text-xs text-slate-400">订单总数</div>
        <div class="mt-1 text-2xl font-semibold">{{ orderTotal }}</div>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4">
        <div class="text-xs text-slate-400">默认商户</div>
        <div class="mt-1 truncate text-sm font-semibold">
          {{ accounts.find((a) => a.isDefault)?.name || '未设置' }}
        </div>
      </div>
      <div class="rounded-2xl border border-slate-200 bg-white p-4">
        <div class="text-xs text-slate-400">充值档位</div>
        <div class="mt-1 text-xs text-slate-600">系统设置 · billing · recharge_packages</div>
      </div>
    </div>

    <el-tabs v-model="tab">
      <el-tab-pane label="支付商户" name="accounts">
        <el-card shadow="never" class="rounded-2xl">
          <el-table
            :data="accounts"
            v-loading="accLoading"
            empty-text="暂无商户，请添加"
            row-key="id"
            :row-class-name="accountRowClass"
          >
            <el-table-column prop="name" label="名称" min-width="140" />
            <el-table-column prop="provider" label="提供商" width="100" />
            <el-table-column prop="accountId" label="账户 ID" min-width="140" show-overflow-tooltip />
            <el-table-column prop="mode" label="模式" width="80" />
            <el-table-column label="默认" width="80">
              <template #default="{ row }">
                <el-tag v-if="row.isDefault" size="small" type="success">是</el-tag>
                <span v-else class="text-slate-400">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="status" label="状态" width="90" />
            <el-table-column label="密钥" width="120">
              <template #default="{ row }">{{ row.secretKeyMasked || '未配置' }}</template>
            </el-table-column>
            <el-table-column label="OAuth" width="90">
              <template #default="{ row }">
                <el-tag v-if="row.hasOAuthToken" size="small" type="success">已授权</el-tag>
                <span v-else class="text-slate-400">-</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="280" fixed="right">
              <template #default="{ row }">
                <el-button link type="primary" @click="testAcc(row)">测试</el-button>
                <el-button link type="primary" @click="editAcc(row)">编辑</el-button>
                <el-button
                  v-if="row.hasOAuthToken"
                  link
                  type="warning"
                  @click="disconnectOAuth(row)"
                >
                  解除 OAuth
                </el-button>
                <el-button link type="danger" @click="delAcc(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="订单管理" name="orders">
        <el-card shadow="never" class="rounded-2xl">
          <div class="mb-3 flex gap-2">
            <el-select v-model="orderStatus" clearable placeholder="状态" class="w-36" @change="loadOrders">
              <el-option label="pending" value="pending" />
              <el-option label="paid" value="paid" />
              <el-option label="failed" value="failed" />
              <el-option label="refunded" value="refunded" />
              <el-option label="cancelled" value="cancelled" />
            </el-select>
            <el-button @click="loadOrders">刷新</el-button>
          </div>
          <el-table :data="orders" v-loading="orderLoading" empty-text="暂无订单">
            <el-table-column prop="id" label="订单" min-width="150" show-overflow-tooltip />
            <el-table-column label="用户" min-width="140">
              <template #default="{ row }">
                <div class="text-sm">{{ row.user?.username || row.userId?.slice(0, 8) }}</div>
                <div class="text-xs text-slate-400">{{ row.user?.email || '' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="金额" width="110">
              <template #default="{ row }">
                {{ row.currency }} {{ Number(row.amount).toFixed(2) }}
              </template>
            </el-table-column>
            <el-table-column prop="orderStatus" label="状态" width="100" />
            <el-table-column prop="paymentProvider" label="渠道" width="90" />
            <el-table-column label="时间" width="160">
              <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="100">
              <template #default="{ row }">
                <el-button
                  v-if="row.orderStatus === 'paid'"
                  link
                  type="danger"
                  @click="refund(row)"
                >
                  退款
                </el-button>
              </template>
            </el-table-column>
          </el-table>
          <div class="mt-3 flex justify-end">
            <el-pagination
              v-model:current-page="orderPage"
              :page-size="20"
              :total="orderTotal"
              layout="total, prev, pager, next"
              @current-change="loadOrders"
            />
          </div>
        </el-card>
      </el-tab-pane>

      <el-tab-pane label="支付日志" name="logs">
        <el-card shadow="never" class="rounded-2xl">
          <el-table :data="logs" v-loading="logLoading" empty-text="暂无日志" max-height="520">
            <el-table-column prop="event" label="事件" width="160" />
            <el-table-column prop="status" label="状态" width="90" />
            <el-table-column prop="orderId" label="订单" min-width="120" show-overflow-tooltip />
            <el-table-column prop="error" label="错误" min-width="140" show-overflow-tooltip />
            <el-table-column label="时间" width="160">
              <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
            </el-table-column>
          </el-table>
        </el-card>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="dlg" :title="editingId ? '编辑商户' : '添加 Stripe 商户'" width="520px">
      <el-form label-position="top">
        <el-form-item label="名称" required>
          <el-input v-model="form.name" placeholder="如 Stripe 美国账户" />
        </el-form-item>
        <el-form-item label="Account ID">
          <el-input v-model="form.accountId" placeholder="acct_xxx" />
        </el-form-item>
        <el-form-item label="Secret Key">
          <el-input v-model="form.secretKey" type="password" show-password placeholder="sk_live_... 或 sk_test_..." />
        </el-form-item>
        <el-form-item label="Publishable Key">
          <el-input v-model="form.publishableKey" placeholder="pk_..." />
        </el-form-item>
        <el-form-item label="Webhook Secret">
          <el-input v-model="form.webhookSecret" type="password" show-password placeholder="whsec_..." />
        </el-form-item>
        <div class="grid grid-cols-2 gap-3">
          <el-form-item label="模式">
            <el-select v-model="form.mode" class="w-full">
              <el-option label="test" value="test" />
              <el-option label="live" value="live" />
            </el-select>
          </el-form-item>
          <el-form-item label="地区">
            <el-input v-model="form.region" placeholder="US / EU" />
          </el-form-item>
        </div>
        <el-form-item>
          <el-checkbox v-model="form.isDefault">设为默认商户</el-checkbox>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveAcc">保存</el-button>
      </template>
    </el-dialog>

    <!-- Stripe OAuth 连接对话框 -->
    <el-dialog v-model="oauthDlg" title="连接 Stripe 账户" width="480px">
      <el-alert
        type="info"
        :closable="false"
        show-icon
        class="mb-4 rounded-xl"
        title="将跳转到 Stripe 授权页，完成后回到本系统并自动创建商户记录。"
      />
      <el-form label-position="top">
        <el-form-item label="商户显示名称" required>
          <el-input v-model="oauthForm.name" placeholder="如 Stripe Connect 主账户" />
        </el-form-item>
        <el-form-item label="模式">
          <el-radio-group v-model="oauthForm.mode">
            <el-radio-button value="test">Test</el-radio-button>
            <el-radio-button value="live">Live</el-radio-button>
          </el-radio-group>
          <p class="mt-1 text-xs text-slate-400">
            最终以 Stripe 返回的 livemode 为准；此处写入商户默认偏好。
          </p>
        </el-form-item>
        <el-form-item>
          <el-checkbox v-model="oauthForm.isDefault">设为默认支付商户</el-checkbox>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="oauthDlg = false">取消</el-button>
        <el-button type="primary" :loading="oauthLoading" @click="connectStripeOAuth">
          前往 Stripe 授权
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { paymentApi } from '@/api'
import { toastSuccess, toastWarning } from '@/utils/toast'

const route = useRoute()
const router = useRouter()
const tab = ref('accounts')
const oauthLoading = ref(false)
const oauthDlg = ref(false)
const oauthForm = reactive({
  name: 'Stripe Connect',
  mode: 'test' as 'test' | 'live',
  isDefault: true,
})

const accounts = ref<any[]>([])
const accLoading = ref(false)
/** OAuth 回调后高亮的商户 id */
const highlightAccountId = ref('')

/** 已通过 OAuth 授权的商户数 */
const oauthConnectedCount = computed(
  () => accounts.value.filter((a) => a.hasOAuthToken).length,
)

const orders = ref<any[]>([])
const orderLoading = ref(false)
const orderPage = ref(1)
const orderTotal = ref(0)
const orderStatus = ref('')

const logs = ref<any[]>([])
const logLoading = ref(false)

const dlg = ref(false)
const saving = ref(false)
const editingId = ref('')
const form = reactive({
  name: '',
  accountId: '',
  secretKey: '',
  publishableKey: '',
  webhookSecret: '',
  mode: 'test',
  region: '',
  isDefault: false,
})

function fmtTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function accountRowClass({ row }: { row: any }) {
  return row.id === highlightAccountId.value ? 'oauth-highlight-row' : ''
}

function openOAuthDlg() {
  oauthForm.name = oauthConnectedCount.value
    ? `Stripe Connect ${oauthConnectedCount.value + 1}`
    : 'Stripe Connect'
  oauthForm.mode = 'test'
  oauthForm.isDefault = accounts.value.length === 0
  oauthDlg.value = true
}

async function connectStripeOAuth() {
  if (!oauthForm.name.trim()) {
    toastWarning('请填写商户名称')
    return
  }

  oauthLoading.value = true
  try {
    const { data } = await paymentApi.adminStripeOAuthUrl({
      name: oauthForm.name.trim(),
      mode: oauthForm.mode,
      isDefault: oauthForm.isDefault,
    })
    if (!data?.url) {
      toastWarning('未返回授权地址')
      return
    }
    window.location.href = data.url
  } catch {
    // http 拦截器会 toast
  } finally {
    oauthLoading.value = false
  }
}

async function loadAccounts() {
  accLoading.value = true
  try {
    const { data } = await paymentApi.adminAccounts()
    accounts.value = Array.isArray(data) ? data : (data as any).items || []
  } finally {
    accLoading.value = false
  }
}

async function loadOrders() {
  orderLoading.value = true
  try {
    const { data } = await paymentApi.adminOrders(
      orderPage.value,
      20,
      orderStatus.value || undefined,
    )
    orders.value = (data as any).items || []
    orderTotal.value = (data as any).total || 0
  } finally {
    orderLoading.value = false
  }
}

async function loadLogs() {
  logLoading.value = true
  try {
    const { data } = await paymentApi.adminLogs(1, 50)
    logs.value = (data as any).items || data || []
  } finally {
    logLoading.value = false
  }
}

function openCreate() {
  editingId.value = ''
  form.name = ''
  form.accountId = ''
  form.secretKey = ''
  form.publishableKey = ''
  form.webhookSecret = ''
  form.mode = 'test'
  form.region = ''
  form.isDefault = accounts.value.length === 0
  dlg.value = true
}

function editAcc(row: any) {
  editingId.value = row.id
  form.name = row.name || ''
  form.accountId = row.accountId || ''
  form.secretKey = ''
  form.publishableKey = row.publishableKey || ''
  form.webhookSecret = ''
  form.mode = row.mode || 'test'
  form.region = row.region || ''
  form.isDefault = Boolean(row.isDefault)
  dlg.value = true
}

async function saveAcc() {
  if (!form.name.trim()) {
    toastWarning('请填写名称')
    return
  }
  saving.value = true
  try {
    const payload: Record<string, unknown> = {
      name: form.name.trim(),
      accountId: form.accountId,
      publishableKey: form.publishableKey,
      mode: form.mode,
      region: form.region,
      isDefault: form.isDefault,
      provider: 'stripe',
    }
    if (form.secretKey) payload.secretKey = form.secretKey
    if (form.webhookSecret) payload.webhookSecret = form.webhookSecret

    if (editingId.value) {
      await paymentApi.adminUpdateAccount(editingId.value, payload)
    } else {
      await paymentApi.adminCreateAccount(payload)
    }
    toastSuccess('商户已保存')
    dlg.value = false
    await loadAccounts()
  } finally {
    saving.value = false
  }
}

async function testAcc(row: any) {
  const { data } = await paymentApi.adminTestAccount(row.id)
  if ((data as any).success) {
    toastSuccess((data as any).message || '连接正常')
  } else {
    toastWarning((data as any).message || '测试失败')
  }
}

async function disconnectOAuth(row: any) {
  await ElMessageBox.confirm(
    `解除「${row.name}」的 Stripe OAuth 授权？将清除 access_token，需重新连接才能用 OAuth 凭证收款。`,
    '解除 OAuth',
    { type: 'warning' },
  )
  await paymentApi.adminDisconnectOAuth(row.id)
  toastSuccess('已解除 OAuth')
  if (highlightAccountId.value === row.id) highlightAccountId.value = ''
  await loadAccounts()
}

async function delAcc(row: any) {
  await ElMessageBox.confirm(`删除商户「${row.name}」？`, '确认', { type: 'warning' })
  await paymentApi.adminDeleteAccount(row.id)
  toastSuccess('已删除')
  await loadAccounts()
}

async function refund(row: any) {
  const { value: amountRaw } = await ElMessageBox.prompt(
    `退款金额（最多 ${row.amount}，留空=全额）`,
    '退款确认',
    {
      inputValue: String(row.amount),
      inputPattern: /^\d+(\.\d+)?$/,
      inputErrorMessage: '请输入有效金额',
      type: 'warning',
    },
  )
  const amount = Number(amountRaw)
  if (!Number.isFinite(amount) || amount <= 0) {
    toastWarning('金额无效')
    return
  }
  await ElMessageBox.confirm(
    `确认退款 ${row.currency} ${amount}？将扣减用户余额。`,
    '二次确认',
    { type: 'warning' },
  )
  await paymentApi.adminRefund(row.id, { amount, reason: '管理员退款' })
  toastSuccess('已退款')
  await loadOrders()
}

watch(tab, (t) => {
  if (t === 'accounts') loadAccounts()
  if (t === 'orders') loadOrders()
  if (t === 'logs') loadLogs()
})

onMounted(async () => {
  const oauth = String(route.query.oauth || '')
  const accountId = String(route.query.accountId || '')
  if (oauth === 'success') {
    toastSuccess('Stripe 账户已连接')
    if (accountId) highlightAccountId.value = accountId
    await router.replace({ path: '/admin/payments', query: {} })
  } else if (oauth === 'error') {
    toastWarning(String(route.query.message || 'Stripe 授权失败'))
    await router.replace({ path: '/admin/payments', query: {} })
  }
  await loadAccounts()
  loadOrders()
})
</script>

<style scoped>
:deep(.oauth-highlight-row) {
  --el-table-tr-bg-color: rgb(236 253 245);
}
</style>