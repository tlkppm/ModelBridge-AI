<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-lg font-semibold">充值与账单</h2>
      <p class="text-sm text-slate-500">订阅 · 账单 · 余额 · 订单 · 流水</p>
    </div>

    <!-- 订阅与账单（Stripe Portal） -->
    <el-card shadow="never" class="rounded-2xl" v-loading="summaryLoading">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-medium">订阅与账单</div>
          <div class="flex flex-wrap gap-2">
            <el-button
              type="primary"
              plain
              :loading="portalLoading"
              :disabled="summaryLoaded && !portalAvailable"
              @click="openPortal"
            >
              管理支付方式
            </el-button>
            <el-button
              :loading="portalLoading"
              :disabled="summaryLoaded && !portalAvailable && !latestInvoiceUrl"
              @click="viewInvoices"
            >
              查看账单
            </el-button>
            <el-button size="small" @click="loadSummary">刷新</el-button>
          </div>
        </div>
      </template>

      <div class="grid gap-3 md:grid-cols-3">
        <div class="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
          <div class="text-xs text-slate-500">当前套餐</div>
          <div class="mt-1 text-lg font-semibold text-slate-900">
            {{ planName }}
          </div>
          <div v-if="planCycle" class="mt-1 text-xs text-slate-400">
            计费周期：{{ planCycle }}
          </div>
        </div>
        <div class="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
          <div class="text-xs text-slate-500">订阅状态</div>
          <div class="mt-1 text-lg font-semibold text-slate-900">
            {{ subscriptionStatusLabel }}
          </div>
        </div>
        <div class="rounded-xl border border-slate-100 bg-slate-50/80 p-4">
          <div class="text-xs text-slate-500">支付状态</div>
          <div class="mt-1 text-lg font-semibold text-slate-900">
            {{ paymentStatusLabel }}
          </div>
          <div class="mt-1 text-xs text-slate-400">
            {{ portalAvailable ? '可打开 Stripe 客户门户' : '未关联 Stripe 客户或未配置密钥' }}
          </div>
        </div>
      </div>

      <div class="mt-4">
        <div class="mb-2 text-sm font-medium text-slate-700">最近账单</div>
        <el-table :data="invoices" empty-text="暂无账单" size="small">
          <el-table-column label="金额" width="120">
            <template #default="{ row }">
              {{ formatInvoiceAmount(row) }}
            </template>
          </el-table-column>
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              {{ invoiceStatusLabel(row.status) }}
            </template>
          </el-table-column>
          <el-table-column label="时间" min-width="160">
            <template #default="{ row }">
              {{ formatInvoiceTime(row.created) }}
            </template>
          </el-table-column>
          <el-table-column label="操作" width="90" fixed="right">
            <template #default="{ row }">
              <el-button
                v-if="row.hostedInvoiceUrl"
                link
                type="primary"
                @click="openInvoice(row.hostedInvoiceUrl)"
              >
                查看
              </el-button>
              <span v-else class="text-xs text-slate-400">—</span>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-card>

    <div class="grid gap-4 md:grid-cols-3">
      <el-card shadow="never" class="rounded-2xl md:col-span-1">
        <div class="text-sm text-slate-500">当前余额</div>
        <div class="mt-2 text-3xl font-semibold text-slate-900">
          ${{ Number(balance).toFixed(4) }}
        </div>
        <div class="mt-4 text-xs text-slate-400">可用于 API 调用扣费</div>
        <div class="mt-3">
          <router-link to="/check-in" class="text-xs text-indigo-600 hover:underline">
            每日签到补给
          </router-link>
        </div>
      </el-card>

      <el-card shadow="never" class="rounded-2xl md:col-span-2">
        <template #header>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="font-medium">选择充值金额</div>
            <el-tag v-if="!rechargeVisible" size="small" type="info">充值暂未开放</el-tag>
          </div>
        </template>

        <el-alert
          v-if="!rechargeVisible"
          type="info"
          :closable="false"
          show-icon
          class="mb-3"
          title="充值功能未开启"
          description="管理员尚未开启充值，或充值协议未发布。订阅套餐与账单功能不受影响。"
        />

        <template v-else>
          <div class="flex flex-wrap gap-3">
            <button
              v-for="amt in packages"
              :key="amt"
              type="button"
              class="min-w-[88px] rounded-xl border px-4 py-3 text-sm font-semibold transition"
              :class="
                selectedAmount === amt
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300'
              "
              @click="selectedAmount = amt"
            >
              ${{ amt }}
            </button>
          </div>
          <div class="mt-4 flex flex-wrap items-end gap-3">
            <div>
              <div class="mb-1 text-xs text-slate-500">自定义金额 ({{ currency }})</div>
              <el-input-number v-model="customAmount" :min="1" :max="100000" :step="1" />
            </div>
            <el-button type="primary" size="large" :loading="paying" @click="checkout">
              立即充值
            </el-button>
          </div>
          <div class="mt-4 space-y-2">
            <label class="flex items-start gap-2 text-sm text-slate-600">
              <el-checkbox v-model="agreeRecharge" class="mt-0.5" />
              <span>
                我已阅读并同意
                <button
                  type="button"
                  class="text-indigo-600 hover:underline"
                  @click.prevent="openAgreement"
                >
                  《{{ agreementTitle }}》
                </button>
                <span v-if="agreementVersion" class="text-xs text-slate-400">
                  v{{ agreementVersion }}
                </span>
              </span>
            </label>
            <CaptchaVerify
              ref="captchaRef"
              action="payment"
              @token="(t) => (captchaToken = t)"
            />
          </div>
          <p class="mt-3 text-xs text-slate-400">
            未配置 Stripe 时将走本地模拟支付；配置商户密钥后可接真实 Checkout。
          </p>
        </template>
      </el-card>
    </div>

    <el-dialog
      v-model="agreementVisible"
      :title="agreementTitle"
      width="640px"
      destroy-on-close
    >
      <div class="max-h-[50vh] overflow-y-auto whitespace-pre-wrap text-sm leading-6 text-slate-700">
        {{ agreementContent || '暂无协议正文' }}
      </div>
      <template #footer>
        <el-button @click="agreementVisible = false">关闭</el-button>
        <el-button type="primary" @click="confirmAgreement">已阅读并同意</el-button>
      </template>
    </el-dialog>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">选择你的智能算力等级</div>
          <el-button size="small" @click="loadPlans">刷新</el-button>
        </div>
      </template>
      <div v-if="!plans.length" class="text-sm text-slate-400">暂无公开套餐</div>
      <div v-else class="grid gap-3 md:grid-cols-3">
        <div
          v-for="p in plans"
          :key="p.id"
          class="rounded-xl border border-slate-200 p-4"
        >
          <div class="font-semibold text-slate-900">{{ p.name }}</div>
          <div class="mt-1 text-2xl font-semibold text-indigo-600">
            ${{ Number(p.monthlyPrice || 0).toFixed(2) }}
            <span class="text-xs font-normal text-slate-400">/月</span>
          </div>
          <p class="mt-2 line-clamp-2 text-xs text-slate-500">
            {{ p.description || '标准套餐' }}
          </p>
          <el-button
            class="mt-3 w-full"
            type="primary"
            plain
            size="small"
            :loading="planBuying === p.id"
            :disabled="isCurrentPlan(p.id)"
            @click="buyPlan(p)"
          >
            {{ planBuyLabel(p) }}
          </el-button>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">支付订单</div>
          <el-button size="small" @click="loadOrders">刷新</el-button>
        </div>
      </template>
      <el-table :data="orders" v-loading="ordersLoading" empty-text="暂无订单">
        <el-table-column prop="id" label="订单" min-width="160" show-overflow-tooltip />
        <el-table-column prop="orderType" label="类型" width="90" />
        <el-table-column label="金额" width="100">
          <template #default="{ row }">
            {{ row.currency }} {{ Number(row.amount).toFixed(2) }}
          </template>
        </el-table-column>
        <el-table-column prop="orderStatus" label="状态" width="100" />
        <el-table-column prop="paymentProvider" label="渠道" width="100" />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="120">
          <template #default="{ row }">
            <el-button
              v-if="row.orderStatus === 'pending'"
              link
              type="primary"
              @click="mockPay(row.id)"
            >
              模拟支付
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

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">余额流水</div>
      </template>
      <el-table :data="txs" v-loading="txLoading" empty-text="暂无流水">
        <el-table-column label="类型" width="120">
          <template #default="{ row }">{{ txTypeLabel(row.type) }}</template>
        </el-table-column>
        <el-table-column label="金额" width="100">
          <template #default="{ row }">{{ Number(row.amount).toFixed(4) }}</template>
        </el-table-column>
        <el-table-column label="变更前" width="100">
          <template #default="{ row }">{{ Number(row.beforeBalance).toFixed(4) }}</template>
        </el-table-column>
        <el-table-column label="变更后" width="100">
          <template #default="{ row }">{{ Number(row.afterBalance).toFixed(4) }}</template>
        </el-table-column>
        <el-table-column prop="description" label="说明" min-width="160" show-overflow-tooltip />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { agreementApi, paymentApi, plansApi, usersApi } from '@/api'
