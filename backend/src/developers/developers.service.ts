import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import {
  brandLabel,
  brandLogoUrl,
  detectBrand,
} from '../common/brand';
import {
  DEFAULT_API_DOCS,
  ERROR_CATALOG,
  RATE_LIMITS,
} from './developers.seed';

export type UpsertDocInput = {
  slug?: string;
  title?: string;
  content?: string;
  category?: string;
  sort?: number;
  status?: string;
};

@Injectable()
export class DevelopersService implements OnModuleInit {
  private readonly logger = new Logger(DevelopersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    try {
      await this.ensureSeedDocs();
    } catch (e) {
      this.logger.warn(
        `api_docs seed skipped: ${e instanceof Error ? e.message : e}`,
      );
    }
  }

  baseUrl() {
    return (
      this.config.get<string>('PUBLIC_API_BASE_URL') ||
      this.config.get<string>('API_PUBLIC_BASE') ||
      'https://api.modelbridge.ai/v1'
    ).replace(/\/$/, '');
  }

  async ensureSeedDocs() {
    const count = await this.prisma.apiDoc.count();
    if (count > 0) return { seeded: 0, total: count };
    await this.prisma.apiDoc.createMany({
      data: DEFAULT_API_DOCS.map((d) => ({
        slug: d.slug,
        title: d.title,
        content: d.content,
        category: d.category,
        sort: d.sort,
        status: 'PUBLISHED',
      })),
    });
    return { seeded: DEFAULT_API_DOCS.length, total: DEFAULT_API_DOCS.length };
  }

  async reseedMissing() {
    let added = 0;
    for (const d of DEFAULT_API_DOCS) {
      const exists = await this.prisma.apiDoc.findUnique({
        where: { slug: d.slug },
      });
      if (exists) continue;
      await this.prisma.apiDoc.create({
        data: {
          slug: d.slug,
          title: d.title,
          content: d.content,
          category: d.category,
          sort: d.sort,
          status: 'PUBLISHED',
        },
      });
      added += 1;
    }
    return { added };
  }

  meta() {
    const baseUrl = this.baseUrl();
    return {
      product: 'ModelBridge API',
      baseUrl,
      auth: {
        type: 'Bearer Token',
        header: 'Authorization',
        example: 'Bearer YOUR_API_KEY',
      },
      openaiCompatible: true,
      migrationNote: '仅需修改 OpenAI SDK 的 base_url / baseURL 即可迁移',
      endpoints: [
        { method: 'POST', path: '/chat/completions', name: 'Chat Completions' },
        { method: 'POST', path: '/embeddings', name: 'Embeddings' },
        { method: 'POST', path: '/images/generations', name: 'Image Generation' },
      ],
      errors: ERROR_CATALOG,
      rateLimits: RATE_LIMITS,
      errorFormat: {
        error: { code: 'model_timeout', message: '模型响应超时' },
      },
      quickstart: [
        { step: 1, title: '创建 API Key', href: '/developers/console' },
        { step: 2, title: '选择模型', href: '/developers/models' },
        { step: 3, title: '发送请求', href: '/developers/chat' },
        { step: 4, title: '获取 AI 响应', href: '/developers/streaming' },
      ],
    };
  }

  async listDocs(includeDraft = false) {
    await this.ensureSeedDocs();
    return this.prisma.apiDoc.findMany({
      where: includeDraft ? {} : { status: 'PUBLISHED' },
      orderBy: [{ sort: 'asc' }, { title: 'asc' }],
      select: {
        id: true,
        slug: true,
        title: true,
        category: true,
        sort: true,
        status: true,
        updatedAt: true,
      },
    });
  }

  async getDocBySlug(slug: string, includeDraft = false) {
    const row = await this.prisma.apiDoc.findUnique({ where: { slug } });
    if (!row || (!includeDraft && row.status !== 'PUBLISHED')) {
      throw new NotFoundException('文档不存在');
    }
    return row;
  }

  async listAdminDocs() {
    return this.prisma.apiDoc.findMany({
      orderBy: [{ sort: 'asc' }, { updatedAt: 'desc' }],
    });
  }

  async createDoc(input: UpsertDocInput) {
    const slug = (input.slug || '').trim();
    const title = (input.title || '').trim();
    if (!slug || !title) {
      throw new BadRequestException('slug 与 title 必填');
    }
    return this.prisma.apiDoc.create({
      data: {
        slug,
        title,
        content: input.content || '',
        category: input.category || 'other',
        sort: input.sort ?? 0,
        status: input.status || 'DRAFT',
      },
    });
  }

