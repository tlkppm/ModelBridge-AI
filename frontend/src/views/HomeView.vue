<template>
  <div class="min-h-screen bg-[#f8fafc] text-slate-900">
    <header class="sticky top-0 z-20 border-b border-slate-200/80 bg-white/90 backdrop-blur">
      <div class="mx-auto flex h-14 max-w-6xl items-center justify-between px-5">
        <router-link to="/" class="flex items-center gap-2">
          <div
            class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0b1f3a] text-xs font-bold text-white"
          >
            MB
          </div>
          <span class="text-sm font-semibold tracking-tight">ModelBridge</span>
        </router-link>
        <nav class="hidden items-center gap-6 text-sm text-slate-600 md:flex">
          <router-link to="/models" class="hover:text-slate-900">模型生态</router-link>
          <a href="#models" class="hover:text-slate-900">模型</a>
          <a href="#pricing" class="hover:text-slate-900">算力等级</a>
          <router-link to="/developers" class="hover:text-slate-900">开发者</router-link>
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
            class="rounded-lg bg-[#0b1f3a] px-3.5 py-1.5 text-sm font-medium text-white hover:bg-[#132a4a]"
          >
            {{ auth.isLoggedIn ? '控制中心' : '开始创造' }}
          </router-link>
        </div>
      </div>
    </header>

    <HomeHero
      :primary-to="auth.isLoggedIn ? '/dashboard' : '/register'"
      :primary-label="auth.isLoggedIn ? '进入控制中心' : '开始创造未来'"
      :overall="overallStatus"
      :model-count="models.length"
    />

    <ModelCloud />

    <section class="border-y border-slate-200 bg-white">
      <div class="mx-auto max-w-6xl px-5 py-14">
        <div class="flex flex-col gap-6 rounded-3xl border border-slate-200 bg-[#0b1f3a] px-6 py-8 text-white md:flex-row md:items-center md:justify-between md:px-10">
          <div class="max-w-xl">
            <p class="text-[11px] font-medium uppercase tracking-[0.16em] text-white/50">
              Global AI Model Intelligence
            </p>
            <h2 class="mt-2 text-2xl font-semibold tracking-tight">探索全球 AI 模型生态</h2>
            <p class="mt-3 text-sm leading-7 text-white/70">
              追踪全球智能发展，发现下一代 AI 核心。发现、比较、选择、调用、管理模型。
            </p>
          </div>
          <div class="flex flex-wrap gap-3">
            <router-link
              to="/models"
              class="rounded-lg bg-white px-5 py-2.5 text-sm font-medium text-[#0b1f3a] hover:bg-slate-100"
            >
              进入生态中心
            </router-link>
            <router-link
              to="/models/ranking"
              class="rounded-lg border border-white/20 px-5 py-2.5 text-sm font-medium text-white hover:bg-white/10"
            >
              查看排行榜
            </router-link>
          </div>
        </div>
      </div>
    </section>

    <section class="mx-auto max-w-6xl px-5 py-14">
      <div class="mb-8 max-w-xl">
        <p class="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
          Infrastructure Capabilities
        </p>
        <h2 class="mt-2 text-xl font-semibold tracking-tight text-slate-900">
          为建设者准备的能力层
        </h2>
      </div>
      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <FeatureCard
          v-for="(item, idx) in features"
          :key="item.title"
          :index="idx"
          :title="item.title"
          :description="item.desc"
        />
      </div>
    </section>

    <section id="models" class="border-y border-slate-200 bg-white">
      <div class="mx-auto max-w-6xl px-5 py-14">
        <div class="mb-6 flex items-end justify-between gap-4">
          <div>
            <p class="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
              Available Models
            </p>
            <h2 class="mt-2 text-xl font-semibold tracking-tight">模型目录</h2>
            <p class="mt-1 text-sm text-slate-500">统一接入，实时健康可见</p>
          </div>
          <router-link
            to="/status"
            class="text-sm text-slate-600 underline-offset-2 hover:underline"
          >
            基础设施状态
          </router-link>
        </div>

        <div
          v-if="loadingModels"
          class="rounded-xl border border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-400"
        >
          加载中...
        </div>
        <div
          v-else-if="models.length === 0"
          class="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-sm text-slate-400"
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
              <span
                class="shrink-0 rounded-full px-2 py-0.5 text-[11px]"
                :class="statusClass(m.healthStatus)"
              >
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
      </div>
    </section>

    <section id="pricing" class="bg-[#f8fafc]">
      <div class="mx-auto max-w-6xl px-5 py-14">
        <div class="mb-8 text-center">
          <p class="text-[11px] font-medium uppercase tracking-[0.16em] text-slate-400">
            Compute Tiers
          </p>
          <h2 class="mt-2 text-xl font-semibold tracking-tight">选择你的智能算力等级</h2>
          <p class="mt-2 text-sm text-slate-500">按建设规模选择适合的基础设施能力</p>
          <div class="mt-4 inline-flex rounded-lg border border-slate-200 bg-white p-1 text-sm">
            <button
              type="button"
              class="rounded-md px-3 py-1.5"
              :class="billing === 'MONTHLY' ? 'bg-[#0b1f3a] text-white' : 'text-slate-600'"
              @click="billing = 'MONTHLY'"
            >
              按月
            </button>
            <button
              type="button"
              class="rounded-md px-3 py-1.5"
              :class="billing === 'YEARLY' ? 'bg-[#0b1f3a] text-white' : 'text-slate-600'"
              @click="billing = 'YEARLY'"
            >
              按年
            </button>
          </div>
        </div>

        <div v-if="loadingPlans" class="py-10 text-center text-sm text-slate-400">
          加载算力等级...
        </div>
        <div
          v-else-if="plans.length === 0"
          class="rounded-xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400"
        >
          暂无公开等级，请管理员在后台配置
        </div>
        <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <div
            v-for="p in plans"
            :key="p.id"
            class="relative flex flex-col rounded-2xl border bg-white p-6"
            :class="p.highlight ? 'border-[#0b1f3a] shadow-md' : 'border-slate-200'"
          >
            <div
              v-if="p.badge"
              class="absolute -top-2.5 right-4 rounded-full bg-[#0b1f3a] px-2.5 py-0.5 text-[11px] font-medium text-white"
            >
              {{ p.badge }}
            </div>
            <div class="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
              {{ planTierLabel(p).code }}
            </div>
            <div class="mt-1 text-sm font-semibold text-slate-900">
              {{ planTierLabel(p).title }}
            </div>
            <p class="mt-1 min-h-[40px] text-xs leading-5 text-slate-500">
              {{ planTierLabel(p).desc }}
            </p>
            <div class="mt-4 flex items-baseline gap-1">
              <span class="text-3xl font-semibold tracking-tight">
                ${{ billing === 'YEARLY' ? p.yearlyPrice : p.monthlyPrice }}
              </span>
              <span class="text-sm text-slate-400">
                / {{ billing === 'YEARLY' ? '年' : '月' }}
              </span>
            </div>

            <ul class="mt-5 space-y-2 text-sm text-slate-600">
              <li class="flex gap-2">
                <span class="text-emerald-600">✓</span>
                <span>
                  模型：
                  {{ p.allowAllModels ? '全部模型' : modelNames(p).join('、') || '未绑定' }}
                </span>
              </li>
              <li
                v-for="(line, idx) in planFeatureLines(p)"
                :key="idx"
                class="flex gap-2"
              >
                <span class="text-emerald-600">✓</span>
                <span>{{ line }}</span>
              </li>
            </ul>

            <button
              type="button"
              class="mt-6 w-full rounded-lg py-2.5 text-sm font-medium transition"
              :class="
                currentPlanId === p.id
                  ? 'cursor-not-allowed border border-slate-200 bg-slate-50 text-slate-400'
                  : p.highlight
                    ? 'bg-[#0b1f3a] text-white hover:bg-[#132a4a]'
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

    <footer class="border-t border-slate-200 bg-white">
      <div class="mx-auto grid max-w-6xl gap-8 px-5 py-12 md:grid-cols-4">
        <div class="md:col-span-1">
          <div class="flex items-center gap-2">
            <div
              class="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0b1f3a] text-xs font-bold text-white"
            >
              MB
            </div>
            <span class="text-sm font-semibold">ModelBridge</span>
          </div>
          <p class="mt-3 text-xs leading-5 text-slate-500">
            连接未来智能世界的基础设施。
          </p>
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">产品</div>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li><a href="#models" class="hover:text-slate-900">模型目录</a></li>
            <li><a href="#pricing" class="hover:text-slate-900">算力等级</a></li>
            <li>
              <router-link to="/analytics" class="hover:text-slate-900">AI Trends</router-link>
            </li>
            <li>
              <router-link to="/status" class="hover:text-slate-900">基础设施状态</router-link>
            </li>
            <li>
              <router-link
                :to="auth.isLoggedIn ? '/playground' : '/login'"
                class="hover:text-slate-900"
              >
                Playground
              </router-link>
            </li>
          </ul>
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">开发者</div>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li>
              <router-link to="/developers" class="hover:text-slate-900">开发者中心</router-link>
            </li>
            <li>
              <router-link to="/api-keys" class="hover:text-slate-900">API Key</router-link>
            </li>
            <li>
              <router-link to="/usage" class="hover:text-slate-900">用量日志</router-link>
            </li>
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
          </ul>
        </div>
        <div>
          <div class="text-xs font-semibold uppercase tracking-wide text-slate-400">账户</div>
          <ul class="mt-3 space-y-2 text-sm text-slate-600">
            <li v-if="!auth.isLoggedIn">
              <router-link to="/login" class="hover:text-slate-900">登录</router-link>
            </li>
            <li v-if="!auth.isLoggedIn">
              <router-link to="/register" class="hover:text-slate-900">开始创造</router-link>
            </li>
            <li>
              <router-link to="/dashboard" class="hover:text-slate-900">控制中心</router-link>
            </li>
            <li>
              <router-link to="/profile" class="hover:text-slate-900">个人中心</router-link>
            </li>
          </ul>
        </div>
      </div>
      <div class="border-t border-slate-100 py-4 text-center text-[11px] text-slate-400">
        © {{ year }} ModelBridge · 连接未来智能世界的基础设施 ·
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
import HomeHero from '@/components/brand/HomeHero.vue'
import ModelCloud from '@/components/brand/ModelCloud.vue'
import FeatureCard from '@/components/brand/FeatureCard.vue'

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
const overallStatus = ref('operational')

