<template>
  <section class="rounded-2xl border border-slate-100 bg-white p-6 shadow-sm">
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 class="text-sm font-semibold text-slate-800">Status Calendar</h2>
        <p class="mt-0.5 text-xs text-slate-400">过去 {{ cells.length || 90 }} 天每日状态</p>
      </div>
      <div class="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
        <span class="inline-flex items-center gap-1">
          <i class="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> 正常
        </span>
        <span class="inline-flex items-center gap-1">
          <i class="h-2.5 w-2.5 rounded-sm bg-amber-400" /> 性能下降
        </span>
        <span class="inline-flex items-center gap-1">
          <i class="h-2.5 w-2.5 rounded-sm bg-orange-500" /> 部分故障
        </span>
        <span class="inline-flex items-center gap-1">
          <i class="h-2.5 w-2.5 rounded-sm bg-rose-500" /> 服务中断
        </span>
        <span class="inline-flex items-center gap-1">
          <i class="h-2.5 w-2.5 rounded-sm bg-slate-200" /> 无数据
        </span>
      </div>
    </div>

    <div class="flex flex-wrap gap-1">
      <button
        v-for="cell in cells"
        :key="cell.date"
        type="button"
        class="h-3 w-3 rounded-[3px] transition hover:ring-2 hover:ring-indigo-300"
        :class="levelClass(cell.level)"
        :title="tooltip(cell)"
        @click="onSelect(cell)"
      />
    </div>

    <div v-if="selected" class="mt-4 rounded-xl border border-slate-100 bg-slate-50/80 p-4">
      <div class="flex items-center justify-between gap-2">
        <div class="text-sm font-medium text-slate-800">{{ selected.date }} · {{ selected.label }}</div>
        <button type="button" class="text-xs text-slate-400 hover:text-slate-600" @click="selected = null">
          关闭
        </button>
      </div>
      <div class="mt-1 text-xs text-slate-500">
        可用率
        {{ selected.availability == null ? '无数据' : `${selected.availability}%` }}
        · 探测 {{ selected.checks || 0 }} 次
      </div>
      <ul v-if="selected.incidents?.length" class="mt-3 space-y-2">
        <li v-for="inc in selected.incidents" :key="inc.id">
          <router-link
            :to="`/incidents/${inc.id}`"
            class="text-sm text-indigo-600 hover:underline"
          >
            {{ inc.title }}
          </router-link>
          <span class="ml-2 text-xs text-slate-400">{{ inc.severity }}</span>
        </li>
      </ul>
      <p v-else class="mt-2 text-xs text-slate-400">当日无事件记录</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'

export type CalendarCell = {
  date: string
  level: string
  label?: string
  availability?: number | null
  checks?: number
  incidentCount?: number
  incidents?: Array<{ id: string; title: string; severity?: string; status?: string }>
}

const props = withDefaults(
  defineProps<{
    cells?: CalendarCell[]
  }>(),
  { cells: () => [] },
)

const emit = defineEmits<{
  select: [cell: CalendarCell]
}>()

const selected = ref<CalendarCell | null>(null)

function levelClass(level: string) {
  if (level === 'operational') return 'bg-emerald-500'
  if (level === 'degraded') return 'bg-amber-400'
  if (level === 'partial') return 'bg-orange-500'
  if (level === 'outage') return 'bg-rose-500'
  return 'bg-slate-200'
}

function tooltip(cell: CalendarCell) {
  const av =
    cell.availability == null ? '无数据' : `${cell.availability}%`
  return `${cell.date} · ${cell.label || cell.level} · ${av}`
}

function onSelect(cell: CalendarCell) {
  selected.value = cell
  emit('select', cell)
}
</script>