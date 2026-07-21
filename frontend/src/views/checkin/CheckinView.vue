<template>
  <div class="mx-auto max-w-4xl space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">每日签到</h2>
        <p class="text-sm text-slate-500">智能补给 · 统一余额 · 连续奖励</p>
      </div>
      <el-button :loading="loading" @click="load">刷新</el-button>
    </div>

    <el-alert
      v-if="status && !status.enabled"
      type="info"
      :closable="false"
      show-icon
      title="签到功能暂未开启"
      description="管理员关闭了签到入口。开启后可每日领取余额补给。"
    />

    <div class="grid gap-4 md:grid-cols-3" v-loading="loading">
      <el-card shadow="never" class="rounded-2xl md:col-span-1">
        <div class="text-sm text-slate-500">可用余额</div>
        <div class="mt-2 text-3xl font-semibold text-slate-900">
          ${{ Number(status?.balance ?? auth.user?.balance ?? 0).toFixed(4) }}
        </div>
        <div class="mt-3 space-y-1 text-xs text-slate-400">
          <div>连续签到：{{ status?.streakDays ?? 0 }} 天</div>
          <div>累计签到：{{ status?.totalCheckins ?? 0 }} 次</div>
          <div>累计补给：${{ Number(status?.totalReward ?? 0).toFixed(4) }}</div>
        </div>
      </el-card>

      <el-card shadow="never" class="rounded-2xl md:col-span-2">
        <div class="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div class="text-sm font-semibold text-slate-800">今日智能补给</div>
            <p class="mt-1 text-sm text-slate-500">
              {{
                status?.checkedToday
                  ? '今日已签到，补给已入账。'
                  : status?.canCheckin
                    ? '点击签到，奖励将直接计入统一余额。'
                    : status?.blockReason || '暂不可签到'
              }}
            </p>
            <div class="mt-3 text-2xl font-semibold text-indigo-600">
              +${{ Number(status?.previewReward ?? status?.todayReward ?? 0).toFixed(4) }}
            </div>
            <div
              v-if="status?.settings?.continuousEnabled"
              class="mt-2 text-xs text-slate-400"
            >
              已开启连续签到阶梯奖励
            </div>
          </div>
          <el-button
            type="primary"
            size="large"
            class="min-w-[140px]"
            :loading="checking"
            :disabled="!status?.canCheckin"
            @click="doCheckin"
          >
            {{ status?.checkedToday ? '今日已签到' : '立即签到' }}
          </el-button>
        </div>

        <div
          v-if="successBanner"
          class="mt-4 rounded-xl border border-indigo-100 bg-indigo-50 px-4 py-3 text-sm text-indigo-900"
        >
          <div class="font-semibold">{{ successBanner.title }}{{ successBanner.body }}</div>
          <div class="mt-1">{{ successBanner.amountLabel }}</div>
        </div>
      </el-card>
    </div>

    <el-card shadow="never" class="rounded-2xl" v-loading="loading">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">本月签到日历</div>
          <div class="text-xs text-slate-400">时区 Asia/Shanghai · {{ status?.today || '-' }}</div>
        </div>
      </template>
      <div class="grid grid-cols-7 gap-2">
        <div
          v-for="cell in status?.calendar || []"
          :key="cell.date"
          class="rounded-lg border px-1 py-2 text-center text-xs"
          :class="calendarClass(cell)"
        >
          <div class="font-medium">{{ Number(cell.date.slice(-2)) }}</div>
          <div class="mt-1 scale-90">{{ cell.checked ? '已签' : cell.isToday ? '今日' : '' }}</div>
        </div>
      </div>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">签到记录</div>
      </template>
      <el-table :data="status?.history || []" empty-text="暂无签到记录">
        <el-table-column prop="date" label="日期" width="120" />
        <el-table-column label="奖励" width="110">
          <template #default="{ row }">
            +${{ Number(row.rewardAmount).toFixed(4) }}
          </template>
        </el-table-column>
        <el-table-column prop="streakDay" label="连续天数" width="100" />
        <el-table-column prop="status" label="状态" width="90" />
        <el-table-column label="时间" min-width="160">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { checkinApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import { toastError, toastSuccess } from '@/utils/toast'

type CheckinStatus = {
  enabled: boolean
  balance: number
  today: string
  checkedToday: boolean
  todayReward: number
  previewReward: number
  streakDays: number
  totalCheckins: number
  totalReward: number
  canCheckin: boolean
  blockReason: string
  settings?: {
    dailyRewardAmount: number
    maxBalance: number
    minBalance: number
    continuousEnabled: boolean
    continuousRewards: Array<{ day: number; amount: number }>
  }
  calendar: Array<{ date: string; checked: boolean; isToday: boolean }>
  history: Array<{
    date: string
    rewardAmount: number
    streakDay: number
    source: string
    status: string
    createdAt: string
  }>
}

const auth = useAuthStore()
const loading = ref(false)
const checking = ref(false)
const status = ref<CheckinStatus | null>(null)
const successBanner = ref<{ title: string; body: string; amountLabel: string } | null>(null)

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function calendarClass(cell: { checked: boolean; isToday: boolean }) {
  if (cell.checked) return 'border-indigo-200 bg-indigo-50 text-indigo-700'
  if (cell.isToday) return 'border-amber-200 bg-amber-50 text-amber-800'
  return 'border-slate-100 bg-white text-slate-500'
}

async function load() {
  loading.value = true
  try {
    const { data } = await checkinApi.status()
    status.value = data as CheckinStatus
    if (auth.user && data?.balance != null) {
      auth.user.balance = Number(data.balance)
    }
  } finally {
    loading.value = false
  }
}

async function doCheckin() {
  if (!status.value?.canCheckin) return
  checking.value = true
  try {
    const { data } = await checkinApi.checkin()
    successBanner.value = data?.brand || {
      title: '指挥官，',
      body: '今日智能补给已到账。',
      amountLabel: `账户余额：+$${Number(data?.reward || 0).toFixed(4)}`,
    }
    if (auth.user && data?.balance != null) {
      auth.user.balance = Number(data.balance)
    }
    toastSuccess(data?.message || '签到成功')
    await load()
  } catch (e: any) {
    toastError(e?.response?.data?.message || e?.message || '签到失败')
  } finally {
    checking.value = false
  }
}

onMounted(load)
</script>