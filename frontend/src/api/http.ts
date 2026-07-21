import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { toastError } from '@/utils/toast'

/**
 * Axios 实例
 * 开发环境走 Vite 代理（/api、/v1）
 * 生产环境可配置 VITE_API_BASE
 */
const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || '',
  timeout: 120000,
})

http.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem('mb_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (res) => res,
  (error: AxiosError<{ message?: string | string[]; error?: { message?: string } }>) => {
    const status = error.response?.status
    const data = error.response?.data
    let msg =
      data?.error?.message ||
      (Array.isArray(data?.message) ? data.message.join(', ') : data?.message) ||
      error.message ||
      '请求失败'

    if (status === 401) {
      const isAuthApi = (error.config?.url || '').includes('/api/auth/')
      if (!isAuthApi && localStorage.getItem('mb_token')) {
        localStorage.removeItem('mb_token')
        localStorage.removeItem('mb_user')
        if (!location.pathname.startsWith('/login')) {
          location.href = `/login?redirect=${encodeURIComponent(location.pathname)}`
        }
      }
    }

    // 流式/静默请求可跳过全局提示
    const silent = (error.config as { silent?: boolean } | undefined)?.silent
    if (!silent) {
      toastError(String(msg))
    }
    return Promise.reject(error)
  },
)

export default http