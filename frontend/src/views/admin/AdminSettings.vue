<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">系统设置中心</h2>
        <p class="text-sm text-slate-500">无需改代码即可调整平台运行规则</p>
      </div>
      <div class="flex gap-2">
        <el-button :loading="loading" @click="load">刷新</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存当前分组</el-button>
      </div>
    </div>

    <el-alert
      v-if="activeGroup === 'user'"
      type="info"
      :closable="false"
      show-icon
      class="rounded-xl"
      title="注册与邀请码"
      description="邀请码生效条件：① register_mode=仅邀请码 ② 或 开放注册 + invite_code_required=开。只关 invite_code_required 时会同步把 register_mode 改为 OPEN。保存后请刷新注册页验证。邀请码在「邀请码管理」创建。"
    />
    <el-alert
      v-if="activeGroup === 'security'"
      type="info"
      :closable="false"
      show-icon
      class="rounded-xl"
      title="安全与人机验证"
      description="Turnstile：开启 captcha_enabled 后按 captcha_mode 生效（ALWAYS 始终 / RISK_BASED 风险触发）。Secret 加密存储，保存时留空或 *** 表示不改。下方可测连通性。"
    />
    <el-alert
      v-if="activeGroup === 'billing'"
      type="info"
      :closable="false"
      show-icon
      class="rounded-xl"
      title="充值开关"
      description="recharge_enabled 也可在「充值协议」页一键开关（含协议/渠道前置校验）。建议先发布充值协议再开启。"
    />

    <el-card
      v-if="activeGroup === 'security'"
      shadow="never"
      class="rounded-2xl"
    >
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-medium">验证码状态</div>
          <div class="flex gap-2">
            <el-button size="small" :loading="captchaLoading" @click="loadCaptchaStatus">
              刷新
            </el-button>
            <el-button size="small" type="primary" :loading="captchaTesting" @click="testCaptcha">
              测试连通
            </el-button>
            <el-button size="small" type="danger" plain :loading="captchaDisabling" @click="disableCaptcha">
              一键关闭
            </el-button>
          </div>
        </div>
      </template>
      <div v-if="captchaStatus" class="grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
        <div>模式：{{ captchaStatus.captchaMode }} · 启用 {{ captchaStatus.captchaEnabled ? '是' : '否' }}</div>
        <div>提供商：{{ captchaStatus.provider }}</div>
        <div>Site Key：{{ captchaStatus.siteKey || '未配置' }}</div>
        <div>
          Secret：{{ captchaStatus.secretConfigured ? '已配置' : '未配置' }} ·
          {{ captchaStatus.connection }}
        </div>
      </div>
      <p v-if="captchaTestMsg" class="mt-2 text-xs text-slate-500">{{ captchaTestMsg }}</p>
    </el-card>

    <el-tabs v-model="activeGroup" @tab-change="onGroupChange">
      <el-tab-pane
        v-for="g in groups"
        :key="g.id"
        :label="g.label"
        :name="g.id"
      />
    </el-tabs>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="items" v-loading="loading" empty-text="暂无配置">
        <el-table-column prop="key" label="键" min-width="180" />
        <el-table-column prop="description" label="说明" min-width="200" show-overflow-tooltip />
        <el-table-column label="值" min-width="280">
          <template #default="{ row }">
            <el-select
              v-if="row.key === 'register_mode'"
              v-model="row.value"
              class="w-full"
              placeholder="选择注册模式"
              @change="onRegisterModeChange"
            >
              <el-option label="开放注册（OPEN）" value="OPEN" />
              <el-option label="仅邀请码注册（INVITE_ONLY）" value="INVITE_ONLY" />
              <el-option label="关闭注册（CLOSE）" value="CLOSE" />
              <el-option label="审核注册（REVIEW）" value="REVIEW" />
            </el-select>
            <el-select
              v-else-if="row.key === 'captcha_mode'"
              v-model="row.value"
              class="w-full"
              @change="onCaptchaModeChange"
            >
              <el-option label="关闭（OFF）" value="OFF" />
              <el-option label="始终校验（ALWAYS）" value="ALWAYS" />
              <el-option label="风险触发（RISK_BASED）" value="RISK_BASED" />
            </el-select>
            <el-select
              v-else-if="row.key === 'captcha_provider'"
              v-model="row.value"
              class="w-full"
            >
              <el-option label="Cloudflare Turnstile" value="cloudflare_turnstile" />
              <el-option label="Google reCAPTCHA（预留）" value="google_recaptcha" />
            </el-select>
            <el-switch
              v-else-if="row.key === 'invite_code_required'"
              :model-value="isTrue(row.value)"
              @change="onInviteRequiredChange"
            />
            <el-switch
              v-else-if="row.key === 'captcha_enabled'"
              :model-value="isTrue(row.value)"
              @change="onCaptchaEnabledChange"
            />
            <el-switch
              v-else-if="row.type === 'boolean'"
              :model-value="isTrue(row.value)"
              @change="(v: boolean | string | number) => (row.value = v ? 'true' : 'false')"
            />
            <el-input-number
              v-else-if="row.type === 'number'"
              v-model="row.numValue"
              class="w-full"
              @change="() => (row.value = String(row.numValue ?? 0))"
            />
            <el-input
              v-else-if="row.key.includes('pass') || row.key.includes('secret')"
              v-model="row.value"
              type="password"
              show-password
            />
            <el-input v-else v-model="row.value" type="textarea" :rows="1" />
          </template>
        </el-table-column>
        <el-table-column prop="type" label="类型" width="90" />
      </el-table>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header><div class="font-medium">配置变更日志</div></template>
      <el-table :data="logs" max-height="280" empty-text="暂无日志">
        <el-table-column prop="settingKey" label="配置项" min-width="160" />
        <el-table-column prop="oldValue" label="旧值" min-width="140" show-overflow-tooltip />
        <el-table-column prop="newValue" label="新值" min-width="140" show-overflow-tooltip />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { captchaApi, settingsApi } from '@/api'
