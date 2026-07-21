<template>
  <div class="mx-auto max-w-lg space-y-4">
    <div>
      <h2 class="text-lg font-semibold">加入工作空间</h2>
      <p class="text-sm text-slate-500">通过邀请链接加入团队</p>
    </div>

    <el-card shadow="never" class="rounded-2xl" v-loading="loading">
      <div v-if="!token" class="text-sm text-slate-500">
        缺少邀请令牌。请使用完整的邀请链接访问本页。
      </div>
      <div v-else-if="done" class="space-y-3">
        <el-result
          icon="success"
          title="已加入工作空间"
          :sub-title="joinedName ? `欢迎加入「${joinedName}」` : '你现在可以切换到该工作空间'"
        >
          <template #extra>
            <el-button type="primary" @click="router.push('/workspace')">前往工作空间</el-button>
          </template>
        </el-result>
      </div>
      <div v-else-if="errorMsg" class="space-y-3">
        <el-result icon="error" title="加入失败" :sub-title="errorMsg">
          <template #extra>
            <el-button @click="accept">重试</el-button>
            <el-button type="primary" @click="router.push('/workspace')">返回</el-button>
          </template>
        </el-result>
      </div>
      <div v-else class="py-6 text-center text-sm text-slate-500">
        正在验证邀请并加入…
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { workspaceApi } from '@/api'
import { useWorkspaceStore } from '@/stores/workspace'
import type { WorkspaceItem } from '@/types'
import { toastSuccess } from '@/utils/toast'

const route = useRoute()
const router = useRouter()
const ws = useWorkspaceStore()

const loading = ref(false)
const done = ref(false)
const errorMsg = ref('')
const joinedName = ref('')

const token = computed(() => {
  const q = route.query.token
  if (typeof q === 'string') return q.trim()
  if (Array.isArray(q) && typeof q[0] === 'string') return q[0].trim()
  return ''
})

async function accept() {
  if (!token.value) {
    errorMsg.value = '邀请令牌无效'
    return
  }
  loading.value = true
  errorMsg.value = ''
  done.value = false
  try {
    const { data } = await workspaceApi.acceptInvite(token.value)
    const payload = data as {
      id?: string
      workspaceId?: string
      name?: string
      workspace?: WorkspaceItem
    }
    const workspaceId = payload.id || payload.workspaceId || payload.workspace?.id
    joinedName.value = payload.name || payload.workspace?.name || ''
    await ws.loadMine()
    if (workspaceId) {
      ws.setActive(workspaceId)
    }
    done.value = true
    toastSuccess('已成功加入工作空间')
  } catch (e: unknown) {
    const msg =
      (e as { response?: { data?: { message?: string | string[] } } })?.response?.data
        ?.message || (e as Error)?.message || '加入失败'
    errorMsg.value = Array.isArray(msg) ? msg.join(', ') : String(msg)
  } finally {
    loading.value = false
  }
}

onMounted(accept)
</script>