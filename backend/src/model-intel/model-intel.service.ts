import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { ensureModelIntelFixtures } from './model-intel.seed';
import {
  AA_SOURCE,
  AA_STANDARD,
  OPENROUTER_MODELS_URL,
  OPENROUTER_SOURCE,
  OpenRouterModel,
  pickOpenRouterModels,
  rankByScore,
} from './openrouter.sync';

const RANK_CATEGORIES = [
  'overall',
  'coding',
  'reasoning',
  'multimodal',
  'value',
] as const;

type RankCategory = (typeof RANK_CATEGORIES)[number];

function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toSlug(input: string) {
  return String(input || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function num(v: unknown, fallback = 0) {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function str(v: unknown, fallback = '') {
  return v == null ? fallback : String(v);
}

@Injectable()
export class ModelIntelService implements OnModuleInit {
  private readonly logger = new Logger(ModelIntelService.name);

  constructor(private readonly prisma: PrismaService) {}

  private syncing = false;

  async onModuleInit() {
    try {
      await ensureModelIntelFixtures(this.prisma);
      const count = await this.prisma.ecosystemModel.count();
      if (count === 0) {
        await this.syncOpenRouter({ replace: false, maxModels: 180 });
      } else {
        const staleSeed = await this.prisma.ecosystemModel.count({
          where: {
            OR: [
              { websiteUrl: '' },
              { modelKey: { in: ['gpt-4o', 'claude-4-sonnet', 'deepseek-v3'] } },
            ],
          },
        });
        if (staleSeed > 0 && count <= 20) {
          await this.syncOpenRouter({ replace: true, maxModels: 180 });
        }
      }
    } catch (e) {
      this.logger.warn(
        `model-intel init sync skipped: ${e instanceof Error ? e.message : e}`,
      );
    }
  }

  @Cron(CronExpression.EVERY_6_HOURS)
  async cronSyncOpenRouter() {
    try {
      await this.syncOpenRouter({ replace: false, maxModels: 180 });
    } catch (e) {
      this.logger.warn(
        `openrouter cron sync failed: ${e instanceof Error ? e.message : e}`,
      );
    }
  }

  private serializeModel(
    m: {
      id: string;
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
      imagePrice: number;
      audioPrice: number;
      tags: string;
      capabilities: string;
      scenarios: string;
      logoUrl: string;
      websiteUrl: string;
      apiModelName: string;
      published: boolean;
      sortOrder: number;
      createdAt: Date;
      updatedAt: Date;
      scores?: Array<{
        id: string;
        score: number;
        rank: number | null;
        metrics: string;
        sourceName: string;
        standard: string;
        observedAt: Date;
        updatedAt: Date;
        benchmark: {
          id: string;
          code: string;
          name: string;
          source: string;
          category: string;
          standard: string;
        };
      }>;
    },
    extra?: Record<string, unknown>,
  ) {
    return {
      id: m.id,
      slug: m.slug,
      name: m.name,
      modelKey: m.modelKey,
      vendor: m.vendor,
      version: m.version,
      description: m.description,
      releaseDate: m.releaseDate,
      contextLength: m.contextLength,
      protocol: m.protocol,
      inputPrice: m.inputPrice,
      outputPrice: m.outputPrice,
      imagePrice: m.imagePrice,
      audioPrice: m.audioPrice,
      tags: parseJson<string[]>(m.tags, []),
      capabilities: parseJson<Record<string, boolean>>(m.capabilities, {}),
      scenarios: parseJson<string[]>(m.scenarios, []),
      logoUrl: m.logoUrl,
      websiteUrl: m.websiteUrl,
      apiModelName: m.apiModelName,
      published: m.published,
      sortOrder: m.sortOrder,
      createdAt: m.createdAt,
      updatedAt: m.updatedAt,
      scores: (m.scores || []).map((s) => ({
        id: s.id,
        score: s.score,
        rank: s.rank,
        metrics: parseJson<Record<string, unknown>>(s.metrics, {}),
        sourceName: s.sourceName || s.benchmark.source,
        standard: s.standard || s.benchmark.standard,
        observedAt: s.observedAt,
        updatedAt: s.updatedAt,
        benchmark: {
          id: s.benchmark.id,
          code: s.benchmark.code,
          name: s.benchmark.name,
          source: s.benchmark.source,
          category: s.benchmark.category,
          standard: s.benchmark.standard,
        },
      })),
      ...extra,
    };
  }

  async overview() {
    const [modelCount, benchmarkCount, eventCount, topOverall] =
      await Promise.all([
        this.prisma.ecosystemModel.count({ where: { published: true } }),
        this.prisma.benchmark.count({ where: { enabled: true } }),
        this.prisma.modelTimelineEvent.count({ where: { published: true } }),
        this.ranking('overall', 5),
      ]);
    const recent = await this.timeline({ limit: 6 });
    return {
      brand: 'ModelBridge AI Model Intelligence Center',
      positioning: '全球 AI 模型生态入口',
      disclaimer:
        'ModelBridge 不是评测机构，不训练模型，不自行生成 Benchmark。模型目录与公开价格同步自 OpenRouter Models API；能力指数透传 Artificial Analysis（经 OpenRouter benchmarks 字段），并保留来源与观测时间。',
      stats: {
        models: modelCount,
        benchmarks: benchmarkCount,
        timelineEvents: eventCount,
      },
      topOverall: topOverall.items,
      recentTimeline: recent.items,
      categories: RANK_CATEGORIES.map((c) => ({
        code: c,
        label: this.categoryLabel(c),
      })),
    };
  }

  categoryLabel(code: string) {
    const map: Record<string, string> = {
      overall: '综合能力排行',
      coding: '编程能力排行',
      reasoning: '推理能力排行',
      multimodal: '多模态能力排行',
      value: '性价比排行',
    };
    return map[code] || code;
  }

  async listModels(params?: {
    q?: string;
    vendor?: string;
    publishedOnly?: boolean;
  }) {
    const where: Prisma.EcosystemModelWhereInput = {};
    if (params?.publishedOnly !== false) where.published = true;
    if (params?.vendor) where.vendor = { contains: params.vendor };
    if (params?.q) {
      where.OR = [
        { name: { contains: params.q } },
        { slug: { contains: params.q } },
        { vendor: { contains: params.q } },
        { modelKey: { contains: params.q } },
      ];
    }
    const rows = await this.prisma.ecosystemModel.findMany({
      where,
      include: {
        scores: {
          include: { benchmark: true },
          orderBy: { score: 'desc' },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows.map((m) => this.serializeModel(m));
  }

  async getModelBySlug(slug: string) {
    const m = await this.prisma.ecosystemModel.findFirst({
      where: { slug, published: true },
      include: {
        scores: {
          include: { benchmark: true },
          orderBy: { score: 'desc' },
        },
        scoreHistory: { orderBy: { recordedAt: 'asc' } },
        timeline: {
          where: { published: true },
          orderBy: { eventDate: 'desc' },
        },
      },
    });
    if (!m) throw new NotFoundException('模型不存在');
    return this.serializeModel(m, {
      history: m.scoreHistory.map((h) => ({
        id: h.id,
        benchmarkId: h.benchmarkId,
        score: h.score,
        rank: h.rank,
        inputPrice: h.inputPrice,
        outputPrice: h.outputPrice,
        sourceName: h.sourceName,
        recordedAt: h.recordedAt,
      })),
      timeline: m.timeline.map((e) => this.serializeEvent(e)),
    });
  }

  async ranking(category: string = 'overall', limit = 50) {
    const cat = (RANK_CATEGORIES.includes(category as RankCategory)
      ? category
      : 'overall') as RankCategory;
    const benchmark = await this.prisma.benchmark.findFirst({
      where: { category: cat, enabled: true },
      orderBy: { sortOrder: 'asc' },
    });
    if (!benchmark) {
      return {
        category: cat,
        label: this.categoryLabel(cat),
        benchmark: null,
        items: [],
      };
    }
    const scores = await this.prisma.modelScore.findMany({
      where: {
        benchmarkId: benchmark.id,
        model: { published: true },
      },
      include: {
        model: true,
        benchmark: true,
      },
      orderBy: [{ rank: 'asc' }, { score: 'desc' }],
      take: Math.min(Math.max(limit, 1), 200),
    });
    const items = scores.map((s, idx) =>
      this.serializeModel(
        {
          ...s.model,
          scores: [
            {
              id: s.id,
              score: s.score,
              rank: s.rank,
              metrics: s.metrics,
              sourceName: s.sourceName,
              standard: s.standard,
              observedAt: s.observedAt,
              updatedAt: s.updatedAt,
              benchmark: s.benchmark,
            },
          ],
        },
        {
          globalRank: s.rank ?? idx + 1,
          benchmarkScore: s.score,
          sourceName: s.sourceName || s.benchmark.source,
          standard: s.standard || s.benchmark.standard,
          observedAt: s.observedAt,
        },
      ),
    );
    return {
      category: cat,
      label: this.categoryLabel(cat),
      benchmark: {
        id: benchmark.id,
        code: benchmark.code,
        name: benchmark.name,
        source: benchmark.source,
        standard: benchmark.standard,
        description: benchmark.description,
        category: benchmark.category,
      },
      items,
    };
  }

  private serializeEvent(e: {
    id: string;
    modelId: string | null;
    provider: string;
    modelName: string;
    version: string;
    eventType: string;
    title: string;
    description: string;
    eventDate: Date;
    sourceUrl: string;
    imageUrl: string;
    paramDelta: string;
    published: boolean;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: e.id,
      modelId: e.modelId,
      provider: e.provider,
      modelName: e.modelName,
      version: e.version,
      eventType: e.eventType,
      title: e.title,
      description: e.description,
      eventDate: e.eventDate,
      sourceUrl: e.sourceUrl,
      imageUrl: e.imageUrl,
      paramDelta: parseJson<Record<string, unknown>>(e.paramDelta, {}),
      published: e.published,
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
    };
  }

  async timeline(params?: {
    eventType?: string;
    limit?: number;
    provider?: string;
  }) {
    const where: Prisma.ModelTimelineEventWhereInput = { published: true };
    if (params?.eventType) where.eventType = params.eventType;
    if (params?.provider) where.provider = { contains: params.provider };
    const limit = Math.min(Math.max(params?.limit ?? 100, 1), 500);
    const items = await this.prisma.modelTimelineEvent.findMany({
      where,
      orderBy: [{ eventDate: 'desc' }, { createdAt: 'desc' }],
      take: limit,
    });
    return { items: items.map((e) => this.serializeEvent(e)) };
  }

  async compare(slugs: string[]) {
    const unique = [...new Set(slugs.map((s) => s.trim()).filter(Boolean))].slice(
      0,
      4,
    );
    if (unique.length < 2) {
      throw new BadRequestException('请选择 2-4 个模型进行对比');
    }
    const models = await this.prisma.ecosystemModel.findMany({
      where: { slug: { in: unique }, published: true },
      include: {
        scores: { include: { benchmark: true }, orderBy: { score: 'desc' } },
      },
    });
    const bySlug = new Map(models.map((m) => [m.slug, m]));
    const ordered = unique
      .map((s) => bySlug.get(s))
      .filter(Boolean)
      .map((m) => this.serializeModel(m!));
    if (ordered.length < 2) {
      throw new BadRequestException('可对比的已发布模型不足 2 个');
    }
    return { items: ordered };
  }

  async listBenchmarks(enabledOnly = true) {
    const rows = await this.prisma.benchmark.findMany({
      where: enabledOnly ? { enabled: true } : undefined,
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
    return rows;
  }

  async adminListModels() {
    return this.listModels({ publishedOnly: false });
  }

  async adminUpsertModel(input: Record<string, unknown>, id?: string) {
    const name = str(input.name).trim();
    if (!name) throw new BadRequestException('name 必填');
    const slug = str(input.slug || toSlug(name)).trim() || toSlug(name);
    if (!slug) throw new BadRequestException('slug 无效');

    const data = {
      slug,
      name,
      modelKey: str(input.modelKey),
      vendor: str(input.vendor),
      version: str(input.version),
      description: str(input.description),
      releaseDate: input.releaseDate
        ? new Date(String(input.releaseDate))
        : null,
      contextLength: Math.floor(num(input.contextLength)),
      protocol: str(input.protocol, 'openai_compatible'),
      inputPrice: num(input.inputPrice),
      outputPrice: num(input.outputPrice),
      imagePrice: num(input.imagePrice),
      audioPrice: num(input.audioPrice),
      tags: JSON.stringify(
        Array.isArray(input.tags)
          ? input.tags
          : parseJson(str(input.tags, '[]'), []),
      ),
      capabilities: JSON.stringify(
        typeof input.capabilities === 'object' && input.capabilities
          ? input.capabilities
          : parseJson(str(input.capabilities, '{}'), {}),
      ),
      scenarios: JSON.stringify(
        Array.isArray(input.scenarios)
          ? input.scenarios
          : parseJson(str(input.scenarios, '[]'), []),
      ),
      logoUrl: str(input.logoUrl),
      websiteUrl: str(input.websiteUrl),
      apiModelName: str(input.apiModelName),
      published: input.published === false ? false : true,
      sortOrder: Math.floor(num(input.sortOrder, 100)),
    };

    if (id) {
      const row = await this.prisma.ecosystemModel.update({
        where: { id },
        data,
        include: { scores: { include: { benchmark: true } } },
      });
      return this.serializeModel(row);
    }
    const row = await this.prisma.ecosystemModel.create({
      data,
      include: { scores: { include: { benchmark: true } } },
    });
    return this.serializeModel(row);
  }

  async adminDeleteModel(id: string) {
    await this.prisma.ecosystemModel.delete({ where: { id } });
    return { ok: true };
  }

  async adminUpsertBenchmark(input: Record<string, unknown>, id?: string) {
    const name = str(input.name).trim();
    const source = str(input.source).trim();
    if (!name || !source) {
      throw new BadRequestException('name 与 source 必填（禁止无来源评分）');
    }
    const code =
      str(input.code).trim() ||
      toSlug(name).replace(/-/g, '_') ||
      `bench_${Date.now()}`;
    const data = {
      code,
      name,
      source,
      description: str(input.description),
      standard: str(input.standard),
      category: str(input.category, 'overall'),
      websiteUrl: str(input.websiteUrl),
      enabled: input.enabled === false ? false : true,
      sortOrder: Math.floor(num(input.sortOrder, 100)),
    };
    if (id) {
      return this.prisma.benchmark.update({ where: { id }, data });
    }
    return this.prisma.benchmark.create({ data });
  }

  async adminDeleteBenchmark(id: string) {
    await this.prisma.benchmark.delete({ where: { id } });
    return { ok: true };
  }

  async adminListScores() {
    const rows = await this.prisma.modelScore.findMany({
      include: {
        model: true,
        benchmark: true,
      },
      orderBy: [{ updatedAt: 'desc' }],
      take: 500,
    });
    return rows.map((s) => ({
      id: s.id,
      modelId: s.modelId,
      modelName: s.model.name,
      modelSlug: s.model.slug,
      benchmarkId: s.benchmarkId,
      benchmarkName: s.benchmark.name,
      benchmarkCode: s.benchmark.code,
      score: s.score,
      rank: s.rank,
      metrics: parseJson(s.metrics, {}),
      sourceName: s.sourceName || s.benchmark.source,
      standard: s.standard || s.benchmark.standard,
      observedAt: s.observedAt,
      updatedAt: s.updatedAt,
    }));
  }

  async adminUpsertScore(input: Record<string, unknown>, id?: string) {
    const modelId = str(input.modelId);
    const benchmarkId = str(input.benchmarkId);
    if (!modelId || !benchmarkId) {
      throw new BadRequestException('modelId 与 benchmarkId 必填');
    }
    const sourceName = str(input.sourceName).trim();
    if (!sourceName) {
      throw new BadRequestException('sourceName 必填：禁止无来源评分');
    }
    const score = num(input.score);
    const rank =
      input.rank == null || input.rank === ''
        ? null
        : Math.floor(num(input.rank));
    const standard = str(input.standard);
    const metrics = JSON.stringify(
      typeof input.metrics === 'object' && input.metrics
        ? input.metrics
        : parseJson(str(input.metrics, '{}'), {}),
    );
    const observedAt = input.observedAt
      ? new Date(String(input.observedAt))
      : new Date();

    const data = {
      modelId,
      benchmarkId,
      score,
      rank,
      metrics,
      sourceName,
      standard,
      observedAt,
    };

    const row = id
      ? await this.prisma.modelScore.update({ where: { id }, data })
      : await this.prisma.modelScore.upsert({
          where: {
            modelId_benchmarkId: { modelId, benchmarkId },
          },
          create: data,
          update: data,
        });

    const model = await this.prisma.ecosystemModel.findUnique({
      where: { id: modelId },
    });
    await this.prisma.modelScoreHistory.create({
      data: {
        modelId,
        benchmarkId,
        score,
        rank,
        inputPrice: model?.inputPrice ?? null,
        outputPrice: model?.outputPrice ?? null,
        sourceName,
        recordedAt: observedAt,
      },
    });
    return row;
  }

  async adminDeleteScore(id: string) {
    await this.prisma.modelScore.delete({ where: { id } });
    return { ok: true };
  }

  async adminListTimeline() {
    const items = await this.prisma.modelTimelineEvent.findMany({
      orderBy: [{ eventDate: 'desc' }],
      take: 500,
    });
    return items.map((e) => this.serializeEvent(e));
  }

  async adminUpsertTimeline(input: Record<string, unknown>, id?: string) {
    const title = str(input.title).trim();
    if (!title) throw new BadRequestException('title 必填');
    if (!input.eventDate) throw new BadRequestException('eventDate 必填');
    const data = {
      modelId: str(input.modelId) || null,
      provider: str(input.provider),
      modelName: str(input.modelName),
      version: str(input.version),
      eventType: str(input.eventType, 'RELEASE'),
      title,
      description: str(input.description),
      eventDate: new Date(String(input.eventDate)),
      sourceUrl: str(input.sourceUrl),
      imageUrl: str(input.imageUrl),
      paramDelta: JSON.stringify(
        typeof input.paramDelta === 'object' && input.paramDelta
          ? input.paramDelta
          : parseJson(str(input.paramDelta, '{}'), {}),
      ),
      published: input.published === false ? false : true,
    };
    if (id) {
      const row = await this.prisma.modelTimelineEvent.update({
        where: { id },
        data,
      });
      return this.serializeEvent(row);
    }
    const row = await this.prisma.modelTimelineEvent.create({ data });
    return this.serializeEvent(row);
  }

  async adminDeleteTimeline(id: string) {
    await this.prisma.modelTimelineEvent.delete({ where: { id } });
    return { ok: true };
  }

  async adminListSyncTasks() {
    const rows = await this.prisma.syncTask.findMany({
      orderBy: { updatedAt: 'desc' },
    });
    return rows.map((t) => ({
      ...t,
      config: parseJson(t.config, {}),
    }));
  }

  async adminUpsertSyncTask(input: Record<string, unknown>, id?: string) {
    const name = str(input.name).trim();
    if (!name) throw new BadRequestException('name 必填');
    const data = {
      name,
      source: str(input.source),
      type: str(input.type, 'MANUAL').toUpperCase(),
      status: str(input.status, 'IDLE'),
      config: JSON.stringify(
        typeof input.config === 'object' && input.config
          ? input.config
          : parseJson(str(input.config, '{}'), {}),
      ),
      enabled: input.enabled === false ? false : true,
      lastMessage: str(input.lastMessage),
    };
    if (id) {
      const row = await this.prisma.syncTask.update({ where: { id }, data });
      return { ...row, config: parseJson(row.config, {}) };
    }
    const row = await this.prisma.syncTask.create({ data });
    return { ...row, config: parseJson(row.config, {}) };
  }

  async adminDeleteSyncTask(id: string) {
    await this.prisma.syncTask.delete({ where: { id } });
    return { ok: true };
  }

  async runSyncTask(id: string, payload?: { csvText?: string; json?: unknown }) {
    const task = await this.prisma.syncTask.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('同步任务不存在');
    if (!task.enabled) throw new BadRequestException('任务已禁用');

    await this.prisma.syncTask.update({
      where: { id },
      data: { status: 'RUNNING', lastMessage: 'running' },
    });

    try {
      const config = parseJson<Record<string, any>>(task.config, {});
      const type = task.type.toUpperCase();
      let imported = 0;

      if (type === 'MANUAL') {
        await this.prisma.syncTask.update({
          where: { id },
          data: {
            status: 'SUCCESS',
            lastSyncTime: new Date(),
            lastMessage: '人工录入模式：请在管理端直接维护 scores，未拉取外部数据',
          },
        });
        return { ok: true, imported: 0, mode: 'MANUAL' };
      }

      if (type === 'OPENROUTER') {
        const maxModels = Math.floor(num(config.maxModels, 180));
        const result = await this.syncOpenRouter({
          replace: Boolean(config.replace),
          maxModels,
        });
        await this.prisma.syncTask.update({
          where: { id },
          data: {
            status: 'SUCCESS',
            lastSyncTime: new Date(),
            lastMessage: `openrouter imported ${result.imported} models, scores ${result.scores}`,
          },
        });
        return result;
      }

      let rows: any[] = [];
      if (type === 'CSV') {
        const text =
          payload?.csvText ||
          (config.url ? await this.fetchText(String(config.url)) : '');
        if (!text) throw new BadRequestException('CSV 内容或 url 为空');
        rows = this.parseCsv(text);
      } else if (type === 'JSON' || type === 'API') {
        if (payload?.json != null) {
          rows = this.normalizeRows(payload.json);
        } else if (config.url) {
          const body = await this.fetchJson(String(config.url));
          rows = this.normalizeRows(body);
        } else {
          throw new BadRequestException('缺少同步 url 或请求体');
        }
      } else {
        throw new BadRequestException(`不支持的同步类型: ${type}`);
      }

      const mapping = (config.mapping || {}) as Record<string, string>;
      const defaultBenchCode = str(
        mapping.benchmarkCode || config.benchmarkCode || 'overall_public',
      );
      const sourceName = str(task.source || config.sourceName, task.name);

      for (const row of rows) {
        const modelKey = str(
          row[mapping.modelKey || 'modelKey'] ??
            row[mapping.model || 'model'] ??
            row.modelKey ??
            row.model ??
            row.slug ??
            row.name,
        ).trim();
        if (!modelKey) continue;
        const scoreRaw =
          row[mapping.score || 'score'] ?? row.score ?? row.value;
        if (scoreRaw == null || scoreRaw === '') continue;
        const score = num(scoreRaw);
        const rankRaw = row[mapping.rank || 'rank'] ?? row.rank;
        const rank =
          rankRaw == null || rankRaw === '' ? null : Math.floor(num(rankRaw));
        const benchCode = str(
          row[mapping.benchmarkCode || 'benchmarkCode'] ?? defaultBenchCode,
        );
        const standard = str(
          row[mapping.standard || 'standard'] ?? config.standard ?? '',
        );
        const observedAtRaw =
          row[mapping.observedAt || 'observedAt'] ??
          row.updated_at ??
          row.date;
        const observedAt = observedAtRaw
          ? new Date(String(observedAtRaw))
          : new Date();

        const model =
          (await this.prisma.ecosystemModel.findFirst({
            where: {
              OR: [
                { modelKey },
                { slug: toSlug(modelKey) },
                { name: modelKey },
              ],
            },
          })) ||
          (await this.prisma.ecosystemModel.create({
            data: {
              slug: toSlug(modelKey) || `model-${Date.now()}`,
              name: modelKey,
              modelKey,
              vendor: str(row.vendor || row.provider),
              published: true,
            },
          }));

        let benchmark = await this.prisma.benchmark.findUnique({
          where: { code: benchCode },
        });
        if (!benchmark) {
          benchmark = await this.prisma.benchmark.create({
            data: {
              code: benchCode,
              name: benchCode,
              source: sourceName,
              standard,
              category: str(config.category, 'overall'),
            },
          });
        }

        await this.prisma.modelScore.upsert({
          where: {
            modelId_benchmarkId: {
              modelId: model.id,
              benchmarkId: benchmark.id,
            },
          },
          create: {
            modelId: model.id,
            benchmarkId: benchmark.id,
            score,
            rank,
            sourceName,
            standard: standard || benchmark.standard,
            observedAt,
            metrics: JSON.stringify({ importedFrom: task.type }),
          },
          update: {
            score,
            rank,
            sourceName,
            standard: standard || benchmark.standard,
            observedAt,
          },
        });
        await this.prisma.modelScoreHistory.create({
          data: {
            modelId: model.id,
            benchmarkId: benchmark.id,
            score,
            rank,
            inputPrice: model.inputPrice,
            outputPrice: model.outputPrice,
            sourceName,
            recordedAt: observedAt,
          },
        });
        imported += 1;
      }

      await this.prisma.syncTask.update({
        where: { id },
        data: {
          status: 'SUCCESS',
          lastSyncTime: new Date(),
          lastMessage: `imported ${imported} rows from ${sourceName}`,
        },
      });
      return { ok: true, imported, sourceName };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      await this.prisma.syncTask.update({
        where: { id },
        data: {
          status: 'FAILED',
          lastSyncTime: new Date(),
          lastMessage: msg,
        },
      });
      throw e;
    }
  }

  private normalizeRows(body: unknown): any[] {
    if (Array.isArray(body)) return body;
    if (body && typeof body === 'object') {
      const o = body as any;
      if (Array.isArray(o.items)) return o.items;
      if (Array.isArray(o.data)) return o.data;
      if (Array.isArray(o.results)) return o.results;
    }
    return [];
  }

  private parseCsv(text: string): any[] {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
    return lines.slice(1).map((line) => {
      const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = cols[i] ?? '';
      });
      return row;
    });
  }

  private async fetchText(url: string) {
    const res = await fetch(url);
    if (!res.ok) throw new BadRequestException(`拉取失败 HTTP ${res.status}`);
    return res.text();
  }

  private async fetchJson(url: string, headers?: Record<string, string>) {
    const res = await fetch(url, { headers });
    if (!res.ok) throw new BadRequestException(`拉取失败 HTTP ${res.status}`);
    return res.json();
  }

  async reseed() {
    return ensureModelIntelFixtures(this.prisma);
  }

  async syncOpenRouter(opts?: { replace?: boolean; maxModels?: number }) {
    if (this.syncing) {
      return { ok: false, skipped: true, reason: 'sync already running' };
    }
    this.syncing = true;
    const maxModels = Math.min(Math.max(opts?.maxModels ?? 180, 20), 400);
    const replace = Boolean(opts?.replace);
    const observedAt = new Date();

    try {
      await ensureModelIntelFixtures(this.prisma);
      const body = await this.fetchJson(OPENROUTER_MODELS_URL, {
        Accept: 'application/json',
        'HTTP-Referer': 'https://modelbridge.ai',
        'X-Title': 'ModelBridge AI Model Intelligence Center',
      });
      const raw = Array.isArray((body as any)?.data)
        ? ((body as any).data as OpenRouterModel[])
        : Array.isArray(body)
          ? (body as OpenRouterModel[])
          : [];
      if (!raw.length) {
        throw new BadRequestException('OpenRouter 返回空模型列表');
      }

      const selected = pickOpenRouterModels(raw, maxModels);
      if (replace) {
        await this.prisma.modelScoreHistory.deleteMany({});
        await this.prisma.modelScore.deleteMany({});
        await this.prisma.modelTimelineEvent.deleteMany({});
        await this.prisma.ecosystemModel.deleteMany({});
      }

      const benchCodes = [
        'overall_public',
        'coding_public',
        'reasoning_public',
        'multimodal_public',
        'value_public',
      ] as const;
      const benches = await this.prisma.benchmark.findMany({
        where: { code: { in: [...benchCodes] } },
      });
      const benchByCode = Object.fromEntries(benches.map((b) => [b.code, b]));

      let imported = 0;
      const modelIdByKey = new Map<string, string>();

      for (const [idx, row] of selected.entries()) {
        const existing = await this.prisma.ecosystemModel.findFirst({
          where: {
            OR: [{ modelKey: row.modelKey }, { slug: row.slug }],
          },
        });
        const data = {
          slug: row.slug,
          name: row.name,
          modelKey: row.modelKey,
          vendor: row.vendor,
          version: row.version,
          description: row.description,
          releaseDate: row.releaseDate,
          contextLength: row.contextLength,
          protocol: row.protocol,
          inputPrice: row.inputPrice,
          outputPrice: row.outputPrice,
          tags: JSON.stringify(row.tags),
          capabilities: JSON.stringify(row.capabilities),
          scenarios: JSON.stringify(row.scenarios),
          websiteUrl: row.websiteUrl,
          apiModelName: row.apiModelName,
          published: true,
          sortOrder: (idx + 1) * 10,
        };
        const saved = existing
          ? await this.prisma.ecosystemModel.update({
              where: { id: existing.id },
              data,
            })
          : await this.prisma.ecosystemModel.create({
              data: { id: randomUUID(), ...data },
            });
        modelIdByKey.set(row.modelKey, saved.id);
        imported += 1;
      }

      const scoreCats: Array<{
        key: 'overall' | 'coding' | 'reasoning' | 'multimodal' | 'value';
        code: (typeof benchCodes)[number];
        source: string;
        standard: string;
      }> = [
        {
          key: 'overall',
          code: 'overall_public',
          source: AA_SOURCE,
          standard: AA_STANDARD,
        },
        {
          key: 'coding',
          code: 'coding_public',
          source: AA_SOURCE,
          standard: AA_STANDARD,
        },
        {
          key: 'reasoning',
          code: 'reasoning_public',
          source: AA_SOURCE,
          standard: AA_STANDARD,
        },
        {
          key: 'multimodal',
          code: 'multimodal_public',
          source: `${AA_SOURCE} + OpenRouter modality`,
          standard: `${AA_STANDARD}；模态信息来自 OpenRouter`,
        },
        {
          key: 'value',
          code: 'value_public',
          source: `${AA_SOURCE} + ${OPENROUTER_SOURCE} pricing`,
          standard:
            'value = intelligence_index / (log10(avg_price_usd_per_1M + 1) + 0.15)',
        },
      ];

      let scores = 0;
      for (const cat of scoreCats) {
        const bench = benchByCode[cat.code];
        if (!bench) continue;
        const ranked = rankByScore(selected, cat.key);
        for (const item of ranked) {
          const modelId = modelIdByKey.get(item.row.modelKey);
          if (!modelId) continue;
          await this.prisma.modelScore.upsert({
            where: {
              modelId_benchmarkId: { modelId, benchmarkId: bench.id },
            },
            create: {
              id: randomUUID(),
              modelId,
              benchmarkId: bench.id,
              score: item.score,
              rank: item.rank,
              metrics: JSON.stringify(item.row.metrics),
              sourceName: cat.source,
              standard: cat.standard,
              observedAt,
            },
            update: {
              score: item.score,
              rank: item.rank,
              metrics: JSON.stringify(item.row.metrics),
              sourceName: cat.source,
              standard: cat.standard,
              observedAt,
            },
          });
          await this.prisma.modelScoreHistory.create({
            data: {
              id: randomUUID(),
              modelId,
              benchmarkId: bench.id,
              score: item.score,
              rank: item.rank,
              inputPrice: item.row.inputPrice,
              outputPrice: item.row.outputPrice,
              sourceName: cat.source,
              recordedAt: observedAt,
            },
          });
          scores += 1;
        }
      }

      const recent = selected
        .filter((r) => r.releaseDate)
        .sort(
          (a, b) =>
            (b.releaseDate?.getTime() || 0) - (a.releaseDate?.getTime() || 0),
        )
        .slice(0, 40);

      for (const row of recent) {
        const modelId = modelIdByKey.get(row.modelKey);
        const title = `${row.vendor} 发布 ${row.name}`;
        const exists = await this.prisma.modelTimelineEvent.findFirst({
          where: {
            title,
            eventDate: row.releaseDate || observedAt,
          },
        });
        if (exists) continue;
        await this.prisma.modelTimelineEvent.create({
          data: {
            id: randomUUID(),
            modelId: modelId || null,
            provider: row.vendor,
            modelName: row.name,
            version: row.version,
            eventType: 'RELEASE',
            title,
            description: row.description.slice(0, 500),
            eventDate: row.releaseDate || observedAt,
            sourceUrl: row.websiteUrl,
            paramDelta: JSON.stringify({
              contextLength: row.contextLength,
              inputPrice: row.inputPrice,
              outputPrice: row.outputPrice,
            }),
            published: true,
          },
        });
      }

      const task = await this.prisma.syncTask.findFirst({
        where: { type: 'OPENROUTER' },
        orderBy: { updatedAt: 'desc' },
      });
      if (task) {
        await this.prisma.syncTask.update({
          where: { id: task.id },
          data: {
            status: 'SUCCESS',
            lastSyncTime: observedAt,
            lastMessage: `imported ${imported} models / ${scores} scores from ${OPENROUTER_SOURCE}`,
            source: OPENROUTER_SOURCE,
            enabled: true,
          },
        });
      }

      this.logger.log(
        `OpenRouter sync done: models=${imported} scores=${scores} replace=${replace}`,
      );
      return {
        ok: true,
        imported,
        scores,
        replace,
        source: OPENROUTER_SOURCE,
        scoreSource: AA_SOURCE,
        url: OPENROUTER_MODELS_URL,
        observedAt,
      };
    } finally {
      this.syncing = false;
    }
  }
}