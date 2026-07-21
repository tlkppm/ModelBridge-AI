<template>
  <div class="space-y-4" v-loading="pageLoading">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">工作空间</h2>
        <p class="text-sm text-slate-500">团队协作、席位与用量概览</p>
      </div>
      <el-button type="primary" @click="createVisible = true">建立智能基地</el-button>
    </div>

    <el-alert
      v-if="ws.isPersonal"
      type="info"
      :closable="false"
      show-icon
      title="当前为个人账户上下文。建立智能基地后，可邀请伙伴共同构建。"
    />

    <div v-if="!ws.workspaces.length && !pageLoading" class="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
      <div class="text-base font-medium text-slate-800">还没有工作空间</div>
      <p class="mt-2 text-sm text-slate-500">创建团队空间，邀请成员协作使用 API</p>
      <el-button class="mt-4" type="primary" @click="createVisible = true">立即创建</el-button>
    </div>

    <div v-else class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <el-card
        v-for="item in ws.workspaces"
        :key="item.id"
        shadow="never"
        class="rounded-2xl transition hover:border-indigo-200"
        :class="ws.activeId === item.id ? 'border-indigo-400 ring-1 ring-indigo-100' : ''"
      >
        <div class="flex items-start gap-3">
          <el-avatar :size="48" :src="item.avatar || undefined" class="bg-indigo-500 text-white">
            {{ (item.name || 'W')[0]?.toUpperCase() }}
          </el-avatar>
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <div class="truncate text-base font-semibold text-slate-900">{{ item.name }}</div>
              <el-tag v-if="ws.activeId === item.id" size="small" type="primary">当前</el-tag>
            </div>
            <p class="mt-1 line-clamp-2 text-xs text-slate-500">
              {{ item.description || '暂无简介' }}
            </p>
            <div class="mt-3 flex flex-wrap gap-2 text-xs text-slate-500">
              <span class="rounded-full bg-slate-50 px-2.5 py-1">
                席位 {{ seatUsed(item) }} / {{ seatTotal(item) }}
              </span>
              <span v-if="item.myRole" class="rounded-full bg-slate-50 px-2.5 py-1">
                角色 {{ roleLabel(item.myRole) }}
              </span>
            </div>
          </div>
        </div>

        <div class="mt-4 flex flex-wrap gap-2">
          <el-button size="small" type="primary" plain @click="onSelect(item.id)">
            {{ ws.activeId === item.id ? '已选中' : '切换' }}
          </el-button>
          <el-button size="small" @click="goMembers(item.id)">成员</el-button>
          <el-button size="small" @click="goSettings(item.id)">设置</el-button>
        </div>
      </el-card>
    </div>

    <!-- 活跃工作空间详情 -->
    <el-card v-if="activeDetail" shadow="never" class="rounded-2xl" v-loading="detailLoading">
      <div class="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div class="flex items-center gap-3">
          <el-avatar :size="40" :src="activeDetail.avatar || undefined" class="bg-indigo-500 text-white">
            {{ (activeDetail.name || 'W')[0]?.toUpperCase() }}
          </el-avatar>
          <div>
            <div class="font-semibold text-slate-900">{{ activeDetail.name }}</div>
            <div class="text-xs text-slate-400">用量与成员摘要</div>
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <el-button size="small" @click="router.push('/workspace/members')">管理成员</el-button>
          <el-button size="small" @click="router.push('/workspace/settings')">工作空间设置</el-button>
        </div>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div class="text-xs text-slate-500">席位占用</div>
          <div class="mt-1 text-2xl font-semibold text-slate-900">
            {{ stats.usedSeats ?? seatUsed(activeDetail) }}
            <span class="text-sm font-normal text-slate-400">/ {{ stats.seatCount ?? seatTotal(activeDetail) }}</span>
          </div>
        </div>
        <div class="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div class="text-xs text-slate-500">本月 AI 消费</div>
          <div class="mt-1 text-2xl font-semibold text-slate-900">
            ${{ Number(stats.totalCost || 0).toFixed(2) }}
            <span
              v-if="stats.monthlyCredit"
              class="text-sm font-normal text-slate-400"
            >
              / ${{ Number(stats.monthlyCredit).toFixed(2) }}
            </span>
          </div>
        </div>
        <div class="rounded-xl border border-slate-100 bg-slate-50 p-4">
          <div class="text-xs text-slate-500">总请求</div>
          <div class="mt-1 text-2xl font-semibold text-slate-900">
            {{ formatNum(stats.totalRequests) }}
          </div>
        </div>
      </div>

      <div v-if="(stats.ranking || []).length" class="mt-4">
        <div class="mb-2 text-sm font-medium text-slate-700">成员消耗（近 30 天）</div>
        <el-table :data="stats.ranking" size="small" max-height="260">
          <el-table-column prop="displayName" label="成员" min-width="120" />
          <el-table-column label="消费" width="110">
            <template #default="{ row }">${{ Number(row.cost || 0).toFixed(2) }}</template>
          </el-table-column>
          <el-table-column label="Token" width="120">
            <template #default="{ row }">{{ formatNum(row.tokens) }}</template>
          </el-table-column>
          <el-table-column label="请求" width="90">
            <template #default="{ row }">{{ formatNum(row.requests) }}</template>
          </el-table-column>
        </el-table>
      </div>
    </el-card>

    <el-dialog v-model="createVisible" title="建立你的智能基地" width="460px" destroy-on-close>
      <p class="mb-4 text-sm leading-6 text-slate-500">
        邀请伙伴，共同构建下一代 AI 应用。
      </p>
      <el-form label-width="80px">
        <el-form-item label="名称" required>
          <el-input v-model="createForm.name" maxlength="64" placeholder="例如：产品研发组" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="createForm.description" type="textarea" :rows="3" maxlength="200" />
        </el-form-item>
        <el-form-item label="头像 URL">
          <el-input v-model="createForm.avatar" placeholder="可选，图片链接" />
        </el-form-item>
        <el-form-item label="时区">
          <el-select v-model="createForm.timezone" class="w-full" filterable>
            <el-option v-for="tz in timezones" :key="tz" :label="tz" :value="tz" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="onCreate">建立基地</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { workspaceApi } from '@/api'