const features = [
  {
    title: '统一连接',
    desc: '一个 API，\n连接全球 AI 模型。',
  },
  {
    title: '智能调度',
    desc: '自动选择最佳模型，\n优化速度与成本。',
  },
  {
    title: '稳定保障',
    desc: '实时监控模型状态，\n自动发现异常。',
  },
  {
    title: '成本控制',
    desc: '精细化额度管理，\n降低 AI 使用成本。',
  },
  {
    title: '企业协作',
    desc: '工作空间、\n成员权限、\n团队管理。',
  },
]

function planTierLabel(p: PlanItem) {
  const raw = `${p.name || ''}`.toLowerCase()
  if (/free|免费|探索|starter|basic/.test(raw)) {
    return {
      code: 'Free',
      title: '探索者',
      desc: p.description || '开启 AI 创造旅程。',
    }
  }
  if (/pro|创造|plus|professional/.test(raw)) {
    return {
      code: 'Pro',
      title: '创造者',
      desc: p.description || '释放更强大的智能能力。',
    }
  }
  if (/team|团队|先锋|business/.test(raw)) {
    return {
      code: 'Team',
      title: '先锋团队',
      desc: p.description || '协作构建未来。',
    }
  }
  if (/enterprise|企业|文明|org/.test(raw)) {
    return {
      code: 'Enterprise',
      title: '文明级基础设施',
      desc: p.description || '服务大型组织。',
    }
  }
  return {
    code: 'Tier',
    title: p.name,
    desc: p.description || '智能算力等级',
  }
}