import CaptchaVerify from '@/components/CaptchaVerify.vue'
import { useAuthStore } from '@/stores/auth'
import { toastError, toastSuccess, toastWarning } from '@/utils/toast'

type BillingInvoice = {
  id: string
  number?: string | null
  status?: string | null
  amountPaid?: number
  currency?: string
  hostedInvoiceUrl?: string | null
  created?: number
}

type BillingSummary = {
  plan?: {
    id?: string
    planId?: string
    status?: string
    billingCycle?: string
    plan?: { id?: string; name?: string } | null
  } | null
  subscription?: { status?: string } | null
  paymentStatus?: string
  invoices?: BillingInvoice[]
  portalAvailable?: boolean
}

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const packages = ref<number[]>([5, 10, 50, 100])
const currency = ref('USD')
const selectedAmount = ref(10)
const customAmount = ref<number | null>(null)
const paying = ref(false)
const planBuying = ref('')
const plans = ref<any[]>([])

const balance = computed(() => auth.user?.balance ?? 0)

function txTypeLabel(type?: string) {
  const map: Record<string, string> = {
    recharge: '充值',
    consume: '消费',
    refund: '退款',
    gift: '赠送',
    adjust: '调整',
    CHECK_IN_REWARD: '签到奖励',
  }
  return map[type || ''] || type || '-'
}

