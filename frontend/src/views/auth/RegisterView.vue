<template>
  <div class="auth-shell min-h-screen lg:grid lg:grid-cols-2">
    <div class="relative hidden overflow-hidden bg-slate-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
      <div class="pointer-events-none absolute inset-0">
        <div class="absolute left-10 top-16 h-64 w-64 rounded-full bg-violet-500/25 blur-3xl" />
        <div class="absolute bottom-0 right-10 h-72 w-72 rounded-full bg-indigo-400/20 blur-3xl" />
        <div class="absolute inset-0 bg-[radial-gradient(circle_at_70%_30%,rgba(99,102,241,0.22),transparent_50%)]" />
      </div>
      <div class="relative">
        <div class="mb-8 text-lg font-semibold tracking-wide">
          {{ brand.siteName || 'ModelBridge AI' }}
        </div>
        <h1 class="max-w-lg text-4xl font-semibold leading-tight tracking-tight">
          一处接入，掌控全球 AI 算力
        </h1>
        <p class="mt-4 max-w-md text-sm leading-7 text-slate-300">
          统一协议 · 智能路由 · 企业级权限与额度。把分散的模型能力，收敛成你可治理的基础设施。
        </p>
        <ol class="mt-10 space-y-4 text-sm text-slate-200">
          <li class="flex gap-3">
            <span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-200">1</span>
            <span>建立账号，进入统一控制台</span>
          </li>
          <li class="flex gap-3">
            <span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-200">2</span>
            <span>确认协议与安全边界</span>
          </li>
          <li class="flex gap-3">
            <span class="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500/30 text-xs font-semibold text-indigo-200">3</span>
            <span>自动初始化额度，即刻签发 API Key</span>
          </li>
        </ol>
      </div>
      <p class="relative text-xs text-slate-400">
        注册后将获得默认套餐与 Token 额度
      </p>
    </div>

    <div class="flex min-h-screen items-center justify-center px-4 py-10">
      <div class="w-full max-w-md rounded-3xl border border-slate-200/80 bg-white p-8 shadow-xl shadow-indigo-100/50">
        <h2 class="text-2xl font-semibold text-slate-900">注册账号</h2>
        <p class="mt-1 text-sm text-slate-500">
          注册模式：{{ registerModeLabel }}
          <span v-if="needInvite" class="ml-1 text-amber-600">· 需要邀请码</span>
        </p>

        <el-alert
          v-if="registerClosed"
          type="error"
          :closable="false"
          class="mt-4"
          title="当前已关闭注册，请联系管理员"
        />

        <el-form
          v-else
          class="auth-form mt-6"
          :model="form"
          label-position="top"
          @submit.prevent="onSubmit"
        >
          <el-form-item label="用户名">
            <el-input v-model="form.username" size="large" autocomplete="username" />
          </el-form-item>
          <el-form-item label="邮箱">
            <el-input v-model="form.email" size="large" autocomplete="email" />
          </el-form-item>
          <el-form-item label="密码">
            <el-input v-model="form.password" type="password" show-password size="large" autocomplete="new-password" />
          </el-form-item>
          <el-form-item label="确认密码">
            <el-input v-model="form.confirm" type="password" show-password size="large" autocomplete="new-password" />
          </el-form-item>

          <!-- 仅 needInvite 时显示输入框；不展示管理端分发说明 -->
          <el-form-item v-if="needInvite" label="邀请码" required>
            <el-input
              v-model="form.inviteCode"
              size="large"
              placeholder="请输入邀请码"
              clearable
            />
          </el-form-item>

          <div class="agree-row mb-4">
            <el-checkbox v-model="form.agreeTerms" class="agree-check" />
            <span class="agree-text">我已阅读并同意</span>
            <a class="agree-link" href="/terms" target="_blank" rel="noopener">用户协议</a>
            <span class="agree-sep">与</span>
            <a class="agree-link" href="/privacy" target="_blank" rel="noopener">隐私政策</a>
          </div>
          <div class="mb-4">
            <CaptchaVerify ref="captchaRef" action="register" @token="onCaptchaToken" />
          </div>
          <el-button type="primary" size="large" class="w-full" :loading="loading" native-type="submit">
            注册并进入控制台
          </el-button>
        </el-form>

        <div class="mt-6 text-center text-sm text-slate-500">
          已有账号？
          <router-link class="text-indigo-600 hover:underline" to="/login">返回登录</router-link>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { brandApi } from '@/api'