function statusLabel(s?: string) {
  if (s === 'HEALTHY') return '节点稳定'
  if (s === 'DEGRADED') return '节点波动'
  if (s === 'OFFLINE') return '连接中断'
  return '同步中'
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

function planFeatureLines(p: PlanItem): string[] {
  if (p.limitFeatures?.length) return p.limitFeatures
  if (p.quotaFeatures?.length) return p.quotaFeatures
  const limits = p.enabledLimits || p.limits || []
  if (limits.length) {
    return limits
      .filter((i) => i.enabled !== false)
      .map((i) => {
        const v = Number(i.value || 0)
        const t = i.limitType
        const label = i.label || t
        if (t === 'CREDIT') return v > 0 ? `AI Credit $${v.toFixed(2)}` : 'AI Credit 不限'
        if (t === 'REQUEST_MINUTE') return v > 0 ? `每分钟 ${Math.floor(v)} 次` : 'RPM 不限'
        if (t === 'REQUEST_HOUR') return v > 0 ? `每小时 ${Math.floor(v)} 次` : '每小时请求不限'
        if (t === 'REQUEST_DAY') return v > 0 ? `每天 ${Math.floor(v)} 次请求` : '每日请求不限'
        if (t === 'REQUEST_MONTH' || t === 'REQUEST')
          return v > 0 ? `请求 ${Math.floor(v)} 次` : '请求不限'
        if (t === 'CONCURRENCY') return v > 0 ? `并发 ${Math.floor(v)}` : '并发不限'
        if (t === 'IMAGE') return v > 0 ? `图片 ${Math.floor(v)} 次` : '图片不限'
        if (t === 'AUDIO_MINUTES') return v > 0 ? `音频 ${v} 分钟` : '音频不限'
        if (t === 'EMBEDDING') return v > 0 ? `Embedding ${Math.floor(v)}` : 'Embedding 不限'
        if (t === 'MODEL_CALLS') return v > 0 ? `调用 ${Math.floor(v)} 次` : '调用不限'
        return v > 0 ? `${label} ${v}` : `${label} 不限`
      })
  }
  const items = p.quotaItems || []
  if (items.length) {
    return items
      .filter((i) => i.enabled && !String(i.quotaType).startsWith('HOUR_') && i.quotaType !== 'TOKEN')
      .map((i) => {
        const v = Number(i.limitValue || 0)
        const t = i.quotaType
        if (t === 'CREDIT') return v > 0 ? `AI Credit $${v.toFixed(2)} / 月` : 'AI Credit 不限'
        if (t === 'REQUEST_DAILY') return v > 0 ? `每天 ${Math.floor(v)} 次请求` : '无限每日请求'
        if (t === 'REQUEST_MONTHLY') return v > 0 ? `每月 ${Math.floor(v)} 次请求` : '无限每月请求'
        return `${t} ${v || '不限'}`
      })
  }
  const lines: string[] = []
  if ((p.monthlyCredit || 0) > 0) lines.push(`AI Credit $${Number(p.monthlyCredit).toFixed(2)} / 月`)
  if ((p.dailyRequests || 0) > 0) lines.push(`每天 ${p.dailyRequests} 次请求`)
  if ((p.monthlyRequests || 0) > 0) lines.push(`每月 ${p.monthlyRequests} 次请求`)
  return lines
}

function buttonLabel(p: PlanItem) {
  if (currentPlanId.value && currentPlanId.value === p.id) return '当前等级'
  if (p.monthlyPrice <= 0 && p.yearlyPrice <= 0) return '开启探索'
  if (p.highlight) return '选择此等级'
  return '升级算力'
}

async function subscribe(p: PlanItem) {
  if (!auth.isLoggedIn) {
    router.push({ path: '/register', query: { plan: p.id } })
    return
  }
  if (currentPlanId.value && currentPlanId.value === p.id) {
    ElMessage.warning('您已选择该算力等级，有效期内无需重复开通')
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
    ElMessage.success(data?.payment?.message || `已开通 ${planTierLabel(p).title}`)
    router.push('/profile')
  } catch (e: unknown) {
    const msg =
      (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message ||
      '开通失败'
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
      auth.isLoggedIn ? plansApi.myCurrent().catch(() => null) : Promise.resolve(null),
    ])
    const statusData = (statusRes as { data?: { models?: StatusRow[]; overall?: string } } | null)
      ?.data
    const rows = (statusData?.models || []) as StatusRow[]
    if (statusData?.overall) overallStatus.value = statusData.overall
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