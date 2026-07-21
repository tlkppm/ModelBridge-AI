<template>
  <div
    class="flex flex-wrap items-start justify-between gap-3 border-b border-slate-50 px-5 py-4 last:border-0"
  >
    <div class="flex min-w-0 items-start gap-3">
      <BrandLogo :brand="brand" :logo-url="logoUrl" :name="name" />
      <div class="min-w-0">
        <router-link
          :to="href"
          class="font-medium text-slate-900 hover:text-indigo-600"
        >
          {{ displayName }}
        </router-link>
        <div class="mt-0.5 truncate text-xs text-slate-400">
          {{ name }} · {{ providerName }}
        </div>
        <div
          v-if="description && !incident"
          class="mt-1 max-w-md text-xs leading-5 text-slate-500"
        >
          {{ description }}
        </div>
        <div
          v-if="incident"
          class="mt-2 max-w-lg space-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600"
        >
          <div class="font-medium text-slate-800">
            当前事件：
            <router-link
              :to="`/incidents/${incident.id}`"
              class="text-indigo-600 hover:underline"
            >
              {{ incident.title }}
            </router-link>
          </div>
          <div>
            影响范围：{{ incident.impactScopeLabel || incident.impactScope || '部分用户' }}
          </div>
          <div v-if="incident.rootCause || incident.rootCauseSummary">
            问题定位：{{ incident.rootCause || stripPrefix(incident.rootCauseSummary) }}
          </div>
          <div>
            恢复状态：{{
              incident.recoveryStatus ||
              incident.statusLabelZh ||
              incident.statusLabel ||
              incident.status
            }}
          </div>
        </div>
      </div>
    </div>
    <div class="flex flex-wrap items-center gap-4 text-sm">
      <span v-if="averageLatency" class="text-slate-500">{{ averageLatency }}ms</span>
      <span v-if="successRate != null" class="text-slate-500">{{ successRate }}%</span>
      <span v-if="lastCheck" class="hidden text-xs text-slate-400 sm:inline">
        {{ formatTime(lastCheck) }}
      </span>
      <span
        class="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium"
        :class="badgeClass"
      >
        <el-icon :size="14">
          <component :is="statusIcon" />
        </el-icon>
        {{ operationalLabel || statusLabel }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  CircleCheckFilled,
  CircleCloseFilled,
  QuestionFilled,
  WarningFilled,
} from '@element-plus/icons-vue'
import BrandLogo from '@/components/BrandLogo.vue'

const props = defineProps<{
  modelId: string
  name: string
  displayName: string
  brand?: string
  logoUrl?: string
  providerName?: string
  currentStatus?: string
  averageLatency?: number
  successRate?: number | null
  lastCheck?: string | Date | null
  description?: string
  operationalLabel?: string
  label?: string
  href?: string
  incident?: {
    id: string
    title?: string
    status?: string
    statusLabel?: string
    statusLabelZh?: string
    recoveryStatus?: string
    impactScope?: string
    impactScopeLabel?: string
    rootCause?: string
    rootCauseSummary?: string
  } | null
}>()

const href = computed(
  () => props.href || `/model-status/${encodeURIComponent(props.name || props.modelId)}`,
)

const statusLabel = computed(() => {
  if (props.label) return props.label
  if (props.currentStatus === 'HEALTHY') return '正常运行'
  if (props.currentStatus === 'DEGRADED') return '性能降级'
  if (props.currentStatus === 'OFFLINE') return '服务不可用'
  return '未知'
})

const statusIcon = computed(() => {
  if (props.currentStatus === 'HEALTHY') return CircleCheckFilled
  if (props.currentStatus === 'DEGRADED') return WarningFilled
  if (props.currentStatus === 'OFFLINE') return CircleCloseFilled
  return QuestionFilled
})

const badgeClass = computed(() => {
  if (props.currentStatus === 'HEALTHY') return 'bg-emerald-50 text-emerald-700'
  if (props.currentStatus === 'DEGRADED') return 'bg-amber-50 text-amber-700'
  if (props.currentStatus === 'OFFLINE') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
})

function formatTime(v?: string | Date | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function stripPrefix(s?: string) {
  if (!s) return ''
  return s.replace(/^问题定位：/, '')
}
</script>