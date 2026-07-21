<template>
  <div class="prose-docs max-w-3xl">
    <div v-if="loading" class="text-sm text-slate-400">加载中…</div>
    <div v-else-if="error" class="rounded-lg border border-rose-100 bg-rose-50 px-4 py-3 text-sm text-rose-600">
      {{ error }}
    </div>
    <template v-else>
      <h1 class="text-3xl font-semibold tracking-tight text-slate-950">{{ title }}</h1>
      <p v-if="subtitle" class="mt-2 text-slate-500">{{ subtitle }}</p>

      <div v-if="showHeroActions" class="mt-6 flex flex-wrap gap-3">
        <router-link
          :to="auth.isLoggedIn ? '/api-keys' : '/login?redirect=/api-keys'"
          class="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          创建 API Key
        </router-link>
        <router-link
          to="/developers/models"
          class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-slate-300"
        >
          查看模型
        </router-link>
        <router-link
          to="/developers/playground"
          class="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:border-slate-300"
        >
          Playground
        </router-link>
      </div>

      <div
        v-if="meta"
        class="mt-8 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2"
      >
        <div>
          <div class="text-xs font-medium uppercase tracking-wide text-slate-400">Base URL</div>
          <code class="mt-1 block break-all text-slate-800">{{ meta.baseUrl }}</code>
        </div>
        <div>
          <div class="text-xs font-medium uppercase tracking-wide text-slate-400">认证</div>
          <code class="mt-1 block text-slate-800">{{ meta.auth?.example }}</code>
        </div>
      </div>

      <ol v-if="meta?.quickstart?.length && showHeroActions" class="mt-8 space-y-3">
        <li
          v-for="s in meta.quickstart"
          :key="s.step"
          class="flex items-start gap-3 rounded-xl border border-slate-100 px-4 py-3"
        >
          <span
            class="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white"
          >
            {{ s.step }}
          </span>
          <div>
            <div class="font-medium text-slate-900">{{ s.title }}</div>
            <router-link :to="s.href" class="text-sm text-indigo-600 hover:underline">前往</router-link>
          </div>
        </li>
      </ol>

      <DocMarkdown v-if="content" :source="content" class="mt-8" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { developersApi } from '@/api'
import { useAuthStore } from '@/stores/auth'
import DocMarkdown from '@/components/developers/DocMarkdown.vue'

const props = defineProps<{
  slug?: string
  hero?: boolean
}>()

const route = useRoute()
const auth = useAuthStore()
const loading = ref(true)
const error = ref('')
const title = ref('')
const content = ref('')
const meta = ref<{
  baseUrl?: string
  auth?: { example?: string }
  quickstart?: Array<{ step: number; title: string; href: string }>
} | null>(null)

const activeSlug = computed(() => props.slug || (route.params.slug as string) || 'overview')
const showHeroActions = computed(() => props.hero || activeSlug.value === 'overview')
const subtitle = computed(() =>
  showHeroActions.value ? 'OpenAI 兼容 · 统一接入全部模型' : '',
)

async function load() {
  loading.value = true
  error.value = ''
  try {
    const [docRes, metaRes] = await Promise.all([
      developersApi.doc(activeSlug.value),
      developersApi.meta(),
    ])
    title.value = docRes.data.title
    content.value = docRes.data.content
    meta.value = metaRes.data
  } catch (e: unknown) {
    const msg =
      (e as { response?: { data?: { message?: string } } })?.response?.data?.message ||
      '文档加载失败'
    error.value = Array.isArray(msg) ? msg.join('; ') : String(msg)
  } finally {
    loading.value = false
  }
}

watch(activeSlug, () => load())
onMounted(load)
</script>