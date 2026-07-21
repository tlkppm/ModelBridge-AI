<template>
  <div class="grid gap-4 lg:grid-cols-[320px_1fr]">
    <el-card shadow="never" class="h-fit rounded-2xl">
      <template #header>
        <div class="font-medium">参数</div>
      </template>

      <el-form label-position="top">
        <el-form-item label="模型">
          <el-select v-model="model" filterable class="w-full" placeholder="选择模型">
            <el-option
              v-for="m in models"
              :key="m.id"
              :label="`${m.displayName} (${m.name})`"
              :value="m.name"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="API Key（调用 /v1）">
          <el-select v-model="apiKey" filterable allow-create class="w-full" placeholder="选择或粘贴 Key">
            <el-option v-for="k in keys" :key="k.id" :label="`${k.name} · ${mask(k.key)}`" :value="k.key" />
          </el-select>
        </el-form-item>
        <el-form-item label="Temperature">
          <el-slider v-model="temperature" :min="0" :max="2" :step="0.1" show-input />
        </el-form-item>
        <el-form-item label="流式输出">
          <el-switch v-model="stream" />
        </el-form-item>
        <el-button type="primary" class="w-full" :loading="sending" :disabled="!canSend" @click="send">
          发送
        </el-button>
        <el-button class="mt-2 w-full" :disabled="sending" @click="clearChat">清空对话</el-button>
      </el-form>
    </el-card>

    <el-card shadow="never" class="flex min-h-[70vh] flex-col rounded-2xl">
      <template #header>
        <div class="flex items-center justify-between">
          <div class="font-medium">Playground</div>
          <el-tag size="small" type="info">OpenAI Compatible</el-tag>
        </div>
      </template>

      <div ref="scrollRef" class="flex-1 space-y-4 overflow-y-auto pr-1">
        <div
          v-for="msg in visibleMessages"
          :key="msg.id"
          class="rounded-2xl px-4 py-3 text-sm leading-6"
          :class="msg.role === 'user' ? 'ml-10 bg-indigo-50 text-slate-800' : 'mr-10 bg-slate-50 text-slate-800'"
        >
          <div class="mb-1 text-xs font-medium uppercase tracking-wide text-slate-400">
            {{ msg.role }}
          </div>
          <div class="whitespace-pre-wrap">
            <span v-if="msg.content">{{ msg.content }}</span>
            <span v-else class="text-slate-400">思考中...</span>
          </div>
        </div>
        <el-empty v-if="visibleMessages.length === 0" description="输入 Prompt 开始对话" />
      </div>

      <div class="mt-4 border-t border-slate-100 pt-4">
        <el-input
          v-model="prompt"
          type="textarea"
          :rows="3"
          placeholder="输入你的问题..."
          :disabled="sending"
          @keydown.ctrl.enter.exact.prevent="send"
        />
        <div class="mt-2 text-xs text-slate-400">Ctrl + Enter 发送</div>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { apiKeysApi, modelsApi } from '@/api'
import type { ApiKeyItem, ModelItem } from '@/types'
import { toastError } from '@/utils/toast'

interface ChatMsg {
  id: string
  role: 'user' | 'assistant' | 'system'
  content: string
}

const route = useRoute()
const models = ref<ModelItem[]>([])
const keys = ref<ApiKeyItem[]>([])
const model = ref('')
const apiKey = ref('')
const temperature = ref(0.7)
const stream = ref(true)
const prompt = ref('')
const sending = ref(false)
const messages = ref<ChatMsg[]>([])
const scrollRef = ref<HTMLElement | null>(null)
let seq = 0

const canSend = computed(
  () => Boolean(model.value && apiKey.value && prompt.value.trim() && !sending.value),
)

/** 空 assistant 仅在发送中展示，避免残留空白气泡 */
const visibleMessages = computed(() =>
  messages.value.filter((m) => m.content || (sending.value && m.role === 'assistant')),
)

function nextId() {
  seq += 1
  return `m-${Date.now()}-${seq}`
}

