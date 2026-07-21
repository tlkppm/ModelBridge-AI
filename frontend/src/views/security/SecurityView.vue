<template>
  <div class="space-y-4">
    <div>
      <h2 class="text-lg font-semibold">安全中心</h2>
      <p class="text-sm text-slate-500">
        两步验证 · 修改密码 · 登录设备 · 登录历史
      </p>
    </div>

    <el-alert
      v-if="forceMode"
      type="warning"
      :closable="false"
      show-icon
      class="rounded-xl"
      title="管理员要求您必须修改密码后才能继续使用"
    />

    <!-- 两步验证 -->
    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-medium">两步验证（TOTP）</div>
          <el-tag :type="tfEnabled ? 'success' : 'info'" size="small">
            {{ tfEnabled ? '已开启' : '未开启' }}
          </el-tag>
        </div>
      </template>

      <div v-loading="tfLoading" class="space-y-4">
        <p class="text-sm text-slate-500">
          使用 Google Authenticator、Microsoft Authenticator 或 1Password 等应用扫描二维码。开启后登录需额外输入 6 位动态码。
        </p>

        <div v-if="tfEnabled" class="flex flex-wrap items-center gap-3">
          <span class="text-sm text-slate-600">
            剩余备份码：
            <strong>{{ tfBackupRemaining }}</strong>
          </span>
          <el-button size="small" @click="openRegen">重新生成备份码</el-button>
          <el-button size="small" type="danger" plain @click="openDisable">关闭两步验证</el-button>
        </div>

        <div v-else-if="!setup" class="flex gap-2">
          <el-button type="primary" :loading="setupLoading" @click="startSetup">
            开启两步验证
          </el-button>
        </div>

        <!-- 绑定流程 -->
        <div v-if="setup && !tfEnabled" class="grid gap-4 md:grid-cols-[200px_1fr]">
          <div class="flex flex-col items-center rounded-xl border border-slate-100 bg-slate-50 p-3">
            <img
              v-if="setup.qrUrl"
              :src="setup.qrUrl"
              alt="2FA QR"
              class="h-44 w-44 rounded-lg bg-white object-contain"
            />
            <p class="mt-2 text-center text-xs text-slate-400">扫描二维码</p>
          </div>
          <div class="space-y-3">
            <div>
              <div class="mb-1 text-xs font-medium text-slate-500">手动输入密钥</div>
              <div class="flex items-center gap-2">
                <code class="flex-1 break-all rounded-lg bg-slate-100 px-3 py-2 text-sm">
                  {{ setup.secret }}
                </code>
                <el-button size="small" @click="copyText(setup.secret)">复制</el-button>
              </div>
            </div>
            <el-form label-position="top" @submit.prevent="confirmEnable">
              <el-form-item label="输入验证器中的 6 位码以确认">
                <el-input
                  ref="enableInputRef"
                  v-model="enableCode"
                  maxlength="6"
                  placeholder="000000"
                  class="max-w-xs otp-input"
                  autocomplete="one-time-code"
                  inputmode="numeric"
                  @input="onOtpInput"
                  @keyup.enter="confirmEnable"
                />
              </el-form-item>
              <div class="flex gap-2">
                <el-button type="primary" :loading="enableLoading" @click="confirmEnable">
                  确认开启
                </el-button>
                <el-button @click="cancelSetup">取消</el-button>
              </div>
            </el-form>
          </div>
        </div>

        <!-- 备份码展示（仅开启/重生成后一次） -->
        <el-alert
          v-if="plainBackupCodes.length"
          type="warning"
          :closable="false"
          show-icon
          class="rounded-xl"
        >
          <template #title>请立即保存备份码（仅显示一次，关闭页面后无法再次查看）</template>
          <div class="mt-2 grid grid-cols-2 gap-2 font-mono text-sm sm:grid-cols-4">
            <div
              v-for="c in plainBackupCodes"
              :key="c"
              class="rounded-lg bg-white/80 px-2 py-1 text-center text-amber-900"
            >
              {{ c }}
            </div>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            <el-button size="small" @click="copyText(plainBackupCodes.join('\n'))">
              复制全部
            </el-button>
            <el-button size="small" type="primary" plain @click="downloadBackupCodes">
              下载 .txt
            </el-button>
            <el-button size="small" text type="info" @click="plainBackupCodes = []">
              我已保存
            </el-button>
          </div>
        </el-alert>
      </div>
    </el-card>

    <div class="grid gap-4 lg:grid-cols-2">
      <el-card shadow="never" class="rounded-2xl">
        <template #header><div class="font-medium">修改密码</div></template>
        <el-form label-width="96px" @submit.prevent>
          <el-form-item label="原密码">
            <el-input v-model="pwd.oldPassword" type="password" show-password />
          </el-form-item>
          <el-form-item label="新密码">
            <el-input v-model="pwd.newPassword" type="password" show-password />
          </el-form-item>
          <el-form-item label="确认密码">
            <el-input v-model="pwd.confirm" type="password" show-password />
          </el-form-item>
          <el-button type="primary" :loading="pwdLoading" @click="changePassword">保存密码</el-button>
        </el-form>
      </el-card>

      <el-card shadow="never" class="rounded-2xl">
        <template #header>
          <div class="flex items-center justify-between">
            <div class="font-medium">登录设备</div>
            <el-button size="small" type="danger" plain :loading="revoking" @click="revokeOthers">
              退出其他设备
            </el-button>
          </div>
        </template>
        <el-table :data="sessions" v-loading="loading" empty-text="暂无会话" max-height="280">
          <el-table-column prop="device" label="设备" width="100" />
          <el-table-column prop="browser" label="浏览器" width="100" />
          <el-table-column prop="ip" label="IP" min-width="120" />
          <el-table-column label="最近活跃" min-width="150">
            <template #default="{ row }">{{ formatTime(row.lastSeenAt) }}</template>
          </el-table-column>
        </el-table>
      </el-card>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <template #header><div class="font-medium">登录历史</div></template>
      <el-table :data="logs" v-loading="loading" empty-text="暂无记录">
        <el-table-column prop="status" label="结果" width="110" />
        <el-table-column prop="ip" label="IP" width="140" />
        <el-table-column prop="device" label="设备" width="100" />
        <el-table-column prop="browser" label="浏览器" width="100" />
        <el-table-column prop="message" label="说明" min-width="160" show-overflow-tooltip />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 关闭 2FA -->
    <el-dialog v-model="disableDlg" title="关闭两步验证" width="420px">
      <p class="mb-3 text-sm text-slate-500">请输入当前动态码或备份码以确认关闭。</p>
      <el-input v-model="disableCode" placeholder="6 位码或备份码" />
      <template #footer>
        <el-button @click="disableDlg = false">取消</el-button>
        <el-button type="danger" :loading="disableLoading" @click="confirmDisable">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 重生成备份码 -->
    <el-dialog v-model="regenDlg" title="重新生成备份码" width="420px">
      <p class="mb-3 text-sm text-slate-500">旧备份码将全部失效。请输入当前 6 位动态码。</p>
      <el-input v-model="regenCode" maxlength="6" placeholder="000000" />
      <template #footer>
        <el-button @click="regenDlg = false">取消</el-button>
        <el-button type="primary" :loading="regenLoading" @click="confirmRegen">生成</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { authApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { toastSuccess, toastWarning } from '@/utils/toast'

const auth = useAuthStore()
const route = useRoute()
const router = useRouter()

const loading = ref(false)
const pwdLoading = ref(false)
const revoking = ref(false)
const sessions = ref<any[]>([])
const logs = ref<any[]>([])
const pwd = reactive({ oldPassword: '', newPassword: '', confirm: '' })

const tfLoading = ref(false)
const setupLoading = ref(false)
const enableLoading = ref(false)
const disableLoading = ref(false)
const regenLoading = ref(false)
const tfEnabled = ref(false)
const tfBackupRemaining = ref(0)
const setup = ref<{ secret: string; otpauthUrl: string; qrUrl: string } | null>(null)
const enableCode = ref('')
const enableInputRef = ref<{ focus?: () => void } | null>(null)
const plainBackupCodes = ref<string[]>([])
const disableDlg = ref(false)
const disableCode = ref('')
const regenDlg = ref(false)
const regenCode = ref('')

const forceMode = computed(
  () => route.query.force === '1' || Boolean(auth.user?.forcePasswordChange),
)

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    toastSuccess('已复制')
  } catch {
    toastWarning('复制失败，请手动选择')
  }
}

