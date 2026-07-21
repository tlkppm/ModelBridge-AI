import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { workspaceApi } from '@/api'
import type { WorkspaceItem } from '@/types'

const CTX_KEY = 'mb_ws_ctx'

function loadActiveId(): string | 'personal' {
  try {
    const raw = localStorage.getItem(CTX_KEY)
    if (!raw || raw === 'personal') return 'personal'
    return raw
  } catch {
    return 'personal'
  }
}

/** 兼容旧版 /workspaces/me（顶层 id 是 membershipId，workspace 嵌套） */
function normalizeMineList(raw: unknown): WorkspaceItem[] {
  const rows = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { items?: unknown[] })?.items)
      ? ((raw as { items: unknown[] }).items)
      : []

  return rows
    .map((row) => {
      const item = row as WorkspaceItem & {
        role?: string
        membershipId?: string
        workspace?: WorkspaceItem & { _count?: { members?: number } }
      }
      // 旧结构：{ id: membershipId, role, workspace: {...} }
      if (item.workspace?.id) {
        const ws = item.workspace
        return {
          ...ws,
          id: ws.id,
          memberCount:
            (ws as WorkspaceItem).memberCount ??
            ws._count?.members ??
            item.memberCount,
          myRole: item.myRole || item.role,
        } satisfies WorkspaceItem
      }
      if (!item?.id) return null
      return {
        ...item,
        myRole: item.myRole || item.role,
      } satisfies WorkspaceItem
    })
    .filter((x): x is WorkspaceItem => !!x?.id)
}

export const useWorkspaceStore = defineStore('workspace', () => {
  const workspaces = ref<WorkspaceItem[]>([])
  const activeId = ref<string | 'personal'>(loadActiveId())
  const loading = ref(false)

  const currentWorkspace = computed(() => {
    if (activeId.value === 'personal') return null
    return workspaces.value.find((w) => w.id === activeId.value) || null
  })

  const isPersonal = computed(() => activeId.value === 'personal')

  function setActive(id: string | 'personal') {
    activeId.value = id
    try {
      localStorage.setItem(CTX_KEY, id)
    } catch {
      // ignore quota / private mode
    }
  }

  async function loadMine() {
    loading.value = true
    try {
      const { data } = await workspaceApi.me({ silent: true })
      const list = normalizeMineList(data)
      workspaces.value = list

      // 当前上下文已不在列表中时回退个人账户
      if (
        activeId.value !== 'personal' &&
        !list.some((w) => w.id === activeId.value)
      ) {
        setActive('personal')
      }
    } catch {
      workspaces.value = []
    } finally {
      loading.value = false
    }
  }

  return {
    workspaces,
    activeId,
    loading,
    currentWorkspace,
    isPersonal,
    setActive,
    loadMine,
  }
})