function mask(key: string) {
  return key.length > 16 ? `${key.slice(0, 10)}...${key.slice(-4)}` : key
}

function clearChat() {
  if (sending.value) return
  messages.value = []
}

async function scrollBottom() {
  await nextTick()
  if (scrollRef.value) {
    scrollRef.value.scrollTop = scrollRef.value.scrollHeight
  }
}

function parseErrorPayload(raw: string) {
  try {
    const json = JSON.parse(raw)
    return (
      json?.error?.message ||
      json?.message ||
      (typeof json === 'string' ? json : raw) ||
      '请求失败'
    )
  } catch {
    return raw || '请求失败'
  }
}

async function send() {
  // 同步锁：同一时刻只允许一条发送链路，杜绝双气泡
  if (sending.value) return
  const content = prompt.value.trim()
  if (!model.value || !apiKey.value || !content) return

  sending.value = true
  messages.value.push({ id: nextId(), role: 'user', content })
  prompt.value = ''

  // 仅预置一条 assistant，错误/成功都复用同一条
  const assistant: ChatMsg = { id: nextId(), role: 'assistant', content: '' }
  messages.value.push(assistant)
  await scrollBottom()

  const history = messages.value
    .filter((m) => m.role === 'user' || (m.role === 'assistant' && m.content))
    .map((m) => ({ role: m.role, content: m.content }))

  // 当前轮用户已写入 history；assistant 尚空，需带上本轮 user
  // 上面 filter 会丢掉空 assistant，history 已是完整对话
  const payload = {
    model: model.value,
    messages: history,
    temperature: temperature.value,
    stream: stream.value,
  }

  try {
    if (stream.value) {
      const res = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.value}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      if (!res.ok || !res.body) {
        const errText = await res.text()
        throw new Error(parseErrorPayload(errText) || `HTTP ${res.status}`)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split('\n')
        buffer = parts.pop() || ''
        for (const line of parts) {
          const trimmed = line.trim()
          if (!trimmed.startsWith('data:')) continue
          const data = trimmed.slice(5).trim()
          if (!data || data === '[DONE]') continue
          try {
            const json = JSON.parse(data)
            if (json.error?.message) throw new Error(String(json.error.message))
            const delta = json?.choices?.[0]?.delta?.content
            if (typeof delta === 'string') {
              assistant.content += delta
              await scrollBottom()
            }
          } catch (e) {
            if (e instanceof SyntaxError) continue
            throw e
          }
        }
      }
      if (!assistant.content) {
        assistant.content = '(无内容返回)'
      }
    } else {
      const res = await fetch('/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey.value}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      })
      const raw = await res.text()
      let data: any = {}
      try {
        data = raw ? JSON.parse(raw) : {}
      } catch {
        data = { error: { message: raw } }
      }
      // 第三方常 HTTP 200 但 body 带 error
      if (!res.ok || data?.error) {
        throw new Error(
          parseErrorPayload(raw) ||
            data?.error?.message ||
            `HTTP ${res.status}`,
        )
      }
      const content = data?.choices?.[0]?.message?.content
      if (!content) {
        throw new Error(
          parseErrorPayload(raw) || '上游未返回有效内容（可能是业务错误被包装）',
        )
      }
      assistant.content = content
    }
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e)
    toastError(msg)
    assistant.content = `错误：${msg}`
  } finally {
    // 同步写回数组，确保 Vue 感知到对象字段变更
    const idx = messages.value.findIndex((m) => m.id === assistant.id)
    if (idx >= 0) {
      messages.value[idx] = { ...assistant }
    }
    sending.value = false
    await scrollBottom()
  }
}

onMounted(async () => {
  const [mRes, kRes] = await Promise.all([modelsApi.listPublic(), apiKeysApi.list()])
  models.value = mRes.data
  keys.value = kRes.data.filter((k) => k.status === 'ACTIVE')
  model.value = (route.query.model as string) || models.value[0]?.name || ''
  apiKey.value = keys.value[0]?.key || ''
})
</script>