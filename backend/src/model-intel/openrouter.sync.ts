export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models';

export const OPENROUTER_SOURCE = 'OpenRouter Models API';
export const AA_SOURCE = 'Artificial Analysis (via OpenRouter benchmarks)';
export const AA_STANDARD =
  'Artificial Analysis Intelligence / Coding / Agentic Index，由 OpenRouter 公开模型接口透传，非 ModelBridge 自测';

export type OpenRouterModel = {
  id: string;
  name?: string;
  created?: number;
  description?: string;
  context_length?: number;
  architecture?: {
    modality?: string;
    input_modalities?: string[];
    output_modalities?: string[];
  };
  pricing?: {
    prompt?: string;
    completion?: string;
  };
  supported_parameters?: string[];
  benchmarks?: {
    artificial_analysis?: {
      intelligence_index?: number;
      coding_index?: number;
      agentic_index?: number;
    };
  };
};

export type MappedEcosystemRow = {
  slug: string;
  name: string;
  modelKey: string;
  vendor: string;
  version: string;
  description: string;
  releaseDate: Date | null;
  contextLength: number;
  protocol: string;
  inputPrice: number;
  outputPrice: number;
  tags: string[];
  capabilities: Record<string, boolean>;
  scenarios: string[];
  websiteUrl: string;
  apiModelName: string;
  scores: {
    overall?: number;
    coding?: number;
    reasoning?: number;
    multimodal?: number;
    value?: number;
  };
  metrics: Record<string, unknown>;
};

function toSlug(input: string) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 96);
}

function perMillion(pricePerToken: unknown) {
  const n = Number(pricePerToken);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Number((n * 1_000_000).toFixed(6));
}

function splitVendorName(id: string, displayName?: string) {
  const fromId = String(id || '').split('/')[0] || '';
  if (displayName && displayName.includes(':')) {
    const [vendor, ...rest] = displayName.split(':');
    return {
      vendor: vendor.trim() || fromId,
      name: rest.join(':').trim() || displayName,
    };
  }
  return {
    vendor: fromId || 'Unknown',
    name: displayName || id,
  };
}

export function mapOpenRouterModel(m: OpenRouterModel): MappedEcosystemRow | null {
  if (!m?.id || m.id.startsWith('~') || m.id.includes('auto')) return null;
  const prompt = Number(m.pricing?.prompt);
  const completion = Number(m.pricing?.completion);
  if (prompt < 0 || completion < 0) return null;

  const { vendor, name } = splitVendorName(m.id, m.name);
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

  const tags: string[] = [];
  if (Number.isFinite(intelligence) && intelligence >= 50) tags.push('推理');
  if (Number.isFinite(coding) && coding >= 50) tags.push('代码');
  if (inputs.includes('image') || inputs.includes('video')) tags.push('视觉');
  if (inputs.includes('audio')) tags.push('语音');
  if ((m.context_length || 0) >= 100000) tags.push('长文本');
  if (params.includes('tools') || params.includes('tool_choice')) tags.push('Agent');

  const scores: MappedEcosystemRow['scores'] = {};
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
  if (Number.isFinite(intelligence) && avgPrice >= 0) {
    scores.value = Number(
      (intelligence / (Math.log10(avgPrice + 1) + 0.15)).toFixed(2),
    );
  }

  const version =
    String(m.id).split('/').pop()?.replace(/:free$/i, '') || '';

  return {
    slug: toSlug(m.id),
    name,
    modelKey: m.id,
    vendor,
    version,
    description: String(m.description || '').slice(0, 2000),
    releaseDate: m.created ? new Date(m.created * 1000) : null,
    contextLength: Math.floor(Number(m.context_length) || 0),
    protocol: 'openai_compatible',
    inputPrice,
    outputPrice,
    tags: [...new Set(tags)],
    capabilities: {
      chat: true,
      vision: inputs.includes('image') || inputs.includes('video'),
      image: outputs.includes('image'),
      audio: inputs.includes('audio') || outputs.includes('audio'),
      embedding: String(m.id).includes('embed'),
      toolCalling: params.includes('tools') || params.includes('tool_choice'),
    },
    scenarios: buildScenarios({
      coding: Number.isFinite(coding) ? coding : 0,
      intelligence: Number.isFinite(intelligence) ? intelligence : 0,
      agentic: Number.isFinite(agentic) ? agentic : 0,
      vision: inputs.includes('image'),
    }),
    websiteUrl: `https://openrouter.ai/${m.id}`,
    apiModelName: m.id,
    scores,
    metrics: {
      openrouterId: m.id,
      modality: m.architecture?.modality || '',
      artificial_analysis: aa,
      sourceUrl: OPENROUTER_MODELS_URL,
    },
  };
}

function buildScenarios(input: {
  coding: number;
  intelligence: number;
  agentic: number;
  vision: boolean;
}) {
  const out: string[] = [];
  if (input.coding >= 55) out.push('代码开发');
  if (input.intelligence >= 45) out.push('企业助手');
  if (input.vision) out.push('内容生成');
  if (input.agentic >= 40 || input.intelligence >= 50) out.push('数据分析');
  if (!out.length) out.push('通用对话');
  return out;
}

export function pickOpenRouterModels(raw: OpenRouterModel[], max = 180) {
  const mapped = raw
    .map(mapOpenRouterModel)
    .filter((x): x is MappedEcosystemRow => Boolean(x));

  const withBench = mapped.filter((m) => m.scores.overall != null);
  const without = mapped.filter((m) => m.scores.overall == null);

  withBench.sort(
    (a, b) => (b.scores.overall || 0) - (a.scores.overall || 0),
  );
  without.sort((a, b) => {
    const ta = a.releaseDate?.getTime() || 0;
    const tb = b.releaseDate?.getTime() || 0;
    return tb - ta;
  });

  const selected: MappedEcosystemRow[] = [];
  const seen = new Set<string>();
  for (const row of [...withBench, ...without]) {
    if (seen.has(row.modelKey)) continue;
    seen.add(row.modelKey);
    selected.push(row);
    if (selected.length >= max) break;
  }
  return selected;
}

export function rankByScore(
  rows: MappedEcosystemRow[],
  key: keyof MappedEcosystemRow['scores'],
) {
  return rows
    .filter((r) => r.scores[key] != null)
    .sort((a, b) => (b.scores[key] || 0) - (a.scores[key] || 0))
    .map((row, idx) => ({ row, rank: idx + 1, score: row.scores[key] as number }));
}