const orders = ref<any[]>([])
const ordersLoading = ref(false)
const orderPage = ref(1)
const orderTotal = ref(0)

const txs = ref<any[]>([])
const txLoading = ref(false)

const summaryLoading = ref(false)
const summaryLoaded = ref(false)
const portalLoading = ref(false)
const summary = ref<BillingSummary | null>(null)

const rechargeVisible = ref(false)
const agreeRecharge = ref(false)
const agreementAccepted = ref(false)
const agreementVisible = ref(false)
const agreementTitle = ref('充值服务协议')
const agreementVersion = ref('')
const agreementContent = ref('')
const captchaRef = ref<InstanceType<typeof CaptchaVerify> | null>(null)
const captchaToken = ref('')

const invoices = computed(() => summary.value?.invoices || [])
const portalAvailable = computed(() => Boolean(summary.value?.portalAvailable))
const planName = computed(
  () => summary.value?.plan?.plan?.name || summary.value?.plan?.status || '未订阅',
)
const currentPlanId = computed(
  () =>
    summary.value?.plan?.planId ||
    summary.value?.plan?.plan?.id ||
    '',
)
const planCycle = computed(() => {
  const c = summary.value?.plan?.billingCycle
  if (!c) return ''
  const map: Record<string, string> = {
    WEEKLY: '按周',
    MONTHLY: '按月',
    YEARLY: '按年',
  }
  return map[c] || c
})
function isCurrentPlan(planId: string) {
  return Boolean(currentPlanId.value && currentPlanId.value === planId)
}
function planBuyLabel(p: { id: string }) {
  return isCurrentPlan(p.id) ? '当前等级' : '选择此等级'
}
const subscriptionStatusLabel = computed(() => {
  const raw =
    summary.value?.subscription?.status ||
    summary.value?.paymentStatus ||
    'none'
  return statusLabel(raw)
})
const paymentStatusLabel = computed(() =>
  statusLabel(summary.value?.paymentStatus || 'none'),
)
const latestInvoiceUrl = computed(() => {
  const list = invoices.value
  for (const inv of list) {
    if (inv.hostedInvoiceUrl) return inv.hostedInvoiceUrl
  }
  return ''
})

function statusLabel(raw?: string | null) {
  if (!raw) return '未知'
  const map: Record<string, string> = {
    active: '生效中',
    ACTIVE: '生效中',
    trialing: '试用中',
    past_due: '逾期',
    canceled: '已取消',
    cancelled: '已取消',
    unpaid: '未支付',
    incomplete: '未完成',
    incomplete_expired: '未完成已过期',
    paused: '已暂停',
    local: '本地套餐',
    none: '无',
    paid: '已支付',
    open: '待支付',
    draft: '草稿',
    void: '作废',
  }
  return map[raw] || raw
}

