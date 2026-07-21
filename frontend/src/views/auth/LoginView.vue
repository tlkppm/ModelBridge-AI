<template>
  <div class="auth-shell min-h-screen lg:grid lg:grid-cols-2">
    <!-- 左侧品牌 -->
    <div class="relative hidden overflow-hidden bg-slate-950 text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
      <div class="pointer-events-none absolute inset-0">
        <div class="absolute -left-20 top-10 h-72 w-72 rounded-full bg-indigo-500/30 blur-3xl" />
        <div class="absolute bottom-10 right-0 h-80 w-80 rounded-full bg-cyan-400/20 blur-3xl" />
        <div class="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(99,102,241,0.25),transparent_45%)]" />
      </div>
      <div class="relative">
        <div class="mb-8 flex items-center gap-3">
          <div class="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500 text-lg font-bold">
            MB
          </div>
          <div>
            <div class="text-lg font-semibold">{{ brand.siteName || 'ModelBridge AI' }}</div>
            <div class="text-sm text-slate-400">AI 模型桥接平台</div>
          </div>
        </div>
        <h1 class="max-w-md text-4xl font-semibold leading-tight tracking-tight">
          {{ brand.loginTagline || brand.homeTitle || '连接全球 AI 模型服务' }}
        </h1>
        <p class="mt-4 max-w-md text-sm leading-6 text-slate-300">
          {{ brand.siteDescription || '统一 API 入口 · 智能路由 · 套餐与额度 · 真实健康状态' }}
        </p>
      </div>
      <div class="relative grid grid-cols-3 gap-3 text-xs text-slate-300">
        <div class="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">OpenAI 兼容</div>
        <div class="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">多渠道故障转移</div>
        <div class="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur">企业级安全</div>
      </div>
    </div>

    <!-- 右侧表单 -->
    <div class="flex min-h-screen items-center justify-center px-4 py-10">
      <div class="w-full max-w-md animate-[fadeIn_0.35s_ease]">
        <div class="mb-8 lg:hidden">
          <div class="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-lg font-bold text-white">
            MB
          </div>
          <h1 class="text-2xl font-semibold text-slate-900">
            {{
              step === '2fa'
                ? '两步验证'
                : `登录 ${brand.siteName || 'ModelBridge AI'}`
            }}
          </h1>
          <p v-if="step === '2fa'" class="mt-1 text-sm text-slate-500">
            请输入验证器动态码或备份码
          </p>
        </div>

        <div class="rounded-3xl border border-slate-200/80 bg-white/95 p-8 shadow-xl shadow-indigo-100/60">
          <div class="mb-6 hidden lg:block">
            <h2 class="text-2xl font-semibold text-slate-900">
              {{ step === '2fa' ? '两步验证' : '欢迎回来' }}
            </h2>
            <p class="mt-1 text-sm text-slate-500">
              {{
                step === '2fa'
                  ? '请输入验证器中的 6 位动态码，或使用备份码'
                  : '使用邮箱或用户名登录控制台'
              }}
            </p>
          </div>

          <div
            v-if="brand.loginAnnouncement && step === 'password'"
            class="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
          >
            {{ brand.loginAnnouncement }}
          </div>

          <div
            v-if="brand.maintenanceMode"
            class="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            {{ brand.maintenanceMessage || '系统维护中' }}
            <span v-if="brand.maintenanceEta"> · 预计 {{ brand.maintenanceEta }}</span>
          </div>

          <!-- 密码步骤 -->
          <el-form
            v-if="step === 'password'"
            class="auth-form"
            :model="form"
            label-position="top"
            @submit.prevent="onSubmit"
          >
            <el-form-item label="邮箱 / 用户名">
              <el-input
                v-model="form.username"
                size="large"
                clearable
                autocomplete="username"
                placeholder="邮箱或用户名"
              />
            </el-form-item>
            <el-form-item label="密码">
              <el-input
                v-model="form.password"
                type="password"
                show-password
                size="large"
                autocomplete="current-password"
                placeholder="请输入密码"
              />
            </el-form-item>
            <div class="mb-4 flex items-center justify-between text-sm">
              <el-checkbox v-model="form.remember">保持登录</el-checkbox>
              <router-link class="text-indigo-600 hover:underline" to="/forgot-password">
                忘记密码？
              </router-link>
            </div>
            <div class="mb-4">
              <CaptchaVerify ref="captchaRef" action="login" @token="onCaptchaToken" />
            </div>
            <el-button
              type="primary"
              size="large"
              class="w-full"
              :loading="loading"
              native-type="submit"
            >
              登录
            </el-button>
          </el-form>

          <!-- 2FA 步骤 -->
          <el-form
            v-else
            class="auth-form"
            label-position="top"
            @submit.prevent="onVerify2fa"
          >
            <el-form-item label="验证码">
              <el-input
                ref="otpInputRef"
                v-model="otpCode"
                size="large"
                maxlength="16"
                clearable
                placeholder="6 位动态码或备份码"
                autocomplete="one-time-code"
                class="otp-input"
                @keyup.enter="onVerify2fa"
              />
            </el-form-item>
            <p class="mb-4 text-xs text-slate-400">
              打开 Google Authenticator / 1Password 等应用查看动态码；备份码格式如 ABCD-EF12。
            </p>
            <el-button
              type="primary"
              size="large"
              class="w-full"
              :loading="loading"
              native-type="submit"
            >
              验证并登录
            </el-button>
            <el-button class="mt-3 w-full" size="large" :disabled="loading" @click="backToPassword">
              返回重新登录
            </el-button>
          </el-form>

          <div v-if="step === 'password' && oauthProviders.length" class="mt-6 space-y-3">
            <div class="flex items-center gap-3 text-xs text-slate-400">
              <div class="h-px flex-1 bg-slate-200" />
              第三方登录
              <div class="h-px flex-1 bg-slate-200" />
            </div>
            <div
              class="grid gap-2"
              :class="
                oauthProviders.length >= 3
                  ? 'grid-cols-3'
                  : oauthProviders.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-1'
              "
            >
              <button
                v-for="p in oauthProviders"
                :key="p.id"
                type="button"
                class="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                @click="onOauth(p)"
              >
                <img
                  :src="p.logoUrl"
                  :alt="p.label"
                  class="h-5 w-5 object-contain"
                  loading="lazy"
                  referrerpolicy="no-referrer"
                />
                {{ p.label }}
              </button>
            </div>
          </div>

          <div v-if="step === 'password'" class="mt-6 text-center text-sm text-slate-500">
            还没有账号？
            <router-link class="text-indigo-600 hover:underline" to="/register">立即注册</router-link>
            <span class="mx-2 text-slate-300">|</span>
            <router-link class="hover:text-indigo-600" to="/">返回首页</router-link>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, reactive, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { brandApi } from '@/api'
