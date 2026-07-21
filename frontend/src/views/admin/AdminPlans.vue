<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">套餐管理</h2>
        <p class="text-sm text-slate-500">企业级 AI Gateway 额度规则 · 动态限制 · 模型权限 · 缓存计费</p>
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
        <el-table-column label="额度规则" min-width="280">
          <template #default="{ row }">
            <div class="space-y-0.5 text-xs leading-5 text-slate-600">
              <div v-for="(line, idx) in featureLines(row)" :key="idx" class="flex gap-1">
                <span class="text-emerald-600">+</span>
                <span>{{ line }}</span>
              </div>
              <div v-if="!featureLines(row).length" class="text-slate-400">未启用额度规则</div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="模型权限" min-width="140">
          <template #default="{ row }">
            <el-tag size="small" type="success">{{ accessModeLabel(row) }}</el-tag>
            <div v-if="row.modelAccessMode === 'SPECIFIC' || (!row.modelAccessMode && !row.allowAllModels)" class="mt-1 text-xs text-slate-500">
              {{ modelLabels(row).slice(0, 3).join('、') || '未绑定' }}
            </div>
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

    <el-dialog
      v-model="visible"
      :title="form.id ? '编辑套餐' : '新增套餐'"
      width="920px"
      destroy-on-close
      top="3vh"
    >
      <el-form label-width="110px">
        <el-form-item v-if="!form.id" label="快速模板">
          <div class="flex flex-wrap gap-2">
            <el-button v-for="t in templates" :key="t.id" size="small" @click="applyTemplate(t)">
              {{ t.name }}
            </el-button>
          </div>
          <div class="mt-1 text-xs text-slate-400">应用后可继续添加/删除额度规则</div>
        </el-form-item>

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

        <el-divider content-position="left">额度规则（动态添加 · 关闭后客户端不展示）</el-divider>
        <div class="mb-3 flex items-center justify-between">
          <div class="text-xs text-slate-500">
            AI Credit 统一美元计费；Token 不作为限制。0 = 不限。
          </div>
          <el-button type="primary" plain size="small" @click="addLimit">添加额度规则</el-button>
        </div>

        <div v-if="!form.limits.length" class="mb-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-400">
          暂无额度规则，点击「添加额度规则」配置
        </div>

        <div class="mb-4 space-y-3">
          <div
            v-for="(lim, idx) in form.limits"
            :key="lim._key"
            class="rounded-2xl border p-4 transition"
            :class="lim.enabled ? 'border-indigo-200 bg-indigo-50/30' : 'border-slate-200 bg-slate-50/60'"
          >
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div class="text-sm font-semibold text-slate-800">规则 #{{ idx + 1 }}</div>
              <div class="flex items-center gap-3">
                <span class="text-xs text-slate-500">{{ lim.enabled ? '已启用' : '已关闭 · 不展示' }}</span>
                <el-switch v-model="lim.enabled" />
                <el-button link type="danger" @click="removeLimit(idx)">删除</el-button>
              </div>
            </div>

            <div class="grid gap-3 sm:grid-cols-2">
              <div>
                <div class="mb-1 text-xs text-slate-500">额度类型</div>
                <el-select v-model="lim.limitType" class="w-full" filterable @change="onLimitTypeChange(lim)">
                  <el-option
                    v-for="c in catalog"
                    :key="c.type"
                    :label="c.label"
                    :value="c.type"
                  />
                </el-select>
                <div class="mt-1 text-xs text-slate-400">{{ catalogDesc(lim.limitType) }}</div>
              </div>
              <div>
                <div class="mb-1 text-xs text-slate-500">数量（0=不限）</div>
                <el-input-number
                  v-model="lim.value"
                  :min="0"
                  :step="lim.unit === 'USD' ? 1 : 10"
                  :precision="lim.unit === 'USD' ? 2 : lim.unit === 'MINUTE' ? 1 : 0"
                  class="!w-full"
                />
                <div class="mt-1 text-xs text-slate-400">单位：{{ unitLabel(lim.unit) }}</div>
              </div>
              <div>
                <div class="mb-1 text-xs text-slate-500">周期</div>
                <el-select v-model="lim.resetType" class="w-full">
                  <el-option
                    v-for="r in resetTypes"
                    :key="r.value"
                    :label="r.label"
                    :value="r.value"
                  />
                </el-select>
              </div>
              <div v-if="!['none', 'once', 'custom'].includes(lim.resetType)">
                <div class="mb-1 text-xs text-slate-500">重置时间</div>
                <el-input
                  v-model="lim.resetTime"
                  :placeholder="resetPlaceholder(lim.resetType)"
                />
                <div class="mt-1 text-xs text-slate-400">例：每月 1 日 00:00 UTC → 1 00:00 UTC</div>
              </div>
              <template v-if="lim.resetType === 'custom' || lim.resetType === 'once'">
                <div>
                  <div class="mb-1 text-xs text-slate-500">开始时间</div>
                  <el-date-picker
                    v-model="lim.startAt"
                    type="datetime"
                    value-format="YYYY-MM-DDTHH:mm:ss.SSS[Z]"
                    class="!w-full"
                    placeholder="开始"
                  />
                </div>
                <div>
                  <div class="mb-1 text-xs text-slate-500">结束时间</div>
                  <el-date-picker
                    v-model="lim.endAt"
                    type="datetime"
                    value-format="YYYY-MM-DDTHH:mm:ss.SSS[Z]"
                    class="!w-full"
                    placeholder="结束"
                  />
                </div>
              </template>
            </div>
          </div>
        </div>

        <el-divider content-position="left">模型权限</el-divider>
        <el-form-item label="权限模式">
          <el-radio-group v-model="form.modelAccessMode">
            <el-radio-button
              v-for="m in modelAccessModes"
              :key="m.value"
              :value="m.value"
            >
              {{ m.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.modelAccessMode === 'GROUP'" label="模型分组">
          <el-select
            v-model="form.modelGroupKeys"
            multiple
            filterable
            allow-create
            default-first-option
            class="w-full"
            placeholder="输入厂商/分组键，如 openai、anthropic"
          >
            <el-option
              v-for="b in brandOptions"
              :key="b"
              :label="b"
              :value="b"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.modelAccessMode === 'SPECIFIC'" label="绑定模型">
          <el-select v-model="form.modelIds" multiple filterable class="w-full" placeholder="选择可用模型">
            <el-option
              v-for="m in allModels"
              :key="m.id"
              :label="`${m.displayName} (${m.name})`"
              :value="m.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.modelAccessMode === 'PREMIUM'" label="高级模型补充">
          <el-select v-model="form.modelIds" multiple filterable class="w-full" placeholder="可选：额外指定模型">
            <el-option
              v-for="m in allModels"
              :key="m.id"
              :label="`${m.displayName} (${m.name})`"
              :value="m.id"
            />
          </el-select>
          <div class="mt-1 text-xs text-slate-400">未绑定的模型将按单价阈值自动归入高级组</div>
        </el-form-item>

        <el-divider content-position="left">缓存计费策略</el-divider>
        <el-form-item label="策略">
          <el-radio-group v-model="form.cacheBilling">
            <el-radio-button
              v-for="c in cacheBillingModes"
              :key="c.value"
              :value="c.value"
            >
              {{ c.label }}
            </el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.cacheBilling === 'DISCOUNT_ON_HIT'" label="命中折扣">
          <el-input-number v-model="form.cacheDiscount" :min="0" :max="1" :step="0.1" :precision="2" />
          <span class="ml-2 text-xs text-slate-400">0.5 = 半价；1 = 全价</span>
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
import { computed, onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { modelsApi, plansApi } from '@/api'
import type { ModelItem, PlanItem, PlanLimitItem } from '@/types'

type LimitFormItem = {
  _key: string
  id?: string
  limitType: string
  value: number
  unit: string
  resetType: string
  resetTime: string
  startAt: string | null
  endAt: string | null
  enabled: boolean
  sortOrder: number
}

type CatalogItem = {
  type: string
  label: string
  unit: string
  defaultResetType?: string
  defaultResetTime?: string
  resetCycle?: string
  description: string
  sortOrder: number
}

type TemplateItem = {
  id: string
  name: string
  description: string
  monthlyPrice: number
  yearlyPrice: number
  badge?: string
  highlight?: boolean
  modelAccessMode?: string
  cacheBilling?: string
  limits?: Array<{
    limitType: string
    enabled: boolean
    value: number
    resetType?: string
    resetTime?: string
  }>
  quotas?: Record<string, { enabled: boolean; limitValue: number }>
}

const DEFAULT_CATALOG: CatalogItem[] = [
  { type: 'CREDIT', label: 'AI Credit', unit: 'USD', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: '统一美元额度', sortOrder: 10 },
  { type: 'REQUEST_MINUTE', label: '每分钟请求', unit: 'REQUEST', defaultResetType: 'none', description: 'RPM', sortOrder: 20 },
  { type: 'REQUEST_HOUR', label: '每小时请求', unit: 'REQUEST', defaultResetType: 'none', description: '每小时', sortOrder: 30 },
  { type: 'REQUEST_DAY', label: '每日请求', unit: 'REQUEST', defaultResetType: 'daily', defaultResetTime: '00:00 UTC', description: '每日', sortOrder: 40 },
  { type: 'REQUEST_MONTH', label: '每月请求', unit: 'REQUEST', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: '每月', sortOrder: 50 },
  { type: 'REQUEST', label: '请求次数', unit: 'REQUEST', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: '通用请求', sortOrder: 55 },
  { type: 'CONCURRENCY', label: '并发数量', unit: 'COUNT', defaultResetType: 'none', description: '并发', sortOrder: 60 },
  { type: 'IMAGE', label: '图片生成次数', unit: 'COUNT', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: '图片', sortOrder: 70 },
  { type: 'AUDIO_MINUTES', label: '音频分钟数', unit: 'MINUTE', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: '音频', sortOrder: 80 },
  { type: 'EMBEDDING', label: 'Embedding 额度', unit: 'COUNT', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: 'Embedding', sortOrder: 90 },
  { type: 'MODEL_CALLS', label: '模型调用次数', unit: 'COUNT', defaultResetType: 'monthly', defaultResetTime: '1 00:00 UTC', description: '总调用', sortOrder: 100 },
]

const DEFAULT_RESET = [
  { value: 'none', label: '不限 / 滑动窗口' },
  { value: 'once', label: '一次性' },
  { value: 'daily', label: '每日' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' },
  { value: 'custom', label: '自定义周期' },
]

const list = ref<PlanItem[]>([])
const allModels = ref<ModelItem[]>([])
const catalog = ref<CatalogItem[]>(DEFAULT_CATALOG)
const resetTypes = ref(DEFAULT_RESET)
const modelAccessModes = ref([
  { value: 'ALL', label: '全部模型' },
  { value: 'SPECIFIC', label: '指定模型' },
  { value: 'GROUP', label: '模型分组' },
  { value: 'PREMIUM', label: '高级模型组' },
])
const cacheBillingModes = ref([
  { value: 'NORMAL', label: '正常扣费' },
  { value: 'FREE_ON_HIT', label: '缓存命中免费' },
  { value: 'DISCOUNT_ON_HIT', label: '缓存命中折扣' },
])
const templates = ref<TemplateItem[]>([])
const loading = ref(false)
const saving = ref(false)
const visible = ref(false)
const subsVisible = ref(false)
const subsLoading = ref(false)
const subscribers = ref<any[]>([])
const subsPlanName = ref('')

let keySeq = 0
function nextKey() {
  keySeq += 1
  return `lim-${Date.now()}-${keySeq}`
}

const form = reactive({
  id: '',
  name: '',
  description: '',
  monthlyPrice: 0,
  yearlyPrice: 0,
  status: 'ACTIVE' as 'ACTIVE' | 'DISABLED',
  displayOrder: 100,
  modelAccessMode: 'SPECIFIC',
  modelGroupKeys: [] as string[],
  cacheBilling: 'FREE_ON_HIT',
  cacheDiscount: 0.5,
  highlight: false,
  badge: '',
  planType: 'PERSONAL' as 'PERSONAL' | 'WORKSPACE',
  stripePriceIdMonthly: '',
  stripePriceIdYearly: '',
  seatPrice: 0,
  includedSeats: 1,
  stripeSeatPriceId: '',
  modelIds: [] as string[],
  limits: [] as LimitFormItem[],
})

const brandOptions = computed(() => {
  const set = new Set<string>()
  for (const m of allModels.value) {
    if (m.brand) set.add(String(m.brand).toLowerCase())
  }
  return [...set].sort()
})

function catalogDesc(type: string) {
  return catalog.value.find((c) => c.type === type)?.description || ''
}

function unitLabel(unit?: string) {
  if (unit === 'USD') return 'USD'
  if (unit === 'REQUEST') return '次'
  if (unit === 'COUNT') return '次'
  if (unit === 'MINUTE') return '分钟'
  return unit || ''
}

function resetPlaceholder(resetType: string) {
  if (resetType === 'daily') return '00:00 UTC'
  if (resetType === 'weekly') return '1 00:00 UTC'
  if (resetType === 'monthly') return '1 00:00 UTC'
  if (resetType === 'yearly') return '1 00:00 UTC'
  return ''
}

function blankLimit(type = 'CREDIT'): LimitFormItem {
  const cat = catalog.value.find((c) => c.type === type) || catalog.value[0]
  return {
    _key: nextKey(),
    limitType: cat.type,
    value: 0,
    unit: cat.unit,
    resetType: cat.defaultResetType || cat.resetCycle || 'monthly',
    resetTime: cat.defaultResetTime || '',
    startAt: null,
    endAt: null,
    enabled: true,
    sortOrder: cat.sortOrder,
  }
}

function onLimitTypeChange(lim: LimitFormItem) {
  const cat = catalog.value.find((c) => c.type === lim.limitType)
  if (!cat) return
  lim.unit = cat.unit
  lim.resetType = cat.defaultResetType || cat.resetCycle || lim.resetType
  lim.resetTime = cat.defaultResetTime || lim.resetTime
  lim.sortOrder = cat.sortOrder
}

function addLimit() {
  form.limits.push(blankLimit('CREDIT'))
}

function removeLimit(idx: number) {
  form.limits.splice(idx, 1)
}

function featureLines(row: PlanItem): string[] {
  if (row.limitFeatures?.length) return row.limitFeatures
  if (row.quotaFeatures?.length) return row.quotaFeatures
  const limits = (row.limits || row.enabledLimits || []) as PlanLimitItem[]
  if (limits.length) {
    return limits
      .filter((i) => i.enabled !== false)
      .map((i) => {
        const cat = catalog.value.find((c) => c.type === i.limitType)
        const label = cat?.label || i.label || i.limitType
        const v = Number(i.value || 0)
        if (v <= 0) return `${label} 不限`
        if (i.unit === 'USD' || i.limitType === 'CREDIT') return `${label} $${v.toFixed(2)}`
        if (i.limitType === 'REQUEST_MINUTE') return `${label} ${Math.floor(v)}/分`
        if (i.limitType === 'REQUEST_HOUR') return `${label} ${Math.floor(v)}/时`
        if (i.unit === 'MINUTE') return `${label} ${v} 分钟`
        return `${label} ${Math.floor(v)}`
      })
  }
  const items = row.quotaItems || []
  if (items.length) {
    return items
      .filter((i) => i.enabled && !String(i.quotaType).startsWith('HOUR_') && i.quotaType !== 'TOKEN')
      .map((i) => {
        const v = Number(i.limitValue || 0)
        if (i.quotaType === 'CREDIT') return v > 0 ? `AI Credit $${v.toFixed(2)}` : 'AI Credit 不限'
        if (String(i.quotaType).includes('REQUEST')) return v > 0 ? `请求 ${Math.floor(v)}` : '请求不限'
        return `${i.quotaType} ${v || '不限'}`
      })
  }
  const lines: string[] = []
  if ((row.monthlyCredit || 0) > 0) lines.push(`AI Credit $${Number(row.monthlyCredit).toFixed(2)}/月`)
  if ((row.dailyRequests || 0) > 0) lines.push(`每日请求 ${row.dailyRequests}`)
  if ((row.monthlyRequests || 0) > 0) lines.push(`每月请求 ${row.monthlyRequests}`)
  return lines
}

function accessModeLabel(row: PlanItem) {
  const mode = row.modelAccessMode || (row.allowAllModels ? 'ALL' : 'SPECIFIC')
  return modelAccessModes.value.find((m) => m.value === mode)?.label || mode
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
  form.modelAccessMode = 'SPECIFIC'
  form.modelGroupKeys = []
  form.cacheBilling = 'FREE_ON_HIT'
  form.cacheDiscount = 0.5
  form.highlight = false
  form.badge = ''
  form.planType = 'PERSONAL'
  form.stripePriceIdMonthly = ''
  form.stripePriceIdYearly = ''
  form.seatPrice = 0
  form.includedSeats = 1
  form.stripeSeatPriceId = ''
  form.modelIds = []
  form.limits = []
}

function applyTemplate(t: TemplateItem) {
  form.name = t.name
  form.description = t.description || ''
  form.monthlyPrice = Number(t.monthlyPrice || 0)
  form.yearlyPrice = Number(t.yearlyPrice || 0)
  form.badge = t.badge || ''
  form.highlight = Boolean(t.highlight)
  form.modelAccessMode = t.modelAccessMode || 'SPECIFIC'
  form.cacheBilling = t.cacheBilling || 'FREE_ON_HIT'
  if (t.limits?.length) {
    form.limits = t.limits.map((l) => {
      const base = blankLimit(l.limitType)
      return {
        ...base,
        value: Number(l.value || 0),
        enabled: Boolean(l.enabled),
        resetType: l.resetType || base.resetType,
        resetTime: l.resetTime || base.resetTime,
      }
    })
  } else if (t.quotas) {
    form.limits = Object.entries(t.quotas)
      .filter(([k]) => k !== 'TOKEN' && !k.startsWith('HOUR_'))
      .map(([k, v]) => {
        const type =
          k === 'REQUEST_DAILY' ? 'REQUEST_DAY' : k === 'REQUEST_MONTHLY' ? 'REQUEST_MONTH' : k
        const base = blankLimit(type)
        return {
          ...base,
          value: Number(v.limitValue || 0),
          enabled: Boolean(v.enabled),
        }
      })
  }
  ElMessage.success(`已应用模板：${t.name}`)
}

async function load() {
  loading.value = true
  try {
    const [{ data: plans }, { data: models }, catalogRes] = await Promise.all([
      plansApi.adminList(),
      modelsApi.listAdmin(),
      plansApi.adminQuotaCatalog().catch(() => ({ data: null as any })),
    ])
    list.value = plans
    allModels.value = models
    if (catalogRes?.data?.catalog?.length) {
      catalog.value = catalogRes.data.catalog
    }
    if (catalogRes?.data?.resetTypes?.length) {
      resetTypes.value = catalogRes.data.resetTypes
    }
    if (catalogRes?.data?.modelAccessModes?.length) {
      modelAccessModes.value = catalogRes.data.modelAccessModes
    }
    if (catalogRes?.data?.cacheBillingModes?.length) {
      cacheBillingModes.value = catalogRes.data.cacheBillingModes
    }
    if (catalogRes?.data?.templates?.length) {
      templates.value = catalogRes.data.templates
    }
  } finally {
    loading.value = false
  }
}

function openCreate() {
  resetForm()
  form.limits = [blankLimit('CREDIT')]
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
  form.modelAccessMode =
    row.modelAccessMode || (row.allowAllModels ? 'ALL' : 'SPECIFIC')
  form.modelGroupKeys = Array.isArray(row.modelGroupKeys)
    ? row.modelGroupKeys.map(String)
    : []
  form.cacheBilling =
    row.cacheBilling || (row.cacheHitFree === false ? 'NORMAL' : 'FREE_ON_HIT')
  form.cacheDiscount = Number(row.cacheDiscount ?? 0.5)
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

  const rawLimits = (row.limits || []) as PlanLimitItem[]
  if (rawLimits.length) {
    form.limits = rawLimits.map((l) => ({
      _key: nextKey(),
      id: l.id,
      limitType: l.limitType,
      value: Number(l.value || 0),
      unit: l.unit || catalog.value.find((c) => c.type === l.limitType)?.unit || 'REQUEST',
      resetType: l.resetType || 'monthly',
      resetTime: l.resetTime || '',
      startAt: l.startAt || null,
      endAt: l.endAt || null,
      enabled: l.enabled !== false,
      sortOrder: Number(l.sortOrder || 100),
    }))
  } else {
    const items = row.quotaItems || []
    form.limits = items
      .filter((i) => i.quotaType !== 'TOKEN' && !String(i.quotaType).startsWith('HOUR_'))
      .map((i) => {
        const type =
          i.quotaType === 'REQUEST_DAILY'
            ? 'REQUEST_DAY'
            : i.quotaType === 'REQUEST_MONTHLY'
              ? 'REQUEST_MONTH'
              : i.quotaType
        const base = blankLimit(type)
        return {
          ...base,
          value: Number(i.limitValue || 0),
          enabled: Boolean(i.enabled),
          resetType: i.resetCycle === 'never' ? 'none' : i.resetCycle || base.resetType,
        }
      })
    if (!form.limits.length && (row.monthlyCredit || 0) > 0) {
      const c = blankLimit('CREDIT')
      c.value = Number(row.monthlyCredit)
      form.limits = [c]
    }
  }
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
      modelAccessMode: form.modelAccessMode,
      modelGroupKeys: form.modelGroupKeys,
      allowAllModels: form.modelAccessMode === 'ALL',
      cacheBilling: form.cacheBilling,
      cacheDiscount: form.cacheDiscount,
      cacheHitFree: form.cacheBilling === 'FREE_ON_HIT',
      highlight: form.highlight,
      badge: form.badge,
      modelIds:
        form.modelAccessMode === 'SPECIFIC' || form.modelAccessMode === 'PREMIUM'
          ? form.modelIds
          : [],
      limits: form.limits.map((l, i) => ({
        id: l.id,
        limitType: l.limitType,
        value: Number(l.value || 0),
        unit: l.unit,
        resetType: l.resetType,
        resetTime: l.resetTime || '',
        startAt: l.startAt,
        endAt: l.endAt,
        enabled: Boolean(l.enabled),
        sortOrder: l.sortOrder || (i + 1) * 10,
      })),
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