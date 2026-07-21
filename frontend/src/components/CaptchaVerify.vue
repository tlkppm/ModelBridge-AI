<template>
  <div v-if="show" class="captcha-wrap">
    <div ref="hostRef" class="cf-turnstile" />
    <p v-if="error" class="mt-1 text-xs text-rose-500">{{ error }}</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { captchaApi } from '@/api'

const props = withDefaults(
  defineProps<{
    action?: string
    /** 强制展示（忽略策略 required，仅调试） */
    force?: boolean
  }>(),
  { action: 'login', force: false },
)

const emit = defineEmits<{
  token: [string]
  required: [boolean]
  ready: [boolean]
}>()

const hostRef = ref<HTMLElement | null>(null)
const token = ref('')
const error = ref('')
const required = ref(false)
const siteKey = ref('')
const widgetId = ref<string | number | null>(null)
const scriptLoading = ref(false)

const show = computed(() => required.value && Boolean(siteKey.value))

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string
          callback?: (t: string) => void
          'expired-callback'?: () => void
          'error-callback'?: () => void
          theme?: string
        },
      ) => string | number
      reset: (id?: string | number) => void
      remove: (id?: string | number) => void
    }
  }
}

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve()
  if (scriptLoading.value) {
    return new Promise((resolve, reject) => {
      const t = setInterval(() => {
        if (window.turnstile) {
          clearInterval(t)
          resolve()
        }
      }, 50)
      setTimeout(() => {
        clearInterval(t)
        reject(new Error('Turnstile 脚本加载超时'))
      }, 15000)
    })
  }
  scriptLoading.value = true
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[data-mb-turnstile]',
    ) as HTMLScriptElement | null
    if (existing) {
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error('脚本加载失败')))
      return
    }
    const s = document.createElement('script')
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    s.async = true
    s.defer = true
    s.dataset.mbTurnstile = '1'
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('无法加载 Cloudflare Turnstile'))
    document.head.appendChild(s)
  })
}

function clearWidget() {
  if (widgetId.value != null && window.turnstile) {
    try {
      window.turnstile.remove(widgetId.value)
    } catch {
      // ignore
    }
  }
  widgetId.value = null
  if (hostRef.value) hostRef.value.innerHTML = ''
}

async function renderWidget() {
  clearWidget()
  token.value = ''
  emit('token', '')
  if (!show.value || !hostRef.value || !siteKey.value) return
  try {
    await loadScript()
    if (!window.turnstile || !hostRef.value) return
    widgetId.value = window.turnstile.render(hostRef.value, {
      sitekey: siteKey.value,
      theme: 'light',
      callback: (t: string) => {
        token.value = t
        error.value = ''
        emit('token', t)
      },
      'expired-callback': () => {
        token.value = ''
        emit('token', '')
      },
      'error-callback': () => {
        token.value = ''
        error.value = '验证码加载失败'
        emit('token', '')
      },
    })
    emit('ready', true)
  } catch (e) {
    error.value = (e as Error).message || '验证码初始化失败'
    emit('ready', false)
  }
}

async function refreshPolicy() {
  error.value = ''
  try {
    const { data } = await captchaApi.policy(props.action)
    required.value = props.force || Boolean(data.required || data.showWidget)
    siteKey.value = data.siteKey || ''
    emit('required', required.value)
    if (required.value && siteKey.value) {
      await renderWidget()
    } else {
      clearWidget()
      token.value = ''
      emit('token', '')
    }
  } catch {
    required.value = false
    siteKey.value = ''
    emit('required', false)
  }
}

function reset() {
  token.value = ''
  emit('token', '')
  if (widgetId.value != null && window.turnstile) {
    try {
      window.turnstile.reset(widgetId.value)
      return
    } catch {
      // re-render
    }
  }
  void renderWidget()
}

function getToken() {
  return token.value
}

onMounted(() => {
  void refreshPolicy()
})

onBeforeUnmount(() => {
  clearWidget()
})

watch(
  () => props.action,
  () => {
    void refreshPolicy()
  },
)

defineExpose({ refreshPolicy, reset, getToken, required, token })
</script>

<style scoped>
.captcha-wrap {
  min-height: 24px;
}
.cf-turnstile {
  min-height: 65px;
}
</style>