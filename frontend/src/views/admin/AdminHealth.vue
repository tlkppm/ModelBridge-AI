<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">模型健康中心</h2>
        <p class="text-sm text-slate-500">定时探测 · 延迟 / 成功率 · 多 Key 池 · 自动故障转移</p>
      </div>
      <div class="flex gap-2">
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" :loading="checking" @click="runCheck">立即检测</el-button>
      </div>
    </div>

    <!-- 公开异常事件 -->
    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-medium">公开异常事件</div>
          <div class="flex gap-2">
            <el-button size="small" @click="openCreate">手动创建</el-button>
            <el-button size="small" tag="a" href="/status" target="_blank">打开状态页</el-button>
          </div>
        </div>
      </template>
      <el-table :data="incidents" v-loading="loading" empty-text="暂无事件" max-height="420">
        <el-table-column prop="title" label="标题" min-width="180" show-overflow-tooltip />
        <el-table-column label="严重度" min-width="140">
          <template #default="{ row }">
            <el-tooltip
              :content="severityTooltip(row.severity)"
              placement="top"
              :show-after="200"
            >
              <span
                class="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium"
                :class="severityTagClass(row.severity)"
              >
                <el-icon :size="13">
                  <component :is="severityIcon(row.severity)" />
                </el-icon>
                {{ row.severityLabel || severityLabel(row.severity) }}
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="影响范围" min-width="120">
          <template #default="{ row }">
            <el-tooltip
              :content="impactScopeTooltip(row.impactScope)"
              placement="top"
              :show-after="200"
            >
              <span
                class="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium"
                :class="impactScopeTagClass(row.impactScope)"
              >
                <el-icon :size="13">
                  <component :is="impactScopeIcon(row.impactScope)" />
                </el-icon>
                {{ row.impactScopeLabel || impactScopeLabel(row.impactScope) }}
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="状态" min-width="140">
          <template #default="{ row }">
            <el-tooltip
              :content="statusTooltip(row.status)"
              placement="top"
              :show-after="200"
            >
              <span
                class="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium"
                :class="incidentStatusTagClass(row.status)"
              >
                <el-icon :size="13">
                  <component :is="incidentStatusIcon(row.status)" />
                </el-icon>
                {{ row.statusLabel || incidentStatusLabel(row.status) }}
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column prop="modelName" label="模型" min-width="120" show-overflow-tooltip />
        <el-table-column label="来源" width="90">
          <template #default="{ row }">
            <el-tooltip
              :content="row.source === 'manual' ? '管理员手动创建' : '健康检测自动创建'"
              placement="top"
              :show-after="200"
            >
              <span class="text-xs text-slate-600">
                {{ row.source === 'manual' ? '手动' : '自动' }}
              </span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="开始时间" min-width="160">
          <template #default="{ row }">{{ formatTime(row.startedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openIncidentDetail(row.id)">
              查看详情
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 模型状态表 -->
    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">模型状态</div>
      </template>
      <el-table :data="models" v-loading="loading" empty-text="暂无模型">
        <el-table-column label="模型" min-width="180">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <BrandLogo
                size="sm"
                :brand="row.brand || row.provider?.brand"
                :name="row.name || row.displayName"
              />
              <span>{{ row.displayName }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="name" label="调用名" min-width="120" />
        <el-table-column label="渠道" width="140">
          <template #default="{ row }">
            <div class="flex items-center gap-1">
              <BrandLogo size="sm" :brand="row.provider?.brand" :name="row.provider?.name" />
              <span>{{ row.provider?.name || '-' }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag :type="statusType(row.modelStatus?.currentStatus)" size="small" effect="light">
              {{ statusText(row.modelStatus?.currentStatus) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="健康分" width="90">
          <template #default="{ row }">
            <span :class="scoreClass(row.modelStatus?.healthScore)">
              {{ row.modelStatus?.healthScore ?? '-' }}
            </span>
          </template>
        </el-table-column>
        <el-table-column label="有效成功率" width="110">
          <template #default="{ row }">
            {{
              row.modelStatus?.effectiveSuccessRate != null
                ? `${row.modelStatus.effectiveSuccessRate}%`
                : row.modelStatus
                  ? `${row.modelStatus.availability}%`
                  : '-'
            }}
          </template>
        </el-table-column>
        <el-table-column label="分层探测" width="150">
          <template #default="{ row }">
            <div class="flex flex-wrap gap-1 text-[11px]">
              <el-tag size="small" :type="row.modelStatus?.layer1Ok ? 'success' : 'info'" effect="plain">
                连接
              </el-tag>
              <el-tag size="small" :type="row.modelStatus?.layer2Ok ? 'success' : 'info'" effect="plain">
                协议
              </el-tag>
              <el-tag size="small" :type="row.modelStatus?.layer3Ok ? 'success' : 'danger'" effect="plain">
                生成
              </el-tag>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="延迟" width="100">
          <template #default="{ row }">
            {{ row.modelStatus?.averageLatency ? `${row.modelStatus.averageLatency}ms` : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="HTTP成功率" width="100">
          <template #default="{ row }">
            {{ row.modelStatus ? `${row.modelStatus.availability}%` : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="连续失败" width="90">
          <template #default="{ row }">{{ row.modelStatus?.consecutiveFailures ?? 0 }}</template>
        </el-table-column>
        <el-table-column label="错误类型" width="130" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag
              v-if="row.modelStatus?.lastErrorType"
              size="small"
              :type="errorTypeTag(row.modelStatus.lastErrorType)"
              effect="light"
            >
              {{ errorTypeLabel(row.modelStatus.lastErrorType) }}
            </el-tag>
            <span v-else class="text-slate-400">—</span>
          </template>
        </el-table-column>
        <el-table-column label="最近检测" min-width="160">
          <template #default="{ row }">
            {{ row.modelStatus?.lastCheck ? formatTime(row.modelStatus.lastCheck) : '-' }}
          </template>
        </el-table-column>
        <el-table-column label="最近错误" min-width="180" show-overflow-tooltip>
          <template #default="{ row }">{{ row.modelStatus?.lastError || '-' }}</template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- Key 健康池 -->
    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">渠道 Key 健康池</div>
      </template>
      <el-table :data="providerKeys" v-loading="loading" empty-text="暂无 Key 池数据">
        <el-table-column label="渠道" width="140">
          <template #default="{ row }">{{ row.provider?.name || '-' }}</template>
        </el-table-column>
        <el-table-column prop="name" label="Key 名称" width="120" />
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.status === 'ACTIVE' ? 'success' : 'info'" size="small">
              {{ row.status }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="隔离" width="90">
          <template #default="{ row }">
            <el-tag :type="row.isolated ? 'danger' : 'success'" size="small">
              {{ row.isolated ? '已隔离' : '正常' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="consecutiveFailures" label="连续失败" width="100" />
        <el-table-column label="延迟" width="90">
          <template #default="{ row }">{{ row.lastLatency ? `${row.lastLatency}ms` : '-' }}</template>
        </el-table-column>
        <el-table-column label="成功/失败" width="110">
          <template #default="{ row }">{{ row.successCount }}/{{ row.failCount }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.isolated"
              link
              type="primary"
              @click="restoreKey(row)"
            >
              解除隔离
            </el-button>
            <span v-else class="text-xs text-slate-400">-</span>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <div class="grid gap-4 lg:grid-cols-2">
      <!-- 检测日志 -->
      <el-card shadow="never" class="rounded-2xl">
        <template #header>
          <div class="font-medium">检测日志</div>
        </template>
        <el-table :data="logs" height="360" empty-text="暂无日志">
          <el-table-column label="模型" min-width="120">
            <template #default="{ row }">{{ row.model?.displayName || row.model?.name }}</template>
          </el-table-column>
          <el-table-column label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="statusType(row.status)" size="small">{{ statusText(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="延迟" width="80">
            <template #default="{ row }">{{ row.responseTime }}ms</template>
          </el-table-column>
          <el-table-column prop="errorMessage" label="错误" min-width="140" show-overflow-tooltip />
          <el-table-column label="时间" width="150">
            <template #default="{ row }">{{ formatTime(row.checkedAt) }}</template>
          </el-table-column>
        </el-table>
      </el-card>

      <!-- 系统通知 -->
      <el-card shadow="never" class="rounded-2xl">
        <template #header>
          <div class="font-medium">异常通知</div>
        </template>
        <div class="max-h-[360px] space-y-2 overflow-y-auto">
          <div
            v-for="n in notifications"
            :key="n.id"
            class="rounded-xl border border-slate-100 px-3 py-2"
            :class="n.read ? 'opacity-60' : ''"
          >
            <div class="flex items-start justify-between gap-2">
              <div>
                <div class="text-sm font-medium text-slate-800">
                  <el-tag :type="levelType(n.level)" size="small" class="mr-1">{{ n.level }}</el-tag>
                  {{ n.title }}
                </div>
                <div class="mt-1 text-xs leading-5 text-slate-500">{{ n.message }}</div>
                <div class="mt-1 text-xs text-slate-400">{{ formatTime(n.createdAt) }}</div>
              </div>
              <el-button v-if="!n.read" link type="primary" size="small" @click="markRead(n.id)">
                已读
              </el-button>
            </div>
          </div>
          <div v-if="notifications.length === 0" class="py-10 text-center text-sm text-slate-400">
            暂无通知
          </div>
        </div>
      </el-card>
    </div>

    <el-dialog v-model="createVisible" title="手动创建异常事件" width="480px">
      <el-form label-width="88px">
        <el-form-item label="标题">
          <el-input v-model="createForm.title" placeholder="例如：Claude 服务异常" />
        </el-form-item>
        <el-form-item label="模型名">
          <el-input v-model="createForm.modelName" placeholder="可选，调用名" />
        </el-form-item>
        <el-form-item label="严重度">
          <el-select v-model="createForm.severity" class="w-full">
            <el-option label="Critical" value="CRITICAL" />
            <el-option label="Major" value="MAJOR" />
            <el-option label="Minor" value="MINOR" />
            <el-option label="Low" value="LOW" />
          </el-select>
        </el-form-item>
        <el-form-item label="影响范围">
          <el-select v-model="createForm.impactScope" class="w-full">
            <el-option label="全部用户" value="all" />
            <el-option label="部分用户" value="partial" />
            <el-option label="少量用户" value="few" />
          </el-select>
        </el-form-item>
        <el-form-item label="用户说明">
          <el-input
            v-model="createForm.userMessage"
            type="textarea"
            :rows="3"
            placeholder="展示给用户的友好说明"
          />
        </el-form-item>
        <el-form-item label="技术描述">
          <el-input v-model="createForm.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="submitCreate">创建</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="updateVisible" title="更新事件状态" width="480px">
      <el-form label-width="88px">
        <el-form-item label="状态">
          <el-select v-model="updateForm.status" class="w-full">
            <el-option label="Investigating · 调查中" value="investigating" />
            <el-option label="Identified · 已定位" value="identified" />
            <el-option label="Monitoring · 恢复观察" value="monitoring" />
            <el-option label="Resolved · 已恢复" value="resolved" />
          </el-select>
        </el-form-item>
        <el-form-item label="更新说明">
          <el-input v-model="updateForm.message" type="textarea" :rows="3" placeholder="对外公告更新" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="updateVisible = false">取消</el-button>
        <el-button type="primary" :loading="updating" @click="submitUpdate">保存</el-button>
      </template>
    </el-dialog>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">状态订阅</div>
      </template>
      <el-table :data="subscriptions" v-loading="loading" empty-text="暂无订阅" max-height="280">
        <el-table-column prop="channel" label="渠道" width="100" />
        <el-table-column prop="target" label="目标" min-width="200" show-overflow-tooltip />
        <el-table-column label="状态" width="90">
          <template #default="{ row }">
            {{ row.active ? '启用' : '停用' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="100">
          <template #default="{ row }">
            <el-button link type="primary" @click="toggleSub(row)">
              {{ row.active ? '停用' : '启用' }}
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import {
  CircleCheckFilled,
  InfoFilled,
  Loading,
  Search,
  User,
  UserFilled,
  Warning,
  WarningFilled,
} from '@element-plus/icons-vue'
import { healthApi, providersApi } from '@/api'
import { toastSuccess } from '@/utils/toast'
import BrandLogo from '@/components/BrandLogo.vue'

const loading = ref(false)
const checking = ref(false)
const creating = ref(false)
const updating = ref(false)
const createVisible = ref(false)
const updateVisible = ref(false)
const models = ref<any[]>([])
const logs = ref<any[]>([])
const notifications = ref<any[]>([])
const providerKeys = ref<any[]>([])
const incidents = ref<any[]>([])
const subscriptions = ref<any[]>([])
const createForm = reactive({
  title: '',
  modelName: '',
  severity: 'MINOR',
  impactScope: 'partial',
  userMessage: '',
  description: '',
})
const updateForm = reactive({
  id: '',
  status: 'monitoring',
  message: '',
})
let timer: ReturnType<typeof setInterval> | null = null

function statusText(s?: string) {
  if (s === 'HEALTHY') return '正常'
  if (s === 'DEGRADED') return '降级'
  if (s === 'OFFLINE') return '离线'
  return '未知'
}

function statusType(s?: string) {
  if (s === 'HEALTHY') return 'success'
  if (s === 'DEGRADED') return 'warning'
  if (s === 'OFFLINE') return 'danger'
  return 'info'
}

function levelType(level: string) {
  if (level === 'error') return 'danger'
  if (level === 'warning') return 'warning'
  return 'info'
}

function severityType(s: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'danger'
  if (v === 'MAJOR' || v === 'HIGH') return 'warning'
  if (v === 'LOW') return 'info'
  return 'info'
}

function severityLabel(s?: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'Critical'
  if (v === 'MAJOR' || v === 'HIGH') return 'Major'
  if (v === 'MINOR' || v === 'MEDIUM') return 'Minor'
  if (v === 'LOW') return 'Low'
  return s || '—'
}

function severityTooltip(s?: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'Critical：服务不可用，影响广泛'
  if (v === 'MAJOR' || v === 'HIGH') return 'Major：核心能力受损，需优先处理'
  if (v === 'MINOR' || v === 'MEDIUM') return 'Minor：可感知异常，部分体验受影响'
  if (v === 'LOW') return 'Low：轻微波动，影响有限'
  return '严重度等级'
}

function severityTagClass(s?: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'bg-rose-100 text-rose-800'
  if (v === 'MAJOR' || v === 'HIGH') return 'bg-orange-100 text-orange-800'
  if (v === 'MINOR' || v === 'MEDIUM') return 'bg-amber-100 text-amber-800'
  if (v === 'LOW') return 'bg-slate-100 text-slate-600'
  return 'bg-slate-100 text-slate-600'
}

function severityIcon(s?: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return WarningFilled
  if (v === 'MAJOR' || v === 'HIGH') return Warning
  if (v === 'LOW') return InfoFilled
  return Warning
}

function impactScopeLabel(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'all') return '全部用户'
  if (v === 'few') return '少量用户'
  return '部分用户'
}

function impactScopeTooltip(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'all') return '全部用户：所有调用方均可能受影响'
  if (v === 'few') return '少量用户：仅少数请求或用户受影响'
  return '部分用户：部分请求或用户群体受影响'
}

function impactScopeTagClass(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'all') return 'bg-rose-50 text-rose-700'
  if (v === 'few') return 'bg-slate-100 text-slate-600'
  return 'bg-sky-50 text-sky-700'
}

function impactScopeIcon(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'all') return UserFilled
  if (v === 'few') return User
  return User
}

function incidentStatusLabel(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'resolved') return 'Resolved'
  if (v === 'monitoring') return 'Monitoring'
  if (v === 'identified') return 'Identified'
  return 'Investigating'
}

function statusTooltip(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'resolved') return 'Resolved · 已恢复：事件已关闭'
  if (v === 'monitoring') return 'Monitoring · 恢复观察：修复后持续观察'
  if (v === 'identified') return 'Identified · 已定位：根因已确认'
  return 'Investigating · 调查中：正在排查问题'
}

function incidentStatusTagClass(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'resolved') return 'bg-emerald-100 text-emerald-800'
  if (v === 'monitoring') return 'bg-amber-100 text-amber-800'
  if (v === 'identified') return 'bg-orange-100 text-orange-800'
  return 'bg-rose-100 text-rose-800'
}

function incidentStatusIcon(s?: string) {
  const v = (s || '').toLowerCase()
  if (v === 'resolved') return CircleCheckFilled
  if (v === 'monitoring') return Loading
  if (v === 'identified') return WarningFilled
  return Search
}

function openIncidentDetail(id: string) {
  window.open(`/incidents/${id}`, '_blank')
}

function scoreClass(score?: number | null) {
  if (score == null) return 'text-slate-400'
  if (score >= 80) return 'font-semibold text-emerald-600'
  if (score >= 50) return 'font-semibold text-amber-600'
  return 'font-semibold text-rose-600'
}

function errorTypeLabel(t?: string) {
  const map: Record<string, string> = {
    invalid_api_key: 'API Key 无效',
    insufficient_quota: '余额不足',
    rate_limit: '限流',
    model_not_found: '模型不存在',
    context_length_exceeded: '上下文超限',
    server_error: '服务器错误',
    timeout: '超时',
    network_error: '网络错误',
    empty_response: '空响应',
    provider_disabled: '渠道禁用',
    upstream_error: '上游错误',
  }
  return (t && map[t]) || t || '—'
}

function errorTypeTag(t?: string) {
  if (!t) return 'info'
  if (['invalid_api_key', 'insufficient_quota', 'server_error', 'network_error'].includes(t)) {
    return 'danger'
  }
  if (['rate_limit', 'timeout', 'empty_response', 'model_not_found'].includes(t)) {
    return 'warning'
  }
  return 'info'
}

function formatTime(v: string) {
  return new Date(v).toLocaleString()
}

function openCreate() {
  createForm.title = ''
  createForm.modelName = ''
  createForm.severity = 'MINOR'
  createForm.impactScope = 'partial'
  createForm.userMessage = ''
  createForm.description = ''
  createVisible.value = true
}

async function submitCreate() {
  if (!createForm.title.trim()) return
  creating.value = true
  try {
    await healthApi.createIncident({
      title: createForm.title,
      modelName: createForm.modelName,
      severity: createForm.severity,
      impactScope: createForm.impactScope,
      userMessage: createForm.userMessage,
      description: createForm.description,
      status: 'investigating',
    })
    toastSuccess('事件已创建')
    createVisible.value = false
    await load()
  } finally {
    creating.value = false
  }
}

async function resolveIncident(id: string) {
  await healthApi.resolveIncident(id, '管理员手动标记恢复')
  toastSuccess('已标记恢复')
  await load()
}

function openUpdate(row: any) {
  updateForm.id = row.id
  updateForm.status = row.status === 'resolved' ? 'monitoring' : row.status
  updateForm.message = ''
  updateVisible.value = true
}

async function submitUpdate() {
  if (!updateForm.id || !updateForm.message.trim()) return
  updating.value = true
  try {
    await healthApi.addIncidentUpdate(updateForm.id, {
      message: updateForm.message,
      status: updateForm.status,
    })
    toastSuccess('事件已更新')
    updateVisible.value = false
    await load()
  } finally {
    updating.value = false
  }
}

async function toggleSub(row: any) {
  await healthApi.setSubscriptionActive(row.id, !row.active)
  toastSuccess(row.active ? '已停用' : '已启用')
  await load()
}

async function load() {
  loading.value = true
  try {
    const [{ data }, subsRes] = await Promise.all([
      healthApi.adminList(),
      healthApi.adminSubscriptions().catch(() => ({ data: [] })),
    ])
    models.value = data.models || []
    logs.value = data.logs || []
    notifications.value = data.notifications || []
    providerKeys.value = data.providerKeys || []
    incidents.value = data.incidents?.items || []
    subscriptions.value = Array.isArray(subsRes.data) ? subsRes.data : []
  } finally {
    loading.value = false
  }
}

async function runCheck() {
  checking.value = true
  try {
    await healthApi.runCheck()
    toastSuccess('检测完成')
    await load()
  } finally {
    checking.value = false
  }
}

async function markRead(id: string) {
  await healthApi.markRead(id)
  await load()
}

async function restoreKey(row: { id: string; providerId: string }) {
  await providersApi.updateKey(row.providerId, row.id, { isolated: false, status: 'ACTIVE' })
  toastSuccess('已解除隔离')
  await load()
}

onMounted(() => {
  load()
  timer = setInterval(load, 30000)
})

onUnmounted(() => {
  if (timer) clearInterval(timer)
})
</script>