import CaptchaVerify from '@/components/CaptchaVerify.vue'
import { useAuthStore } from '@/stores/auth'
import type { OauthProvider, SiteBrand, UserInfo } from '@/types'
import { toastSuccess, toastWarning } from '@/utils/toast'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const loading = ref(false)
const brand = ref<SiteBrand>({ siteName: 'ModelBridge AI' })
const form = reactive({ username: '', password: '', remember: true })
const step = ref<'password' | '2fa'>('password')
const tempToken = ref('')
const otpCode = ref('')
const otpInputRef = ref<{ focus?: () => void } | null>(null)
const captchaRef = ref<InstanceType<typeof CaptchaVerify> | null>(null)
const captchaToken = ref('')

const oauthProviders = computed<OauthProvider[]>(() => brand.value.oauthProviders || [])

function onCaptchaToken(t: string) {
  captchaToken.value = t
}

onMounted(async () => {
  try {
    const { data } = await brandApi.get()
    brand.value = data
  } catch {
    // ignore
  }
})

function onOauth(p: OauthProvider) {
  toastWarning(`${p.label} 登录已启用配置，完整授权跳转将在后续版本接入`)
}

async function afterLogin(user: UserInfo) {
  toastSuccess('登录成功')
  if (user.forcePasswordChange) {
    toastWarning('管理员要求您必须修改密码')
    await router.replace('/security?force=1')
    return
  }
  if (!user.onboardingDone) {
    await router.replace('/dashboard?onboarding=1')
    return
  }
  const redirect = (route.query.redirect as string) || '/dashboard'
  await router.replace(redirect)
}

async function onSubmit() {
  if (loading.value) return
  if (!form.username.trim() || !form.password) {
    toastWarning('请输入用户名/邮箱和密码')
    return
  }
  if (captchaRef.value?.required && !captchaToken.value) {
    toastWarning('请完成人机验证')
    return
  }
  loading.value = true
  try {
    const result = await auth.login(
      form.username.trim(),
      form.password,
      captchaToken.value || undefined,
    )
    if (result.requires2fa) {
      tempToken.value = result.tempToken
      otpCode.value = ''
      step.value = '2fa'
      toastWarning(result.message || '请输入两步验证码')
      await nextTick()
      otpInputRef.value?.focus?.()
      return
    }
    await afterLogin(result.user)
  } catch {
    captchaRef.value?.reset()
    captchaToken.value = ''
  } finally {
    loading.value = false
  }
}

async function onVerify2fa() {
  if (loading.value) return
  if (!otpCode.value.trim()) {
    toastWarning('请输入验证码')
    return
  }
  if (!tempToken.value) {
    toastWarning('会话已失效，请重新登录')
    backToPassword()
    return
  }
  loading.value = true
  try {
    const user = await auth.verifyLogin2fa(tempToken.value, otpCode.value.trim())
    await afterLogin(user)
  } finally {
    loading.value = false
  }
}

function backToPassword() {
  step.value = 'password'
  tempToken.value = ''
  otpCode.value = ''
}
</script>

<style scoped>
.auth-form :deep(.el-form-item) {
  margin-bottom: 18px;
}
.otp-input :deep(.el-input__inner) {
  letter-spacing: 0.2em;
  font-variant-numeric: tabular-nums;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
}
.auth-form :deep(.el-form-item__label) {
  font-weight: 500;
  color: #334155;
  padding-bottom: 6px !important;
}
@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}
</style>