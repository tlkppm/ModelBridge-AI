<template>
  <div class="space-y-6" v-loading="loading">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 class="text-2xl font-semibold tracking-tight">模型数据库</h1>
        <p class="mt-1 text-sm text-slate-500">全球 AI 模型百科 · 能力 · 价格 · 场景</p>
      </div>
      <div class="flex gap-2">
        <el-input
          v-model="q"
          clearable
          placeholder="搜索模型 / 厂商"
          class="w-56"
          @keyup.enter="load"
        />
        <el-button type="primary" @click="load">搜索</el-button>
      </div>
    </div>

    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="m in list"
        :key="m.id"
        class="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <div class="text-base font-semibold">{{ m.name }}</div>
        <div class="mt-1 text-xs text-slate-500">{{ m.vendor }} · {{ m.version || '-' }}</div>
        <p class="mt-3 min-h-12 text-sm text-slate-600 line-clamp-3">
          {{ m.description || '暂无介绍' }}
        </p>
        <div class="mt-3 flex flex-wrap gap-1.5">
          <span
            v-for="tag in m.tags || []"
            :key="tag"
            class="rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-600"
          >
            {{ tag }}
          </span>
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2 text-xs text-slate-600">
          <div class="rounded-lg bg-slate-50 p-2">上下文 {{ m.contextLength || '-' }}</div>
          <div class="rounded-lg bg-slate-50 p-2">
            ${{ m.inputPrice }}/${{ m.outputPrice }}
          </div>
        </div>
        <div class="mt-4 flex gap-2">
          <router-link
            :to="`/models/${m.slug}`"
            class="rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white"
          >
            详情
          </router-link>
          <el-button size="small" @click="toggleCompare(m.slug)">
            {{ selected.has(m.slug) ? '取消对比' : '加入对比' }}
          </el-button>
        </div>
      </article>
    </div>

    <div
      v-if="selected.size"
      class="sticky bottom-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-lg"
    >
      <div class="text-sm text-slate-600">已选 {{ selected.size }} / 4 个模型</div>
      <router-link
        :to="{ path: '/models/compare', query: { slugs: [...selected].join(',') } }"
        class="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white"
      >
        去对比
      </router-link>
    </div>

    <el-empty v-if="!loading && list.length === 0" description="暂无模型" />
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { modelIntelApi, type EcosystemModelItem } from '@/api'

const loading = ref(true)
const q = ref('')
const list = ref<EcosystemModelItem[]>([])
const selected = reactive(new Set<string>())

function toggleCompare(slug: string) {
  if (selected.has(slug)) {
    selected.delete(slug)
    return
  }
  if (selected.size >= 4) {
    ElMessage.warning('最多选择 4 个模型')
    return
  }
  selected.add(slug)
}

async function load() {
  loading.value = true
  try {
    const { data } = await modelIntelApi.models({ q: q.value || undefined })
    list.value = data as any
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>