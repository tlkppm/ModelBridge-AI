const { PrismaClient } = require('@prisma/client');
const { randomUUID } = require('crypto');

const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';
const OPENROUTER_SOURCE = 'OpenRouter Models API';
const AA_SOURCE = 'Artificial Analysis (via OpenRouter benchmarks)';
const AA_STANDARD =
  'Artificial Analysis Intelligence / Coding / Agentic Index，由 OpenRouter 公开模型接口透传，非 ModelBridge 自测';

function toSlug(input) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function perMillion(pricePerToken) {
  const n = Number(pricePerToken);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Number((n * 1_000_000).toFixed(6));
}

function mapModel(m) {
  if (!m?.id || m.id.startsWith('~') || m.id.includes('auto')) return null;
  const prompt = Number(m.pricing?.prompt);
  const completion = Number(m.pricing?.completion);
  if (prompt < 0 || completion < 0) return null;
  let vendor = String(m.id).split('/')[0] || 'Unknown';
  let name = m.name || m.id;
  if (m.name && m.name.includes(':')) {
    const [v, ...rest] = m.name.split(':');
    vendor = v.trim() || vendor;
    name = rest.join(':').trim() || name;
  }
  const inputs = m.architecture?.input_modalities || [];
  const outputs = m.architecture?.output_modalities || [];
  const params = m.supported_parameters || [];
  const aa = m.benchmarks?.artificial_analysis || {};
  const intelligence = Number(aa.intelligence_index);
  const coding = Number(aa.coding_index);
  const agentic = Number(aa.agentic_index);
  const inputPrice = perMillion(m.pricing?.prompt);
  const outputPrice = perMillion(m.pricing?.completion);
  const avgPrice = (inputPrice + outputPrice) / 2;
  const tags = [];
  if (Number.isFinite(intelligence) && intelligence >= 50) tags.push('推理');
  if (Number.isFinite(coding) && coding >= 50) tags.push('代码');
  if (inputs.includes('image') || inputs.includes('video')) tags.push('视觉');
  if (inputs.includes('audio')) tags.push('语音');
  if ((m.context_length || 0) >= 100000) tags.push('长文本');
  if (params.includes('tools') || params.includes('tool_choice')) tags.push('Agent');
  const scores = {};
  if (Number.isFinite(intelligence)) scores.overall = intelligence;
  if (Number.isFinite(coding)) scores.coding = coding;
  if (Number.isFinite(agentic)) scores.reasoning = agentic;
  else if (Number.isFinite(intelligence)) scores.reasoning = intelligence;
  if (
    Number.isFinite(intelligence) &&
    (inputs.includes('image') ||
      inputs.includes('video') ||
      inputs.includes('audio') ||
      outputs.includes('image'))
  ) {
    scores.multimodal = intelligence;
  }
  if (Number.isFinite(intelligence)) {
    scores.value = Number(
      (intelligence / (Math.log10(avgPrice + 1) + 0.15)).toFixed(2),
    );
  }
  return {
    slug: toSlug(m.id),
    name,
    modelKey: m.id,
    vendor,
    version: String(m.id).split('/').pop() || '',
    description: String(m.description || '').slice(0, 2000),
    releaseDate: m.created ? new Date(m.created * 1000) : null,
    contextLength: Math.floor(Number(m.context_length) || 0),
    inputPrice,
    outputPrice,
    tags,
    capabilities: {
      chat: true,
      vision: inputs.includes('image') || inputs.includes('video'),
      image: outputs.includes('image'),
      audio: inputs.includes('audio') || outputs.includes('audio'),
      embedding: String(m.id).includes('embed'),
      toolCalling: params.includes('tools') || params.includes('tool_choice'),
    },
    websiteUrl: `https://openrouter.ai/${m.id}`,
    apiModelName: m.id,
    scores,
    metrics: { openrouterId: m.id, artificial_analysis: aa },
  };
}