import CaptchaVerify from '@/components/CaptchaVerify.vue'
import { useAuthStore } from '@/stores/auth'
import type { SiteBrand } from '@/types'
import { toastSuccess, toastWarning } from '@/utils/toast'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const loading = ref(false)
const brand = ref<SiteBrand>({ siteName: 'ModelBridge AI', registerMode: 'OPEN' })
const captchaRef = ref<InstanceType<typeof CaptchaVerify> | null>(null)
const captchaToken = ref('')
const form = reactive({
  username: '',
  email: '',
  password: '',
  confirm: '',
  inviteCode: '',
  agreeTerms: false,
})

function onCaptchaToken(t: string) {
  captchaToken.value = t
}

function normalizeMode(raw?: string) {
  const s = (raw || 'OPEN').trim()
  const u = s.toUpperCase().replace(/[\s-]+/g, '_')
  if (u.includes('INVITE') || s.includes('邀请')) return 'INVITE_ONLY'
  if (u === 'CLOSE' || u === 'CLOSED' || u === 'OFF' || s.includes('关闭')) return 'CLOSE'
  if (u.includes('REVIEW') || s.includes('审核')) return 'REVIEW'
  return 'OPEN'
}

const mode = computed(() => normalizeMode(brand.value.registerMode))

const needInvite = computed(() => {
  // 以后端 brand.inviteRequired 为准（OPEN + invite_code_required 或 INVITE_ONLY）
  const flag = brand.value.inviteRequired as unknown
  if (flag === true || flag === 'true' || flag === 1 || flag === '1') return true
  if (flag === false || flag === 'false' || flag === 0 || flag === '0') return false
  return mode.value === 'INVITE_ONLY'
})

const registerClosed = computed(() => mode.value === 'CLOSE')

const registerModeLabel = computed(() => {
  if (mode.value === 'CLOSE') return '已关闭'
  if (mode.value === 'INVITE_ONLY') return '邀请注册'
  if (mode.value === 'REVIEW') return '审核注册'
  if (needInvite.value) return '开放注册（需邀请码）'
  return '开放注册'
})

onMounted(async () => {
  const q =
    (route.query.invite as string) ||
    (route.query.code as string) ||
    (route.query.inviteCode as string) ||
    ''
  if (q) form.inviteCode = q

  try {
    const { data } = await brandApi.get()
    brand.value = data
  } catch {
    // ignore
  }
})

async function onSubmit() {
  if (loading.value) return
  if (registerClosed.value) {
    toastWarning('当前已关闭注册')
    return
  }
  if (!form.username.trim() || !form.email.trim() || !form.password) {
    toastWarning('请完整填写表单')
    return
  }
  if (form.password !== form.confirm) {
    toastWarning('两次密码不一致')
    return
  }
  if (!form.agreeTerms) {
    toastWarning('请先同意用户协议与隐私政策')
    return
  }
  if (needInvite.value && !form.inviteCode.trim()) {
    toastWarning('请输入邀请码')
    return
  }
  if (captchaRef.value?.required && !captchaToken.value) {
    toastWarning('请完成人机验证')
    return
  }

  loading.value = true
  try {
    await auth.register({
      username: form.username.trim(),
      email: form.email.trim(),
      password: form.password,
      inviteCode: form.inviteCode.trim() || undefined,
      agreeTerms: true,
      captchaToken: captchaToken.value || undefined,
    })
    toastSuccess('注册成功')
    await router.replace('/dashboard?onboarding=1')
  } catch {
    captchaRef.value?.reset()
    captchaToken.value = ''
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.auth-form :deep(.el-form-item) {
  margin-bottom: 16px;
}
.auth-form :deep(.el-form-item__label) {
  font-weight: 500;
  color: #334155;
}
/* 协议链接独立于 checkbox，强制蓝色（覆盖全局 a 样式） */
.agree-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 14px;
  color: #334155;
  line-height: 1.5;
}
.agree-text {
  color: #334155;
}
.agree-check {
  margin-right: 0;
  height: auto;
}
.agree-check :deep(.el-checkbox__label) {
  display: none;
}
.agree-sep {
  color: #64748b;
}
</style>

<!-- 非 scoped：确保链接蓝色不被 Element Plus / 全局 a 规则冲掉 -->
<style>
.auth-form .agree-row a.agree-link {
  color: #2563eb !important;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}
.auth-form .agree-row a.agree-link:hover {
  color: #1d4ed8 !important;
  text-decoration: underline;
}
</style>