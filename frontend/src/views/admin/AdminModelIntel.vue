<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">模型生态管理</h2>
        <p class="text-sm text-slate-500">
          实时同步 OpenRouter 公开模型目录与价格；能力指数透传 Artificial Analysis（OpenRouter
          benchmarks 字段）。禁止伪造评分。
        </p>
      </div>
      <div class="flex gap-2">
        <el-button type="primary" :loading="syncingLive" @click="doLiveSync">
          同步 OpenRouter 最新数据
        </el-button>
        <el-button :loading="loading" @click="reloadAll">刷新</el-button>
      </div>
    </div>

    <el-tabs v-model="tab">
      <el-tab-pane label="模型" name="models">
        <div class="mb-3 flex justify-end">
          <el-button type="primary" @click="openModel()">新增模型</el-button>
        </div>
        <el-table :data="models" v-loading="loading" empty-text="暂无">
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="slug" label="Slug" min-width="120" />
          <el-table-column prop="vendor" label="厂商" width="120" />
          <el-table-column prop="version" label="版本" width="100" />
          <el-table-column label="价格" width="140">
            <template #default="{ row }">
              ${{ row.inputPrice }}/${{ row.outputPrice }}
            </template>
          </el-table-column>
          <el-table-column label="发布" width="90">
            <template #default="{ row }">
              <el-tag size="small" :type="row.published ? 'success' : 'info'">
                {{ row.published ? '是' : '否' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openModel(row)">编辑</el-button>
              <el-button link type="danger" @click="removeModel(row.id)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="Benchmark" name="benchmarks">
        <div class="mb-3 flex justify-end">
          <el-button type="primary" @click="openBenchmark()">新增</el-button>
        </div>
        <el-table :data="benchmarks" v-loading="loading" empty-text="暂无">
          <el-table-column prop="name" label="名称" min-width="140" />
          <el-table-column prop="code" label="Code" min-width="140" />
          <el-table-column prop="category" label="类别" width="120" />
          <el-table-column prop="source" label="来源" min-width="180" show-overflow-tooltip />
          <el-table-column prop="standard" label="标准" min-width="160" show-overflow-tooltip />
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openBenchmark(row)">编辑</el-button>
              <el-button link type="danger" @click="removeBenchmark(row.id)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="评分" name="scores">
        <div class="mb-3 flex justify-end">
          <el-button type="primary" @click="openScore()">录入评分</el-button>
        </div>
        <el-table :data="scores" v-loading="loading" empty-text="暂无">
          <el-table-column prop="modelName" label="模型" min-width="140" />
          <el-table-column prop="benchmarkName" label="Benchmark" min-width="140" />
          <el-table-column prop="score" label="分数" width="90" />
          <el-table-column prop="rank" label="排名" width="80" />
          <el-table-column prop="sourceName" label="来源" min-width="160" show-overflow-tooltip />
          <el-table-column label="观测时间" width="120">
            <template #default="{ row }">{{ formatDate(row.observedAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openScore(row)">编辑</el-button>
              <el-button link type="danger" @click="removeScore(row.id)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="时间线" name="timeline">
        <div class="mb-3 flex justify-end">
          <el-button type="primary" @click="openTimeline()">新增事件</el-button>
        </div>
        <el-table :data="timeline" v-loading="loading" empty-text="暂无">
          <el-table-column label="日期" width="120">
            <template #default="{ row }">{{ formatDate(row.eventDate) }}</template>
          </el-table-column>
          <el-table-column prop="provider" label="厂商" width="120" />
          <el-table-column prop="eventType" label="类型" width="110" />
          <el-table-column prop="title" label="标题" min-width="200" show-overflow-tooltip />
          <el-table-column label="操作" width="160" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="openTimeline(row)">编辑</el-button>
              <el-button link type="danger" @click="removeTimeline(row.id)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="同步任务" name="sync">
        <div class="mb-3 flex justify-end">
          <el-button type="primary" @click="openSync()">新增任务</el-button>
        </div>
        <el-table :data="syncTasks" v-loading="loading" empty-text="暂无">
          <el-table-column prop="name" label="名称" min-width="160" />
          <el-table-column prop="type" label="类型" width="90" />
          <el-table-column prop="source" label="来源" min-width="160" show-overflow-tooltip />
          <el-table-column prop="status" label="状态" width="100" />
          <el-table-column prop="lastMessage" label="消息" min-width="180" show-overflow-tooltip />
          <el-table-column label="上次同步" width="160">
            <template #default="{ row }">{{ formatTime(row.lastSyncTime) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="220" fixed="right">
            <template #default="{ row }">
              <el-button link type="primary" @click="runSync(row.id)">运行</el-button>
              <el-button link type="primary" @click="openSync(row)">编辑</el-button>
              <el-button link type="danger" @click="removeSync(row.id)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="modelDlg" :title="modelForm.id ? '编辑模型' : '新增模型'" width="640px">
      <el-form label-width="100px">
        <el-form-item label="名称"><el-input v-model="modelForm.name" /></el-form-item>
        <el-form-item label="Slug"><el-input v-model="modelForm.slug" /></el-form-item>
        <el-form-item label="厂商"><el-input v-model="modelForm.vendor" /></el-form-item>
        <el-form-item label="版本"><el-input v-model="modelForm.version" /></el-form-item>
        <el-form-item label="介绍"><el-input v-model="modelForm.description" type="textarea" /></el-form-item>
        <el-form-item label="上下文"><el-input-number v-model="modelForm.contextLength" :min="0" /></el-form-item>
        <el-form-item label="输入价"><el-input-number v-model="modelForm.inputPrice" :min="0" :step="0.01" /></el-form-item>
        <el-form-item label="输出价"><el-input-number v-model="modelForm.outputPrice" :min="0" :step="0.01" /></el-form-item>
        <el-form-item label="API 模型名"><el-input v-model="modelForm.apiModelName" /></el-form-item>
        <el-form-item label="发布"><el-switch v-model="modelForm.published" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="modelDlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveModel">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="benchDlg" :title="benchForm.id ? '编辑 Benchmark' : '新增 Benchmark'" width="640px">
      <el-form label-width="100px">
        <el-form-item label="名称"><el-input v-model="benchForm.name" /></el-form-item>
        <el-form-item label="Code"><el-input v-model="benchForm.code" /></el-form-item>
        <el-form-item label="来源"><el-input v-model="benchForm.source" /></el-form-item>
        <el-form-item label="标准"><el-input v-model="benchForm.standard" type="textarea" /></el-form-item>
        <el-form-item label="类别">
          <el-select v-model="benchForm.category" class="w-full">
            <el-option label="overall" value="overall" />
            <el-option label="coding" value="coding" />
            <el-option label="reasoning" value="reasoning" />
            <el-option label="multimodal" value="multimodal" />
            <el-option label="value" value="value" />
          </el-select>
        </el-form-item>
        <el-form-item label="说明"><el-input v-model="benchForm.description" type="textarea" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="benchDlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveBenchmark">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="scoreDlg" :title="scoreForm.id ? '编辑评分' : '录入评分'" width="640px">
      <el-form label-width="110px">
        <el-form-item label="模型">
          <el-select v-model="scoreForm.modelId" filterable class="w-full">
            <el-option v-for="m in models" :key="m.id" :label="m.name" :value="m.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="Benchmark">
          <el-select v-model="scoreForm.benchmarkId" filterable class="w-full">
            <el-option v-for="b in benchmarks" :key="b.id" :label="b.name" :value="b.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="分数"><el-input-number v-model="scoreForm.score" :step="0.1" /></el-form-item>
        <el-form-item label="排名"><el-input-number v-model="scoreForm.rank" :min="1" :step="1" /></el-form-item>
        <el-form-item label="来源名称"><el-input v-model="scoreForm.sourceName" /></el-form-item>
        <el-form-item label="测试标准"><el-input v-model="scoreForm.standard" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="scoreDlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveScore">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="timelineDlg" :title="timelineForm.id ? '编辑事件' : '新增事件'" width="640px">
      <el-form label-width="100px">
        <el-form-item label="标题"><el-input v-model="timelineForm.title" /></el-form-item>
        <el-form-item label="厂商"><el-input v-model="timelineForm.provider" /></el-form-item>
        <el-form-item label="模型名"><el-input v-model="timelineForm.modelName" /></el-form-item>
        <el-form-item label="版本"><el-input v-model="timelineForm.version" /></el-form-item>
        <el-form-item label="类型">
          <el-select v-model="timelineForm.eventType" class="w-full">
            <el-option label="RELEASE" value="RELEASE" />
            <el-option label="UPGRADE" value="UPGRADE" />
            <el-option label="CAPABILITY" value="CAPABILITY" />
            <el-option label="PRICE" value="PRICE" />
            <el-option label="API_OPEN" value="API_OPEN" />
          </el-select>
        </el-form-item>
        <el-form-item label="日期"><el-date-picker v-model="timelineForm.eventDate" type="date" value-format="YYYY-MM-DD" /></el-form-item>
        <el-form-item label="描述"><el-input v-model="timelineForm.description" type="textarea" /></el-form-item>
        <el-form-item label="公告链接"><el-input v-model="timelineForm.sourceUrl" /></el-form-item>
        <el-form-item label="图片 URL"><el-input v-model="timelineForm.imageUrl" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="timelineDlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveTimeline">保存</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="syncDlg" :title="syncForm.id ? '编辑同步任务' : '新增同步任务'" width="680px">
      <el-form label-width="100px">
        <el-form-item label="名称"><el-input v-model="syncForm.name" /></el-form-item>
        <el-form-item label="来源"><el-input v-model="syncForm.source" /></el-form-item>
        <el-form-item label="类型">
          <el-select v-model="syncForm.type" class="w-full">
            <el-option label="OPENROUTER" value="OPENROUTER" />
            <el-option label="API" value="API" />
            <el-option label="JSON" value="JSON" />
            <el-option label="CSV" value="CSV" />
            <el-option label="MANUAL" value="MANUAL" />
          </el-select>
        </el-form-item>
        <el-form-item label="配置 JSON">
          <el-input v-model="syncForm.configText" type="textarea" :rows="8" />
        </el-form-item>
        <el-form-item label="启用"><el-switch v-model="syncForm.enabled" /></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="syncDlg = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveSync">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { modelIntelApi } from '@/api'

const tab = ref('models')
const loading = ref(false)
const saving = ref(false)
const syncingLive = ref(false)

const models = ref<any[]>([])
const benchmarks = ref<any[]>([])
const scores = ref<any[]>([])
const timeline = ref<any[]>([])
const syncTasks = ref<any[]>([])

const modelDlg = ref(false)
const benchDlg = ref(false)
const scoreDlg = ref(false)
const timelineDlg = ref(false)
const syncDlg = ref(false)

const modelForm = reactive<any>({})
const benchForm = reactive<any>({})
const scoreForm = reactive<any>({})
const timelineForm = reactive<any>({})
const syncForm = reactive<any>({ configText: '{}' })

function formatDate(v?: string) {
  if (!v) return '-'
  return String(v).slice(0, 10)
}
function formatTime(v?: string) {
  if (!v) return '-'
  return String(v).replace('T', ' ').slice(0, 19)
}

async function reloadAll() {
  loading.value = true
  try {
    const [m, b, s, t, st] = await Promise.all([
      modelIntelApi.admin.models(),
      modelIntelApi.admin.benchmarks(),
      modelIntelApi.admin.scores(),
      modelIntelApi.admin.timeline(),
      modelIntelApi.admin.syncTasks(),
    ])
    models.value = m.data as any
    benchmarks.value = b.data as any
    scores.value = s.data as any
    timeline.value = t.data as any
    syncTasks.value = st.data as any
  } finally {
    loading.value = false
  }
}

async function doLiveSync() {
  syncingLive.value = true
  try {
    const { data }: any = await modelIntelApi.admin.syncOpenRouter({
      replace: true,
      maxModels: 180,
    })
    ElMessage.success(
      `已同步 OpenRouter：${data?.imported ?? 0} 模型 / ${data?.scores ?? 0} 评分`,
    )
    await reloadAll()
  } finally {
    syncingLive.value = false
  }
}

function openModel(row?: any) {
  Object.assign(modelForm, {
    id: '',
    name: '',
    slug: '',
    vendor: '',
    version: '',
    description: '',
    contextLength: 0,
    inputPrice: 0,
    outputPrice: 0,
    apiModelName: '',
    published: true,
  })
  if (row) Object.assign(modelForm, row)
  modelDlg.value = true
}

async function saveModel() {
  saving.value = true
  try {
    const payload = { ...modelForm }
    if (modelForm.id) await modelIntelApi.admin.updateModel(modelForm.id, payload)
    else await modelIntelApi.admin.createModel(payload)
    modelDlg.value = false
    ElMessage.success('已保存')
    await reloadAll()
  } finally {
    saving.value = false
  }
}

async function removeModel(id: string) {
  await ElMessageBox.confirm('确认删除该生态模型？', '提示')
  await modelIntelApi.admin.removeModel(id)
  ElMessage.success('已删除')
  await reloadAll()
}

function openBenchmark(row?: any) {
  Object.assign(benchForm, {
    id: '',
    name: '',
    code: '',
    source: '',
    standard: '',
    category: 'overall',
    description: '',
  })
  if (row) Object.assign(benchForm, row)
  benchDlg.value = true
}

async function saveBenchmark() {
  saving.value = true
  try {
    const payload = { ...benchForm }
    if (benchForm.id) await modelIntelApi.admin.updateBenchmark(benchForm.id, payload)
    else await modelIntelApi.admin.createBenchmark(payload)
    benchDlg.value = false
    ElMessage.success('已保存')
    await reloadAll()
  } finally {
    saving.value = false
  }
}

async function removeBenchmark(id: string) {
  await ElMessageBox.confirm('确认删除该 Benchmark？', '提示')
  await modelIntelApi.admin.removeBenchmark(id)
  ElMessage.success('已删除')
  await reloadAll()
}

function openScore(row?: any) {
  Object.assign(scoreForm, {
    id: '',
    modelId: '',
    benchmarkId: '',
    score: 0,
    rank: undefined,
    sourceName: '',
    standard: '',
  })
  if (row) Object.assign(scoreForm, row)
  scoreDlg.value = true
}

async function saveScore() {
  saving.value = true
  try {
    const payload = { ...scoreForm }
    if (scoreForm.id) await modelIntelApi.admin.updateScore(scoreForm.id, payload)
    else await modelIntelApi.admin.createScore(payload)
    scoreDlg.value = false
    ElMessage.success('已保存')
    await reloadAll()
  } finally {
    saving.value = false
  }
}

async function removeScore(id: string) {
  await ElMessageBox.confirm('确认删除该评分？', '提示')
  await modelIntelApi.admin.removeScore(id)
  ElMessage.success('已删除')
  await reloadAll()
}

function openTimeline(row?: any) {
  Object.assign(timelineForm, {
    id: '',
    title: '',
    provider: '',
    modelName: '',
    version: '',
    eventType: 'RELEASE',
    eventDate: '',
    description: '',
    sourceUrl: '',
    imageUrl: '',
  })
  if (row) {
    Object.assign(timelineForm, row)
    timelineForm.eventDate = formatDate(row.eventDate)
  }
  timelineDlg.value = true
}

async function saveTimeline() {
  saving.value = true
  try {
    const payload = { ...timelineForm }
    if (timelineForm.id) await modelIntelApi.admin.updateTimeline(timelineForm.id, payload)
    else await modelIntelApi.admin.createTimeline(payload)
    timelineDlg.value = false
    ElMessage.success('已保存')
    await reloadAll()
  } finally {
    saving.value = false
  }
}

async function removeTimeline(id: string) {
  await ElMessageBox.confirm('确认删除该事件？', '提示')
  await modelIntelApi.admin.removeTimeline(id)
  ElMessage.success('已删除')
  await reloadAll()
}

function openSync(row?: any) {
  Object.assign(syncForm, {
    id: '',
    name: '',
    source: '',
    type: 'JSON',
    enabled: true,
    configText: JSON.stringify(
      {
        url: '',
        mapping: {
          modelKey: 'model',
          score: 'score',
          rank: 'rank',
          benchmarkCode: 'overall_public',
        },
      },
      null,
      2,
    ),
  })
  if (row) {
    Object.assign(syncForm, row)
    syncForm.configText = JSON.stringify(row.config || {}, null, 2)
  }
  syncDlg.value = true
}

async function saveSync() {
  saving.value = true
  try {
    let config = {}
    try {
      config = JSON.parse(syncForm.configText || '{}')
    } catch {
      ElMessage.error('配置 JSON 无效')
      return
    }
    const payload = {
      name: syncForm.name,
      source: syncForm.source,
      type: syncForm.type,
      enabled: syncForm.enabled,
      config,
    }
    if (syncForm.id) await modelIntelApi.admin.updateSyncTask(syncForm.id, payload)
    else await modelIntelApi.admin.createSyncTask(payload)
    syncDlg.value = false
    ElMessage.success('已保存')
    await reloadAll()
  } finally {
    saving.value = false
  }
}

async function removeSync(id: string) {
  await ElMessageBox.confirm('确认删除该同步任务？', '提示')
  await modelIntelApi.admin.removeSyncTask(id)
  ElMessage.success('已删除')
  await reloadAll()
}

async function runSync(id: string) {
  try {
    const { data }: any = await modelIntelApi.admin.runSyncTask(id)
    ElMessage.success(`同步完成，导入 ${data?.imported ?? 0} 条`)
    await reloadAll()
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || e?.message || '同步失败')
  }
}

onMounted(reloadAll)
</script>