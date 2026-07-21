<template>
  <section class="border-b border-slate-200 bg-white">
    <div class="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-2 md:items-start md:py-20">
      <div class="flex flex-col">
        <p class="text-[11px] font-medium uppercase tracking-[0.18em] text-slate-400">
          THE FUTURE IS BUILT BY CREATORS
        </p>
        <p class="mt-2 text-sm text-slate-500">未来，由创造者定义。</p>

        <h1 class="mt-5 text-3xl font-semibold tracking-tight text-slate-950 md:text-[2.5rem] md:leading-[1.15]">
          统一 AI 模型网关
          <br class="hidden sm:block" />
          连接智能时代的每一束力量
        </h1>

        <div class="mt-5 max-w-lg space-y-3 text-sm leading-7 text-slate-500 md:text-[15px]">
          <p>ModelBridge 为开发者与企业提供统一 AI 模型基础设施。</p>
          <p>
            通过一个 API，连接 GPT、Claude、Gemini、DeepSeek、Llama、Grok、Qwen、Kimi 等全球主流模型与平台。
          </p>
          <p>无需维护多个供应商，快速构建下一代智能应用。</p>
        </div>

        <div class="mt-8 flex flex-wrap gap-3">
          <router-link
            :to="primaryTo"
            class="rounded-lg bg-[#0b1f3a] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[#132a4a]"
          >
            {{ primaryLabel }}
          </router-link>
          <router-link
            to="/developers"
            class="rounded-lg border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            查看 API 文档
          </router-link>
        </div>

        <div class="mt-10 max-w-md">
          <BrandStatement />
        </div>
      </div>

      <div class="md:pt-2">
        <StatusCard :overall="overall" :model-count="modelCount" />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import BrandStatement from '@/components/brand/BrandStatement.vue'
import StatusCard from '@/components/brand/StatusCard.vue'

withDefaults(
  defineProps<{
    primaryTo?: string
    primaryLabel?: string
    overall?: string
    modelCount?: number
  }>(),
  {
    primaryTo: '/register',
    primaryLabel: '开始创造未来',
    overall: 'operational',
    modelCount: 0,
  },
)
</script>