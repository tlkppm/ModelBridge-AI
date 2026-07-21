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
      <el-table :data="incidents" v-loading="loading" empty-text="暂无事件" max-height="360">
        <el-table-column prop="title" label="标题" min-width="160" show-overflow-tooltip />
        <el-table-column label="严重度" width="100">
          <template #default="{ row }">
            <el-tag size="small" :type="severityType(row.severity)">
              {{ row.severityLabel || row.severity }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">{{ row.statusLabel || row.status }}</template>
        </el-table-column>
        <el-table-column prop="modelName" label="模型" width="120" show-overflow-tooltip />
        <el-table-column label="来源" width="80">
          <template #default="{ row }">{{ row.source === 'manual' ? '手动' : '自动' }}</template>
        </el-table-column>
        <el-table-column label="开始" width="150">
          <template #default="{ row }">{{ formatTime(row.startedAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="160" fixed="right">
          <template #default="{ row }">
            <el-button
              v-if="row.status !== 'resolved'"
              link
              type="primary"
              @click="resolveIncident(row.id)"
            >
              标记恢复
            </el-button>
            <span v-else class="text-xs text-slate-400">已关闭</span>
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
            <el-option label="低" value="LOW" />
            <el-option label="中" value="MEDIUM" />
            <el-option label="高" value="HIGH" />
            <el-option label="严重" value="CRITICAL" />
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
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, reactive, ref } from 'vue'
import { healthApi, providersApi } from '@/api'
import { toastSuccess } from '@/utils/toast'
import BrandLogo from '@/components/BrandLogo.vue'

const loading = ref(false)
const checking = ref(false)
const creating = ref(false)
const createVisible = ref(false)
const models = ref<any[]>([])
const logs = ref<any[]>([])
const notifications = ref<any[]>([])
const providerKeys = ref<any[]>([])
const incidents = ref<any[]>([])
const createForm = reactive({
  title: '',
  modelName: '',
  severity: 'MEDIUM',
  userMessage: '',
  description: '',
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
  if (s === 'CRITICAL' || s === 'HIGH') return 'danger'
  if (s === 'MEDIUM') return 'warning'
  return 'info'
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
  createForm.severity = 'MEDIUM'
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
      userMessage: createForm.userMessage,
      description: createForm.description,
      status: 'investigating',
      impactScope: 'partial',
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

async function load() {
  loading.value = true
  try {
    const { data } = await healthApi.adminList()
    models.value = data.models || []
    logs.value = data.logs || []
    notifications.value = data.notifications || []
    providerKeys.value = data.providerKeys || []
    incidents.value = data.incidents?.items || []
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