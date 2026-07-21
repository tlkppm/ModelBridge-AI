<template>
  <div class="min-h-screen bg-[#f7f7f8] text-slate-900">
    <!-- 顶栏：产品站风格 -->
    <header class="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <router-link to="/" class="flex items-center gap-2">
          <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
            MB
          </div>
          <span class="text-sm font-semibold tracking-tight">ModelBridge AI</span>
        </router-link>
        <nav class="hidden items-center gap-6 text-sm text-slate-600 md:flex">
          <a href="#models" class="hover:text-slate-900">模型</a>
          <a href="#pricing" class="hover:text-slate-900">套餐</a>
          <router-link to="/analytics" class="hover:text-slate-900">AI Trends</router-link>
          <router-link to="/status" class="hover:text-slate-900">状态</router-link>
          <a
            :href="githubRepoUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="hover:text-slate-900"
          >
            GitHub
          </a>
        </nav>
        <div class="flex items-center gap-2">
          <a
            :href="githubRepoUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 md:hidden"
          >
            GitHub
          </a>
          <router-link
            v-if="!auth.isLoggedIn"
            to="/login"
            class="rounded-lg px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100"
          >
            登录
          </router-link>
          <router-link
            :to="auth.isLoggedIn ? '/dashboard' : '/register'"
            class="rounded-lg bg-slate-900 px-3.5 py-1.5 text-sm font-medium text-white hover:bg-slate-800"
          >
            {{ auth.isLoggedIn ? '控制台' : '开始使用' }}
          </router-link>
        </div>
      </div>
    </header>

    <!-- Hero：左右分栏，偏开发者工具 -->
    <section class="border-b border-slate-200 bg-white">
      <div class="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-2 md:items-center md:py-20">
        <div>
          <p class="text-xs font-medium uppercase tracking-[0.16em] text-slate-400">
            Unified LLM Gateway
          </p>
          <h1 class="mt-3 text-3xl font-semibold tracking-tight text-slate-950 md:text-4xl">
            一个 OpenAI 兼容接口
            <br class="hidden sm:block" />
            接入全部主流模型
          </h1>
          <p class="mt-4 max-w-md text-sm leading-6 text-slate-500 md:text-[15px]">
            密钥管理 · 渠道中转 · 套餐额度 · 缓存命中 · 用量计费 · 在线调试。
            兼容 OpenAI / Claude / Gemini / DeepSeek / 通义 / 智谱 / Ollama。
          </p>
          <div class="mt-7 flex flex-wrap gap-3">
            <router-link
              :to="auth.isLoggedIn ? '/dashboard' : '/register'"
              class="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              {{ auth.isLoggedIn ? '打开控制台' : '免费注册' }}
            </router-link>
            <a
              href="#pricing"
              class="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:border-slate-300"
            >
              查看套餐
            </a>
          </div>
          <div class="mt-8 flex flex-wrap gap-2 text-xs text-slate-500">
            <span class="rounded-md border border-slate-200 bg-slate-50 px-2 py-1">OpenAI Compatible</span>
            <span class="rounded-md border border-slate-200 bg-slate-50 px-2 py-1">Plan Quotas</span>
            <span class="rounded-md border border-slate-200 bg-slate-50 px-2 py-1">Prompt Cache</span>
            <span class="rounded-md border border-slate-200 bg-slate-50 px-2 py-1">Multi-Provider</span>
          </div>
        </div>

        <div class="rounded-2xl border border-slate-200 bg-slate-950 p-5 shadow-sm">
          <div class="mb-3 flex items-center justify-between text-xs text-slate-400">
            <span>POST /v1/chat/completions</span>
            <span class="rounded bg-emerald-500/15 px-2 py-0.5 text-emerald-400">200 OK</span>
          </div>
          <pre class="overflow-x-auto text-[12px] leading-6 text-slate-200"><code>curl https://api.modelbridge.local/v1/chat/completions \
  -H "Authorization: Bearer mb-ai-sk-***" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek-chat",
    "messages": [{"role":"user","content":"你好"}]
  }'</code></pre>
          <div class="mt-4 grid grid-cols-3 gap-2 border-t border-slate-800 pt-4 text-center">
            <div>
              <div class="text-lg font-semibold text-white">{{ models.length || '—' }}</div>
              <div class="text-[11px] text-slate-500">可用模型</div>
            </div>
            <div>
              <div class="text-lg font-semibold text-white">{{ plans.length || '—' }}</div>
              <div class="text-[11px] text-slate-500">订阅套餐</div>
            </div>
            <div>
              <div class="text-lg font-semibold text-white">1</div>
              <div class="text-[11px] text-slate-500">统一 API</div>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 模型列表 -->
    <section id="models" class="mx-auto max-w-6xl px-5 py-14">
      <div class="mb-6 flex items-end justify-between gap-4">
        <div>
          <h2 class="text-xl font-semibold tracking-tight">模型市场</h2>
        </div>
        <router-link to="/status" class="text-sm text-slate-600 underline-offset-2 hover:underline">
          实时状态
        </router-link>
      </div>

      <div v-if="loadingModels" class="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
        加载中...
      </div>
      <div
        v-else-if="models.length === 0"
        class="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400"
      >
        暂无已启用模型
      </div>
      <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="m in models"
          :key="m.id"
          class="rounded-xl border border-slate-200 bg-white p-4 transition hover:border-slate-300"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-3">
              <BrandLogo
                size="lg"
                :brand="m.brand || m.provider?.brand"
                :logo-url="m.logoUrl || m.provider?.logoUrl"
                :name="m.name"
              />
              <div>
                <div class="text-sm font-semibold">{{ m.displayName }}</div>
                <code class="mt-0.5 block text-[11px] text-slate-400">{{ m.name }}</code>
              </div>
            </div>
            <span class="shrink-0 rounded-full px-2 py-0.5 text-[11px]" :class="statusClass(m.healthStatus)">
              {{ statusLabel(m.healthStatus) }}
            </span>
          </div>
          <div class="mt-3 flex flex-wrap gap-1.5 text-[11px] text-slate-500">
            <span class="rounded-md bg-slate-50 px-2 py-1">
              {{ m.provider?.name || m.brandLabel || '渠道' }}
            </span>
            <span v-if="m.averageLatency != null" class="rounded-md bg-slate-50 px-2 py-1">
              {{ m.averageLatency }}ms
            </span>
            <span class="rounded-md bg-slate-50 px-2 py-1">输入 ${{ m.inputPrice }}/1M</span>
          </div>
        </div>
      </div>
    </section>

    <!-- Pricing -->
    <section id="pricing" class="border-y border-slate-200 bg-white">
      <div class="mx-auto max-w-6xl px-5 py-14">
        <div class="mb-8 text-center">
          <h2 class="text-xl font-semibold tracking-tight">套餐订阅</h2>
          <div class="mt-4 inline-flex rounded-lg border border-slate-200 p-1 text-sm">
            <button
              type="button"
              class="rounded-md px-3 py-1.5"
              :class="billing === 'MONTHLY' ? 'bg-slate-900 text-white' : 'text-slate-600'"
              @click="billing = 'MONTHLY'"
            >
              按月
            </button>
            <button
              type="button"
              class="rounded-md px-3 py-1.5"
              :class="billing === 'YEARLY' ? 'bg-slate-900 text-white' : 'text-slate-600'"
              @click="billing = 'YEARLY'"
            >
              按年
            </button>
          </div>
        </div>

        <div v-if="loadingPlans" class="py-10 text-center text-sm text-slate-400">加载套餐...</div>
        <div
          v-else-if="plans.length === 0"
          class="rounded-xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-400"
        >
          暂无套餐，请管理员在后台配置
        </div>
        <div v-else class="grid gap-4 md:grid-cols-3">
          <div
            v-for="p in plans"
            :key="p.id"
            class="relative flex flex-col rounded-2xl border p-6"
            :class="p.highlight ? 'border-slate-900 shadow-md' : 'border-slate-200'"
          >
            <div
              v-if="p.badge"
              class="absolute -top-2.5 right-4 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-medium text-white"
            >
              {{ p.badge }}
            </div>
            <div class="text-sm font-semibold text-slate-900">{{ p.name }}</div>
            <p class="mt-1 min-h-[40px] text-xs leading-5 text-slate-500">{{ p.description }}</p>
            <div class="mt-4 flex items-baseline gap-1">
              <span class="text-3xl font-semibold tracking-tight">
                ${{ billing === 'YEARLY' ? p.yearlyPrice : p.monthlyPrice }}
              </span>
              <span class="text-sm text-slate-400">/ {{ billing === 'YEARLY' ? '年' : '月' }}</span>
            </div>

            <ul class="mt-5 space-y-2 text-sm text-slate-600">
              <li class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>
                  模型：
                  {{ p.allowAllModels ? '全部模型' : modelNames(p).join('、') || '未绑定' }}
                </span>
              </li>
              <li v-if="(p.dailyHours || 0) > 0" class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>每天 {{ p.dailyHours }} 小时（每日重置）</span>
              </li>
              <li v-if="p.weeklyHours > 0" class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>每周 {{ p.weeklyHours }} 小时（周一重置）</span>
              </li>
              <li v-if="p.monthlyHours > 0" class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>每月 {{ p.monthlyHours }} 小时（月初重置）</span>
              </li>
              <li class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>
                  AI Credit：{{
                    (p.monthlyCredit || 0) > 0
                      ? `$${Number(p.monthlyCredit).toFixed(2)} / 月`
                      : p.monthlyTokens > 0
                        ? `约合 Token 额度（每月 ${formatTokens(p.monthlyTokens)}）`
                        : '不限'
                  }}
                </span>
              </li>
              <li v-if="p.dailyRequests > 0" class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>每天 {{ p.dailyRequests }} 次请求</span>
              </li>
              <li v-if="p.monthlyRequests > 0" class="flex gap-2">
                <span class="text-slate-400">·</span>
                <span>每月 {{ p.monthlyRequests }} 次请求</span>
              </li>
              <li v-if="p.monthlyPrice > 0 || p.yearlyPrice > 0" class="flex gap-2 text-xs text-slate-400">
                <span class="text-slate-300">·</span>
                <span>使用账户余额购买</span>
              </li>
            </ul>

            <button
              type="button"
              class="mt-6 w-full rounded-lg py-2.5 text-sm font-medium transition"
              :class="
                currentPlanId === p.id
                  ? 'cursor-not-allowed border border-slate-200 bg-slate-50 text-slate-400'
                  : p.highlight
                    ? 'bg-slate-900 text-white hover:bg-slate-800'
                    : 'border border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              "
              :disabled="subscribing === p.id || currentPlanId === p.id"
              @click="subscribe(p)"
            >
              {{ buttonLabel(p) }}
            </button>
          </div>
        </div>
      </div>
    </section>

    <!-- 能力简述 -->
    <section class="mx-auto max-w-6xl px-5 py-14">
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div v-for="item in features" :key="item.title" class="rounded-xl border border-slate-200 bg-white p-5">
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">{{ item.badge }}</div>
          <h3 class="mt-2 text-sm font-semibold">{{ item.title }}</h3>
          <p class="mt-2 text-sm leading-6 text-slate-500">{{ item.desc }}</p>
        </div>
      </div>
    </section>

    <!-- 页脚 -->
    <footer class="border-t border-slate-200 bg-white">
      <div class="mx-auto grid max-w-6xl gap-8 px-5 py-12 md:grid-cols-4">
        <div class="md:col-span-1">
          <div class="flex items-center gap-2">
            <div class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">
              MB
            </div>
            <span class="text-sm font-semibold">ModelBridge AI</span>
          </div>
          <p class="mt-3 text-xs leading-5 text-slate-500">
            统一 LLM 网关：API 中转、套餐订阅、密钥与用量管理。
          </p>
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">产品</div>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li><a href="#models" class="hover:text-slate-900">模型市场</a></li>
            <li><a href="#pricing" class="hover:text-slate-900">套餐定价</a></li>
            <li>
              <router-link to="/analytics" class="hover:text-slate-900">AI Trends</router-link>
            </li>
            <li>
              <router-link to="/status" class="hover:text-slate-900">服务状态</router-link>
            </li>
            <li>
              <router-link :to="auth.isLoggedIn ? '/playground' : '/login'" class="hover:text-slate-900">
                Playground
              </router-link>
            </li>
          </ul>
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">开发者</div>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li><router-link to="/api-keys" class="hover:text-slate-900">API Key</router-link></li>
            <li><router-link to="/usage" class="hover:text-slate-900">用量日志</router-link></li>
            <li>
              <a
                :href="githubRepoUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="hover:text-slate-900"
              >
                GitHub 仓库
              </a>
            </li>
            <li><span class="text-slate-400">OpenAI Compatible API</span></li>
            <li><span class="text-slate-400">/v1/chat/completions</span></li>
          </ul>
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">账户</div>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li v-if="!auth.isLoggedIn">
              <router-link to="/login" class="hover:text-slate-900">登录</router-link>
            </li>
            <li v-if="!auth.isLoggedIn">
              <router-link to="/register" class="hover:text-slate-900">注册</router-link>
            </li>
            <li>
              <router-link to="/dashboard" class="hover:text-slate-900">控制台</router-link>
            </li>
            <li>
              <router-link to="/profile" class="hover:text-slate-900">个人中心 / 套餐</router-link>
            </li>
          </ul>
        </div>
      </div>
      <div class="border-t border-slate-100 py-4 text-center text-[11px] text-slate-400">
        © {{ year }} ModelBridge AI · 模型桥接云 ·
        <a
          :href="githubRepoUrl"
          target="_blank"
          rel="noopener noreferrer"
          class="text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline"
        >
          GitHub
        </a>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAuthStore } from '@/stores/auth'