import { toastError, toastSuccess } from '@/utils/toast'

type SettingRow = {
  key: string
  value: string
  type: string
  description: string
  group: string
  numValue?: number
}

const loading = ref(false)
const saving = ref(false)
const activeGroup = ref('general')
const groups = ref<Array<{ id: string; label: string }>>([])
const items = ref<SettingRow[]>([])
const logs = ref<any[]>([])

const captchaLoading = ref(false)
const captchaTesting = ref(false)
const captchaDisabling = ref(false)
const captchaStatus = ref<{
  captchaEnabled: boolean
  captchaMode: string
  provider: string
  siteKey: string
  secretConfigured: boolean
  configured: boolean
  connection: string
} | null>(null)
const captchaTestMsg = ref('')

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function isTrue(v: string) {
  const s = String(v || '').toLowerCase()
  return s === 'true' || s === '1' || s === 'yes' || s === 'on'
}

function findRow(key: string) {
  return items.value.find((i) => i.key === key)
}

/** 关邀请码开关 → 同步开放注册；开仅邀请码模式 → 同步打开开关 */
function onInviteRequiredChange(v: boolean | string | number) {
  const on = Boolean(v)
  const inviteRow = findRow('invite_code_required')
  const modeRow = findRow('register_mode')
  if (inviteRow) inviteRow.value = on ? 'true' : 'false'
  if (!on && modeRow && String(modeRow.value).toUpperCase().includes('INVITE')) {
    modeRow.value = 'OPEN'
  }
}

function onRegisterModeChange(v: string) {
  const mode = String(v || '').toUpperCase()
  const inviteRow = findRow('invite_code_required')
  if (!inviteRow) return
  if (mode.includes('INVITE')) inviteRow.value = 'true'
}

function onCaptchaEnabledChange(v: boolean | string | number) {
  const on = Boolean(v)
  const en = findRow('captcha_enabled')
  const mode = findRow('captcha_mode')
  if (en) en.value = on ? 'true' : 'false'
  if (!on && mode) mode.value = 'OFF'
  if (on && mode && String(mode.value).toUpperCase() === 'OFF') {
    mode.value = 'RISK_BASED'
  }
}

function onCaptchaModeChange(v: string) {
  const mode = String(v || '').toUpperCase()
  const en = findRow('captcha_enabled')
  if (!en) return
  en.value = mode === 'OFF' ? 'false' : 'true'
}

