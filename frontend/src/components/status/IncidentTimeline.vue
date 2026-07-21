<template>
  <ol class="space-y-0 border-l border-slate-200 pl-5">
    <li v-for="item in items" :key="item.id" class="relative pb-5 last:pb-0">
      <span
        class="absolute -left-[1.4rem] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white"
        :class="statusDotClass(item.status)"
      />
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div class="min-w-0">
          <component
            :is="item.link ? 'router-link' : 'div'"
            :to="item.link"
            class="text-sm font-medium text-slate-800"
            :class="item.link ? 'hover:text-indigo-600' : ''"
          >
            {{ item.title || item.message }}
          </component>
          <p v-if="item.message && item.title" class="mt-0.5 text-xs leading-5 text-slate-500">
            {{ item.message }}
          </p>
          <div class="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              class="rounded-full px-2 py-0.5 font-medium"
              :class="statusBadgeClass(item.status)"
            >
              {{ item.statusLabel || item.status || '—' }}
            </span>
            <span class="text-slate-400">
              {{ formatDuration(item) }}
            </span>
            <span class="text-slate-300">·</span>
            <span class="text-slate-400">
              {{ formatTime(item.time || item.createdAt || item.startedAt) }}
              <template v-if="item.resolvedAt || item.endedAt">
                → {{ formatTime(item.resolvedAt || item.endedAt) }}
              </template>
            </span>
          </div>
        </div>
        <span
          v-if="item.severityLabel || item.severity || item.impactLevelLabel"
          class="rounded-full px-2 py-0.5 text-[11px]"
          :class="severityClass(item.severity || item.impactLevel)"
        >
          {{ item.severityLabel || item.impactLevelLabel || item.severity }}
        </span>
      </div>
    </li>
    <li v-if="!items.length" class="text-sm text-slate-400">{{ emptyText }}</li>
  </ol>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    items?: Array<{
      id: string
      title?: string
      message?: string
      status?: string
      statusLabel?: string
      severity?: string
      severityLabel?: string
      impactLevel?: string
      impactLevelLabel?: string
      time?: string | Date
      createdAt?: string | Date
      startedAt?: string | Date
      resolvedAt?: string | Date | null
      endedAt?: string | Date | null
      durationMinutes?: number
      durationLabel?: string
      link?: string
    }>
    emptyText?: string
  }>(),
  {
    items: () => [],
    emptyText: '暂无记录',
  },
)

function formatTime(v?: string | Date | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function formatDuration(item: {
  durationLabel?: string
  durationMinutes?: number
  startedAt?: string | Date
  resolvedAt?: string | Date | null
  endedAt?: string | Date | null
}) {
  if (item.durationLabel) return item.durationLabel
  if (item.durationMinutes) return `约 ${item.durationMinutes} 分钟`
  if (item.startedAt) {
    const end = item.resolvedAt || item.endedAt || new Date()
    const mins = Math.max(
      1,
      Math.round((new Date(end).getTime() - new Date(item.startedAt).getTime()) / 60000),
    )
    return `约 ${mins} 分钟`
  }
  return ''
}

function statusDotClass(status?: string) {
  if (status === 'resolved') return 'bg-emerald-500'
  if (status === 'monitoring') return 'bg-amber-400'
  if (status === 'identified') return 'bg-orange-500'
  if (status === 'investigating') return 'bg-rose-500'
  return 'bg-slate-300'
}

function statusBadgeClass(status?: string) {
  if (status === 'resolved') return 'bg-emerald-100 text-emerald-800'
  if (status === 'monitoring') return 'bg-amber-100 text-amber-800'
  if (status === 'identified') return 'bg-orange-100 text-orange-800'
  if (status === 'investigating') return 'bg-rose-100 text-rose-800'
  return 'bg-slate-100 text-slate-600'
}

function severityClass(s?: string) {
  const v = (s || '').toUpperCase()
  if (v === 'CRITICAL') return 'bg-rose-100 text-rose-800'
  if (v === 'MAJOR' || v === 'HIGH') return 'bg-orange-100 text-orange-800'
  if (v === 'MINOR' || v === 'MEDIUM') return 'bg-amber-100 text-amber-800'
  if (v === 'LOW') return 'bg-slate-100 text-slate-600'
  return 'bg-slate-100 text-slate-600'
}
</script>