import { healthApi, modelsApi, plansApi } from '@/api'
import type { ModelItem, PlanItem } from '@/types'
import BrandLogo from '@/components/BrandLogo.vue'

type HomeModel = ModelItem & {
  healthStatus?: string
  averageLatency?: number | null
}

const auth = useAuthStore()
const router = useRouter()
const year = new Date().getFullYear()
const githubRepoUrl = 'https://github.com/tlkppm/ModelBridge-AI'

const models = ref<HomeModel[]>([])
const plans = ref<PlanItem[]>([])
const loadingModels = ref(true)
const loadingPlans = ref(true)
const billing = ref<'MONTHLY' | 'YEARLY'>('MONTHLY')
const subscribing = ref('')
const currentPlanId = ref('')

const features = [
  {
    badge: 'Gateway',
    title: '多渠道中转',
    desc: '配置多家供应商与模型，按优先级选择，支持故障转移。',
  },
  {
    badge: 'Cache',
    title: 'AI 缓存命中',
    desc: '重复请求直接回放结果，降低上游成本；缓存命中可配置不扣套餐额度。',
  },
  {
    badge: 'Plans',
    title: '套餐额度控制',
    desc: '按模型权限、每周/每月时长、Token 与请求次数限制调用。',
  },
  {
    badge: 'Ops',
    title: '密钥与监控',
    desc: 'API Key、用量日志、健康探测与公开状态页，开箱即用。',
  },
]

