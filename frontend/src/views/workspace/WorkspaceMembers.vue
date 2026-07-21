<template>
  <div class="space-y-4" v-loading="loading">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">工作空间成员</h2>
        <p class="text-sm text-slate-500">
          {{ workspaceName }} · 席位 {{ usedSeats }} / {{ totalSeats }}
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <el-button @click="router.push('/workspace')">返回概览</el-button>
        <el-button type="primary" :disabled="!wsId" @click="inviteVisible = true">
          邀请成员
        </el-button>
      </div>
    </div>

    <el-alert
      v-if="!wsId"
      type="warning"
      :closable="false"
      show-icon
      title="请先切换到某个工作空间后再管理成员。"
    />

    <el-alert
      v-else-if="seatsFull"
      type="warning"
      :closable="false"
      show-icon
      title="席位已满，无法继续邀请。请购买额外席位后再试。"
    >
      <template #default>
        <div class="mt-2">
          <el-button type="warning" size="small" :loading="checkoutLoading" @click="buySeats">
            购买席位
          </el-button>
        </div>
      </template>
    </el-alert>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">成员列表</div>
      </template>
      <el-table :data="members" empty-text="暂无成员">
        <el-table-column label="成员" min-width="200">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <el-avatar :size="28" :src="row.user?.avatar || undefined" class="bg-indigo-500 text-white">
                {{ memberInitial(row) }}
              </el-avatar>
              <div class="min-w-0">
                <div class="truncate text-sm font-medium text-slate-800">
                  {{ row.user?.nickname || row.user?.username || row.userId }}
                </div>
                <div class="truncate text-xs text-slate-400">{{ row.user?.email || '-' }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="角色" width="120">
          <template #default="{ row }">{{ roleLabel(row.role) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="110">
          <template #default="{ row }">
            <el-tag size="small" :type="row.status === 'ACTIVE' ? 'success' : 'info'">
              {{ statusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="加入时间" width="180">
          <template #default="{ row }">{{ formatTime(row.joinedAt) }}</template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">邀请链接</div>
          <el-button size="small" :disabled="!wsId" @click="loadInvites">刷新</el-button>
        </div>
      </template>
      <el-table :data="invites" empty-text="暂无邀请">
        <el-table-column label="邮箱" min-width="160">
          <template #default="{ row }">{{ row.email || '通用链接' }}</template>
        </el-table-column>
        <el-table-column label="使用次数" width="120">
          <template #default="{ row }">{{ row.usedCount ?? 0 }} / {{ row.maxUses ?? 1 }}</template>
        </el-table-column>
        <el-table-column label="过期时间" width="170">
          <template #default="{ row }">{{ formatTime(row.expiresAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="copyInvite(row)">复制链接</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <el-dialog v-model="inviteVisible" title="邀请成员" width="440px" destroy-on-close>
      <el-form label-width="90px">
        <el-form-item label="邮箱">
          <el-input v-model="inviteForm.email" placeholder="可选，指定邮箱邀请" />
        </el-form-item>
        <el-form-item label="可用次数">
          <el-input-number v-model="inviteForm.maxUses" :min="1" :max="100" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="inviteVisible = false">取消</el-button>
        <el-button type="primary" :loading="inviting" :disabled="seatsFull" @click="createInvite">
          生成邀请
        </el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { workspaceApi } from '@/api'
import { useWorkspaceStore } from '@/stores/workspace'
import type { WorkspaceInviteItem, WorkspaceMemberItem } from '@/types'
import { toastSuccess, toastWarning } from '@/utils/toast'

const router = useRouter()
const ws = useWorkspaceStore()

const loading = ref(false)
const checkoutLoading = ref(false)
const inviting = ref(false)
const inviteVisible = ref(false)
const members = ref<WorkspaceMemberItem[]>([])
const invites = ref<WorkspaceInviteItem[]>([])
const inviteForm = reactive({ email: '', maxUses: 1 })

const wsId = computed(() =>
  ws.activeId !== 'personal' ? ws.activeId : '',
)

const workspaceName = computed(
  () => ws.currentWorkspace?.name || (wsId.value ? '工作空间' : '未选择'),
)

const totalSeats = computed(() => ws.currentWorkspace?.seatCount ?? 1)
const usedSeats = computed(
  () =>
    ws.currentWorkspace?.memberCount ??
    ws.currentWorkspace?._count?.members ??
    members.value.filter((m) => m.status === 'ACTIVE').length,
)
const seatsFull = computed(
  () => Boolean(wsId.value) && usedSeats.value >= totalSeats.value,
)

function roleLabel(role?: string) {
  const map: Record<string, string> = {
    OWNER: '所有者',
    ADMIN: '管理员',
    MEMBER: '成员',
    GUEST: '访客',
  }
  return map[role || ''] || role || '-'
}

function statusLabel(status?: string) {
  const map: Record<string, string> = {
    ACTIVE: '正常',
    INVITED: '已邀请',
    DISABLED: '已禁用',
  }
  return map[status || ''] || status || '-'
}

function memberInitial(row: WorkspaceMemberItem) {
  const name = row.user?.nickname || row.user?.username || row.user?.email || 'U'
  return name[0]?.toUpperCase() || 'U'
}

function formatTime(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function inviteLink(row: WorkspaceInviteItem) {
  if (row.inviteUrl) return row.inviteUrl
  const origin = window.location.origin
  return `${origin}/workspace/join?token=${encodeURIComponent(row.token)}`
}

async function copyInvite(row: WorkspaceInviteItem) {
  const text = inviteLink(row)
  try {
    await navigator.clipboard.writeText(text)
    toastSuccess('邀请链接已复制')
  } catch {
    toastWarning('复制失败，请手动复制')
  }
}

async function loadMembers() {
  if (!wsId.value) {
    members.value = []
    return
  }
  try {
    const { data } = await workspaceApi.members(wsId.value, { silent: true })
    members.value = Array.isArray(data)
      ? data
      : Array.isArray((data as { items?: WorkspaceMemberItem[] })?.items)
        ? (data as { items: WorkspaceMemberItem[] }).items
        : []
  } catch {
    members.value = []
  }
}

async function loadInvites() {
  if (!wsId.value) {
    invites.value = []
    return
  }
  try {
    const { data } = await workspaceApi.listInvites(wsId.value, { silent: true })
    invites.value = Array.isArray(data)
      ? data
      : Array.isArray((data as { items?: WorkspaceInviteItem[] })?.items)
        ? (data as { items: WorkspaceInviteItem[] }).items
        : []
  } catch {
    invites.value = []
  }
}

async function loadAll() {
  loading.value = true
  try {
    if (!ws.workspaces.length) await ws.loadMine()
    await Promise.all([loadMembers(), loadInvites()])
  } finally {
    loading.value = false
  }
}

async function createInvite() {
  if (!wsId.value) return
  if (seatsFull.value) {
    toastWarning('席位已满，请先购买席位')
    return
  }
  inviting.value = true
  try {
    const { data } = await workspaceApi.createInvite(wsId.value, {
      email: inviteForm.email.trim() || undefined,
      maxUses: inviteForm.maxUses,
    })
    toastSuccess('邀请已创建')
    inviteVisible.value = false
    inviteForm.email = ''
    inviteForm.maxUses = 1
    await loadInvites()
    if (data) {
      await copyInvite(data)
    }
  } finally {
    inviting.value = false
  }
}

async function buySeats() {
  if (!wsId.value) return
  checkoutLoading.value = true
  try {
    const { data } = await workspaceApi.seatCheckout(wsId.value, { seats: 1, quantity: 1 })
    const url =
      (data as { url?: string; checkoutUrl?: string })?.url ||
      (data as { checkoutUrl?: string })?.checkoutUrl
    if (url) {
      window.open(url, '_blank')
      toastSuccess('已打开支付页面')
    } else {
      toastSuccess('席位订单已创建')
      await ws.loadMine()
    }
  } finally {
    checkoutLoading.value = false
  }
}

watch(
  () => ws.activeId,
  () => {
    loadAll()
  },
)

onMounted(loadAll)
</script>