<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">签到管理</h2>
        <p class="text-sm text-slate-500">
          开关、每日奖励、余额门槛、连续奖励与补发。默认关闭，开启后用户侧才显示签到入口。
        </p>
      </div>
      <el-button :loading="loading" @click="reloadAll">刷新</el-button>
    </div>

    <el-card shadow="never" class="rounded-2xl" v-loading="settingsLoading">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-medium">签到系统设置</div>
          <el-tag :type="form.enabled ? 'success' : 'info'" size="small">
            {{ form.enabled ? '已开启' : '已关闭' }}
          </el-tag>
        </div>
      </template>

      <el-form label-width="140px" class="max-w-3xl">
        <el-form-item label="启用签到">
          <el-switch v-model="form.enabled" />
        </el-form-item>
        <el-form-item label="每日奖励 (USD)">
          <el-input-number
            v-model="form.dailyRewardAmount"
            :min="0"
            :step="0.01"
            :precision="4"
          />
        </el-form-item>
        <el-form-item label="最大余额上限">
          <el-input-number v-model="form.maxBalance" :min="0" :step="0.1" :precision="2" />
          <div class="ml-3 text-xs text-slate-400">达到后停止签到奖励；0 = 不限</div>
        </el-form-item>
        <el-form-item label="最低余额门槛">
          <el-input-number v-model="form.minBalance" :min="0" :step="0.1" :precision="2" />
          <div class="ml-3 text-xs text-slate-400">仅余额低于此值可签到；0 = 不启用</div>
        </el-form-item>
        <el-form-item label="连续签到奖励">
          <el-switch v-model="form.continuousEnabled" />
        </el-form-item>
        <el-form-item v-if="form.continuousEnabled" label="阶梯配置">
          <div class="w-full space-y-2">
            <div
              v-for="(row, idx) in form.continuousRewards"
              :key="idx"
              class="flex flex-wrap items-center gap-2"
            >
              <span class="text-xs text-slate-500">第</span>
              <el-input-number v-model="row.day" :min="1" :step="1" />
              <span class="text-xs text-slate-500">天奖励</span>
              <el-input-number v-model="row.amount" :min="0" :step="0.01" :precision="4" />
              <el-button link type="danger" @click="removeReward(idx)">删除</el-button>
            </div>
            <el-button size="small" @click="addReward">添加阶梯</el-button>
          </div>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" @click="saveSettings">保存设置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">补发签到余额</div>
      </template>
      <el-form label-width="100px" class="max-w-xl" @submit.prevent>
        <el-form-item label="用户 ID">
          <el-input v-model="grant.userId" placeholder="目标用户 UUID" />
        </el-form-item>
        <el-form-item label="金额">
          <el-input-number v-model="grant.amount" :min="0.0001" :step="0.01" :precision="4" />
        </el-form-item>
        <el-form-item label="原因">
          <el-input v-model="grant.reason" placeholder="活动奖励 / 补偿" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="granting" @click="doGrant">确认补发</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="font-medium">签到记录</div>
          <div class="flex flex-wrap gap-2">
            <el-input
              v-model="query.username"
              clearable
              placeholder="用户名 / 邮箱"
              class="w-48"
              @keyup.enter="loadRecords"
            />
            <el-button :loading="recordsLoading" @click="loadRecords">查询</el-button>
          </div>
        </div>
      </template>
      <el-table :data="records" v-loading="recordsLoading" empty-text="暂无签到记录">
        <el-table-column prop="username" label="用户" min-width="120" />
        <el-table-column prop="email" label="邮箱" min-width="160" show-overflow-tooltip />
        <el-table-column prop="checkDate" label="日期" width="120" />
        <el-table-column label="奖励" width="110">
          <template #default="{ row }">
            +${{ Number(row.rewardAmount).toFixed(4) }}
          </template>
        </el-table-column>
        <el-table-column prop="streakDay" label="连续" width="80" />
        <el-table-column prop="source" label="来源" width="100" />
        <el-table-column prop="reason" label="说明" min-width="140" show-overflow-tooltip />
        <el-table-column label="时间" width="170">
          <template #default="{ row }">{{ formatTime(row.createdAt) }}</template>
        </el-table-column>
      </el-table>
      <div class="mt-3 flex justify-end">
        <el-pagination
          v-model:current-page="query.page"
          :page-size="query.pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="loadRecords"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { checkinAdminApi } from '@/api'