function statusLabel(s?: string) {
  if (s === 'HEALTHY') return '正常'
  if (s === 'DEGRADED') return '降级'
  if (s === 'OFFLINE') return '离线'
  return '未知'
}

function statusClass(s?: string) {
  if (s === 'HEALTHY') return 'bg-emerald-50 text-emerald-700'
  if (s === 'DEGRADED') return 'bg-amber-50 text-amber-700'
  if (s === 'OFFLINE') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
}

function modelNames(p: PlanItem) {
  return (p.models || [])
    .map((x) => {
      const m = 'model' in x ? x.model : x
      return m?.displayName || m?.name || ''
    })
    .filter(Boolean)
    .slice(0, 4)
}

function formatTokens(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`
  if (n >= 1000) return `${Math.round(n / 1000)}K`
  return String(n)
}

function buttonLabel(p: PlanItem) {
  if (currentPlanId.value && currentPlanId.value === p.id) return '当前套餐'
  if (p.monthlyPrice <= 0 && p.yearlyPrice <= 0) return '免费使用'
  if (p.highlight) return '余额购买'
  return '余额升级'
}

async function subscribe(p: PlanItem) {
  if (!auth.isLoggedIn) {
    router.push({ path: '/register', query: { plan: p.id } })
    return
  }
  if (currentPlanId.value && currentPlanId.value === p.id) {
    ElMessage.warning('您已订阅该套餐，有效期内无需重复购买')
    return
  }
  const price = billing.value === 'YEARLY' ? p.yearlyPrice : p.monthlyPrice
  if (price > 0 && (auth.user?.balance ?? 0) < price) {
    ElMessage.warning(`余额不足：需要 $${price}，当前 $${(auth.user?.balance ?? 0).toFixed(4)}`)
    router.push('/profile')
    return
  }
  subscribing.value = p.id
  try {
    const { data } = await plansApi.subscribe(p.id, billing.value)
    if (typeof data?.balance === 'number' && auth.user) {
      auth.user = { ...auth.user, balance: data.balance }
      localStorage.setItem('mb_user', JSON.stringify(auth.user))
    } else {
      await auth.fetchProfile().catch(() => undefined)
    }
    currentPlanId.value = p.id
    ElMessage.success(data?.payment?.message || `已订阅 ${p.name}`)
    router.push('/profile')
  } catch (e: unknown) {
    const msg =
      (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message ||
      '购买失败'
    ElMessage.error(Array.isArray(msg) ? msg.join('; ') : String(msg))
  } finally {
    subscribing.value = ''
  }
}

type StatusRow = { modelId: string; currentStatus: string; averageLatency: number }

onMounted(async () => {
  try {
    const [modelsRes, plansRes, statusRes, myPlanRes] = await Promise.all([
      modelsApi.listPublic(),
      plansApi.listPublic().catch(() => ({ data: [] as PlanItem[] })),
      healthApi.publicStatus().catch(() => null),
      auth.isLoggedIn
        ? plansApi.myCurrent().catch(() => null)
        : Promise.resolve(null),
    ])
    const rows = ((statusRes as { data?: { models?: StatusRow[] } } | null)?.data?.models ||
      []) as StatusRow[]
    const statusMap = new Map(rows.map((x) => [x.modelId, x]))
    models.value = modelsRes.data.map((m) => {
      const st = statusMap.get(m.id)
      return {
        ...m,
        healthStatus: st?.currentStatus,
        averageLatency: st?.averageLatency,
      }
    })
    plans.value = plansRes.data || []
    currentPlanId.value = myPlanRes?.data?.plan?.id || ''
  } finally {
    loadingModels.value = false
    loadingPlans.value = false
  }
})
</script>