function invoiceStatusLabel(status?: string | null) {
  return statusLabel(status)
}

function formatInvoiceAmount(row: BillingInvoice) {
  const cents = Number(row.amountPaid || 0)
  const cur = (row.currency || 'usd').toUpperCase()
  return `${cur} ${(cents / 100).toFixed(2)}`
}

function formatInvoiceTime(created?: number) {
  if (!created) return '-'
  // Stripe created 为秒级时间戳
  const ms = created < 1e12 ? created * 1000 : created
  return new Date(ms).toLocaleString()
}

function openInvoice(url: string) {
  window.open(url, '_blank', 'noopener,noreferrer')
}

function fmtTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function loadSummary() {
  summaryLoading.value = true
  try {
    const { data } = await paymentApi.billingSummary()
    summary.value = (data as BillingSummary) || null
    summaryLoaded.value = true
  } catch {
    summary.value = null
    summaryLoaded.value = true
  } finally {
    summaryLoading.value = false
  }
}

async function openPortal() {
  portalLoading.value = true
  try {
    const { data } = await paymentApi.createPortal()
    const url = (data as any)?.url
    if (!url) {
      toastError('未能获取客户门户链接')
      return
    }
    window.location.href = url
  } catch (e: any) {
    const msg =
      e?.response?.data?.message ||
      e?.message ||
      '打开客户门户失败'
    toastError(Array.isArray(msg) ? msg.join(', ') : String(msg))
  } finally {
    portalLoading.value = false
  }
}

async function viewInvoices() {
  if (latestInvoiceUrl.value) {
    openInvoice(latestInvoiceUrl.value)
    return
  }
  await openPortal()
}

async function refreshBalance() {
  try {
    const { data } = await usersApi.balance()
    if (auth.user && data?.balance != null) {
      auth.user.balance = data.balance
    }
  } catch {
    // ignore
  }
}

async function loadRechargeGate() {
  try {
    const { data: pub } = await agreementApi.publicRechargeStatus()
    rechargeVisible.value = Boolean(pub.userVisible)
    if (pub.agreement) {
      agreementTitle.value = pub.agreement.title || '充值服务协议'
      agreementVersion.value = pub.agreement.version || ''
    }
  } catch {
    rechargeVisible.value = false
  }
  if (!rechargeVisible.value) return
  try {
    const { data } = await agreementApi.myRechargeAgreement()
    agreementAccepted.value = Boolean(data.accepted)
    agreeRecharge.value = Boolean(data.accepted)
    if (data.agreement) {
      agreementTitle.value = data.agreement.title || agreementTitle.value
      agreementVersion.value = data.agreement.version || agreementVersion.value
      agreementContent.value = data.agreement.content || ''
    }
  } catch {
    // ignore
  }
}

async function openAgreement() {
  if (!agreementContent.value) {
    try {
      const { data } = await agreementApi.myRechargeAgreement()
      if (data.agreement) {
        agreementTitle.value = data.agreement.title || agreementTitle.value
        agreementVersion.value = data.agreement.version || agreementVersion.value
        agreementContent.value = data.agreement.content || ''
      }
    } catch {
      // ignore
    }
  }
  agreementVisible.value = true
}

function confirmAgreement() {
  agreeRecharge.value = true
  agreementVisible.value = false
}

async function loadPackages() {
  try {
    const { data } = await paymentApi.packages()
    if ((data as any)?.currency) currency.value = (data as any).currency
    if (Array.isArray((data as any)?.amounts) && (data as any).amounts.length) {
      packages.value = (data as any).amounts
      selectedAmount.value = packages.value[0]
    }
  } catch {
    // keep defaults
  }
}

async function loadPlans() {
  try {
    const { data } = await plansApi.listPublic()
    plans.value = Array.isArray(data) ? data : (data as any).items || []
  } catch {
    plans.value = []
  }
}

async function loadOrders() {
  ordersLoading.value = true
  try {
    const { data } = await paymentApi.myOrders(orderPage.value, 20)
    orders.value = (data as any).items || []
    orderTotal.value = (data as any).total || 0
  } finally {
    ordersLoading.value = false
  }
}

async function loadTx() {
  txLoading.value = true
  try {
    const { data } = await paymentApi.myTransactions(1, 30)
    txs.value = (data as any).items || []
  } finally {
    txLoading.value = false
  }
}

