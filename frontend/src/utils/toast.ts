import { ElMessage } from 'element-plus'

/** 短窗口去重，避免一次操作弹出两条相同通知 */
const recent = new Map<string, number>()
const WINDOW_MS = 1200

function shouldShow(type: string, message: string) {
  const key = `${type}:${message}`
  const now = Date.now()
  const last = recent.get(key) || 0
  if (now - last < WINDOW_MS) return false
  recent.set(key, now)
  // 防止 Map 无限增长
  if (recent.size > 50) {
    for (const [k, t] of recent) {
      if (now - t > WINDOW_MS) recent.delete(k)
    }
  }
  return true
}

export function toast(
  type: 'success' | 'warning' | 'error' | 'info',
  message: string,
) {
  if (!shouldShow(type, message)) return
  ElMessage({ type, message, grouping: true, duration: 2800 })
}

export const toastSuccess = (message: string) => toast('success', message)
export const toastWarning = (message: string) => toast('warning', message)
export const toastError = (message: string) => toast('error', message)
export const toastInfo = (message: string) => toast('info', message)