/** 仅保留数字；满 6 位自动确认开启 */
function onOtpInput() {
  enableCode.value = enableCode.value.replace(/\D/g, '').slice(0, 6)
  if (enableCode.value.length === 6 && !enableLoading.value) {
    void confirmEnable()
  }
}

function downloadBackupCodes() {
  if (!plainBackupCodes.value.length) return
  const body = [
    'ModelBridge AI · 两步验证备份码',
    `生成时间: ${new Date().toLocaleString()}`,
    '每个备份码仅可使用一次，请离线妥善保存。',
    '',
    ...plainBackupCodes.value,
    '',
  ].join('\n')
  const blob = new Blob([body], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `modelbridge-2fa-backup-${Date.now()}.txt`
  a.click()
  URL.revokeObjectURL(url)
  toastSuccess('备份码已下载')
}

async function loadTf() {
  tfLoading.value = true
  try {
    const { data } = await authApi.twoFactorStatus()
    tfEnabled.value = Boolean(data.enabled)
    tfBackupRemaining.value = data.backupCodesRemaining ?? 0
  } finally {
    tfLoading.value = false
  }
}

async function load() {
  loading.value = true
  try {
    const [s, l] = await Promise.all([authApi.sessions(), authApi.loginLogs(50)])
    sessions.value = s.data as any
    logs.value = l.data as any
  } finally {
    loading.value = false
  }
}

async function startSetup() {
  setupLoading.value = true
  plainBackupCodes.value = []
  try {
    const { data } = await authApi.twoFactorSetup()
    setup.value = data
    enableCode.value = ''
    await nextTick()
    enableInputRef.value?.focus?.()
  } finally {
    setupLoading.value = false
  }
}

function cancelSetup() {
  setup.value = null
  enableCode.value = ''
}

async function confirmEnable() {
  if (!/^\d{6}$/.test(enableCode.value.trim())) {
    toastWarning('请输入 6 位数字验证码')
    return
  }
  enableLoading.value = true
  try {
    const { data } = await authApi.twoFactorEnable(enableCode.value.trim())
    tfEnabled.value = true
    setup.value = null
    plainBackupCodes.value = data.backupCodes || []
    toastSuccess('两步验证已开启')
    await loadTf()
  } finally {
    enableLoading.value = false
  }
}

function openDisable() {
  disableCode.value = ''
  disableDlg.value = true
}

async function confirmDisable() {
  if (!disableCode.value.trim()) {
    toastWarning('请输入验证码')
    return
  }
  disableLoading.value = true
  try {
    await authApi.twoFactorDisable(disableCode.value.trim())
    toastSuccess('两步验证已关闭')
    disableDlg.value = false
    plainBackupCodes.value = []
    setup.value = null
    await loadTf()
  } finally {
    disableLoading.value = false
  }
}

function openRegen() {
  regenCode.value = ''
  regenDlg.value = true
}

async function confirmRegen() {
  if (!/^\d{6}$/.test(regenCode.value.trim())) {
    toastWarning('请输入 6 位动态码')
    return
  }
  regenLoading.value = true
  try {
    const { data } = await authApi.twoFactorRegenerateBackup(regenCode.value.trim())
    plainBackupCodes.value = data.backupCodes || []
    regenDlg.value = false
    toastSuccess('备份码已更新，请立即保存')
    await loadTf()
  } finally {
    regenLoading.value = false
  }
}

async function changePassword() {
  if (!pwd.oldPassword || !pwd.newPassword) {
    toastWarning('请填写密码')
    return
  }
  if (pwd.newPassword !== pwd.confirm) {
    toastWarning('两次新密码不一致')
    return
  }
  pwdLoading.value = true
  try {
    await authApi.changePassword(pwd.oldPassword, pwd.newPassword)
    toastSuccess('密码已修改，其他设备已退出')
    pwd.oldPassword = ''
    pwd.newPassword = ''
    pwd.confirm = ''
    await auth.fetchProfile()
    if (route.query.force === '1' || auth.user?.forcePasswordChange === false) {
      await router.replace('/dashboard')
    }
    await load()
  } finally {
    pwdLoading.value = false
  }
}

async function revokeOthers() {
  await ElMessageBox.confirm('将使其他设备上的登录失效，是否继续？', '确认')
  revoking.value = true
  try {
    await authApi.revokeOtherSessions()
    toastSuccess('已退出其他设备')
    await load()
  } finally {
    revoking.value = false
  }
}

onMounted(async () => {
  await Promise.all([load(), loadTf()])
})
</script>

<style scoped>
.otp-input :deep(.el-input__inner) {
  letter-spacing: 0.35em;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
</style>