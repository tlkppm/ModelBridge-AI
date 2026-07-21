<template>
  <div class="space-y-6">
    <section class="rounded-2xl border border-slate-200 bg-white px-5 py-5">
      <p class="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
        Control Center
      </p>
      <h1 class="mt-1 text-xl font-semibold tracking-tight text-slate-900">
        欢迎回来，指挥官。
      </h1>
      <p class="mt-2 text-sm leading-6 text-slate-500">
        今天，继续创造属于你的智能未来。
      </p>
    </section>

    <div
      v-if="alerts.hasAlert"
      class="rounded-2xl border px-4 py-3"
      :class="alertBannerClass"
    >
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div class="text-sm font-medium">
            服务状态提示 · {{ alerts.count }} 条进行中事件
          </div>
          <ul class="mt-1 space-y-1 text-sm leading-6 opacity-90">
            <li v-for="a in alerts.items.slice(0, 3)" :key="a.id">
              · {{ a.message || a.title }}
            </li>
          </ul>
        </div>
        <router-link
          to="/status"
          class="shrink-0 rounded-lg bg-white/80 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-white"
        >
          查看状态页
        </router-link>
      </div>
    </div>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
      <StatCard title="账户余额" :value="`$${(auth.user?.balance ?? 0).toFixed(4)}`" color="indigo" />
      <StatCard
        title="AI Credit 剩余"
        :value="creditPair"
        color="emerald"
      />
      <StatCard title="本月消费" :value="monthSpendLabel" color="amber" />
      <StatCard title="请求次数" :value="String(stats.requests)" color="sky" />
    </div>

    <CreditBalance
      v-if="credit"
      title="本月 AI 余额"
      :subtitle="planName ? `${planName} 套餐` : '套餐额度'"
      :remaining-label="credit.labels.remaining"
      :total-label="credit.labels.total"
      :used-label="credit.labels.used"
      :remaining-percent="credit.remainingPercent"
      :used-percent="credit.usedPercent"
      :status="credit.status"
      :status-label="credit.statusLabel"
      :reset-text="creditResetText"
      :estimate-text="creditEstimateText"
      :note="credit.note"
    />

    <!-- 首次登录引导 -->
    <el-dialog
      v-model="onboardingVisible"
      title="欢迎回来，指挥官"
      width="520px"
      :close-on-click-modal="false"
    >
      <p class="mb-3 text-sm text-slate-500">今天，继续创造属于你的智能未来。</p>
      <ol class="space-y-3 text-sm leading-6 text-slate-600">
        <li>1. 创建连接权限（API Key），接入统一模型网关</li>
        <li>2. 在模型目录查看可用模型与状态</li>
        <li>3. 按需选择智能算力等级</li>
        <li>4. 阅读 API 文档或打开 Playground 试用</li>
      </ol>
      <template #footer>
        <el-button @click="skipOnboarding">稍后再说</el-button>
        <el-button type="primary" @click="goOnboarding('/api-keys')">创建 API Key</el-button>
        <el-button @click="goOnboarding('/market')">查看模型</el-button>
      </template>
    </el-dialog>

    <div class="grid gap-4 lg:grid-cols-2">
      <el-card shadow="never" class="rounded-2xl border-slate-200">
        <template #header>
          <div class="font-medium">快速开始</div>
        </template>
        <ol class="space-y-3 text-sm leading-6 text-slate-600">
          <li>1. 在「API Key」页面创建密钥（格式 <code>mb-ai-sk-...</code>）</li>
          <li>2. 管理员在「渠道管理」配置上游 Base URL 与 API Key</li>
          <li>3. 在「模型管理」绑定模型并启用</li>
          <li>4. 调用 <code>POST /v1/chat/completions</code> 或使用「在线测试」</li>
        </ol>
        <div class="mt-4 flex flex-wrap gap-2">
          <el-button type="primary" @click="$router.push('/api-keys')">创建 API Key</el-button>
          <el-button @click="$router.push('/playground')">打开 Playground</el-button>
          <el-button tag="a" href="/docs" target="_blank">Swagger 文档</el-button>
          <el-button @click="$router.push('/status')">服务状态</el-button>
        </div>
      </el-card>

      <el-card shadow="never" class="rounded-2xl border-slate-200">
        <template #header>
          <div class="font-medium">调用示例（Windows PowerShell）</div>
        </template>
        <pre class="overflow-x-auto rounded-xl bg-slate-900 p-4 text-xs leading-6 text-slate-100">$headers = @{
  Authorization = "Bearer mb-ai-sk-你的密钥"
  "Content-Type" = "application/json"
}
$body = @{
  model = "deepseek-chat"
  messages = @(@{ role = "user"; content = "你好" })
} | ConvertTo-Json -Depth 5
Invoke-RestMethod -Uri "http://127.0.0.1:3000/v1/chat/completions" `
  -Method POST -Headers $headers -Body $body</pre>
      </el-card>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { authApi, healthApi, plansApi, usageApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import StatCard from '@/components/StatCard.vue'
import CreditBalance from '@/components/CreditBalance.vue'
import type { CreditBalanceView } from '@/types'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()
const stats = reactive({
  requests: 0,
  totalTokens: 0,
  totalCost: 0,
})
const credit = ref<CreditBalanceView | null>(null)
const planName = ref('')
const onboardingVisible = ref(false)

const creditPair = computed(() => {
  if (!credit.value) return '—'
  if (credit.value.unlimited) return '不限'
  return credit.value.labels.pair
})

const monthSpendLabel = computed(() => {
  if (credit.value) return credit.value.labels.used
  return `$${stats.totalCost.toFixed(4)}`
})

const creditResetText = computed(() => {
  const iso = credit.value?.resetAt
  if (!iso) return ''
  return new Date(iso).toLocaleString('zh-CN')
})

const creditEstimateText = computed(() => {
  const n = credit.value?.estimatedRequestsLeft
  if (n == null) return ''
  return `预计还能使用：约 ${n} 次请求`
})

const alerts = ref<{
  hasAlert: boolean
  count: number
  items: Array<{ id: string; title: string; message?: string; severity?: string }>
}>({
  hasAlert: false,
  count: 0,
  items: [],
})

const alertBannerClass = computed(() => {
  const sev = alerts.value.items[0]?.severity
  if (sev === 'CRITICAL' || sev === 'HIGH') {
    return 'border-rose-200 bg-rose-50 text-rose-900'
  }
  if (sev === 'MEDIUM') {
    return 'border-amber-200 bg-amber-50 text-amber-900'
  }
  return 'border-slate-200 bg-slate-50 text-slate-800'
})

async function finishOnboarding() {
  try {
    await authApi.completeOnboarding()
  } catch {
    // ignore
  }
  onboardingVisible.value = false
  await auth.fetchProfile().catch(() => undefined)
}

async function skipOnboarding() {
  await finishOnboarding()
}

async function goOnboarding(path: string) {
  await finishOnboarding()
  await router.push(path)
}

onMounted(async () => {
  const [{ data }, alertRes, planRes] = await Promise.all([
    usageApi.stats(),
    healthApi.alerts().catch(() => null),
    plansApi.myCurrent().catch(() => null),
  ])
  stats.requests = data.requests
  stats.totalTokens = data.totalTokens
  stats.totalCost = data.totalCost
  if (alertRes?.data) {
    alerts.value = {
      hasAlert: Boolean(alertRes.data.hasAlert),
      count: alertRes.data.count || 0,
      items: alertRes.data.items || [],
    }
  }
  if (planRes?.data?.hasPlan && planRes.data.credit) {
    credit.value = planRes.data.credit
    planName.value = planRes.data.plan?.name || ''
  }
  await auth.fetchProfile()
  if (route.query.onboarding === '1' || auth.user?.onboardingDone === false) {
    onboardingVisible.value = true
  }
})
</script>