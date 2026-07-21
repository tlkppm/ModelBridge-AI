<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 class="text-lg font-semibold">模型管理</h2>
        <p class="text-sm text-slate-500">
          协议适配 · 能力标签 · System Prompt · 上架同步市场
        </p>
      </div>
      <div class="flex gap-2">
        <el-button @click="openImport">从上游导入</el-button>
        <el-button type="primary" @click="openCreate">手动添加</el-button>
      </div>
    </div>

    <el-card shadow="never" class="rounded-2xl">
      <el-table :data="list" v-loading="loading">
        <el-table-column label="模型" min-width="220">
          <template #default="{ row }">
            <div class="flex items-center gap-3">
              <BrandLogo
                :brand="row.brand || row.provider?.brand"
                :logo-url="row.logoUrl"
                :name="row.name"
              />
              <div>
                <div class="font-medium text-slate-900">{{ row.displayName }}</div>
                <code class="text-xs text-slate-500">{{ row.name }}</code>
                <div v-if="row.roleLabel" class="text-[11px] text-indigo-500">
                  {{ row.roleLabel }}
                </div>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="协议" width="130">
          <template #default="{ row }">
            <el-tag size="small" type="info">{{ row.protocol || 'openai_compatible' }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="供应商" width="150">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <BrandLogo
                size="sm"
                :brand="row.provider?.brand || row.brand"
                :logo-url="row.provider?.logoUrl"
                :name="row.provider?.name"
              />
              <span>{{ row.provider?.name || '-' }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="输入价" width="100">
          <template #default="{ row }">${{ row.inputPrice }}/1M</template>
        </el-table-column>
        <el-table-column label="输出价" width="100">
          <template #default="{ row }">${{ row.outputPrice || row.price }}/1M</template>
        </el-table-column>
        <el-table-column label="市场" width="90">
          <template #default="{ row }">
            <el-tag :type="row.enabled ? 'success' : 'info'" size="small">
              {{ row.enabled ? '已上架' : '未上架' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="260" fixed="right">
          <template #default="{ row }">
            <el-button link type="primary" @click="openEdit(row)">编辑</el-button>
            <el-button link type="warning" @click="openCaps(row)">能力</el-button>
            <el-button link type="success" @click="openPrompt(row)">角色</el-button>
            <el-button link type="danger" @click="remove(row.id)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 添加/编辑 -->
    <el-dialog v-model="visible" :title="form.id ? '编辑模型' : '添加模型'" width="640px">
      <el-form label-width="110px">
        <el-form-item label="渠道">
          <el-select v-model="form.providerId" class="w-full" filterable>
            <el-option v-for="p in providers" :key="p.id" :label="p.name" :value="p.id">
              <div class="flex items-center gap-2">
                <BrandLogo size="sm" :brand="p.brand" :logo-url="p.logoUrl" :name="p.name" />
                <span>{{ p.name }}</span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="调用名">
          <el-input v-model="form.name" placeholder="deepseek-chat" />
        </el-form-item>
        <el-form-item label="显示名">
          <el-input v-model="form.displayName" placeholder="DeepSeek Chat" />
        </el-form-item>
        <el-form-item label="协议">
          <el-select v-model="form.protocol" class="w-full">
            <el-option
              v-for="p in PROTOCOL_OPTIONS"
              :key="p.value"
              :label="p.label"
              :value="p.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="品牌 Logo">
          <el-select v-model="form.brand" class="w-full" filterable clearable placeholder="自动识别">
            <el-option v-for="b in BRAND_OPTIONS" :key="b.value" :label="b.label" :value="b.value">
              <div class="flex items-center gap-2">
                <BrandLogo size="sm" :brand="b.value" />
                <span>{{ b.label }}</span>
              </div>
            </el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="输入价 $/1M">
          <el-input-number v-model="form.inputPrice" :min="0" :step="0.01" :precision="4" />
        </el-form-item>
        <el-form-item label="输出价 $/1M">
          <el-input-number v-model="form.outputPrice" :min="0" :step="0.01" :precision="4" />
        </el-form-item>
        <el-form-item label="图片价 $/张">
          <el-input-number v-model="form.imagePrice" :min="0" :step="0.001" :precision="4" />
        </el-form-item>
        <el-form-item label="音频价 $/分钟">
          <el-input-number v-model="form.audioPrice" :min="0" :step="0.001" :precision="4" />
        </el-form-item>
        <el-form-item label="Max Tokens">
          <el-input-number v-model="form.maxTokens" :min="1" :step="1024" />
        </el-form-item>
        <el-form-item label="上架到市场">
          <el-switch v-model="form.enabled" active-text="启用即对用户可见" />
        </el-form-item>
        <el-form-item label="故障转移组">
          <el-input v-model="form.failoverGroup" placeholder="同组模型互为备用" />
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="form.description" type="textarea" :rows="2" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="visible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>

    <!-- 能力配置 -->
    <el-dialog v-model="capsVisible" title="模型能力" width="520px">
      <div class="mb-3 text-sm text-slate-500">{{ capsModelName }}</div>
      <div class="grid grid-cols-2 gap-3">
        <div v-for="item in CAP_FIELDS" :key="item.key" class="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
          <span class="text-sm">{{ item.label }}</span>
          <el-switch v-model="capsForm[item.key]" />
        </div>
      </div>
      <template #footer>
        <el-button @click="capsVisible = false">取消</el-button>
        <el-button type="primary" :loading="capsSaving" @click="saveCaps">保存能力</el-button>
      </template>
    </el-dialog>

    <!-- System Prompt -->
    <el-dialog v-model="promptVisible" title="角色 System Prompt" width="720px">
      <div class="mb-3 text-sm text-slate-500">{{ promptModelName }}</div>
      <el-form label-width="120px">
        <el-form-item label="角色名">
          <el-input v-model="promptForm.title" placeholder="例如：专业代码助手" />
        </el-form-item>
        <el-form-item label="System Prompt">
          <el-input
            v-model="promptForm.prompt"
            type="textarea"
            :rows="8"
            placeholder="你是一名专业 AI 助手..."
          />
        </el-form-item>
        <el-form-item label="启用">
          <el-switch v-model="promptForm.enabled" />
        </el-form-item>
        <el-form-item label="允许用户覆盖">
          <el-switch v-model="promptForm.allowOverride" active-text="用户可追加 system" />
        </el-form-item>
        <el-form-item label="展示完整 Prompt">
          <el-switch v-model="promptForm.showPrompt" active-text="用户侧可见全文" />
        </el-form-item>
        <el-form-item label="变更说明">
          <el-input v-model="promptForm.note" placeholder="可选，写入版本历史" />
        </el-form-item>
      </el-form>

      <div v-if="promptPreview" class="mt-2 rounded-xl border border-slate-100 bg-slate-50 p-3">
        <div class="mb-1 text-xs font-medium text-slate-500">预览最终 System</div>
        <pre class="max-h-40 overflow-auto whitespace-pre-wrap text-xs text-slate-700">{{ promptPreview }}</pre>
      </div>

      <div v-if="promptVersions.length" class="mt-4">
        <div class="mb-2 text-sm font-medium text-slate-700">历史版本</div>
        <el-table :data="promptVersions" size="small" max-height="180">
          <el-table-column prop="version" label="版本" width="70" />
          <el-table-column prop="title" label="角色" width="120" />
          <el-table-column prop="note" label="说明" min-width="120" show-overflow-tooltip />
          <el-table-column label="操作" width="90">
            <template #default="{ row }">
              <el-button link type="primary" @click="restorePrompt(row.version)">恢复</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <template #footer>
        <el-button @click="previewPrompt">预览注入</el-button>
        <el-button @click="promptVisible = false">取消</el-button>
        <el-button type="primary" :loading="promptSaving" @click="savePrompt">保存</el-button>
      </template>
    </el-dialog>

    <!-- 上游导入 -->
    <el-dialog v-model="importVisible" title="从上游导入模型" width="760px">
      <div class="mb-4 flex flex-wrap items-center gap-3">
        <el-select v-model="importProviderId" class="!w-64" filterable placeholder="选择渠道">
          <el-option v-for="p in providers" :key="p.id" :label="p.name" :value="p.id">
            <div class="flex items-center gap-2">
              <BrandLogo size="sm" :brand="p.brand" :logo-url="p.logoUrl" :name="p.name" />
              <span>{{ p.name }}</span>
            </div>
          </el-option>
        </el-select>
        <el-button type="primary" :loading="loadingUpstream" :disabled="!importProviderId" @click="loadUpstream">
          读取上游模型
        </el-button>
      </div>
      <el-table
        :data="upstreamList"
        v-loading="loadingUpstream"
        max-height="420"
        @selection-change="onSelectUpstream"
      >
        <el-table-column type="selection" width="48" :selectable="(row: any) => !row.alreadyAdded" />
        <el-table-column label="模型" min-width="240">
          <template #default="{ row }">
            <div class="flex items-center gap-2">
              <BrandLogo size="sm" :brand="row.brand" :logo-url="row.logoUrl" :name="row.name" />
              <div>
                <div class="text-sm font-medium">{{ row.displayName }}</div>
                <code class="text-xs text-slate-400">{{ row.name }}</code>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="row.alreadyAdded ? 'info' : 'success'" size="small">
              {{ row.alreadyAdded ? '已存在' : '可导入' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <div class="flex w-full items-center justify-between">
          <span class="text-sm text-slate-500">已选 {{ selectedUpstream.length }} 个</span>
          <div>
            <el-button @click="importVisible = false">取消</el-button>
            <el-button
              type="primary"
              :loading="importing"
              :disabled="selectedUpstream.length === 0"
              @click="doImport"
            >
              导入并上架
            </el-button>
          </div>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessageBox } from 'element-plus'
import { modelsApi, providersApi } from '@/api'
import type { ModelItem, ProviderItem } from '@/types'
import BrandLogo from '@/components/BrandLogo.vue'
import { BRAND_OPTIONS } from '@/utils/brand'
import { toastSuccess, toastWarning } from '@/utils/toast'

const PROTOCOL_OPTIONS = [
  { value: 'openai_compatible', label: 'OpenAI Compatible' },
  { value: 'openai', label: 'OpenAI' },
  { value: 'anthropic', label: 'Anthropic' },
  { value: 'gemini', label: 'Google Gemini' },
  { value: 'azure', label: 'Azure OpenAI' },
  { value: 'ollama', label: 'Ollama' },
  { value: 'custom', label: 'Custom' },
]

const CAP_FIELDS = [
  { key: 'textSupport', label: 'Text' },
  { key: 'visionSupport', label: 'Vision' },
  { key: 'imageGeneration', label: 'Image Generation' },
  { key: 'audioInput', label: 'Audio In' },
  { key: 'audioOutput', label: 'Audio Out' },
  { key: 'embedding', label: 'Embedding' },
  { key: 'functionCalling', label: 'Function Calling' },
  { key: 'toolsSupport', label: 'Tools' },
  { key: 'streaming', label: 'Streaming' },
  { key: 'jsonMode', label: 'JSON Mode' },
] as const

type CapKey = (typeof CAP_FIELDS)[number]['key']

const list = ref<ModelItem[]>([])
const providers = ref<ProviderItem[]>([])
const loading = ref(false)
const visible = ref(false)
const saving = ref(false)
const form = reactive({
  id: '',
  providerId: '',
  name: '',
  displayName: '',
  brand: '',
  protocol: 'openai_compatible',
  inputPrice: 0,
  outputPrice: 0,
  imagePrice: 0,
  audioPrice: 0,
  maxTokens: 4096,
  enabled: true,
  description: '',
  failoverGroup: '',
})

const capsVisible = ref(false)
const capsSaving = ref(false)
const capsModelId = ref('')
const capsModelName = ref('')
const capsForm = reactive<Record<CapKey, boolean>>({
  textSupport: true,
  visionSupport: false,
  imageGeneration: false,
  audioInput: false,
  audioOutput: false,
  embedding: false,
  functionCalling: true,
  toolsSupport: true,
  streaming: true,
  jsonMode: true,
})

const promptVisible = ref(false)
const promptSaving = ref(false)
const promptModelId = ref('')
const promptModelName = ref('')
const promptPreview = ref('')
const promptVersions = ref<Array<{ version: number; title: string; note: string }>>([])
const promptForm = reactive({
  title: '',
  prompt: '',
  enabled: true,
  allowOverride: true,
  showPrompt: false,
  note: '',
})

const importVisible = ref(false)
const importProviderId = ref('')
const loadingUpstream = ref(false)
const importing = ref(false)
const upstreamList = ref<any[]>([])
const selectedUpstream = ref<any[]>([])

async function load() {
  loading.value = true
  try {
    const [m, p] = await Promise.all([modelsApi.listAdmin(), providersApi.list()])
    list.value = m.data
    providers.value = p.data
  } finally {
    loading.value = false
  }
}

function resetForm() {
  form.id = ''
  form.providerId = providers.value[0]?.id || ''
  form.name = ''
  form.displayName = ''
  form.brand = providers.value[0]?.brand || ''
  form.protocol = 'openai_compatible'
  form.inputPrice = 0
  form.outputPrice = 0
  form.imagePrice = 0
  form.audioPrice = 0
  form.maxTokens = 4096
  form.enabled = true
  form.description = ''
  form.failoverGroup = ''
}

function openCreate() {
  resetForm()
  visible.value = true
}

function openEdit(row: ModelItem) {
  form.id = row.id
  form.providerId = row.providerId || row.provider?.id || ''
  form.name = row.name
  form.displayName = row.displayName
  form.brand = row.brand || row.provider?.brand || ''
  form.protocol = row.protocol || 'openai_compatible'
  form.inputPrice = row.inputPrice
  form.outputPrice = row.outputPrice || row.price
  form.imagePrice = Number((row as any).imagePrice || 0)
  form.audioPrice = Number((row as any).audioPrice || 0)
  form.maxTokens = row.maxTokens
  form.enabled = Boolean(row.enabled)
  form.description = row.description || ''
  form.failoverGroup = row.failoverGroup || ''
  visible.value = true
}

async function openCaps(row: ModelItem) {
  capsModelId.value = row.id
  capsModelName.value = `${row.displayName} (${row.name})`
  const { data } = await modelsApi.getCapabilities(row.id)
  // API 返回 map 后的 { text, vision, ... }
  capsForm.textSupport = data.text ?? data.textSupport ?? true
  capsForm.visionSupport = data.vision ?? data.visionSupport ?? false
  capsForm.imageGeneration = data.imageGeneration ?? false
  capsForm.audioInput = data.audioInput ?? false
  capsForm.audioOutput = data.audioOutput ?? false
  capsForm.embedding = data.embedding ?? false
  capsForm.functionCalling = data.functionCalling ?? true
  capsForm.toolsSupport = data.tools ?? data.toolsSupport ?? true
  capsForm.streaming = data.streaming ?? true
  capsForm.jsonMode = data.jsonMode ?? true
  capsVisible.value = true
}

async function saveCaps() {
  capsSaving.value = true
  try {
    await modelsApi.setCapabilities(capsModelId.value, { ...capsForm })
    toastSuccess('能力已更新')
    capsVisible.value = false
    await load()
  } finally {
    capsSaving.value = false
  }
}

async function openPrompt(row: ModelItem) {
  promptModelId.value = row.id
  promptModelName.value = `${row.displayName} (${row.name})`
  promptPreview.value = ''
  const { data } = await modelsApi.getPrompt(row.id)
  promptForm.title = data.prompt?.title || data.model?.roleLabel || ''
  promptForm.prompt = data.prompt?.prompt || ''
  promptForm.enabled = data.prompt?.enabled !== false
  promptForm.allowOverride = data.prompt?.allowOverride !== false
  promptForm.showPrompt = Boolean(data.model?.showPrompt)
  promptForm.note = ''
  promptVersions.value = data.versions || []
  promptVisible.value = true
}

async function savePrompt() {
  promptSaving.value = true
  try {
    await modelsApi.savePrompt(promptModelId.value, {
      prompt: promptForm.prompt,
      title: promptForm.title,
      enabled: promptForm.enabled,
      allowOverride: promptForm.allowOverride,
      showPrompt: promptForm.showPrompt,
      note: promptForm.note,
    })
    toastSuccess('System Prompt 已保存')
    // 同步协议字段也可在编辑里
    await load()
    await openPrompt({
      id: promptModelId.value,
      name: '',
      displayName: promptModelName.value,
      inputPrice: 0,
      outputPrice: 0,
      price: 0,
      maxTokens: 0,
    })
  } finally {
    promptSaving.value = false
  }
}

async function previewPrompt() {
  const { data } = await modelsApi.previewPrompt(promptModelId.value, [
    { role: 'user', content: '你好' },
  ])
  const sys = (data.messages || []).find((m: any) => m.role === 'system')
  promptPreview.value =
    typeof sys?.content === 'string'
      ? sys.content
      : JSON.stringify(sys?.content || data.meta || data, null, 2)
}

async function restorePrompt(version: number) {
  await modelsApi.restorePrompt(promptModelId.value, version)
  toastSuccess(`已恢复 v${version}`)
  await openPrompt({
    id: promptModelId.value,
    name: '',
    displayName: promptModelName.value,
    inputPrice: 0,
    outputPrice: 0,
    price: 0,
    maxTokens: 0,
  })
  await load()
}

function openImport() {
  importProviderId.value = providers.value[0]?.id || ''
  upstreamList.value = []
  selectedUpstream.value = []
  importVisible.value = true
}

async function loadUpstream() {
  if (!importProviderId.value) return
  loadingUpstream.value = true
  try {
    const { data } = await modelsApi.fetchUpstream(importProviderId.value)
    upstreamList.value = data || []
    if (!upstreamList.value.length) toastWarning('上游未返回模型列表')
  } finally {
    loadingUpstream.value = false
  }
}

function onSelectUpstream(rows: any[]) {
  selectedUpstream.value = rows
}

async function doImport() {
  if (!importProviderId.value || selectedUpstream.value.length === 0) return
  importing.value = true
  try {
    const { data } = await modelsApi.importModels(
      importProviderId.value,
      selectedUpstream.value.map((x) => ({
        name: x.name,
        displayName: x.displayName || x.name,
        brand: x.brand,
        enabled: true,
      })),
    )
    toastSuccess(`已导入 ${data.total} 个（新建 ${data.created} / 更新 ${data.updated}）`)
    importVisible.value = false
    await load()
  } finally {
    importing.value = false
  }
}

async function save() {
  if (!form.providerId || !form.name || !form.displayName) {
    toastWarning('请填写渠道、调用名与显示名')
    return
  }
  saving.value = true
  try {
    const payload = {
      providerId: form.providerId,
      name: form.name,
      displayName: form.displayName,
      brand: form.brand || undefined,
      protocol: form.protocol,
      inputPrice: form.inputPrice,
      outputPrice: form.outputPrice,
      imagePrice: form.imagePrice,
      audioPrice: form.audioPrice,
      price: form.outputPrice,
      maxTokens: form.maxTokens,
      enabled: form.enabled,
      description: form.description,
      failoverGroup: form.failoverGroup,
    }
    if (form.id) await modelsApi.update(form.id, payload)
    else await modelsApi.create(payload)
    toastSuccess(form.enabled ? '已保存并上架模型市场' : '已保存（未上架）')
    visible.value = false
    await load()
  } finally {
    saving.value = false
  }
}

async function remove(id: string) {
  await ElMessageBox.confirm('确定删除该模型？删除后用户市场将同步移除。', '确认')
  await modelsApi.remove(id)
  toastSuccess('已删除')
  await load()
}

onMounted(load)
</script>