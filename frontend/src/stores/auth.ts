import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { authApi } from '@/api'
import type { UserInfo } from '@/types'

const TOKEN_KEY = 'mb_token'
const USER_KEY = 'mb_user'

export type LoginResult =
  | { requires2fa: true; tempToken: string; message?: string }
  | { requires2fa: false; user: UserInfo }

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(localStorage.getItem(TOKEN_KEY))
  const user = ref<UserInfo | null>(loadUser())

  const isLoggedIn = computed(() => Boolean(token.value))
  const isAdmin = computed(
    () =>
      user.value?.role === 'ADMIN' ||
      user.value?.roleCode === 'ADMIN' ||
      user.value?.roleCode === 'SUPER_ADMIN',
  )

  function loadUser(): UserInfo | null {
    try {
      const raw = localStorage.getItem(USER_KEY)
      return raw ? (JSON.parse(raw) as UserInfo) : null
    } catch {
      return null
    }
  }

  function persist(accessToken: string, u: UserInfo) {
    token.value = accessToken
    user.value = u
    localStorage.setItem(TOKEN_KEY, accessToken)
    localStorage.setItem(USER_KEY, JSON.stringify(u))
  }

  async function login(
    username: string,
    password: string,
    captchaToken?: string,
  ): Promise<LoginResult> {
    const { data } = await authApi.login(username, password, captchaToken)
    if (data.requires2fa && data.tempToken) {
      return {
        requires2fa: true,
        tempToken: data.tempToken,
        message: data.message,
      }
    }
    if (!data.accessToken || !data.user) {
      throw new Error('登录响应异常')
    }
    persist(data.accessToken, data.user)
    return { requires2fa: false, user: data.user }
  }

  async function verifyLogin2fa(tempToken: string, code: string) {
    const { data } = await authApi.verifyLogin2fa(tempToken, code)
    persist(data.accessToken, data.user)
    return data.user
  }

  async function register(payload: {
    username: string
    email: string
    password: string
    inviteCode?: string
    agreeTerms?: boolean
    captchaToken?: string
  }) {
    const { data } = await authApi.register(payload)
    persist(data.accessToken, data.user)
    return data.user
  }

  async function fetchProfile() {
    if (!token.value) return null
    const { data } = await authApi.profile()
    user.value = data
    localStorage.setItem(USER_KEY, JSON.stringify(data))
    return data
  }

  function logout() {
    token.value = null
    user.value = null
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  }

  return {
    token,
    user,
    isLoggedIn,
    isAdmin,
    login,
    verifyLogin2fa,
    register,
    fetchProfile,
    logout,
  }
})