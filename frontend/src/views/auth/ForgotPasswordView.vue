<template>
  <div class="flex min-h-screen items-center justify-center px-4 py-10">
    <div class="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-indigo-100/40">
      <h1 class="text-2xl font-semibold text-slate-900">找回密码</h1>
      <p class="mt-1 text-sm text-slate-500">输入注册邮箱，获取重置令牌后设置新密码</p>

      <el-form class="mt-6 space-y-1" label-position="top" @submit.prevent>
        <el-form-item label="邮箱">
          <el-input v-model="email" size="large" autocomplete="email" />
        </el-form-item>
        <div class="mb-3">
          <CaptchaVerify
            ref="forgotCaptchaRef"
            action="forgot_password"
            @token="onForgotCaptcha"
          />
        </div>
        <el-button type="primary" class="mb-4 w-full" :loading="sending" @click="requestReset">
          发送重置令牌
        </el-button>

        <el-form-item label="重置令牌">
          <el-input v-model="token" size="large" placeholder="邮件或开发模式返回的 token" />
        </el-form-item>
        <el-form-item label="新密码">
          <el-input v-model="password" type="password" show-password size="large" />
        </el-form-item>
        <div class="mb-3">
          <CaptchaVerify
            ref="resetCaptchaRef"
            action="reset_password"
            @token="onResetCaptcha"
          />
        </div>
        <el-button type="success" class="w-full" :loading="resetting" @click="doReset">
          设置新密码
        </el-button>
      </el-form>

      <div class="mt-6 text-center text-sm">
        <router-link class="text-indigo-600 hover:underline" to="/login">返回登录</router-link>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { authApi } from '@/api'
import CaptchaVerify from '@/components/CaptchaVerify.vue'
import { toastSuccess, toastWarning } from '@/utils/toast'

const router = useRouter()
const email = ref('')
const token = ref('')
const password = ref('')
const sending = ref(false)
const resetting = ref(false)
const forgotCaptchaRef = ref<InstanceType<typeof CaptchaVerify> | null>(null)
const resetCaptchaRef = ref<InstanceType<typeof CaptchaVerify> | null>(null)
const forgotCaptchaToken = ref('')
const resetCaptchaToken = ref('')

function onForgotCaptcha(t: string) {
  forgotCaptchaToken.value = t
}
function onResetCaptcha(t: string) {
  resetCaptchaToken.value = t
}

async function requestReset() {
  if (!email.value.trim()) {
    toastWarning('请输入邮箱')
    return
  }
  if (forgotCaptchaRef.value?.required && !forgotCaptchaToken.value) {
    toastWarning('请完成人机验证')
    return
  }
  sending.value = true
  try {
    const { data } = await authApi.forgotPassword(
      email.value.trim(),
      forgotCaptchaToken.value || undefined,
    )
    if (data.resetToken) {
      token.value = data.resetToken
      toastSuccess('已生成开发模式重置令牌')
    } else {
      toastSuccess(data.message || '若邮箱存在将发送重置指引')
    }
  } catch {
    forgotCaptchaRef.value?.reset()
    forgotCaptchaToken.value = ''
  } finally {
    sending.value = false
  }
}

async function doReset() {
  if (!email.value.trim() || !token.value.trim() || !password.value) {
    toastWarning('请填写邮箱、令牌和新密码')
    return
  }
  if (resetCaptchaRef.value?.required && !resetCaptchaToken.value) {
    toastWarning('请完成人机验证')
    return
  }
  resetting.value = true
  try {
    await authApi.resetPassword(
      email.value.trim(),
      token.value.trim(),
      password.value,
      resetCaptchaToken.value || undefined,
    )
    toastSuccess('密码已重置，请登录')
    await router.replace('/login')
  } catch {
    resetCaptchaRef.value?.reset()
    resetCaptchaToken.value = ''
  } finally {
    resetting.value = false
  }
}
</script>