async function main() {
  const prisma = new PrismaClient();
  const now = new Date();
  try {
    const res = await fetch(OPENROUTER_MODELS_URL, {
      headers: {
        Accept: 'application/json',
        'HTTP-Referer': 'https://modelbridge.ai',
        'X-Title': 'ModelBridge AI Model Intelligence Center',
      },
    });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
    const body = await res.json();
    const raw = body.data || [];
    console.log('openrouter models', raw.length);

    const benches = [
      {
        code: 'overall_public',
        name: '综合能力公开榜',
        source: AA_SOURCE,
        category: 'overall',
        standard: AA_STANDARD,
        description: 'Artificial Analysis Intelligence Index（经 OpenRouter 透传）',
        websiteUrl: 'https://artificialanalysis.ai/leaderboards/models',
        sortOrder: 10,
      },
      {
        code: 'coding_public',
        name: '编程能力公开榜',
        source: AA_SOURCE,
        category: 'coding',
        standard: AA_STANDARD,
        description: 'Artificial Analysis Coding Index（经 OpenRouter 透传）',
        websiteUrl: 'https://artificialanalysis.ai/leaderboards/models',
        sortOrder: 20,
      },
      {
        code: 'reasoning_public',
        name: '推理能力公开榜',
        source: AA_SOURCE,
        category: 'reasoning',
        standard: AA_STANDARD,
        description: 'Artificial Analysis Agentic Index',
        websiteUrl: 'https://artificialanalysis.ai/leaderboards/models',
        sortOrder: 30,
      },
      {
        code: 'multimodal_public',
        name: '多模态能力公开榜',
        source: `${AA_SOURCE} + OpenRouter modality`,
        category: 'multimodal',
        standard: `${AA_STANDARD}；模态信息来自 OpenRouter`,
        description: '具备多模态输入的模型 Intelligence Index',
        websiteUrl: 'https://openrouter.ai/models',
        sortOrder: 40,
      },
      {
        code: 'value_public',
        name: '性价比公开榜',
        source: `${AA_SOURCE} + ${OPENROUTER_SOURCE} pricing`,
        category: 'value',
        standard:
          'value = intelligence_index / (log10(avg_price_usd_per_1M + 1) + 0.15)',
        description: '公开能力分与 OpenRouter 公开价格合成',
        websiteUrl: 'https://openrouter.ai/models',
        sortOrder: 50,
      },
    ];

    for (const b of benches) {
      await prisma.benchmark.upsert({
        where: { code: b.code },
        create: { id: randomUUID(), ...b, enabled: true, updatedAt: now },
        update: { ...b, enabled: true, updatedAt: now },
      });
    }

    await prisma.modelScoreHistory.deleteMany({});
    await prisma.modelScore.deleteMany({});
    await prisma.modelTimelineEvent.deleteMany({});
    await prisma.ecosystemModel.deleteMany({});

    const mapped = raw.map(mapModel).filter(Boolean);
    const withBench = mapped
      .filter((m) => m.scores.overall != null)
      .sort((a, b) => b.scores.overall - a.scores.overall);
    const without = mapped
      .filter((m) => m.scores.overall == null)
      .sort(
        (a, b) => (b.releaseDate?.getTime() || 0) - (a.releaseDate?.getTime() || 0),
      );
    const selected = [];
    const seen = new Set();
    for (const row of [...withBench, ...without]) {
      if (seen.has(row.modelKey)) continue;
      seen.add(row.modelKey);
      selected.push(row);
      if (selected.length >= 180) break;
    }

    const benchRows = await prisma.benchmark.findMany();
    const benchByCode = Object.fromEntries(benchRows.map((b) => [b.code, b]));
    const modelIdByKey = new Map();

    for (const [idx, row] of selected.entries()) {
      const saved = await prisma.ecosystemModel.create({
        data: {
          id: randomUUID(),
          slug: row.slug,
          name: row.name,
          modelKey: row.modelKey,
          vendor: row.vendor,
          version: row.version,
          description: row.description,
          releaseDate: row.releaseDate,
          contextLength: row.contextLength,
          protocol: 'openai_compatible',
          inputPrice: row.inputPrice,
          outputPrice: row.outputPrice,
          tags: JSON.stringify(row.tags),
          capabilities: JSON.stringify(row.capabilities),
          scenarios: JSON.stringify(['通用对话']),
          websiteUrl: row.websiteUrl,
          apiModelName: row.apiModelName,
          published: true,
          sortOrder: (idx + 1) * 10,
          updatedAt: now,
        },
      });
      modelIdByKey.set(row.modelKey, saved.id);
    }

    const cats = [
      ['overall', 'overall_public', AA_SOURCE, AA_STANDARD],
      ['coding', 'coding_public', AA_SOURCE, AA_STANDARD],
      ['reasoning', 'reasoning_public', AA_SOURCE, AA_STANDARD],
      [
        'multimodal',
        'multimodal_public',
        `${AA_SOURCE} + OpenRouter modality`,
        `${AA_STANDARD}；模态信息来自 OpenRouter`,
      ],
      [
        'value',
        'value_public',
        `${AA_SOURCE} + ${OPENROUTER_SOURCE} pricing`,
        'value = intelligence_index / (log10(avg_price_usd_per_1M + 1) + 0.15)',
      ],
    ];

    let scoreCount = 0;
    for (const [key, code, source, standard] of cats) {
      const bench = benchByCode[code];
      if (!bench) continue;
      const ranked = selected
        .filter((r) => r.scores[key] != null)
        .sort((a, b) => b.scores[key] - a.scores[key]);
      for (let i = 0; i < ranked.length; i++) {
        const row = ranked[i];
        const modelId = modelIdByKey.get(row.modelKey);
        await prisma.modelScore.create({
          data: {
            id: randomUUID(),
            modelId,
            benchmarkId: bench.id,
            score: row.scores[key],
            rank: i + 1,
            metrics: JSON.stringify(row.metrics),
            sourceName: source,
            standard,
            observedAt: now,
            updatedAt: now,
          },
        });
        await prisma.modelScoreHistory.create({
          data: {
            id: randomUUID(),
            modelId,
            benchmarkId: bench.id,
            score: row.scores[key],
            rank: i + 1,
            inputPrice: row.inputPrice,
            outputPrice: row.outputPrice,
            sourceName: source,
            recordedAt: now,
          },
        });
        scoreCount += 1;
      }
    }

    const recent = selected
      .filter((r) => r.releaseDate)
      .sort((a, b) => b.releaseDate - a.releaseDate)
      .slice(0, 40);
    for (const row of recent) {
      await prisma.modelTimelineEvent.create({
        data: {
          id: randomUUID(),
          modelId: modelIdByKey.get(row.modelKey) || null,
          provider: row.vendor,
          modelName: row.name,
          version: row.version,
          eventType: 'RELEASE',
          title: `${row.vendor} 发布 ${row.name}`,
          description: row.description.slice(0, 500),
          eventDate: row.releaseDate,
          sourceUrl: row.websiteUrl,
          published: true,
          updatedAt: now,
        },
      });
    }

    const task = await prisma.syncTask.findFirst({
      where: { OR: [{ type: 'OPENROUTER' }, { name: { contains: 'OpenRouter' } }] },
    });
    if (task) {
      await prisma.syncTask.update({
        where: { id: task.id },
        data: {
          type: 'OPENROUTER',
          source: OPENROUTER_SOURCE,
          status: 'SUCCESS',
          lastSyncTime: now,
          lastMessage: `imported ${selected.length} models / ${scoreCount} scores`,
          config: JSON.stringify({
            url: OPENROUTER_MODELS_URL,
            maxModels: 180,
          }),
          enabled: true,
          updatedAt: now,
        },
      });
    } else {
      await prisma.syncTask.create({
        data: {
          id: randomUUID(),
          name: 'OpenRouter 公开模型同步',
          source: OPENROUTER_SOURCE,
          type: 'OPENROUTER',
          status: 'SUCCESS',
          lastSyncTime: now,
          lastMessage: `imported ${selected.length} models / ${scoreCount} scores`,
          config: JSON.stringify({
            url: OPENROUTER_MODELS_URL,
            maxModels: 180,
          }),
          enabled: true,
          updatedAt: now,
        },
      });
    }

    const top = await prisma.modelScore.findMany({
      where: { benchmark: { code: 'overall_public' } },
      include: { model: true },
      orderBy: { rank: 'asc' },
      take: 5,
    });
    console.log(
      JSON.stringify(
        {
          imported: selected.length,
          scores: scoreCount,
          top: top.map((t) => ({
            rank: t.rank,
            name: t.model.name,
            score: t.score,
            source: t.sourceName,
            key: t.model.modelKey,
          })),
        },
        null,
        2,
      ),
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});