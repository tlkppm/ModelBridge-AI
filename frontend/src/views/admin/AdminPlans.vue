<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">套餐管理</h2>
        <p class="text-sm text-slate-500">配置价格、额度、模型权限，并查看订阅用户</p>
      </div>
      <el-button type="primary" @click="openCreate">新增套餐</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading">
        <el-table-column prop="name" label="名称" width="120" />
        <el-table-column label="类型" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="row.planType === 'WORKSPACE' ? 'warning' : 'info'">
              {{ row.planType === 'WORKSPACE' ? 'Workspace' : 'Personal' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="价格" min-width="140">
          <template #default="{ row }">
            <div class="text-sm">${{ row.monthlyPrice }}/月</div>
            <div class="text-xs text-slate-400">${{ row.yearlyPrice }}/年</div>
          </template>
        </el-table-column>
        <el-table-column label="额度" min-width="240">
          <template #default="{ row }">
            <div class="text-xs leading-5 text-slate-600">
              <div class="font-medium text-emerald-700">
                AI Credit
                {{
                  (row.monthlyCredit || 0) > 0
                    ? `$${Number(row.monthlyCredit).toFixed(2)}/月`
                    : '不限'
                }}
              </div>
              <div v-if="(row.dailyHours || 0) > 0">日 {{ row.dailyHours }}h</div>
              <div v-if="row.weeklyHours > 0">周 {{ row.weeklyHours }}h</div>
              <div v-if="row.monthlyHours > 0">月 {{ row.monthlyHours }}h</div>
              <div v-if="row.monthlyTokens > 0">
                Token {{ formatTokens(row.monthlyTokens) }}/月
              </div>
              <div v-if="row.dailyRequests > 0">日请求 {{ row.dailyRequests }}</div>
              <div v-if="row.monthlyRequests > 0">月请求 {{ row.monthlyRequests }}</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="模型" min-width="160">
          <template #default="{ row }">
            <el-tag v-if="row.allowAllModels" size="small" type="success">全部模型</el-tag>
            <span v-else class="text-xs text-slate-600">
              {{ modelLabels(row).join('、') || '未绑定' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column prop="displayOrder" label="排序" width="70" />
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.status === 'ACTIVE' ? '启用' : '禁用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="订阅" width="80">
          <template #default="{ row }">{{ row._count?.userPlans ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="primary" @click="openSubs(row)">订阅用户</el-button>
            <el-button link type="danger" @click="remove(row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="visible" :title="form.id ? '编辑套餐' : '新增套餐'" width="680px" destroy-on-close>
      <el-form label-width="120px">
        <el-form-item label="名称">
          <el-input v-model="form.name" placeholder="Free / Pro / Team" />
        </el-form-item>
        <el-form-item label="套餐类型">
          <el-radio-group v-model="form.planType">
            <el-radio-button value="PERSONAL">Personal</el-radio-button>
            <el-radio-button value="WORKSPACE">Workspace</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
        <el-form-item label="月价 / 年价">
          <div class="flex flex-wrap gap-3">
            <el-input-number v-model="form.monthlyPrice" :min="0" :step="1" :precision="2" />
            <el-input-number v-model="form.yearlyPrice" :min="0" :step="1" :precision="2" />
          </div>
        </el-form-item>
        <el-divider content-position="left">Stripe 订阅（可选）</el-divider>
        <el-form-item label="Price 月/年">
          <div class="flex w-full flex-col gap-2">
            <el-input v-model="form.stripePriceIdMonthly" placeholder="price_... 月付" />
            <el-input v-model="form.stripePriceIdYearly" placeholder="price_... 年付" />
          </div>
        </el-form-item>
        <template v-if="form.planType === 'WORKSPACE'">
          <el-form-item label="含席位">
            <el-input-number v-model="form.includedSeats" :min="1" :max="1000" />
          </el-form-item>
          <el-form-item label="席位单价">
            <el-input-number v-model="form.seatPrice" :min="0" :step="1" :precision="2" />
          </el-form-item>
          <el-form-item label="席位 Price">
            <el-input v-model="form.stripeSeatPriceId" placeholder="price_... 席位" />
          </el-form-item>
        </template>
        <el-form-item label="排序">
          <el-input-number v-model="form.displayOrder" :min="0" />
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="form.status" class="w-40">
            <el-option label="启用" value="ACTIVE" />
            <el-option label="禁用" value="DISABLED" />
          </el-select>
        </el-form-item>
        <el-form-item label="角标">
          <el-input v-model="form.badge" placeholder="最受欢迎" class="max-w-xs" />
        </el-form-item>
        <el-form-item label="高亮推荐">
          <el-switch v-model="form.highlight" />
        </el-form-item>
        <el-divider content-position="left">额度（0 = 不限）</el-divider>
        <el-form-item label="AI Credit">
          <el-input-number v-model="form.monthlyCredit" :min="0" :step="1" :precision="2" />
          <span class="ml-2 text-xs text-slate-400">USD / 月，用户侧主额度</span>
        </el-form-item>
        <el-form-item label="每日小时">
          <el-input-number v-model="form.dailyHours" :min="0" :step="0.5" :precision="1" />
          <span class="ml-2 text-xs text-slate-400">每天 00:00 重置</span>
        </el-form-item>
        <el-form-item label="每周小时">
          <el-input-number v-model="form.weeklyHours" :min="0" :step="0.5" :precision="1" />
          <span class="ml-2 text-xs text-slate-400">每周一 00:00 重置</span>
        </el-form-item>
        <el-form-item label="每月小时">
          <el-input-number v-model="form.monthlyHours" :min="0" :step="0.5" :precision="1" />
          <span class="ml-2 text-xs text-slate-400">每月 1 日重置</span>
        </el-form-item>
        <el-form-item label="每月 Token">
          <el-input-number v-model="form.monthlyTokens" :min="0" :step="10000" />
          <span class="ml-2 text-xs text-slate-400">兼容字段；优先用 AI Credit</span>
        </el-form-item>
        <el-form-item label="每日请求">
          <el-input-number v-model="form.dailyRequests" :min="0" :step="10" />
        </el-form-item>
        <el-form-item label="每月请求">
          <el-input-number v-model="form.monthlyRequests" :min="0" :step="100" />
        </el-form-item>
        <el-divider content-position="left">模型权限</el-divider>
        <el-form-item label="全部模型">
          <el-switch v-model="form.allowAllModels" />
        </el-form-item>
        <el-form-item label="缓存免额度">
          <el-switch v-model="form.cacheHitFree" />
          <span class="ml-2 text-xs text-slate-400">命中缓存不扣套餐额度</span>
        </el-form-item>
        <el-form-item v-if="!form.allowAllModels" label="绑定模型">
          <el-select v-model="form.modelIds" multiple filterable class="w-full" placeholder="选择可用模型">
            <el-option
              v-for="m in allModels"
              :key="m.id"
              :label="`${m.displayName} (${m.name})`"
              :value="m.id"
            />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="subsVisible" :title="`订阅用户 · ${subsPlanName}`" width="720px">
      <el-table :data="subscribers" v-loading="subsLoading" max-height="420">
        <el-table-column prop="user.username" label="用户" width="140" />
        <el-table-column prop="user.email" label="邮箱" min-width="180" />
        <el-table-column prop="billingCycle" label="周期" width="100" />
        <el-table-column prop="status" label="状态" width="100" />
        <el-table-column label="开始" min-width="160">
          <template #default="{ row }">{{ formatTime(row.startTime) }}</template>
        </el-table-column>
        <el-table-column label="结束" min-width="160">
          <template #default="{ row }">{{ formatTime(row.endTime) }}</template>
        </el-table-column>
      </el-table>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { modelsApi, plansApi } from '@/api'
import type { ModelItem, PlanItem } from '@/types'

const list = ref<PlanItem[]>([])
const allModels = ref<ModelItem[]>([])
const loading = ref(false)
const saving = ref(false)
const visible = ref(false)
const subsVisible = ref(false)
const subsLoading = ref(false)
const subscribers = ref<any[]>([])
const subsPlanName = ref('')

const form = reactive({
  id: '',
  name: '',
  description: '',
  monthlyPrice: 0,
  yearlyPrice: 0,
  status: 'ACTIVE' as 'ACTIVE' | 'DISABLED',
  displayOrder: 100,
  dailyHours: 0,
  weeklyHours: 0,
  monthlyHours: 0,
  monthlyTokens: 0,
  monthlyCredit: 0,
  dailyRequests: 0,
  monthlyRequests: 0,
  allowAllModels: false,
  cacheHitFree: true,
  highlight: false,
  badge: '',
  planType: 'PERSONAL' as 'PERSONAL' | 'WORKSPACE',
  stripePriceIdMonthly: '',
  stripePriceIdYearly: '',
  seatPrice: 0,
  includedSeats: 1,
  stripeSeatPriceId: '',
  modelIds: [] as string[],
})

function formatTokens(n: number) {
  if (n >= 1_000_000) return `${n / 1_000_000}M`
  if (n >= 1000) return `${Math.round(n / 1000)}K`
  return String(n)
}

function modelLabels(row: PlanItem) {
  return (row.models || [])
    .map((x: any) => x.model?.displayName || x.model?.name || x.displayName || x.name)
    .filter(Boolean)
}

function formatTime(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function resetForm() {
  form.id = ''
  form.name = ''
  form.description = ''
  form.monthlyPrice = 0
  form.yearlyPrice = 0
  form.status = 'ACTIVE'
  form.displayOrder = 100
  form.dailyHours = 0
  form.weeklyHours = 0
  form.monthlyHours = 0
  form.monthlyTokens = 0
  form.monthlyCredit = 0
  form.dailyRequests = 0
  form.monthlyRequests = 0
  form.allowAllModels = false
  form.cacheHitFree = true
  form.highlight = false
  form.badge = ''
  form.planType = 'PERSONAL'
  form.stripePriceIdMonthly = ''
  form.stripePriceIdYearly = ''
  form.seatPrice = 0
  form.includedSeats = 1
  form.stripeSeatPriceId = ''
  form.modelIds = []
}

async function load() {
  loading.value = true
  try {
    const [{ data: plans }, { data: models }] = await Promise.all([
      plansApi.adminList(),
      modelsApi.listAdmin(),
    ])
    list.value = plans
    allModels.value = models
  } finally {
    loading.value = false
  }
}

function openCreate() {
  resetForm()
  visible.value = true
}

function openEdit(row: PlanItem) {
  resetForm()
  form.id = row.id
  form.name = row.name
  form.description = row.description || ''
  form.monthlyPrice = row.monthlyPrice
  form.yearlyPrice = row.yearlyPrice
  form.status = row.status
  form.displayOrder = row.displayOrder
  form.dailyHours = row.dailyHours || 0
  form.weeklyHours = row.weeklyHours
  form.monthlyHours = row.monthlyHours
  form.monthlyTokens = row.monthlyTokens
  form.monthlyCredit = Number(row.monthlyCredit || 0)
  form.dailyRequests = row.dailyRequests
  form.monthlyRequests = row.monthlyRequests
  form.allowAllModels = row.allowAllModels
  form.cacheHitFree = row.cacheHitFree !== false
  form.highlight = row.highlight
  form.badge = row.badge || ''
  form.planType = (row as any).planType === 'WORKSPACE' ? 'WORKSPACE' : 'PERSONAL'
  form.stripePriceIdMonthly = (row as any).stripePriceIdMonthly || ''
  form.stripePriceIdYearly = (row as any).stripePriceIdYearly || ''
  form.seatPrice = Number((row as any).seatPrice || 0)
  form.includedSeats = Number((row as any).includedSeats || 1)
  form.stripeSeatPriceId = (row as any).stripeSeatPriceId || ''
  form.modelIds = (row.models || [])
    .map((x: any) => x.model?.id || x.modelId || x.id)
    .filter(Boolean)
  visible.value = true
}

async function save() {
  if (!form.name.trim()) {
    ElMessage.warning('请填写套餐名称')
    return
  }
  saving.value = true
  try {
    const payload = {
      name: form.name.trim(),
      description: form.description,
      monthlyPrice: form.monthlyPrice,
      yearlyPrice: form.yearlyPrice,
      status: form.status,
      displayOrder: form.displayOrder,
      planType: form.planType,
      stripePriceIdMonthly: form.stripePriceIdMonthly,
      stripePriceIdYearly: form.stripePriceIdYearly,
      seatPrice: form.seatPrice,
      includedSeats: form.includedSeats,
      stripeSeatPriceId: form.stripeSeatPriceId,
      dailyHours: form.dailyHours,
      weeklyHours: form.weeklyHours,
      monthlyHours: form.monthlyHours,
      monthlyTokens: form.monthlyTokens,
      monthlyCredit: form.monthlyCredit,
      dailyRequests: form.dailyRequests,
      monthlyRequests: form.monthlyRequests,
      allowAllModels: form.allowAllModels,
      cacheHitFree: form.cacheHitFree,
      highlight: form.highlight,
      badge: form.badge,
      modelIds: form.allowAllModels ? [] : form.modelIds,
    }
    if (form.id) {
      await plansApi.adminUpdate(form.id, payload)
    } else {
      await plansApi.adminCreate(payload)
    }
    ElMessage.success('已保存')
    visible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function remove(row: PlanItem) {
  await ElMessageBox.confirm(`确定删除套餐「${row.name}」？`, '删除确认', { type: 'warning' })
  await plansApi.adminRemove(row.id)
  ElMessage.success('已删除')
  await load()
}

async function openSubs(row: PlanItem) {
  subsPlanName.value = row.name
  subsVisible.value = true
  subsLoading.value = true
  try {
    const { data } = await plansApi.adminSubscribers(row.id)
    subscribers.value = data as any[]
  } finally {
    subsLoading.value = false
  }
}

onMounted(load)
</script>