import { useWorkspaceStore } from '@/stores/workspace'
import type { WorkspaceItem, WorkspaceUsageStats } from '@/types'
import { toastSuccess, toastWarning } from '@/utils/toast'

const router = useRouter()
const ws = useWorkspaceStore()

const pageLoading = ref(false)
const detailLoading = ref(false)
const createVisible = ref(false)
const creating = ref(false)
const stats = ref<WorkspaceUsageStats>({})
const createForm = reactive({
  name: '',
  description: '',
  avatar: '',
  timezone: 'Asia/Shanghai',
})

const timezones = [
  'Asia/Shanghai',
  'Asia/Tokyo',
  'Asia/Singapore',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
]

const activeDetail = computed(() => ws.currentWorkspace)

function seatTotal(item: WorkspaceItem) {
  return item.seatCount ?? 1
}

function seatUsed(item: WorkspaceItem) {
  return item.memberCount ?? item._count?.members ?? 0
}

function roleLabel(role?: string) {
  const map: Record<string, string> = {
    OWNER: '所有者',
    ADMIN: '管理员',
    MEMBER: '成员',
    GUEST: '访客',
  }
  return map[role || ''] || role || '-'
}

function formatNum(n?: number) {
  if (n == null) return '-'
  return Number(n).toLocaleString()
}

function onSelect(id: string) {
  ws.setActive(id)
  toastSuccess('已切换工作空间')
}

function goMembers(id: string) {
  ws.setActive(id)
  router.push('/workspace/members')
}

function goSettings(id: string) {
  ws.setActive(id)
  router.push('/workspace/settings')
}

async function loadDetail() {
  const id = ws.activeId
  if (id === 'personal') {
    stats.value = {}
    return
  }
  detailLoading.value = true
  try {
    const { data } = await workspaceApi.usageStats(id, { silent: true })
    stats.value = data || {}
  } catch {
    stats.value = {}
  } finally {
    detailLoading.value = false
  }
}

async function onCreate() {
  if (!createForm.name.trim()) {
    toastWarning('请填写工作空间名称')
    return
  }
  creating.value = true
  try {
    const { data } = await workspaceApi.create({
      name: createForm.name.trim(),
      description: createForm.description.trim() || undefined,
      avatar: createForm.avatar.trim() || undefined,
      timezone: createForm.timezone,
    })
    toastSuccess('智能基地已建立')
    createVisible.value = false
    createForm.name = ''
    createForm.description = ''
    createForm.avatar = ''
    createForm.timezone = 'Asia/Shanghai'
    await ws.loadMine()
    if (data?.id) {
      ws.setActive(data.id)
    }
  } finally {
    creating.value = false
  }
}

watch(
  () => ws.activeId,
  () => {
    loadDetail()
  },
)

onMounted(async () => {
  pageLoading.value = true
  try {
    await ws.loadMine()
    await loadDetail()
  } finally {
    pageLoading.value = false
  }
})
</script>