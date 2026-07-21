<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">AI 缓存</h2>
        <p class="text-sm text-slate-500">请求命中缓存可降低上游成本与延迟</p>
      </div>
      <div class="flex flex-wrap gap-2">
        <el-button @click="load">刷新</el-button>
        <el-button @click="cleanExpired">清理过期</el-button>
        <el-button type="danger" plain @click="clearAll">清空全部</el-button>
      </div>
    </div>

    <!-- 统计 -->
    <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">今日请求（查缓存）</div>
        <div class="mt-1 text-2xl font-semibold">{{ stats?.today?.lookups ?? 0 }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">今日命中</div>
        <div class="mt-1 text-2xl font-semibold text-emerald-600">{{ stats?.today?.hits ?? 0 }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">今日命中率</div>
        <div class="mt-1 text-2xl font-semibold">{{ stats?.today?.hitRate ?? 0 }}%</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">节省 Token</div>
        <div class="mt-1 text-2xl font-semibold">{{ formatNum(stats?.today?.savedTokens ?? 0) }}</div>
      </div>
      <div class="rounded-2xl border border-slate-100 bg-white p-4">
        <div class="text-xs text-slate-400">节省费用</div>
        <div class="mt-1 text-2xl font-semibold text-amber-600">
          ${{ (stats?.today?.savedCost ?? 0).toFixed(4) }}
        </div>
      </div>
    </div>

    <div class="grid gap-3 text-xs text-slate-500 sm:grid-cols-3">
      <div class="rounded-xl bg-slate-50 px-3 py-2">
        累计命中率 {{ stats?.total?.hitRate ?? 0 }}% · 累计节省 $
        {{ (stats?.total?.savedCost ?? 0).toFixed(4) }}
      </div>
      <div class="rounded-xl bg-slate-50 px-3 py-2">
        持久化条目 {{ stats?.activeEntries ?? 0 }} · 内存 {{ stats?.memoryEntries ?? 0 }}
      </div>
      <div class="rounded-xl bg-slate-50 px-3 py-2">
        Redis {{ stats?.redisEnabled ? '已连接' : '未启用' }} · 后端
        {{ stats?.settings?.backend || 'memory_sqlite' }}
      </div>
    </div>

    <!-- 配置 -->
    <el-card shadow="never" class="rounded-2xl">
      <template #header>
        <div class="font-medium">缓存策略</div>
      </template>
      <el-form label-width="120px" class="max-w-2xl">
        <el-form-item label="启用缓存">
          <el-switch v-model="settings.enabled" />
        </el-form-item>
        <el-form-item label="TTL">
          <el-select v-model="ttlPreset" class="w-48" @change="onTtlPreset">
            <el-option label="1 小时" :value="3600" />
            <el-option label="24 小时" :value="86400" />
            <el-option label="7 天" :value="604800" />
            <el-option label="永久" :value="0" />
            <el-option label="自定义秒数" :value="-1" />
          </el-select>
          <el-input-number
            v-if="ttlPreset === -1"
            v-model="settings.ttlSeconds"
            class="ml-2"
            :min="0"
            :step="60"
          />
        </el-form-item>
        <el-form-item label="短请求阈值">
          <el-input-number v-model="settings.shortRequestChars" :min="0" :step="8" />
          <span class="ml-2 text-xs text-slate-400">字符数低于此值不缓存</span>
        </el-form-item>
        <el-form-item label="长上下文阈值">
          <el-input-number v-model="settings.longContextChars" :min="0" :step="100" />
          <span class="ml-2 text-xs text-slate-400">超过标记为 PROMPT 类型</span>
        </el-form-item>
        <el-form-item label="后端">
          <el-select v-model="settings.backend" class="w-64">
            <el-option label="内存 + SQLite（默认）" value="memory_sqlite" />
            <el-option label="仅内存" value="memory" />
            <el-option label="内存 + SQLite + Redis" value="memory_sqlite_redis" />
            <el-option label="Redis 优先" value="redis" />
          </el-select>
          <span class="ml-2 text-xs text-slate-400">Redis 需配置 REDIS_URL</span>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="saving" @click="saveSettings">保存配置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <!-- 列表 -->
    <el-card shadow="never" class="rounded-2xl">
      <div class="mb-3 flex flex-wrap gap-2">
        <el-input
          v-model="keyword"
          clearable
          placeholder="搜索 cacheKey / 模型 / hash"
          class="max-w-xs"
          @keyup.enter="loadList"
        />
        <el-input
          v-model="modelName"
          clearable
          placeholder="模型名"
          class="max-w-[160px]"
          @keyup.enter="loadList"
        />
        <el-button type="primary" @click="loadList">搜索</el-button>
      </div>
      <el-table :data="items" v-loading="loading" max-height="520">
        <el-table-column prop="modelName" label="模型" width="140" />
        <el-table-column prop="cacheType" label="类型" width="110" />
        <el-table-column label="Key" min-width="180">
          <template #default="{ row }">
            <code class="break-all text-[11px] text-slate-500">{{ row.cacheKey.slice(0, 40) }}…</code>
          </template>
        </el-table-column>
        <el-table-column prop="hitCount" label="命中" width="70" />
        <el-table-column label="Token" width="100">
          <template #default="{ row }">{{ row.totalTokens }}</template>
        </el-table-column>
        <el-table-column label="单价估" width="90">
          <template #default="{ row }">${{ Number(row.unitCost || 0).toFixed(4) }}</template>
        </el-table-column>
        <el-table-column label="过期" min-width="150">
          <template #default="{ row }">
            {{ row.expireTime ? new Date(row.expireTime).toLocaleString() : '永久' }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90" fixed="right">
          <template #default="{ row }">
            <el-button link type="danger" @click="remove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="mt-3 flex justify-end">
        <el-pagination
          background
          layout="total, prev, pager, next"
          :total="total"
          :page-size="pageSize"
          v-model:current-page="page"
          @current-change="loadList"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { cacheApi } from '@/api'

const stats = ref<any>(null)
const loading = ref(false)
const saving = ref(false)
const items = ref<any[]>([])
const total = ref(0)
const page = ref(1)
const pageSize = 20
const keyword = ref('')
const modelName = ref('')
const ttlPreset = ref<number>(86400)

const settings = reactive({
  enabled: true,
  ttlSeconds: 86400,
  shortRequestChars: 32,
  longContextChars: 4000,
  backend: 'memory_sqlite',
})

function formatNum(n: number) {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function onTtlPreset(v: number) {
  if (v >= 0) settings.ttlSeconds = v
}

async function loadStats() {
  const { data } = await cacheApi.stats()
  stats.value = data
  if (data?.settings) {
    Object.assign(settings, data.settings)
    const t = data.settings.ttlSeconds
    if ([0, 3600, 86400, 604800].includes(t)) ttlPreset.value = t
    else ttlPreset.value = -1
  }
}

async function loadList() {
  loading.value = true
  try {
    const { data } = await cacheApi.list({
      page: page.value,
      pageSize,
      keyword: keyword.value || undefined,
      modelName: modelName.value || undefined,
    })
    items.value = data.items || []
    total.value = data.total || 0
  } finally {
    loading.value = false
  }
}

async function load() {
  await Promise.all([loadStats(), loadList()])
}

async function saveSettings() {
  saving.value = true
  try {
    if (ttlPreset.value >= 0) settings.ttlSeconds = ttlPreset.value
    await cacheApi.updateSettings({ ...settings })
    ElMessage.success('配置已保存')
    await loadStats()
  } finally {
    saving.value = false
  }
}

async function remove(id: string) {
  await cacheApi.remove(id)
  ElMessage.success('已删除')
  await load()
}

async function cleanExpired() {
  const { data } = await cacheApi.clearExpired()
  ElMessage.success(`已清理 ${data.deleted} 条过期缓存`)
  await load()
}

async function clearAll() {
  await ElMessageBox.confirm('确定清空全部缓存？', '危险操作', { type: 'warning' })
  const { data } = await cacheApi.clearAll()
  ElMessage.success(`已清空 ${data.deleted} 条`)
  await load()
}

onMounted(load)
</script>