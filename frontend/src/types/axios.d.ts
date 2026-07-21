import 'axios'

declare module 'axios' {
  interface AxiosRequestConfig {
    /** 业务层：不弹 toast 的静默请求 */
    silent?: boolean
  }
}