  async updateDoc(id: string, input: UpsertDocInput) {
    const row = await this.prisma.apiDoc.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('文档不存在');
    return this.prisma.apiDoc.update({
      where: { id },
      data: {
        ...(input.slug != null ? { slug: input.slug.trim() } : {}),
        ...(input.title != null ? { title: input.title.trim() } : {}),
        ...(input.content != null ? { content: input.content } : {}),
        ...(input.category != null ? { category: input.category } : {}),
        ...(input.sort != null ? { sort: input.sort } : {}),
        ...(input.status != null ? { status: input.status } : {}),
      },
    });
  }

  async deleteDoc(id: string) {
    const row = await this.prisma.apiDoc.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('文档不存在');
    await this.prisma.apiDoc.delete({ where: { id } });
    return { ok: true };
  }

  private groupKey(brand: string, caps?: {
    embedding?: boolean | null;
    imageGeneration?: boolean | null;
  } | null) {
    if (caps?.embedding) return 'embedding';
    if (caps?.imageGeneration) return 'image';
    const b = (brand || '').toLowerCase();
    if (b.includes('openai') || b.includes('gpt')) return 'gpt';
    if (b.includes('anthropic') || b.includes('claude')) return 'claude';
    if (b.includes('gemini') || b.includes('google')) return 'gemini';
    if (b.includes('deepseek')) return 'deepseek';
    return 'other';
  }

  private groupLabel(key: string) {
    switch (key) {
      case 'gpt':
        return 'GPT 系列';
      case 'claude':
        return 'Claude 系列';
      case 'gemini':
        return 'Gemini 系列';
      case 'deepseek':
        return 'DeepSeek 系列';
      case 'image':
        return '图片模型';
      case 'embedding':
        return 'Embedding 模型';
      default:
        return '其他模型';
    }
  }

  async modelsCatalog() {
    const rows = await this.prisma.model.findMany({
      where: { enabled: true },
      select: {
        id: true,
        name: true,
        displayName: true,
        brand: true,
        protocol: true,
        inputPrice: true,
        outputPrice: true,
        price: true,
        maxTokens: true,
        description: true,
        enabled: true,
        provider: {
          select: { name: true, brand: true, status: true },
        },
        capabilities: true,
        modelStatus: {
          select: {
            currentStatus: true,
            averageLatency: true,
          },
        },
        modelDoc: {
          select: {
            description: true,
            parameters: true,
            examples: true,
          },
        },
      },
      orderBy: { name: 'asc' },
    });

    const items = rows.map((m) => {
      const brand =
        m.brand ||
        m.provider?.brand ||
        detectBrand(m.name, m.displayName, m.provider?.name);
      const caps = m.capabilities;
      const labels: string[] = [];
      if (caps?.textSupport !== false) labels.push('Text');
      if (caps?.visionSupport) labels.push('Vision');
      if (caps?.imageGeneration) labels.push('Image');
      if (caps?.functionCalling) labels.push('Tools');
      if (caps?.embedding) labels.push('Embedding');
      if (caps?.streaming !== false) labels.push('Stream');
      if (caps?.audioInput || caps?.audioOutput) labels.push('Audio');
      const g = this.groupKey(brand, caps);
      const health = m.modelStatus?.currentStatus || 'UNKNOWN';
      return {
        id: m.id,
        name: m.name,
        displayName: m.displayName,
        brand,
        brandLabel: brandLabel(brand),
        logoUrl: brandLogoUrl(brand),
        protocol: m.protocol,
        maxTokens: m.maxTokens,
        contextLength: m.maxTokens,
        inputPrice: m.inputPrice,
        outputPrice: m.outputPrice,
        price: m.price,
        description: m.modelDoc?.description || m.description,
        parameters: m.modelDoc?.parameters || '',
        examples: m.modelDoc?.examples || '',
        capabilities: caps,
        capabilityLabels: labels,
        status: health,
        statusLabel:
          health === 'HEALTHY'
            ? '正常'
            : health === 'DEGRADED'
              ? '降级'
              : health === 'OFFLINE'
                ? '异常'
                : '未知',
        averageLatency: m.modelStatus?.averageLatency ?? null,
        group: g,
        groupLabel: this.groupLabel(g),
        providerName: m.provider?.name || '',
      };
    });

    const order = [
      'gpt',
      'claude',
      'gemini',
      'deepseek',
      'image',
      'embedding',
      'other',
    ];
    const groups = order
      .map((key) => ({
        key,
        label: this.groupLabel(key),
        items: items.filter((i) => i.group === key),
      }))
      .filter((g) => g.items.length > 0);

    return { total: items.length, groups, items };
  }