async function checkout() {
  if (!rechargeVisible.value) {
    toastWarning('充值功能未开启')
    return
  }
  const amount = customAmount.value && customAmount.value > 0 ? customAmount.value : selectedAmount.value
  if (!amount || amount <= 0) {
    toastWarning('请选择充值金额')
    return
  }
  if (!agreeRecharge.value && !agreementAccepted.value) {
    toastWarning('请先阅读并同意充值服务协议')
    return
  }
  if (captchaRef.value?.required && !captchaToken.value) {
    toastWarning('请完成人机验证')
    return
  }
  paying.value = true
  try {
    const { data } = await paymentApi.createCheckout({
      amount,
      orderType: 'recharge',
      captchaToken: captchaToken.value || undefined,
      agreeRecharge: true,
      agreementVersion: agreementVersion.value || undefined,
    })
    const payload = data as any
    if (payload.mock || payload.checkoutUrl?.startsWith('/billing')) {
      await paymentApi.mockComplete(payload.orderId)
      toastSuccess(`充值成功 +$${amount}`)
      agreementAccepted.value = true
      await Promise.all([refreshBalance(), loadOrders(), loadTx(), loadSummary()])
      return
    }
    if (payload.checkoutUrl) {
      window.location.href = payload.checkoutUrl
      return
    }
    toastSuccess('订单已创建')
    await loadOrders()
  } catch (e: any) {
    captchaRef.value?.reset()
    captchaToken.value = ''
    const body = e?.response?.data
    if (body?.needAgreement || body?.message?.includes?.('协议')) {
      toastWarning(body?.message || '请先同意充值协议')
      await openAgreement()
    }
  } finally {
    paying.value = false
  }
}

async function buyPlan(p: any) {
  if (isCurrentPlan(p.id)) {
    toastWarning('您已订阅该套餐，有效期内无需重复购买')
    return
  }
  const price = Number(p.monthlyPrice || 0)
  if (price <= 0) {
    try {
      planBuying.value = p.id
      await plansApi.subscribe(p.id, 'MONTHLY')
      toastSuccess(`已开通算力等级 ${p.name}`)
      await loadSummary()
    } catch (e: any) {
      const msg = e?.response?.data?.message || e?.message || '开通失败'
      toastError(Array.isArray(msg) ? msg.join(', ') : String(msg))
    } finally {
      planBuying.value = ''
    }
    return
  }
  planBuying.value = p.id
  try {
    const { data } = await paymentApi.createCheckout({
      amount: price,
      orderType: 'plan',
      planId: p.id,
    })
    const payload = data as any
    if (payload.mock || payload.checkoutUrl?.startsWith('/billing')) {
      await paymentApi.mockComplete(payload.orderId)
      toastSuccess(`已选择算力等级 ${p.name}`)
      await Promise.all([loadOrders(), loadTx(), loadSummary()])
      return
    }
    if (payload.checkoutUrl) {
      window.location.href = payload.checkoutUrl
      return
    }
    toastSuccess('套餐订单已创建')
    await loadOrders()
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || '购买失败'
    toastError(Array.isArray(msg) ? msg.join(', ') : String(msg))
  } finally {
    planBuying.value = ''
  }
}

async function mockPay(orderId: string) {
  await paymentApi.mockComplete(orderId)
  toastSuccess('模拟支付成功')
  await Promise.all([refreshBalance(), loadOrders(), loadTx(), loadSummary()])
}

onMounted(async () => {
  await Promise.all([
    loadSummary(),
    loadPackages(),
    loadPlans(),
    loadOrders(),
    loadTx(),
    refreshBalance(),
    loadRechargeGate(),
  ])

  if (route.query.portal === '1') {
    toastSuccess('已从 Stripe 返回')
    router.replace({ path: '/billing', query: {} })
  }

  const mockPayId = route.query.mockPay as string
  if (mockPayId) {
    try {
      await paymentApi.mockComplete(mockPayId)
      toastSuccess('支付完成，余额已到账')
      await Promise.all([refreshBalance(), loadOrders(), loadTx(), loadSummary()])
      router.replace({ path: '/billing', query: {} })
    } catch {
      // ignore
    }
  }
  if (route.query.paid === '1') {
    toastSuccess('Stripe 支付完成，请刷新确认到账')
    await Promise.all([refreshBalance(), loadOrders(), loadTx(), loadSummary()])
    router.replace({ path: '/billing', query: {} })
  }
})
</script>