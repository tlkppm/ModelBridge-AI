<template>
  <div class="mx-auto max-w-3xl space-y-4">
    <div>
      <h2 class="text-lg font-semibold">个人中心</h2>
      <p class="text-sm text-slate-500">账号信息、当前套餐与 AI Credit 额度</p>
      <div class="mt-2 text-sm text-slate-600">
        可用余额
        <span class="font-semibold text-slate-900">
          ${{ Number(auth.user?.balance ?? 0).toFixed(4) }}
        </span>
        <router-link to="/check-in" class="ml-2 text-xs text-indigo-600 hover:underline">
          每日签到
        </router-link>
        <router-link to="/billing" class="ml-2 text-xs text-indigo-600 hover:underline">
          充值账单
        </router-link>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl" v-loading="planLoading">
      <div class="mb-3 flex items-center justify-between">
        <div class="text-sm font-semibold text-slate-800">当前套餐</div>
        <router-link to="/#pricing" class="text-xs text-indigo-600 hover:underline">
          用余额购买 / 升级
        </router-link>
      </div>

      <div v-if="!planStatus?.hasPlan" class="text-sm text-slate-500">
        暂无生效套餐，请前往首页用余额购买。
      </div>
      <div v-else class="space-y-5">
        <div class="flex flex-wrap items-center gap-3">
          <span class="text-2xl font-semibold text-slate-900">{{ planStatus.plan?.name }}</span>
          <el-tag size="small" type="success">生效中</el-tag>
          <el-tag size="small" effect="plain">
            {{ cycleLabel(planStatus.subscription?.billingCycle) }}
          </el-tag>
        </div>
        <p v-if="planStatus.plan?.description" class="text-sm text-slate-500">
          {{ planStatus.plan.description }}
        </p>

        <CreditBalance
          v-if="creditView"
          title="AI Credit 余额"
          :subtitle="planStatus.plan?.name ? `${planStatus.plan.name} 套餐` : ''"
          :remaining-label="creditView.labels.remaining"
          :total-label="creditView.labels.total"
          :used-label="creditView.labels.used"
          :remaining-percent="creditView.remainingPercent"
          :used-percent="creditView.usedPercent"
          :status="creditView.status"
          :status-label="creditView.statusLabel"
          :reset-text="creditResetText"
          :estimate-text="creditEstimateText"
          :note="creditView.note"
          :show-detail-link="true"
        />

        <div class="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-500">
          <div>{{ planStatus.resets?.note || '仅展示当前套餐启用的额度项。' }}</div>
          <div class="mt-1">
            套餐到期：
            {{
              planStatus.subscription?.endTime
                ? new Date(planStatus.subscription.endTime).toLocaleString()
                : '-'
            }}
          </div>
          <div class="mt-1">
            可用模型：
            {{
              planStatus.plan?.allowAllModels
                ? '全部模型'
                : (planStatus.plan?.models || []).map((m) => m.displayName).join('、') || '未绑定'
            }}
          </div>
          <div
            v-if="planStatus.plan?.quotaFeatures?.length"
            class="mt-2 space-y-0.5 text-slate-600"
          >
            <div
              v-for="(line, idx) in planStatus.plan.quotaFeatures"
              :key="idx"
            >
              · {{ line }}
            </div>
          </div>
        </div>

        <div
          v-if="dynamicQuotas.length === 0 && !creditView"
          class="rounded-xl bg-slate-50 px-3 py-4 text-center text-sm text-slate-500"
        >
          当前套餐未启用任何额度限制
        </div>

        <div v-if="dynamicQuotas.length" class="space-y-4">
          <div class="text-sm font-medium text-slate-700">额度使用</div>
          <div
            v-for="q in dynamicQuotas"
            :key="q.key"
            class="rounded-xl border border-slate-100 p-4"
          >
            <div class="flex items-start justify-between gap-3">
              <div>
                <div class="text-sm font-medium text-slate-800">{{ q.title }}</div>
                <div class="mt-0.5 text-xs text-slate-400">{{ q.resetHint }}</div>
                <div class="mt-0.5 text-xs font-medium text-indigo-500">
                  {{ timeUntil(q.resetAt) }}
                </div>
              </div>
              <div class="text-right text-xs text-slate-500">
                <div>
                  <span class="font-semibold text-slate-800">
                    {{ q.usedLabel }} / {{ q.limitLabel }}
                  </span>
                </div>
                <div class="mt-0.5">
                  剩余
                  <span class="font-semibold text-slate-800">{{ q.remainingLabel }}</span>
                </div>
              </div>
            </div>

            <el-progress
              class="mt-3"
              :percentage="q.limit == null ? 0 : usagePercent(q)"
              :stroke-width="12"
              :status="progressStatus(q)"
              :format="() => (q.limit == null ? '不限' : `已用 ${usagePercent(q)}%`)"
            />
          </div>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="rounded-2xl" v-loading="privacyLoading">
      <div class="mb-3 text-sm font-semibold text-slate-800">数据贡献设置</div>
      <p class="mb-4 text-xs leading-5 text-slate-500">
        默认仅采集匿名统计（模型、Token、关键词、任务类型）。不存储密码、API Key、完整私人聊天。
        关闭分析将删除你的匿名样本。
      </p>
      <el-form label-width="160px">
        <el-form-item label="允许匿名数据分析">
          <el-switch v-model="privacy.analyticsEnabled" @change="savePrivacy" />
        </el-form-item>
        <el-form-item label="允许 AI 改进计划">
          <el-switch
            v-model="privacy.trainingEnabled"
            :disabled="!privacy.analyticsEnabled"
            @change="savePrivacy"
          />
          <span class="ml-2 text-xs text-slate-400">导出训练样本需额外开启</span>
        </el-form-item>
        <el-form-item>
          <router-link to="/analytics" class="text-sm text-indigo-600 hover:underline">
            查看公开 AI Trends →
          </router-link>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="rounded-2xl" v-loading="loading">
      <el-form label-width="100px">
        <el-form-item label="用户名">
          <el-input :model-value="auth.user?.username" disabled />
        </el-form-item>
        <el-form-item label="角色">
          <el-tag>{{ auth.user?.roleCode || auth.user?.role }}</el-tag>
          <el-tag class="ml-2" type="info" effect="plain">{{ auth.user?.levelCode || 'STANDARD' }}</el-tag>
        </el-form-item>
        <el-form-item label="账户余额">
          <span class="font-semibold text-indigo-600">${{ (auth.user?.balance ?? 0).toFixed(4) }}</span>
          <span class="ml-2 text-xs text-slate-400">充值余额，可与套餐 Credit 叠加使用</span>
        </el-form-item>
        <el-form-item label="昵称">
          <el-input v-model="form.nickname" placeholder="显示名称" />
        </el-form-item>
        <el-form-item label="邮箱">
          <el-input v-model="form.email" />
        </el-form-item>
        <el-form-item label="手机">
          <el-input v-model="form.phone" placeholder="可选" />
        </el-form-item>
        <el-form-item label="时区">
          <el-input v-model="form.timezone" placeholder="Asia/Shanghai" />
        </el-form-item>
        <el-form-item label="语言">
          <el-select v-model="form.language" class="w-full">
            <el-option label="简体中文" value="zh-CN" />
            <el-option label="English" value="en-US" />
          </el-select>
        </el-form-item>
        <el-form-item label="IP 白名单">
          <el-input
            v-model="form.ipWhitelist"
            type="textarea"
            :rows="3"
            placeholder="可选，逗号分隔。空表示不限制。例如 127.0.0.1,192.168.1.10"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" @click="save">保存</el-button>
          <el-button @click="refresh">刷新</el-button>
          <el-button link type="primary" @click="$router.push('/security')">安全中心</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">数据与隐私</div>
      </template>
      <p class="mb-4 text-sm text-slate-500">
        可导出个人资料、登录记录、用量摘要；删除账户将清理关联 API Key / 项目 / 会话等数据。
      </p>
      <div class="flex flex-wrap gap-2">
        <el-button :loading="exporting" @click="exportData">导出我的数据</el-button>
        <el-button type="danger" plain :loading="deleting" @click="deleteAccount">
          删除账户
        </el-button>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { plansApi, privacyApi, usersApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import type { MyPlanStatus, PlanQuotaBar } from '@/types'
import { useRouter } from 'vue-router'
import CreditBalance from '@/components/CreditBalance.vue'

const auth = useAuthStore()
const router = useRouter()
const loading = ref(false)
const planLoading = ref(false)
const privacyLoading = ref(false)
const saving = ref(false)
const exporting = ref(false)
const deleting = ref(false)
const form = reactive({
  email: '',
  ipWhitelist: '',
  nickname: '',
  phone: '',
  timezone: 'Asia/Shanghai',
  language: 'zh-CN',
})
const planStatus = ref<MyPlanStatus | null>(null)
const privacy = reactive({
  analyticsEnabled: true,
  trainingEnabled: false,
})

const creditView = computed(() => planStatus.value?.credit || null)

const creditResetText = computed(() => {
  const iso = creditView.value?.resetAt
  if (!iso) return ''
  return new Date(iso).toLocaleString('zh-CN')
})

const creditEstimateText = computed(() => {
  const n = creditView.value?.estimatedRequestsLeft
  if (n == null) return ''
  return `预计还能使用：约 ${n} 次请求`
})

const dynamicQuotas = computed(() => {
  const list = planStatus.value?.quotas || []
  return list.filter((q) => q.key !== 'monthlyCredit' || !creditView.value)
})

function cycleLabel(c?: string) {
  if (c === 'YEARLY') return '按年订阅'
  if (c === 'WEEKLY') return '按周订阅'
  return '按月订阅'
}

function usagePercent(q: PlanQuotaBar) {
  if (q.limit == null || q.limit <= 0) return 0
  if (typeof q.percent === 'number' && q.key === 'monthlyCredit') {
    return Math.min(100, Math.max(0, 100 - q.percent))
  }
  if (typeof q.percent === 'number' && q.kind !== 'credit') {
    return Math.min(100, Math.max(0, q.percent))
  }
  return Math.min(100, Math.round((q.used / q.limit) * 100))
}

function progressStatus(q: PlanQuotaBar) {
  if (q.limit == null) return undefined
  const used = usagePercent(q)
  if (used >= 90) return 'exception'
  if (used >= 70) return 'warning'
  return 'success'
}

function timeUntil(iso?: string) {
  if (!iso) return ''
  const ms = new Date(iso).getTime() - Date.now()
  if (ms <= 0) return '即将重置'
  const min = Math.floor(ms / 60000)
  const h = Math.floor(min / 60)
  const d = Math.floor(h / 24)
  if (d >= 1) return `约 ${d} 天后重置`
  if (h >= 1) return `约 ${h} 小时后重置`
  return `约 ${Math.max(1, min)} 分钟后重置`
}

async function loadPlan() {
  planLoading.value = true
  try {
    const { data } = await plansApi.myCurrent()
    planStatus.value = data
  } catch {
    planStatus.value = null
  } finally {
    planLoading.value = false
  }
}

async function loadPrivacy() {
  privacyLoading.value = true
  try {
    const { data } = await privacyApi.get()
    privacy.analyticsEnabled = data.analyticsEnabled !== false
    privacy.trainingEnabled = Boolean(data.trainingEnabled)
  } catch {
    // ignore
  } finally {
    privacyLoading.value = false
  }
}

async function savePrivacy() {
  privacyLoading.value = true
  try {
    if (!privacy.analyticsEnabled) privacy.trainingEnabled = false
    const { data } = await privacyApi.update({
      analyticsEnabled: privacy.analyticsEnabled,
      trainingEnabled: privacy.trainingEnabled,
    })
    privacy.analyticsEnabled = data.analyticsEnabled
    privacy.trainingEnabled = data.trainingEnabled
    ElMessage.success(
      privacy.analyticsEnabled ? '数据贡献设置已保存' : '已退出数据计划并清理匿名样本',
    )
  } finally {
    privacyLoading.value = false
  }
}

async function refresh() {
  loading.value = true
  try {
    const user = await auth.fetchProfile()
    if (user) {
      form.email = user.email
      form.ipWhitelist = user.ipWhitelist || ''
      form.nickname = user.nickname || ''
      form.phone = user.phone || ''
      form.timezone = user.timezone || 'Asia/Shanghai'
      form.language = user.language || 'zh-CN'
    }
    await Promise.all([loadPlan(), loadPrivacy()])
  } finally {
    loading.value = false
  }
}

async function save() {
  saving.value = true
  try {
    const { data } = await usersApi.updateMe({
      email: form.email,
      ipWhitelist: form.ipWhitelist,
      nickname: form.nickname,
      phone: form.phone,
      timezone: form.timezone,
      language: form.language,
    })
    auth.user = data
    localStorage.setItem('mb_user', JSON.stringify(data))
    ElMessage.success('已保存')
  } finally {
    saving.value = false
  }
}

async function exportData() {
  exporting.value = true
  try {
    const { data } = await usersApi.exportMe()
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `modelbridge-export-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
    ElMessage.success('已导出')
  } finally {
    exporting.value = false
  }
}

async function deleteAccount() {
  await ElMessageBox.confirm(
    '删除后账号与 API Key、项目、会话等数据不可恢复。确定继续？',
    '删除账户',
    { type: 'warning', confirmButtonText: '确认删除', cancelButtonText: '取消' },
  )
  deleting.value = true
  try {
    await usersApi.deleteMe()
    auth.logout()
    ElMessage.success('账户已删除')
    router.push('/login')
  } finally {
    deleting.value = false
  }
}

onMounted(refresh)
</script>