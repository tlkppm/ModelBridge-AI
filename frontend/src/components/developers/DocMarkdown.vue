<template>
  <div class="doc-md space-y-4 text-[15px] leading-7 text-slate-700">
    <template v-for="(block, i) in blocks" :key="i">
      <h1 v-if="block.type === 'h1'" class="text-2xl font-semibold text-slate-950">{{ block.text }}</h1>
      <h2
        v-else-if="block.type === 'h2'"
        class="mt-8 border-b border-slate-100 pb-2 text-xl font-semibold text-slate-900"
      >
        {{ block.text }}
      </h2>
      <h3 v-else-if="block.type === 'h3'" class="mt-6 text-lg font-semibold text-slate-900">
        {{ block.text }}
      </h3>
      <ul v-else-if="block.type === 'ul'" class="list-disc space-y-1 pl-5">
        <li v-for="(li, j) in block.items" :key="j" v-html="inline(li)" />
      </ul>
      <ol v-else-if="block.type === 'ol'" class="list-decimal space-y-1 pl-5">
        <li v-for="(li, j) in block.items" :key="j" v-html="inline(li)" />
      </ol>
      <div v-else-if="block.type === 'table'" class="overflow-x-auto">
        <table class="min-w-full border-collapse text-sm">
          <thead>
            <tr>
              <th
                v-for="(h, hi) in block.headers"
                :key="hi"
                class="border border-slate-200 bg-slate-50 px-3 py-2 text-left font-medium"
              >
                {{ h }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, ri) in block.rows" :key="ri">
              <td
                v-for="(cell, ci) in row"
                :key="ci"
                class="border border-slate-200 px-3 py-2"
                v-html="inline(cell)"
              />
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else-if="block.type === 'code'" class="relative">
        <div class="flex items-center justify-between rounded-t-lg bg-slate-800 px-3 py-1.5 text-xs text-slate-300">
          <span>{{ block.lang || 'code' }}</span>
          <button type="button" class="hover:text-white" @click="copy(block.text)">复制</button>
        </div>
        <pre class="overflow-x-auto rounded-b-lg bg-slate-950 p-4 text-[12px] leading-6 text-slate-100"><code>{{ block.text }}</code></pre>
      </div>
      <p v-else-if="block.type === 'p'" class="text-slate-700" v-html="inline(block.text)" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ElMessage } from 'element-plus'

const props = defineProps<{ source: string }>()

type Block =
  | { type: 'h1' | 'h2' | 'h3' | 'p'; text: string }
  | { type: 'ul' | 'ol'; items: string[] }
  | { type: 'code'; lang: string; text: string }
  | { type: 'table'; headers: string[]; rows: string[][] }

function parse(source: string): Block[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n')
  const out: Block[] = []
  let i = 0
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i += 1
      continue
    }
    if (line.startsWith('```')) {
      const lang = line.slice(3).trim()
      const body: string[] = []
      i += 1
      while (i < lines.length && !lines[i].startsWith('```')) {
        body.push(lines[i])
        i += 1
      }
      i += 1
      out.push({ type: 'code', lang, text: body.join('\n') })
      continue
    }
    if (line.startsWith('# ')) {
      out.push({ type: 'h1', text: line.slice(2).trim() })
      i += 1
      continue
    }
    if (line.startsWith('## ')) {
      out.push({ type: 'h2', text: line.slice(3).trim() })
      i += 1
      continue
    }
    if (line.startsWith('### ')) {
      out.push({ type: 'h3', text: line.slice(4).trim() })
      i += 1
      continue
    }
    if (line.trim().startsWith('|') && lines[i + 1]?.includes('---')) {
      const headers = line
        .split('|')
        .map((s) => s.trim())
        .filter(Boolean)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(
          lines[i]
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean),
        )
        i += 1
      }
      out.push({ type: 'table', headers, rows })
      continue
    }
    if (/^[-*]\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^[-*]\s+/, ''))
        i += 1
      }
      out.push({ type: 'ul', items })
      continue
    }
    if (/^\d+\.\s+/.test(line)) {
      const items: string[] = []
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\d+\.\s+/, ''))
        i += 1
      }
      out.push({ type: 'ol', items })
      continue
    }
    const para: string[] = [line]
    i += 1
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith('#') &&
      !lines[i].startsWith('```') &&
      !/^[-*]\s+/.test(lines[i]) &&
      !/^\d+\.\s+/.test(lines[i]) &&
      !lines[i].trim().startsWith('|')
    ) {
      para.push(lines[i])
      i += 1
    }
    out.push({ type: 'p', text: para.join(' ') })
  }
  return out
}

const blocks = computed(() => parse(props.source || ''))

function escapeHtml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function inline(text: string) {
  let s = escapeHtml(text)
  s = s.replace(/`([^`]+)`/g, '<code class="rounded bg-slate-100 px-1 py-0.5 text-[13px] text-slate-800">$1</code>')
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
  return s
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    ElMessage.success('已复制')
  } catch {
    ElMessage.error('复制失败')
  }
}
</script>