  async getModelDoc(modelId: string) {
    const model = await this.prisma.model.findUnique({
      where: { id: modelId },
      select: {
        id: true,
        name: true,
        displayName: true,
        description: true,
        modelDoc: true,
      },
    });
    if (!model) throw new NotFoundException('模型不存在');
    return {
      modelId: model.id,
      name: model.name,
      displayName: model.displayName,
      description: model.modelDoc?.description || model.description,
      parameters: model.modelDoc?.parameters || '',
      examples: model.modelDoc?.examples || '',
    };
  }

  async upsertModelDoc(
    modelId: string,
    data: { description?: string; parameters?: string; examples?: string },
  ) {
    const model = await this.prisma.model.findUnique({ where: { id: modelId } });
    if (!model) throw new NotFoundException('模型不存在');
    return this.prisma.modelDoc.upsert({
      where: { modelId },
      create: {
        modelId,
        description: data.description || '',
        parameters: data.parameters || '',
        examples: data.examples || '',
      },
      update: {
        ...(data.description != null ? { description: data.description } : {}),
        ...(data.parameters != null ? { parameters: data.parameters } : {}),
        ...(data.examples != null ? { examples: data.examples } : {}),
      },
    });
  }

  async myAccess(userId: string) {
    const now = new Date();
    const active = await this.prisma.userPlan.findFirst({
      where: {
        userId,
        status: 'ACTIVE',
        OR: [{ endTime: null }, { endTime: { gt: now } }],
      },
      include: {
        plan: {
          include: {
            models: {
              include: {
                model: {
                  select: {
                    id: true,
                    name: true,
                    displayName: true,
                    enabled: true,
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { startTime: 'desc' },
    });

    const allModels = await this.prisma.model.findMany({
      where: { enabled: true },
      select: { id: true, name: true, displayName: true },
      orderBy: { name: 'asc' },
    });

    if (!active) {
      return {
        hasPlan: false,
        planName: null,
        planCode: null,
        allowed: allModels,
        denied: [] as typeof allModels,
        note: '未订阅套餐时默认展示全部公开模型；实际调用仍受计费与权限约束。',
      };
    }

    const allowAllModels = Boolean(active.plan.allowAllModels);
    const bound = active.plan.models
      .map((pm) => pm.model)
      .filter((m) => m && m.enabled);
    const allowAll = allowAllModels || bound.length === 0;
    if (allowAll) {
      return {
        hasPlan: true,
        planName: active.plan.name,
        planCode: active.plan.name,
        allowed: allModels,
        denied: [],
        note: '当前套餐未限制模型，可访问全部公开模型。',
      };
    }
    const allowIds = new Set(bound.map((m) => m.id));
    return {
      hasPlan: true,
      planName: active.plan.name,
      planCode: active.plan.name,
      allowed: bound.map((m) => ({
        id: m.id,
        name: m.name,
        displayName: m.displayName,
      })),
      denied: allModels.filter((m) => !allowIds.has(m.id)),
      note: '以下为当前套餐模型权限。',
    };
  }

  async myStats(userId: string) {
    const logs = await this.prisma.usageLog.findMany({
      where: { userId },
      select: {
        model: true,
        totalTokens: true,
        cost: true,
        success: true,
        promptTokens: true,
        completionTokens: true,
      },
    });
    const ok = logs.filter((l) => l.success);
    const fail = logs.filter((l) => !l.success);
    const modelMap = new Map<
      string,
      { model: string; requests: number; tokens: number; cost: number; errors: number }
    >();
    for (const l of logs) {
      const key = l.model || 'unknown';
      const cur = modelMap.get(key) || {
        model: key,
        requests: 0,
        tokens: 0,
        cost: 0,
        errors: 0,
      };
      cur.requests += 1;
      cur.tokens += l.totalTokens || 0;
      cur.cost += l.cost || 0;
      if (!l.success) cur.errors += 1;
      modelMap.set(key, cur);
    }
    const modelRank = Array.from(modelMap.values()).sort(
      (a, b) => b.requests - a.requests,
    );
    return {
      requests: logs.length,
      successCount: ok.length,
      errorCount: fail.length,
      totalTokens: ok.reduce((s, l) => s + (l.totalTokens || 0), 0),
      promptTokens: ok.reduce((s, l) => s + (l.promptTokens || 0), 0),
      completionTokens: ok.reduce((s, l) => s + (l.completionTokens || 0), 0),
      totalCost: ok.reduce((s, l) => s + (l.cost || 0), 0),
      modelRank: modelRank.slice(0, 20),
    };
  }
}