function normalize(rows: any[]): SettingRow[] {
  return rows.map((r) => {
    let value = String(r.value ?? '')
    // 注册模式统一大写枚举
    if (r.key === 'register_mode') {
      const u = value.trim().toUpperCase().replace(/[\s-]+/g, '_')
      if (u.includes('INVITE') || value.includes('邀请')) value = 'INVITE_ONLY'
      else if (u === 'CLOSED' || u === 'OFF' || value.includes('关闭')) value = 'CLOSE'
      else if (u.includes('REVIEW') || value.includes('审核')) value = 'REVIEW'
      else if (!value || u === 'OPEN' || value.includes('开放')) value = 'OPEN'
      else value = u
    }
    if (r.key === 'captcha_mode') {
      const u = value.trim().toUpperCase()
      if (u === 'ALWAYS' || u === 'OFF' || u === 'RISK_BASED') value = u
      else value = 'RISK_BASED'
    }
    return {
      ...r,
      value,
      numValue: r.type === 'number' ? Number(r.value || 0) : undefined,
    }
  })
}

async function loadCaptchaStatus() {
  captchaLoading.value = true
  try {
    const { data } = await captchaApi.adminStatus()
    captchaStatus.value = data
  } catch {
    captchaStatus.value = null
  } finally {
    captchaLoading.value = false
  }
}

async function testCaptcha() {
  captchaTesting.value = true
  captchaTestMsg.value = ''
  try {
    const { data } = await captchaApi.test()
    captchaTestMsg.value = data.message || (data.ok ? '连通正常' : '异常')
    toastSuccess(captchaTestMsg.value)
    await loadCaptchaStatus()
  } catch (e: any) {
    const msg = e?.response?.data?.message || e?.message || '测试失败'
    captchaTestMsg.value = String(msg)
    toastError(captchaTestMsg.value)
  } finally {
    captchaTesting.value = false
  }
}

async function disableCaptcha() {
  captchaDisabling.value = true
  try {
    const { data } = await captchaApi.disable()
    captchaStatus.value = data as any
    toastSuccess('验证码已关闭')
    if (activeGroup.value === 'security') await load()
  } finally {
    captchaDisabling.value = false
  }
}

async function load() {
  loading.value = true
  try {
    const [{ data }, logRes] = await Promise.all([
      settingsApi.list(activeGroup.value),
      settingsApi.logs(40),
    ])
    groups.value = (data.groups as any)?.length
      ? (data.groups as any).map((g: any) => ({
          id: g.id || g.key,
          label: g.label,
        }))
      : [
          { id: 'general', label: '基础' },
          { id: 'user', label: '用户' },
          { id: 'api', label: 'API' },
          { id: 'security', label: '安全' },
          { id: 'billing', label: '计费' },
        ]
    items.value = normalize(data.items || [])
    logs.value = logRes.data as any
    if (activeGroup.value === 'security') {
      await loadCaptchaStatus()
    }
  } finally {
    loading.value = false
  }
}

async function onGroupChange() {
  await load()
}

async function save() {
  saving.value = true
  try {
    // 保存前再归一化一次，避免只改开关未联动模式
    const inviteRow = findRow('invite_code_required')
    const modeRow = findRow('register_mode')
    if (inviteRow && !isTrue(inviteRow.value) && modeRow) {
      const m = String(modeRow.value || '').toUpperCase()
      if (m.includes('INVITE')) modeRow.value = 'OPEN'
    }
    if (modeRow && String(modeRow.value).toUpperCase().includes('INVITE') && inviteRow) {
      inviteRow.value = 'true'
    }

    // captcha_enabled 与 captcha_mode 双向归一，避免只开开关/只改模式导致语义分裂
    const captchaEn = findRow('captcha_enabled')
    const captchaMode = findRow('captcha_mode')
    if (captchaMode && captchaEn) {
      const mode = String(captchaMode.value || '').toUpperCase()
      if (mode === 'OFF') {
        captchaEn.value = 'false'
      } else if (!isTrue(captchaEn.value)) {
        // 选了 ALWAYS/RISK_BASED 但开关关着 → 自动打开
        captchaEn.value = 'true'
      }
    }

    await settingsApi.save(
      items.value.map((i) => ({
        key: i.key,
        value: i.type === 'number' ? String(i.numValue ?? i.value) : i.value,
      })),
    )
    toastSuccess('设置已保存')
    await load()
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>