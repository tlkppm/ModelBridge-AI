import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'crypto';
import {
  AA_SOURCE,
  AA_STANDARD,
  OPENROUTER_MODELS_URL,
  OPENROUTER_SOURCE,
} from './openrouter.sync';

type SeedClient = PrismaClient;

const BENCHMARKS = [
  {
    code: 'overall_public',
    name: '综合能力公开榜',
    source: AA_SOURCE,
    description: 'Artificial Analysis Intelligence Index（经 OpenRouter 透传）',
    standard: AA_STANDARD,
    category: 'overall',
    websiteUrl: 'https://artificialanalysis.ai/leaderboards/models',
    sortOrder: 10,
  },
  {
    code: 'coding_public',
    name: '编程能力公开榜',
    source: AA_SOURCE,
    description: 'Artificial Analysis Coding Index（经 OpenRouter 透传）',
    standard: AA_STANDARD,
    category: 'coding',
    websiteUrl: 'https://artificialanalysis.ai/leaderboards/models',
    sortOrder: 20,
  },
  {
    code: 'reasoning_public',
    name: '推理能力公开榜',
    source: AA_SOURCE,
    description: 'Artificial Analysis Agentic Index 作为复杂推理/代理能力公开代理指标',
    standard: AA_STANDARD,
    category: 'reasoning',
    websiteUrl: 'https://artificialanalysis.ai/leaderboards/models',
    sortOrder: 30,
  },
  {
    code: 'multimodal_public',
    name: '多模态能力公开榜',
    source: `${AA_SOURCE} + OpenRouter modality`,
    description: '对具备图像/视频/音频模态的模型，使用公开 Intelligence Index 排序',
    standard: `${AA_STANDARD}；模态信息来自 OpenRouter architecture`,
    category: 'multimodal',
    websiteUrl: 'https://openrouter.ai/models',
    sortOrder: 40,
  },
  {
    code: 'value_public',
    name: '性价比公开榜',
    source: `${AA_SOURCE} + ${OPENROUTER_SOURCE} pricing`,
    description: '公开能力分与 OpenRouter 公开 API 价格合成性价比指数',
    standard:
      'value = intelligence_index / (log10(avg_price_usd_per_1M + 1) + 0.15)；价格与分数均来自公开 API',
    category: 'value',
    websiteUrl: 'https://openrouter.ai/models',
    sortOrder: 50,
  },
];

export async function ensureModelIntelFixtures(prisma: SeedClient) {
  const now = new Date();
  for (const b of BENCHMARKS) {
    await prisma.benchmark.upsert({
      where: { code: b.code },
      create: {
        id: randomUUID(),
        ...b,
        enabled: true,
        updatedAt: now,
      },
      update: {
        name: b.name,
        source: b.source,
        description: b.description,
        standard: b.standard,
        category: b.category,
        websiteUrl: b.websiteUrl,
        sortOrder: b.sortOrder,
        enabled: true,
        updatedAt: now,
      },
    });
  }

  const existingTask = await prisma.syncTask.findFirst({
    where: { name: 'OpenRouter 公开模型同步' },
  });
  if (!existingTask) {
    await prisma.syncTask.create({
      data: {
        id: randomUUID(),
        name: 'OpenRouter 公开模型同步',
        source: OPENROUTER_SOURCE,
        type: 'OPENROUTER',
        status: 'IDLE',
        config: JSON.stringify({
          url: OPENROUTER_MODELS_URL,
          maxModels: 180,
          note: '拉取 OpenRouter /api/v1/models；评分来自 Artificial Analysis 字段透传',
        }),
        enabled: true,
        updatedAt: now,
      },
    });
  }

  return {
    benchmarks: BENCHMARKS.length,
    source: OPENROUTER_SOURCE,
    scoreSource: AA_SOURCE,
  };
}

/** @deprecated 旧示例 seed 已停用，改为实时 OpenRouter 同步 */
export async function seedModelIntelIfEmpty(prisma: SeedClient) {
  return ensureModelIntelFixtures(prisma);
}