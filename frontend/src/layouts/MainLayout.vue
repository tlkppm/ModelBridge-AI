<template>
  <el-container class="min-h-screen">
    <el-aside width="240px" class="sidebar border-r border-slate-200 bg-white">
      <router-link to="/" class="flex h-16 items-center gap-2 border-b border-slate-100 px-5 hover:bg-slate-50">
        <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-bold text-white">
          MB
        </div>
        <div>
          <div class="text-sm font-semibold text-slate-900">ModelBridge AI</div>
          <div class="text-xs text-slate-400">模型桥接云</div>
        </div>
      </router-link>

      <el-menu
        :default-active="route.path"
        router
        class="border-none px-2 py-3"
      >
        <el-menu-item index="/dashboard">
          <el-icon><Odometer /></el-icon>
          <span>概览</span>
        </el-menu-item>
        <el-menu-item index="/api-keys">
          <el-icon><Key /></el-icon>
          <span>API Key</span>
        </el-menu-item>
        <el-menu-item index="/projects">
          <el-icon><FolderOpened /></el-icon>
          <span>项目</span>
        </el-menu-item>
        <el-menu-item index="/market">
          <el-icon><Cpu /></el-icon>
          <span>模型市场</span>
        </el-menu-item>
        <el-menu-item index="/models">
          <el-icon><DataAnalysis /></el-icon>
          <span>模型生态</span>
        </el-menu-item>
        <el-menu-item index="/playground">
          <el-icon><ChatDotRound /></el-icon>
          <span>在线测试</span>
        </el-menu-item>
        <el-menu-item index="/developers">
          <el-icon><Document /></el-icon>
          <span>开发者文档</span>
        </el-menu-item>
        <el-menu-item index="/usage">
          <el-icon><DataLine /></el-icon>
          <span>使用记录</span>
        </el-menu-item>
        <el-menu-item index="/billing">
          <el-icon><Wallet /></el-icon>
          <span>充值账单</span>
        </el-menu-item>
        <el-menu-item v-if="checkinEnabled" index="/check-in">
          <el-icon><Calendar /></el-icon>
          <span>每日签到</span>
        </el-menu-item>
        <el-menu-item index="/workspace">
          <el-icon><OfficeBuilding /></el-icon>
          <span>工作空间</span>
        </el-menu-item>
        <el-menu-item index="/security">
          <el-icon><Lock /></el-icon>
          <span>安全中心</span>
        </el-menu-item>
        <el-menu-item index="/notifications">
          <el-icon><Bell /></el-icon>
          <span>通知中心</span>
        </el-menu-item>
        <el-menu-item index="/profile">
          <el-icon><User /></el-icon>
          <span>个人中心</span>
        </el-menu-item>

        <template v-if="auth.isAdmin">
          <div class="px-4 pb-1 pt-4 text-xs font-medium uppercase tracking-wide text-slate-400">
            管理后台
          </div>
          <el-menu-item index="/admin">
            <el-icon><Monitor /></el-icon>
            <span>管理看板</span>
          </el-menu-item>
          <el-menu-item index="/admin/users">
            <el-icon><UserFilled /></el-icon>
            <span>用户管理</span>
          </el-menu-item>
          <el-menu-item index="/admin/payments">
            <el-icon><CreditCard /></el-icon>
            <span>支付管理</span>
          </el-menu-item>
          <el-menu-item index="/admin/agreements">
            <el-icon><Document /></el-icon>
            <span>充值协议</span>
          </el-menu-item>
          <el-menu-item index="/admin/providers">
            <el-icon><Connection /></el-icon>
            <span>渠道管理</span>
          </el-menu-item>
          <el-menu-item index="/admin/models">
            <el-icon><Box /></el-icon>
            <span>模型管理</span>
          </el-menu-item>
          <el-menu-item index="/admin/model-intel">
            <el-icon><DataBoard /></el-icon>
            <span>模型生态</span>
          </el-menu-item>
          <el-menu-item index="/admin/plans">
            <el-icon><Ticket /></el-icon>
            <span>套餐管理</span>
          </el-menu-item>
          <el-menu-item index="/admin/workspaces">
            <el-icon><OfficeBuilding /></el-icon>
            <span>工作空间</span>
          </el-menu-item>
          <el-menu-item index="/admin/cache">
            <el-icon><Coin /></el-icon>
            <span>AI 缓存</span>
          </el-menu-item>
          <el-menu-item index="/admin/dataset">
            <el-icon><DataBoard /></el-icon>
            <span>数据集中心</span>
          </el-menu-item>
          <el-menu-item index="/admin/health">
            <el-icon><DataAnalysis /></el-icon>
            <span>健康中心</span>
          </el-menu-item>
          <el-menu-item index="/admin/settings">
            <el-icon><Setting /></el-icon>
            <span>系统设置</span>
          </el-menu-item>
          <el-menu-item index="/admin/invites">
            <el-icon><Ticket /></el-icon>
            <span>邀请码</span>
          </el-menu-item>
          <el-menu-item index="/admin/checkin">
            <el-icon><Calendar /></el-icon>
            <span>签到管理</span>
          </el-menu-item>
          <el-menu-item index="/admin/logs">
            <el-icon><Document /></el-icon>
            <span>全局日志</span>
          </el-menu-item>
          <el-menu-item index="/admin/api-docs">
            <el-icon><Notebook /></el-icon>
            <span>API 文档</span>
          </el-menu-item>
        </template>
      </el-menu>
    </el-aside>

    <el-container>
      <el-header class="flex h-16 items-center justify-between border-b border-slate-200 bg-white/90 px-6 backdrop-blur">
        <div class="flex min-w-0 items-center gap-3">
          <div class="shrink-0 text-base font-medium text-slate-800">
            {{ (route.meta.title as string) || 'ModelBridge' }}
          </div>
          <el-select
            :model-value="ws.activeId"
            size="small"
            class="ws-switcher w-[180px] sm:w-[220px]"
            placeholder="账户上下文"
            @change="onWorkspaceChange"
          >
            <el-option label="Personal Account" value="personal" />
            <el-option
              v-for="item in ws.workspaces"
              :key="item.id"
              :label="item.name"
              :value="item.id"
            />
          </el-select>
        </div>
        <div class="flex items-center gap-4">
          <a
            href="https://github.com/tlkppm/ModelBridge-AI"
            target="_blank"
            rel="noopener noreferrer"
            class="hidden text-sm text-slate-500 hover:text-slate-800 sm:inline"
          >
            GitHub
          </a>
          <router-link
            v-if="alerts.hasAlert"
            to="/status"
            class="hidden items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium sm:inline-flex"
            :class="headerAlertClass"
          >
            <el-icon :size="14"><WarningFilled /></el-icon>
            {{ alerts.count }} 项服务异常
          </router-link>
          <el-badge :value="unreadCount" :hidden="!unreadCount" :max="99">
            <el-button circle text @click="router.push('/notifications')">
              <el-icon :size="18"><Bell /></el-icon>
            </el-button>
          </el-badge>
          <el-tag type="success" effect="plain" round>
            余额 ${{ (auth.user?.balance ?? 0).toFixed(4) }}
          </el-tag>
          <el-dropdown>
            <span class="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
              <el-avatar :size="28" class="bg-indigo-500">
                {{ auth.user?.username?.[0]?.toUpperCase() }}
              </el-avatar>
              {{ auth.user?.username }}
              <el-icon><ArrowDown /></el-icon>
            </span>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="router.push('/profile')">个人中心</el-dropdown-item>
                <el-dropdown-item @click="router.push('/workspace')">工作空间</el-dropdown-item>
                <el-dropdown-item @click="router.push('/security')">安全中心</el-dropdown-item>
                <el-dropdown-item divided @click="onLogout">退出登录</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>
      </el-header>

      <!-- 全站服务状态公告 -->
      <div
        v-if="alerts.hasAlert && alerts.items[0]"
        class="border-b px-6 py-2.5 text-sm"
        :class="bannerClass"
      >
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0 flex items-start gap-1.5">
            <el-icon class="mt-0.5 shrink-0" :size="16"><WarningFilled /></el-icon>
            <div>
              <span class="font-medium">{{ alerts.items[0].title }}</span>
              <span class="ml-2 opacity-90">
                {{ alerts.items[0].message || '系统正在处理中' }}
              </span>
            </div>
          </div>
          <router-link
            to="/status"
            class="shrink-0 rounded-md bg-white/70 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-white"
          >
            查看详情
          </router-link>
        </div>
      </div>

      <el-main class="bg-transparent p-6">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { healthApi, notificationsApi, checkinApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { useWorkspaceStore } from '@/stores/workspace'

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const ws = useWorkspaceStore()

const unreadCount = ref(0)
const checkinEnabled = ref(false)
const alerts = ref<{
  hasAlert: boolean
  count: number
  items: Array<{ id: string; title: string; message?: string; severity?: string }>
}>({
  hasAlert: false,
  count: 0,
  items: [],
})

let pollTimer: ReturnType<typeof setInterval> | null = null
let es: EventSource | null = null

const headerAlertClass = computed(() => {
  const sev = alerts.value.items[0]?.severity
  if (sev === 'CRITICAL' || sev === 'HIGH') return 'bg-rose-50 text-rose-700'
  return 'bg-amber-50 text-amber-800'
})

const bannerClass = computed(() => {
  const sev = alerts.value.items[0]?.severity
  if (sev === 'CRITICAL' || sev === 'HIGH') {
    return 'border-rose-100 bg-rose-50 text-rose-900'
  }
  if (sev === 'MEDIUM') return 'border-amber-100 bg-amber-50 text-amber-900'
  return 'border-slate-100 bg-slate-50 text-slate-800'
})

async function loadAlerts() {
  try {
    const { data } = await healthApi.alerts()
    alerts.value = {
      hasAlert: Boolean(data?.hasAlert),
      count: data?.count || 0,
      items: data?.items || [],
    }
  } catch {
    // 静默：后端未启动时不打扰
  }
}

async function loadUnread() {
  try {
    const { data } = await notificationsApi.unreadCount()
    unreadCount.value = Number(data?.count || 0)
  } catch {
    unreadCount.value = 0
  }
}

async function loadCheckinEnabled() {
  try {
    const { data } = await checkinApi.status()
    checkinEnabled.value = Boolean(data?.enabled)
  } catch {
    checkinEnabled.value = false
  }
}

function connectSse() {
  try {
    es = new EventSource('/api/status/stream')
    es.addEventListener('incident', () => {
      loadAlerts()
    })
    es.onerror = () => {
      es?.close()
      es = null
    }
  } catch {
    // EventSource 不可用时走轮询
  }
}

onMounted(() => {
  auth.fetchProfile().catch(() => undefined)
  ws.loadMine()
  loadAlerts()
  loadUnread()
  loadCheckinEnabled()
  pollTimer = setInterval(() => {
    loadAlerts()
    loadUnread()
  }, 60000)
  connectSse()
})

onUnmounted(() => {
  if (pollTimer) clearInterval(pollTimer)
  es?.close()
})

function onWorkspaceChange(id: string) {
  ws.setActive(id)
}

function onLogout() {
  auth.logout()
  ws.setActive('personal')
  router.push('/')
}
</script>

<style scoped>
.sidebar :deep(.el-menu-item) {
  border-radius: 10px;
  margin-bottom: 4px;
}
.sidebar :deep(.el-menu-item.is-active) {
  background: #eef2ff;
  color: #4338ca;
}
</style>