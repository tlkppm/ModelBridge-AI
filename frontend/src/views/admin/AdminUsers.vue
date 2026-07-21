<template>
  <div class="admin-users">
    <!-- 页头：标题独占一行，不与筛选区并排 -->
    <header class="page-header">
      <h2 class="page-title">用户管理</h2>
      <p class="page-desc">列表 · 详情 · 封禁 · 密码 · 额度 · 套餐 · API · 审计</p>
    </header>

    <!-- 筛选：CSS Grid 横排，强制 EP 控件铺满单元格 -->
    <el-card shadow="never" class="filter-card">
      <div class="filter-grid">
        <el-input
          v-model="keyword"
          placeholder="搜索用户名/邮箱/昵称"
          clearable
          class="filter-item filter-keyword"
          @keyup.enter="search"
        />
        <el-select
          v-model="filterStatus"
          clearable
          placeholder="状态"
          class="filter-item"
          @change="search"
        >
          <el-option label="ACTIVE" value="ACTIVE" />
          <el-option label="DISABLED" value="DISABLED" />
          <el-option label="BANNED" value="BANNED" />
          <el-option label="PENDING" value="PENDING" />
          <el-option label="LOCKED" value="LOCKED" />
        </el-select>
        <el-select
          v-model="filterRisk"
          clearable
          placeholder="风险"
          class="filter-item"
          @change="search"
        >
          <el-option label="LOW" value="LOW" />
          <el-option label="MEDIUM" value="MEDIUM" />
          <el-option label="HIGH" value="HIGH" />
        </el-select>
        <el-select
          v-model="filterLevel"
          clearable
          placeholder="等级"
          class="filter-item"
          @change="search"
        >
          <el-option label="STANDARD" value="STANDARD" />
          <el-option label="VERIFIED" value="VERIFIED" />
          <el-option label="VIP" value="VIP" />
          <el-option label="ENTERPRISE" value="ENTERPRISE" />
          <el-option label="DEVELOPER" value="DEVELOPER" />
        </el-select>
        <el-select v-model="sortBy" class="filter-item" @change="search">
          <el-option label="注册时间" value="createdAt" />
          <el-option label="最后登录" value="lastLoginAt" />
          <el-option label="余额" value="balance" />
          <el-option label="风险分" value="riskScore" />
          <el-option label="用户名" value="username" />
        </el-select>
        <el-select v-model="sortOrder" class="filter-item" @change="search">
          <el-option label="降序" value="desc" />
          <el-option label="升序" value="asc" />
        </el-select>
        <div class="filter-actions">
          <el-button type="primary" @click="search">搜索</el-button>
          <el-button @click="exportPage">导出本页</el-button>
        </div>
      </div>
    </el-card>

    <!-- 批量操作 -->
    <div
      v-if="selectedIds.length"
      class="flex flex-wrap items-center gap-2 rounded-xl bg-indigo-50 px-3 py-2 text-sm"
    >
      <span class="text-indigo-700">已选 {{ selectedIds.length }} 人</span>
      <el-button size="small" @click="batch('enable')">批量启用</el-button>
      <el-button size="small" type="warning" @click="batch('disable')">批量禁用</el-button>
      <el-button size="small" type="primary" @click="batchNotify">批量通知</el-button>
      <el-button size="small" type="success" @click="batchQuota">批量赠送 Token</el-button>
      <el-button size="small" @click="exportSelected">导出选中</el-button>
      <el-button size="small" text @click="selectedIds = []">清空</el-button>
    </div>

    <el-card shadow="never" class="table-card">
      <el-table
        :data="items"
        v-loading="loading"
        row-key="id"
        class="users-table"
        table-layout="auto"
        @selection-change="onSelect"
      >
        <el-table-column type="selection" width="44" />
        <el-table-column label="用户" min-width="180">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <el-avatar :size="32" class="bg-indigo-100 text-indigo-700">
                {{ (row.username || '?').slice(0, 1).toUpperCase() }}
              </el-avatar>
              <div>
                <div class="font-medium">{{ row.username }}</div>
                <div class="text-xs text-slate-400">{{ row.email }}</div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="等级" width="100">
          <template #default="{ row }">{{ row.levelCode || 'STANDARD' }}</template>
        </el-table-column>
        <el-table-column label="套餐" width="100">
          <template #default="{ row }">{{ row.currentPlan || '-' }}</template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="statusType(row.status)" size="small">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="Token" width="120">
          <template #default="{ row }">
            <span class="text-xs">{{ fmtNum(row.tokenUsed) }} / {{ fmtNum(row.tokenTotal) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="余额" width="100">
          <template #default="{ row }">${{ Number(row.balance || 0).toFixed(2) }}</template>
        </el-table-column>
        <el-table-column label="风险" width="90">
          <template #default="{ row }">
            <span :class="riskClass(row.riskLevel)">{{ row.riskLevel || 'LOW' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="注册" width="150">
          <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
        </el-table-column>
        <el-table-column label="最后登录" width="150">
          <template #default="{ row }">{{ fmtTime(row.lastLoginAt) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openDetail(row)">详情</el-button>
            <el-button link type="primary" @click="editBalance(row)">余额</el-button>
            <el-button
              v-if="row.status !== 'BANNED'"
              link
              type="danger"
              @click="ban(row)"
            >封禁</el-button>
            <el-button v-else link type="success" @click="unban(row)">解封</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="mt-4 flex justify-end">
        <el-pagination
          v-model:current-page="page"
          :page-size="pageSize"
          :total="total"
          layout="total, prev, pager, next"
          @current-change="load"
        />
      </div>
    </el-card>

    <!-- 用户详情抽屉 -->
    <el-drawer v-model="detailVisible" title="用户详情" size="640px" destroy-on-close>
      <div v-if="detail" v-loading="detailLoading" class="space-y-4">
        <div class="rounded-xl bg-slate-50 p-4 text-sm">
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div class="text-base font-semibold">
                {{ detail.user.username }}
                <el-tag :type="statusType(detail.user.status)" size="small" class="ml-2">
                  {{ detail.user.status }}
                </el-tag>
              </div>
              <div class="mt-1 text-slate-500">{{ detail.user.email }}</div>
              <div class="mt-1 text-slate-500">
                角色 {{ detail.user.roleCode || detail.user.role }} · 等级
                {{ detail.user.levelCode }} · 昵称 {{ detail.user.nickname || '-' }}
              </div>
              <div class="mt-1 text-slate-500">
                余额 ${{ Number(detail.user.balance).toFixed(4) }} · IP
                {{ detail.user.lastLoginIp || '-' }}
              </div>
              <div v-if="detail.user.banReason" class="mt-1 text-rose-600">
                封禁原因：{{ detail.user.banReason }}
                <span v-if="detail.user.bannedUntil">
                  · 至 {{ fmtTime(detail.user.bannedUntil) }}
                </span>
              </div>
            </div>
            <div class="text-right text-xs text-slate-500">
              <div>安全 {{ detail.security?.securityLevel }} · {{ detail.security?.securityScore }}</div>
              <div>2FA {{ detail.security?.twoFactorEnabled ? '开' : '关' }}</div>
              <div>邮箱验证 {{ detail.security?.emailVerified ? '是' : '否' }}</div>
              <div>会话 {{ detail.security?.activeSessions || 0 }}</div>
            </div>
          </div>
        </div>

        <!-- 快捷操作 -->
        <div class="flex flex-wrap gap-2">
          <el-button size="small" @click="editProfile">改资料</el-button>
          <el-button size="small" @click="editApiPerm">API权限</el-button>
          <el-button size="small" @click="editBalance(detail.user)">改余额</el-button>
          <el-button size="small" type="success" @click="giftTokens(detail.user)">赠送 Token</el-button>
          <el-button size="small" @click="assignPlan">改套餐</el-button>
          <el-button size="small" @click="resetPwd">重置密码</el-button>
          <el-button size="small" @click="forcePwd">强制改密</el-button>
          <el-button size="small" type="warning" @click="forceLogout">踢下线</el-button>
          <el-button size="small" type="danger" plain @click="riskLimit">限流</el-button>
          <el-button size="small" type="danger" plain @click="riskFreeze">冻结API</el-button>
          <el-button size="small" @click="riskUnfreeze">解冻API</el-button>
          <el-button size="small" @click="sendNotify">发通知</el-button>
          <el-button size="small" type="danger" plain @click="resetKeys">禁用全部 Key</el-button>
          <el-button
            v-if="detail.user.status !== 'BANNED'"
            size="small"
            type="danger"
            @click="ban(detail.user)"
          >封禁</el-button>
          <el-button v-else size="small" type="success" @click="unban(detail.user)">解封</el-button>
          <el-button size="small" type="danger" plain @click="softDelete">软删除</el-button>
          <el-button size="small" type="danger" @click="hardDelete">永久删除</el-button>
        </div>

        <el-tabs v-model="detailTab">
          <el-tab-pane label="API Keys" name="keys">
            <el-table :data="detail.apiKeys" size="small" max-height="220" empty-text="无">
              <el-table-column prop="name" label="名称" width="100" />
              <el-table-column prop="status" label="状态" width="80" />
              <el-table-column prop="usageCount" label="调用" width="70" />
              <el-table-column label="最近使用" min-width="130">
                <template #default="{ row }">{{ fmtTime(row.lastUsedAt) }}</template>
              </el-table-column>
              <el-table-column label="操作" width="140">
                <template #default="{ row }">
                  <el-button
                    link
                    type="warning"
                    @click="setKeyStatus(row, row.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE')"
                  >
                    {{ row.status === 'ACTIVE' ? '禁用' : '启用' }}
                  </el-button>
                  <el-button link type="danger" @click="delKey(row)">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="额度管理" name="quota">
            <div v-loading="quotaLoading" class="space-y-4">
              <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div class="text-xs font-medium uppercase tracking-wide text-slate-400">
                      当前套餐
                    </div>
                    <div class="mt-1 text-base font-semibold text-slate-900">
                      {{ quotaOverview?.plan?.name || '未订阅' }}
                    </div>
                    <div class="mt-1 text-xs text-slate-500">
                      有效期：
                      {{ fmtTime(quotaOverview?.plan?.startTime) }}
                      至
                      {{ fmtTime(quotaOverview?.plan?.endTime) }}
                    </div>
                  </div>
                  <div class="text-right">
                    <div class="text-xs text-slate-400">美元余额</div>
                    <div class="text-lg font-semibold text-slate-900">
                      ${{ Number(quotaOverview?.user?.balance ?? detail?.user?.balance ?? 0).toFixed(4) }}
                    </div>
                  </div>
                </div>
                <div class="mt-3 flex flex-wrap gap-2">
                  <el-button type="primary" size="small" @click="openResetQuota">
                    重置套餐额度
                  </el-button>
                  <el-button size="small" @click="openAdjustQuota">自定义调整</el-button>
                  <el-button size="small" @click="loadQuotaOverview">刷新</el-button>
                </div>
              </div>

              <div class="grid gap-2 sm:grid-cols-2">
                <div
                  v-for="q in quotaOverview?.quotas || []"
                  :key="q.key"
                  class="rounded-lg border border-slate-200 bg-white p-3"
                >
                  <div class="text-xs font-medium text-slate-500">{{ q.title }}</div>
                  <div class="mt-1 text-sm font-semibold text-slate-900">
                    {{ q.usedLabel || q.used }} / {{ q.limitLabel || q.limit || '不限' }}
                  </div>
                  <div class="mt-1 text-[11px] text-slate-400">
                    剩余 {{ q.remainingLabel ?? q.remaining ?? '-' }}
                    <span v-if="q.overrideBonus"> · 覆盖 +{{ q.overrideBonus }}</span>
                  </div>
                </div>
                <div class="rounded-lg border border-slate-200 bg-white p-3">
                  <div class="text-xs font-medium text-slate-500">账户 Token 额度</div>
                  <div class="mt-1 text-sm font-semibold text-slate-900">
                    {{ fmtNum(quotaOverview?.tokenQuota?.used) }} /
                    {{ fmtNum(quotaOverview?.tokenQuota?.total) }}
                  </div>
                  <div class="mt-1 text-[11px] text-slate-400">
                    剩余 {{ fmtNum(quotaOverview?.tokenQuota?.remaining) }}
                    ·
                    {{ quotaOverview?.tokenQuota?.frozen ? '已冻结' : '正常' }}
                  </div>
                </div>
              </div>

              <div>
                <div class="mb-2 text-xs font-medium text-slate-500">额度时间线</div>
                <div
                  v-if="!(quotaOverview?.timeline || []).length"
                  class="rounded-lg border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400"
                >
                  暂无记录
                </div>
                <ul v-else class="max-h-48 space-y-2 overflow-y-auto">
                  <li
                    v-for="(item, idx) in quotaOverview.timeline"
                    :key="idx"
                    class="rounded-lg border border-slate-100 bg-white px-3 py-2"
                  >
                    <div class="text-[11px] text-slate-400">{{ fmtTime(item.at) }}</div>
                    <div class="text-sm font-medium text-slate-800">{{ item.title }}</div>
                    <div v-if="item.detail" class="text-xs text-slate-500">{{ item.detail }}</div>
                  </li>
                </ul>
              </div>

              <div>
                <div class="mb-2 text-xs font-medium text-slate-500">额度变更日志</div>
                <el-table
                  :data="quotaOverview?.logs || []"
                  size="small"
                  max-height="220"
                  empty-text="无变更记录"
                >
                  <el-table-column prop="adminName" label="管理员" width="90" />
                  <el-table-column prop="type" label="类型" width="80" />
                  <el-table-column prop="quotaTypeLabel" label="额度" min-width="110" />
                  <el-table-column label="变更" width="90">
                    <template #default="{ row }">
                      {{ row.delta > 0 ? '+' : '' }}{{ row.delta }}
                    </template>
                  </el-table-column>
                  <el-table-column prop="reason" label="原因" min-width="120" show-overflow-tooltip />
                  <el-table-column prop="ip" label="IP" width="110" />
                  <el-table-column label="时间" width="140">
                    <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
                  </el-table-column>
                </el-table>
              </div>

              <div>
                <div class="mb-2 text-xs font-medium text-slate-500">遗留 UserQuota 表</div>
                <el-table :data="detail.quotas" size="small" max-height="140" empty-text="无">
                  <el-table-column prop="quotaType" label="类型" width="100" />
                  <el-table-column prop="total" label="总量" width="100" />
                  <el-table-column prop="used" label="已用" width="100" />
                  <el-table-column label="冻结" width="80">
                    <template #default="{ row }">{{ row.frozen ? '是' : '否' }}</template>
                  </el-table-column>
                  <el-table-column label="操作" width="100">
                    <template #default="{ row }">
                      <el-button link type="warning" @click="toggleFreeze(row)">
                        {{ row.frozen ? '解冻' : '冻结' }}
                      </el-button>
                    </template>
                  </el-table-column>
                </el-table>
              </div>
            </div>
          </el-tab-pane>

          <el-tab-pane label="套餐" name="plan">
            <el-table :data="detail.subscriptionHistory" size="small" max-height="200" empty-text="无">
              <el-table-column label="套餐" min-width="100">
                <template #default="{ row }">{{ row.plan?.name || row.planId }}</template>
              </el-table-column>
              <el-table-column prop="status" label="状态" width="90" />
              <el-table-column label="开始" width="140">
                <template #default="{ row }">{{ fmtTime(row.startTime) }}</template>
              </el-table-column>
              <el-table-column label="结束" width="140">
                <template #default="{ row }">{{ fmtTime(row.endTime) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="调用" name="usage">
            <div class="mb-2 flex justify-end">
              <el-button size="small" @click="exportUsage">导出调用记录</el-button>
            </div>
            <el-table :data="detail.usageLogs" size="small" max-height="220" empty-text="无">
              <el-table-column prop="model" label="模型" min-width="120" show-overflow-tooltip />
              <el-table-column prop="totalTokens" label="Token" width="80" />
              <el-table-column prop="status" label="状态" width="80" />
              <el-table-column prop="ip" label="IP" width="110" />
              <el-table-column label="时间" width="140">
                <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="登录/设备" name="login">
            <div class="mb-2 text-xs font-medium text-slate-500">活跃会话</div>
            <el-table :data="detail.sessions" size="small" max-height="140" empty-text="无会话" class="mb-3">
              <el-table-column prop="device" label="设备" width="90" />
              <el-table-column prop="browser" label="浏览器" width="90" />
              <el-table-column prop="ip" label="IP" width="120" />
              <el-table-column label="活跃" min-width="130">
                <template #default="{ row }">{{ fmtTime(row.lastSeenAt) }}</template>
              </el-table-column>
            </el-table>
            <div class="mb-2 text-xs font-medium text-slate-500">登录历史</div>
            <el-table :data="detail.loginLogs" size="small" max-height="160" empty-text="无">
              <el-table-column prop="status" label="结果" width="80" />
              <el-table-column prop="ip" label="IP" width="120" />
              <el-table-column prop="device" label="设备" width="80" />
              <el-table-column label="时间" min-width="140">
                <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <el-tab-pane label="流水/审计" name="audit">
            <div class="mb-2 text-xs font-medium text-slate-500">余额流水</div>
            <el-table
              :data="detail.balanceTransactions"
              size="small"
              max-height="140"
              empty-text="无"
              class="mb-3"
            >
              <el-table-column prop="type" label="类型" width="90" />
              <el-table-column prop="amount" label="金额" width="90" />
              <el-table-column prop="description" label="说明" min-width="120" show-overflow-tooltip />
              <el-table-column label="时间" width="140">
                <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
              </el-table-column>
            </el-table>
            <div class="mb-2 text-xs font-medium text-slate-500">管理员操作</div>
            <el-table :data="detail.actionLogs" size="small" max-height="160" empty-text="无">
              <el-table-column prop="action" label="动作" width="140" />
              <el-table-column prop="description" label="说明" min-width="140" show-overflow-tooltip />
              <el-table-column label="时间" width="140">
                <template #default="{ row }">{{ fmtTime(row.createdAt) }}</template>
              </el-table-column>
            </el-table>
          </el-tab-pane>
        </el-tabs>
      </div>
    </el-drawer>

    <el-dialog v-model="resetVisible" title="确认重置该用户套餐额度？" width="520px" destroy-on-close>
      <div class="space-y-3 text-sm text-slate-700">
        <div>用户：{{ detail?.user?.username || '-' }}</div>
        <div>套餐：{{ quotaOverview?.plan?.name || '未订阅' }}</div>
        <el-radio-group v-model="resetMode" class="mt-2">
          <el-radio value="all">重置全部额度</el-radio>
          <el-radio value="partial">仅重置所选类型</el-radio>
        </el-radio-group>
        <div v-if="resetMode === 'partial'" class="rounded-lg border border-slate-200 p-3">
          <el-checkbox-group v-model="resetTypes">
            <el-checkbox value="dailyRequests">每日请求</el-checkbox>
            <el-checkbox value="monthlyTokens">Token 额度</el-checkbox>
            <el-checkbox value="monthlyCredit">美元额度（AI Credit）</el-checkbox>
            <el-checkbox value="token">账户 Token</el-checkbox>
          </el-checkbox-group>
        </div>
        <div v-else class="rounded-lg border border-emerald-100 bg-emerald-50/60 p-3 text-xs leading-6 text-emerald-900">
          <div>重置每日请求次数</div>
          <div>恢复 Token 额度</div>
          <div>恢复美元额度（AI Credit）</div>
        </div>
        <el-input v-model="resetReason" type="textarea" :rows="2" placeholder="操作原因（必填）" />
      </div>
      <template #footer>
        <el-button @click="resetVisible = false">取消</el-button>
        <el-button type="primary" :loading="quotaSaving" @click="confirmResetQuota">确认重置</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="adjustVisible" title="自定义调整额度" width="560px" destroy-on-close>
      <div class="space-y-3">
        <el-form label-width="110px">
          <el-form-item label="额度类型">
            <el-select v-model="adjustForm.quotaType" class="w-full">
              <el-option label="AI Credit（美元）" value="monthlyCredit" />
              <el-option label="每日请求次数" value="dailyRequests" />
              <el-option label="月 Token" value="monthlyTokens" />
              <el-option label="账户余额（美元）" value="balance" />
              <el-option label="账户 Token" value="token" />
            </el-select>
          </el-form-item>
          <el-form-item label="调整量">
            <el-input-number v-model="adjustForm.delta" :step="1" class="w-full" />
            <div class="mt-1 text-[11px] text-slate-400">正数增加，负数扣减。例：+50 美元 / +5000 次 / +2M Token</div>
          </el-form-item>
          <el-form-item label="原因">
            <el-input v-model="adjustForm.reason" type="textarea" :rows="2" placeholder="活动补偿 / 异常纠正 等" />
          </el-form-item>
        </el-form>
      </div>
      <template #footer>
        <el-button @click="adjustVisible = false">取消</el-button>
        <el-button type="primary" :loading="quotaSaving" @click="confirmAdjustQuota">确认调整</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { adminApi, plansApi } from '@/api'
import type { UserInfo } from '@/types'
import { toastSuccess, toastWarning } from '@/utils/toast'

type AdminUserRow = UserInfo & {
  currentPlan?: string | null
  tokenUsed?: number
  tokenTotal?: number
  apiKeyCount?: number
  banReason?: string
  bannedUntil?: string | null
  forcePasswordChange?: boolean
}

const items = ref<AdminUserRow[]>([])
const loading = ref(false)
const page = ref(1)
const pageSize = 20
const total = ref(0)
const keyword = ref('')
const filterStatus = ref('')
const filterRisk = ref('')
const filterLevel = ref('')
const sortBy = ref('createdAt')
const sortOrder = ref<'asc' | 'desc'>('desc')
const selectedIds = ref<string[]>([])

const detailVisible = ref(false)
const detailLoading = ref(false)
const detail = ref<any>(null)
const detailTab = ref('keys')
const currentId = ref('')

const quotaLoading = ref(false)
const quotaOverview = ref<any>(null)
const quotaSaving = ref(false)
const resetVisible = ref(false)
const resetMode = ref<'all' | 'partial'>('all')
const resetTypes = ref<string[]>([
  'dailyRequests',
  'monthlyTokens',
  'monthlyCredit',
  'token',
])
const resetReason = ref('管理员重置套餐额度')
const adjustVisible = ref(false)
const adjustForm = ref({
  quotaType: 'monthlyCredit',
  delta: 50,
  reason: '活动补偿',
})

watch(detailTab, (tab) => {
  if (tab === 'quota' && currentId.value) {
    loadQuotaOverview()
  }
})

function fmtTime(v?: string | null) {
  if (!v) return '-'
  return new Date(v).toLocaleString()
}
function fmtNum(n?: number) {
  if (n == null) return '0'
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`
  return String(n)
}
function statusType(s?: string) {
  if (s === 'ACTIVE') return 'success'
  if (s === 'BANNED') return 'danger'
  if (s === 'DISABLED' || s === 'LOCKED') return 'warning'
  return 'info'
}
function riskClass(level?: string) {
  if (level === 'HIGH') return 'text-rose-600 font-medium'
  if (level === 'MEDIUM') return 'text-amber-600'
  return 'text-slate-600'
}

async function load() {
  loading.value = true
  try {
    const { data } = await adminApi.users(page.value, pageSize, {
      keyword: keyword.value || undefined,
      status: filterStatus.value || undefined,
      riskLevel: filterRisk.value || undefined,
      levelCode: filterLevel.value || undefined,
      sortBy: sortBy.value || undefined,
      sortOrder: sortOrder.value,
    })
    items.value = data.items as AdminUserRow[]
    total.value = data.total
  } finally {
    loading.value = false
  }
}

function search() {
  page.value = 1
  load()
}

function onSelect(rows: AdminUserRow[]) {
  selectedIds.value = rows.map((r) => r.id)
}

async function openDetail(row: AdminUserRow) {
  currentId.value = row.id
  detailVisible.value = true
  detailLoading.value = true
  detailTab.value = 'keys'
  quotaOverview.value = null
  try {
    const { data } = await adminApi.userDetail(row.id)
    detail.value = data
  } finally {
    detailLoading.value = false
  }
}

async function refreshDetail() {
  if (!currentId.value) return
  const { data } = await adminApi.userDetail(currentId.value)
  detail.value = data
  if (detailTab.value === 'quota') {
    await loadQuotaOverview()
  }
  await load()
}

async function loadQuotaOverview() {
  if (!currentId.value) return
  quotaLoading.value = true
  try {
    const { data } = await adminApi.quotaManage(currentId.value)
    quotaOverview.value = data
  } catch {
    quotaOverview.value = null
  } finally {
    quotaLoading.value = false
  }
}

function openResetQuota() {
  resetMode.value = 'all'
  resetReason.value = '管理员重置套餐额度'
  resetVisible.value = true
}

function openAdjustQuota() {
  adjustForm.value = {
    quotaType: 'monthlyCredit',
    delta: 50,
    reason: '活动补偿',
  }
  adjustVisible.value = true
}

async function confirmResetQuota() {
  if (!currentId.value) return
  if (!resetReason.value.trim()) {
    toastWarning('请填写操作原因')
    return
  }
  if (resetMode.value === 'partial' && !resetTypes.value.length) {
    toastWarning('请至少选择一种额度类型')
    return
  }
  quotaSaving.value = true
  try {
    await adminApi.resetPlanQuota(currentId.value, {
      all: resetMode.value === 'all',
      types: resetMode.value === 'partial' ? resetTypes.value : undefined,
      reason: resetReason.value.trim(),
    })
    toastSuccess('套餐额度已重置')
    resetVisible.value = false
    await loadQuotaOverview()
    await refreshDetail()
  } finally {
    quotaSaving.value = false
  }
}

async function confirmAdjustQuota() {
  if (!currentId.value) return
  if (!adjustForm.value.reason.trim()) {
    toastWarning('请填写操作原因')
    return
  }
  if (!adjustForm.value.delta) {
    toastWarning('调整量不能为 0')
    return
  }
  quotaSaving.value = true
  try {
    await adminApi.adjustPlanQuota(currentId.value, {
      adjustments: [
        {
          quotaType: adjustForm.value.quotaType,
          delta: Number(adjustForm.value.delta),
        },
      ],
      reason: adjustForm.value.reason.trim(),
    })
    toastSuccess('额度已调整')
    adjustVisible.value = false
    await loadQuotaOverview()
    await refreshDetail()
  } finally {
    quotaSaving.value = false
  }
}

async function editBalance(row: { id: string; username?: string; balance?: number }) {
  const { value } = await ElMessageBox.prompt('设置余额（美元）', `用户 ${row.username || ''}`, {
    inputValue: String(row.balance ?? 0),
    inputPattern: /^\d+(\.\d+)?$/,
    inputErrorMessage: '请输入有效数字',
  })
  await adminApi.setBalance(row.id, Number(value))
  toastSuccess('余额已更新')
  await load()
  if (detail.value?.user?.id === row.id) await refreshDetail()
}

async function giftTokens(row: { id: string; username?: string }) {
  const { value } = await ElMessageBox.prompt('赠送 Token 数量', `用户 ${row.username || ''}`, {
    inputValue: '100000',
    inputPattern: /^\d+$/,
    inputErrorMessage: '请输入整数',
  })
  await adminApi.adjustQuota(row.id, { quotaType: 'TOKEN', delta: Number(value) })
  toastSuccess('Token 已赠送')
  if (detail.value?.user?.id === row.id) await refreshDetail()
}

async function ban(row: { id: string; username?: string }) {
  const { value: reason } = await ElMessageBox.prompt('封禁原因', `封禁 ${row.username || ''}`, {
    inputValue: '异常 API 调用',
    confirmButtonText: '下一步',
  })
  const { value: hoursRaw } = await ElMessageBox.prompt(
    '封禁时长（小时，0=永久）',
    '封禁时长',
    { inputValue: '0', inputPattern: /^\d+$/ },
  )
  await ElMessageBox.confirm('确认封禁该用户？将同时踢下线。', '二次确认', { type: 'warning' })
  await adminApi.banUser(row.id, { reason, hours: Number(hoursRaw) })
  toastSuccess('已封禁')
  await load()
  if (detail.value?.user?.id === row.id) await refreshDetail()
}

async function unban(row: { id: string }) {
  await ElMessageBox.confirm('确认解封并恢复登录？', '解封', { type: 'info' })
  await adminApi.unbanUser(row.id)
  toastSuccess('已解封')
  await load()
  if (detail.value?.user?.id === row.id) await refreshDetail()
}

async function editProfile() {
  const u = detail.value?.user
  if (!u) return
  const { value: nickname } = await ElMessageBox.prompt('昵称', '修改资料', {
    inputValue: u.nickname || '',
  })
  const { value: levelCode } = await ElMessageBox.prompt('用户等级', '修改资料', {
    inputValue: u.levelCode || 'STANDARD',
  })
  const { value: phone } = await ElMessageBox.prompt('手机号', '修改资料', {
    inputValue: u.phone || '',
  })
  await adminApi.updateUser(u.id, { nickname, levelCode, phone })
  toastSuccess('资料已更新')
  await refreshDetail()
}

async function editApiPerm() {
  const u = detail.value?.user
  if (!u) return
  const { value: apiPermissions } = await ElMessageBox.prompt(
    'API 权限：* = 全部；none = 冻结；或 chat,images,embeddings',
    '用户 API 权限',
    { inputValue: u.apiPermissions || '*' },
  )
  const { value: rpm } = await ElMessageBox.prompt('每分钟请求上限（0=不限）', '速率限制', {
    inputValue: String(u.rateLimitPerMin ?? 0),
    inputPattern: /^\d+$/,
  })
  const { value: conc } = await ElMessageBox.prompt('最大并发（0=不限）', '并发限制', {
    inputValue: String(u.maxConcurrency ?? 0),
    inputPattern: /^\d+$/,
  })
  await adminApi.updateUser(u.id, {
    apiPermissions: apiPermissions.trim() || '*',
    rateLimitPerMin: Number(rpm),
    maxConcurrency: Number(conc),
  })
  toastSuccess('API 权限已更新')
  await refreshDetail()
}

async function resetPwd() {
  const u = detail.value?.user
  if (!u) return
  await ElMessageBox.confirm('将生成临时密码并踢下线，是否继续？', '重置密码', { type: 'warning' })
  const { data } = await adminApi.resetPassword(u.id)
  await ElMessageBox.alert(
    `临时密码：${(data as any).temporaryPassword}\n请立即复制并告知用户（仅显示一次）`,
    '重置成功',
  )
  await refreshDetail()
}

async function forcePwd() {
  const u = detail.value?.user
  if (!u) return
  await adminApi.forcePasswordChange(u.id, true)
  toastSuccess('已标记：下次登录必须改密')
  await refreshDetail()
}

async function forceLogout() {
  const u = detail.value?.user
  if (!u) return
  await ElMessageBox.confirm('退出该用户所有设备？', '强制下线', { type: 'warning' })
  const { data } = await adminApi.forceLogout(u.id)
  toastSuccess(`已撤销 ${(data as any).revoked ?? 0} 个会话`)
  await refreshDetail()
}

async function riskLimit() {
  const u = detail.value?.user
  if (!u) return
  const { value: rpm } = await ElMessageBox.prompt('每分钟请求上限', '风险限流', {
    inputValue: '30',
    inputPattern: /^\d+$/,
  })
  await adminApi.riskControl(u.id, {
    action: 'limit',
    rateLimitPerMin: Number(rpm),
    maxConcurrency: 2,
    riskLevel: 'MEDIUM',
    reason: '管理员限流',
  })
  toastSuccess('已限制请求速率')
  await refreshDetail()
}

async function riskFreeze() {
  const u = detail.value?.user
  if (!u) return
  await ElMessageBox.confirm('冻结该用户全部 API Key 并标记高风险？', '冻结 API', {
    type: 'warning',
  })
  await adminApi.riskControl(u.id, {
    action: 'freeze_api',
    reason: '风险控制冻结 API',
    riskLevel: 'HIGH',
  })
  toastSuccess('API 已冻结')
  await refreshDetail()
}

async function riskUnfreeze() {
  const u = detail.value?.user
  if (!u) return
  await adminApi.riskControl(u.id, { action: 'unfreeze_api', riskLevel: 'LOW', riskScore: 0 })
  toastSuccess('API 已恢复')
  await refreshDetail()
}

async function sendNotify() {
  const u = detail.value?.user
  if (!u) return
  const { value: title } = await ElMessageBox.prompt('通知标题', '发送通知', {
    inputValue: '系统通知',
  })
  const { value: content } = await ElMessageBox.prompt('通知内容', '发送通知', {
    inputValue: '',
  })
  await adminApi.notifyUser(u.id, { title, content })
  toastSuccess('已发送站内通知')
}

async function resetKeys() {
  const u = detail.value?.user
  if (!u) return
  await ElMessageBox.confirm('将禁用该用户全部 API Key，是否继续？', '高危操作', {
    type: 'warning',
  })
  const { data } = await adminApi.resetAllApiKeys(u.id)
  toastSuccess(`已禁用 ${(data as any).disabled ?? 0} 个 Key`)
  await refreshDetail()
}

async function softDelete() {
  const u = detail.value?.user
  if (!u) return
  await ElMessageBox.confirm('软删除用户？账单与调用记录将保留。', '软删除', { type: 'warning' })
  await adminApi.softDeleteUser(u.id)
  toastSuccess('已软删除')
  detailVisible.value = false
  await load()
}

async function hardDelete() {
  const u = detail.value?.user
  if (!u) return
  await ElMessageBox.confirm(
    `永久删除用户 ${u.username}？此操作不可恢复。请输入确认。`,
    '高危操作',
    { type: 'error', confirmButtonText: '继续' },
  )
  const { value } = await ElMessageBox.prompt('请输入 DELETE 确认永久删除', '二次确认', {
    inputPattern: /^DELETE$/,
    inputErrorMessage: '必须输入 DELETE',
  })
  if (value !== 'DELETE') return
  await adminApi.hardDeleteUser(u.id)
  toastSuccess('已永久删除')
  detailVisible.value = false
  await load()
}

async function assignPlan() {
  const u = detail.value?.user
  if (!u) return
  const { data: plans } = await plansApi.adminList()
  if (!plans?.length) {
    toastWarning('暂无套餐，请先在套餐管理中创建')
    return
  }
  const options = plans.map((p: any) => `${p.name} (${p.id.slice(0, 8)})`).join('\n')
  const { value: planId } = await ElMessageBox.prompt(
    `输入套餐 ID：\n${options}`,
    '分配套餐',
    { inputValue: plans[0].id },
  )
  const { value: days } = await ElMessageBox.prompt('有效天数', '分配套餐', {
    inputValue: '30',
    inputPattern: /^\d+$/,
  })
  await adminApi.assignPlan(u.id, { planId, days: Number(days) })
  toastSuccess('套餐已更新')
  await refreshDetail()
}

async function setKeyStatus(row: { id: string; status: string }, status: 'ACTIVE' | 'DISABLED') {
  await adminApi.setApiKeyStatus(currentId.value, row.id, status)
  toastSuccess('Key 状态已更新')
  await refreshDetail()
}

async function delKey(row: { id: string }) {
  await ElMessageBox.confirm('删除该 API Key？', '确认', { type: 'warning' })
  await adminApi.deleteApiKey(currentId.value, row.id)
  toastSuccess('已删除')
  await refreshDetail()
}

async function toggleFreeze(row: { quotaType: string; frozen?: boolean; total?: number }) {
  await adminApi.adjustQuota(currentId.value, {
    quotaType: row.quotaType,
    total: row.total,
    frozen: !row.frozen,
  })
  toastSuccess(row.frozen ? '已解冻' : '已冻结')
  await refreshDetail()
}

function exportUsage() {
  const rows = detail.value?.usageLogs || []
  if (!rows.length) {
    toastWarning('暂无调用记录')
    return
  }
  const header = ['model', 'totalTokens', 'status', 'ip', 'error', 'createdAt']
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [
    header.join(','),
    ...rows.map((r: any) =>
      [r.model, r.totalTokens, r.statusCode || r.status, r.ip, r.errorMessage || r.error, r.createdAt]
        .map(escape)
        .join(','),
    ),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `usage-${detail.value?.user?.username || 'user'}-${Date.now()}.csv`
  a.click()
  URL.revokeObjectURL(url)
  toastSuccess(`已导出 ${rows.length} 条`)
}

async function batch(action: 'enable' | 'disable') {
  if (!selectedIds.value.length) return
  await ElMessageBox.confirm(`确认批量${action === 'enable' ? '启用' : '禁用'}？`, '批量操作')
  await adminApi.batchUsers({ ids: selectedIds.value, action })
  toastSuccess('批量操作完成')
  selectedIds.value = []
  await load()
}

async function batchNotify() {
  if (!selectedIds.value.length) return
  const { value: title } = await ElMessageBox.prompt('通知标题', '批量通知', {
    inputValue: '系统通知',
  })
  const { value: content } = await ElMessageBox.prompt('内容', '批量通知', { inputValue: '' })
  await adminApi.batchUsers({
    ids: selectedIds.value,
    action: 'notify',
    title,
    content,
  })
  toastSuccess('已发送')
}

async function batchQuota() {
  if (!selectedIds.value.length) return
  const { value } = await ElMessageBox.prompt('每人赠送 Token', '批量额度', {
    inputValue: '50000',
    inputPattern: /^\d+$/,
  })
  await adminApi.batchUsers({
    ids: selectedIds.value,
    action: 'adjust_quota',
    quotaType: 'TOKEN',
    delta: Number(value),
  })
  toastSuccess('已批量调整额度')
}

/** 导出当前选中用户为 CSV */
function exportSelected() {
  const rows = items.value.filter((u) => selectedIds.value.includes(u.id))
  if (!rows.length) {
    toastWarning('请先选择用户')
    return
  }
  downloadCsv(rows, `users-selected-${Date.now()}.csv`)
}

/** 导出当前列表页 */
function exportPage() {
  if (!items.value.length) {
    toastWarning('当前页无数据')
    return
  }
  downloadCsv(items.value, `users-page-${page.value}-${Date.now()}.csv`)
}

function downloadCsv(rows: AdminUserRow[], filename: string) {
  const header = [
    'id',
    'username',
    'email',
    'status',
    'levelCode',
    'currentPlan',
    'balance',
    'tokenUsed',
    'tokenTotal',
    'riskLevel',
    'createdAt',
    'lastLoginAt',
  ]
  const escape = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const lines = [
    header.join(','),
    ...rows.map((u) =>
      [
        u.id,
        u.username,
        u.email,
        u.status,
        u.levelCode,
        u.currentPlan,
        u.balance,
        u.tokenUsed,
        u.tokenTotal,
        u.riskLevel,
        u.createdAt,
        u.lastLoginAt,
      ]
        .map(escape)
        .join(','),
    ),
  ]
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  toastSuccess(`已导出 ${rows.length} 条`)
}

onMounted(load)
</script>

<style scoped>
/* 整页纵向堆叠，避免标题与筛选并排导致「左侧标题 + 右侧竖排表单」 */
.admin-users {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
}

.page-header {
  display: block;
  width: 100%;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
  color: #0f172a;
  line-height: 1.4;
}

.page-desc {
  margin: 4px 0 0;
  font-size: 13px;
  color: #64748b;
  line-height: 1.5;
}

.filter-card,
.table-card {
  width: 100%;
  border-radius: 16px;
}

.filter-card :deep(.el-card__body),
.table-card :deep(.el-card__body) {
  width: 100%;
  box-sizing: border-box;
}

/* 筛选区横排网格：不再竖着堆在右侧 */
.filter-grid {
  display: grid;
  grid-template-columns: minmax(200px, 1.6fr) repeat(5, minmax(110px, 1fr)) auto;
  gap: 12px;
  align-items: center;
  width: 100%;
}

.filter-item {
  width: 100% !important;
  min-width: 0;
}

.filter-item :deep(.el-input),
.filter-item :deep(.el-select),
.filter-item :deep(.el-input__wrapper) {
  width: 100% !important;
}

/* Element Plus Select 根节点也强制满宽 */
.filter-grid :deep(.el-select) {
  width: 100% !important;
}

.filter-actions {
  display: flex;
  flex-wrap: nowrap;
  gap: 8px;
  align-items: center;
  white-space: nowrap;
}

.table-card {
  overflow: hidden;
}

.users-table {
  width: 100%;
}

/* 窄屏：改为自适应换行，避免再次竖排挤到一侧 */
@media (max-width: 1200px) {
  .filter-grid {
    grid-template-columns: repeat(3, minmax(140px, 1fr));
  }

  .filter-keyword {
    grid-column: 1 / -1;
  }

  .filter-actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}

@media (max-width: 640px) {
  .filter-grid {
    grid-template-columns: 1fr;
  }

  .filter-keyword,
  .filter-actions {
    grid-column: auto;
  }
}
</style>