import { toastError, toastSuccess } from '@/utils/toast'

const loading = ref(false)
const settingsLoading = ref(false)
const recordsLoading = ref(false)
const saving = ref(false)
const granting = ref(false)
const total = ref(0)
const records = ref<any[]>([])

const form = reactive({
  enabled: false,
  dailyRewardAmount: 0.05,
  maxBalance: 10,
  minBalance: 0,
  continuousEnabled: false,
  continuousRewards: [{ day: 1, amount: 0.05 }] as Array<{ day: number; amount: number }>,
})

const grant = reactive({
  userId: '',
  amount: 0.05,
  reason: '活动奖励',
})

const query = reactive({
  page: 1,
  pageSize: 50,
  username: '',
})

function formatTime(v?: string) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}

function addReward() {
  form.continuousRewards.push({ day: 7, amount: 0.5 })
}

function removeReward(idx: number) {
  form.continuousRewards.splice(idx, 1)
}

async function loadSettings() {
  settingsLoading.value = true
  try {
    const { data } = await checkinAdminApi.settings()
    form.enabled = Boolean(data.enabled)
    form.dailyRewardAmount = Number(data.dailyRewardAmount || 0)
    form.maxBalance = Number(data.maxBalance || 0)
    form.minBalance = Number(data.minBalance || 0)
    form.continuousEnabled = Boolean(data.continuousEnabled)
    form.continuousRewards = Array.isArray(data.continuousRewards)
      ? data.continuousRewards.map((x: any) => ({
          day: Number(x.day) || 1,
          amount: Number(x.amount) || 0,
        }))
      : [{ day: 1, amount: form.dailyRewardAmount }]
  } finally {
    settingsLoading.value = false
  }
}

async function saveSettings() {
  saving.value = true
  try {
    await checkinAdminApi.updateSettings({
      enabled: form.enabled,
      dailyRewardAmount: form.dailyRewardAmount,
      maxBalance: form.maxBalance,
      minBalance: form.minBalance,
      continuousEnabled: form.continuousEnabled,
      continuousRewards: form.continuousRewards,
    })
    toastSuccess('签到设置已保存')
    await loadSettings()
  } catch (e: any) {
    toastError(e?.response?.data?.message || e?.message || '保存失败')
  } finally {
    saving.value = false
  }
}

async function loadRecords() {
  recordsLoading.value = true
  try {
    const { data } = await checkinAdminApi.records({
      page: query.page,
      pageSize: query.pageSize,
      username: query.username.trim() || undefined,
    })
    records.value = data.items || []
    total.value = data.total || 0
  } finally {
    recordsLoading.value = false
  }
}

async function doGrant() {
  if (!grant.userId.trim()) {
    toastError('请填写用户 ID')
    return
  }
  granting.value = true
  try {
    const { data } = await checkinAdminApi.grant({
      userId: grant.userId.trim(),
      amount: grant.amount,
      reason: grant.reason,
    })
    toastSuccess(
      `已补发 $${Number(data.amount).toFixed(4)} 给 ${data.username || data.userId}`,
    )
    await loadRecords()
  } catch (e: any) {
    toastError(e?.response?.data?.message || e?.message || '补发失败')
  } finally {
    granting.value = false
  }
}

async function reloadAll() {
  loading.value = true
  try {
    await Promise.all([loadSettings(), loadRecords()])
  } finally {
    loading.value = false
  }
}

onMounted(reloadAll)
</script>