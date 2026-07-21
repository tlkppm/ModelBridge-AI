<template>
  <div
    class="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
  >
    <div
      class="pointer-events-none absolute inset-0 opacity-[0.35]"
      aria-hidden="true"
    >
      <svg class="h-full w-full" viewBox="0 0 360 280" fill="none">
        <circle
          cx="60"
          cy="70"
          r="3"
          class="fill-slate-300 brand-node"
        />
        <circle
          cx="180"
          cy="40"
          r="3"
          class="fill-slate-300 brand-node brand-node-delay"
        />
        <circle
          cx="300"
          cy="80"
          r="3"
          class="fill-slate-300 brand-node brand-node-delay-2"
        />
        <circle
          cx="120"
          cy="160"
          r="3"
          class="fill-slate-300 brand-node brand-node-delay"
        />
        <circle
          cx="250"
          cy="190"
          r="3"
          class="fill-slate-300 brand-node brand-node-delay-2"
        />
        <path
          d="M60 70 L180 40 L300 80 M180 40 L120 160 M180 40 L250 190 M120 160 L250 190"
          class="stroke-slate-200 brand-link"
          stroke-width="1"
        />
      </svg>
    </div>

    <div class="relative">
      <div class="flex items-start justify-between gap-3">
        <div>
          <p class="text-[11px] font-medium uppercase tracking-[0.14em] text-slate-400">
            AI Infrastructure Dashboard
          </p>
          <h3 class="mt-1 text-lg font-semibold tracking-tight text-slate-900">
            ModelBridge
          </h3>
          <p class="mt-0.5 text-xs text-slate-500">系统状态</p>
        </div>
        <span
          class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium"
          :class="statusBadgeClass"
        >
          <span
            class="h-1.5 w-1.5 rounded-full brand-pulse"
            :class="statusDotClass"
          />
          {{ statusText }}
        </span>
      </div>

      <p class="mt-4 text-sm font-medium leading-6 text-slate-800">
        {{ headline }}
      </p>

      <div class="mt-5 grid grid-cols-3 gap-3">
        <div
          v-for="item in stats"
          :key="item.label"
          class="rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-3 text-center"
        >
          <div class="text-xl font-semibold tracking-tight text-slate-900">
            {{ item.display }}
          </div>
          <div class="mt-1 text-[11px] text-slate-500">{{ item.label }}</div>
        </div>
      </div>

      <div class="mt-5 border-t border-slate-100 pt-4">
        <p class="text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400">
          实时能力
        </p>
        <ul class="mt-2.5 space-y-2">
          <li
            v-for="cap in capabilities"
            :key="cap"
            class="flex items-center gap-2 text-sm text-slate-600"
          >
            <span class="h-1 w-1 rounded-full bg-emerald-500" />
            {{ cap }}
          </li>
        </ul>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

const props = withDefaults(
  defineProps<{
    overall?: string
    modelCount?: number
  }>(),
  {
    overall: 'operational',
    modelCount: 0,
  },
)

const displayModelCount = ref(0)
const displayUptime = ref(0)

const capabilities = ['模型健康监控', '智能路由', '缓存加速']

const statusText = computed(() => {
  if (props.overall === 'operational') return '运行正常'
  if (props.overall === 'degraded') return '节点波动'
  if (props.overall === 'outage') return '连接中断'
  return '状态同步中'
})

const headline = computed(() => {
  if (props.overall === 'operational') return '所有智能节点运行正常'
  if (props.overall === 'degraded') return '检测到智能节点波动，正在重新稳定连接'
  if (props.overall === 'outage') return '检测到智能节点波动，正在重新稳定连接'
  return '正在同步基础设施状态'
})

const statusBadgeClass = computed(() => {
  if (props.overall === 'operational') return 'bg-emerald-50 text-emerald-700'
  if (props.overall === 'degraded') return 'bg-amber-50 text-amber-700'
  if (props.overall === 'outage') return 'bg-rose-50 text-rose-700'
  return 'bg-slate-100 text-slate-500'
})

const statusDotClass = computed(() => {
  if (props.overall === 'operational') return 'bg-emerald-500'
  if (props.overall === 'degraded') return 'bg-amber-500'
  if (props.overall === 'outage') return 'bg-rose-500'
  return 'bg-slate-400'
})

const stats = computed(() => [
  {
    label: '支持模型',
    display:
      displayModelCount.value > 0
        ? `${displayModelCount.value}+`
        : props.modelCount > 0
          ? `${props.modelCount}+`
          : '50+',
  },
  {
    label: '服务稳定性',
    display: `${displayUptime.value || 99.9}%`,
  },
  {
    label: '请求处理能力',
    display: '百万级',
  },
])

function animateValue(
  current: { value: number },
  target: number,
  duration = 900,
) {
  const start = performance.now()
  const from = 0
  const step = (now: number) => {
    const t = Math.min(1, (now - start) / duration)
    const eased = 1 - Math.pow(1 - t, 3)
    current.value = Math.round((from + (target - from) * eased) * 10) / 10
    if (t < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

function runCountUp() {
  const models = props.modelCount > 0 ? props.modelCount : 50
  displayModelCount.value = 0
  displayUptime.value = 0
  animateValue(displayModelCount, models)
  animateValue(displayUptime, 99.9)
}

onMounted(runCountUp)
watch(
  () => props.modelCount,
  () => runCountUp(),
)
</script>

<style scoped>
.brand-pulse {
  animation: brand-pulse 2s ease-in-out infinite;
}

.brand-node {
  animation: brand-node 3.2s ease-in-out infinite;
}

.brand-node-delay {
  animation-delay: 0.4s;
}

.brand-node-delay-2 {
  animation-delay: 0.9s;
}

.brand-link {
  stroke-dasharray: 6 8;
  animation: brand-link 8s linear infinite;
}

@keyframes brand-pulse {
  0%,
  100% {
    opacity: 1;
    transform: scale(1);
  }
  50% {
    opacity: 0.55;
    transform: scale(0.85);
  }
}

@keyframes brand-node {
  0%,
  100% {
    opacity: 0.35;
  }
  50% {
    opacity: 0.9;
  }
}

@keyframes brand-link {
  to {
    stroke-dashoffset: -80;
  }
}
</style>