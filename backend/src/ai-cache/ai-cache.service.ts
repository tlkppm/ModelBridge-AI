import { createHash } from 'crypto';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../prisma/prisma.service';

export type CacheType = 'FULL' | 'PROMPT' | 'CONVERSATION';

export interface CacheLookupResult {
  hit: boolean;
  entry?: {
    id: string;
    cacheKey: string;
    responseBody: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    unitCost: number;
    modelName: string;
    cacheType: string;
  };
  cacheKey: string;
  requestHash: string;
  cacheType: CacheType;
  /** 智能策略：是否跳过缓存（短请求等） */
  skipped?: boolean;
  skipReason?: string;
}

export interface CacheSettings {
  enabled: boolean;
  /** 0 = 永久 */
  ttlSeconds: number;
  /** 短请求（字符数）不缓存，直接上游 */
  shortRequestChars: number;
  /** 长上下文阈值，超过则标记 PROMPT 类型 */
  longContextChars: number;
  /** memory | memory_sqlite | redis（redis 需 REDIS_URL） */
  backend: string;
}

interface MemEntry {
  value: CacheLookupResult['entry'] & { expireTime: number | null };
  touched: number;
}

const SETTINGS_KEYS = {
  enabled: 'ai_cache_enabled',
  ttl: 'ai_cache_ttl_seconds',
  short: 'ai_cache_short_chars',
  long: 'ai_cache_long_chars',
  backend: 'ai_cache_backend',
} as const;

@Injectable()
export class AiCacheService implements OnModuleInit {
  private readonly logger = new Logger(AiCacheService.name);
  /** L1 内存缓存 */
  private readonly memory = new Map<string, MemEntry>();
  private readonly maxMemory = 800;
  /** 可选 Redis 客户端（懒加载） */
  private redis: {
    get: (k: string) => Promise<string | null>;
    set: (k: string, v: string, mode?: string, ttl?: number) => Promise<unknown>;
    del: (k: string) => Promise<unknown>;
  } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaults();
    await this.tryInitRedis();
  }

  private async ensureDefaults() {
    const defaults: Record<string, string> = {
      [SETTINGS_KEYS.enabled]: 'true',
      [SETTINGS_KEYS.ttl]: '86400', // 24h
      [SETTINGS_KEYS.short]: '32',
      [SETTINGS_KEYS.long]: '4000',
      [SETTINGS_KEYS.backend]: 'memory_sqlite',
    };
    for (const [key, value] of Object.entries(defaults)) {
      await this.prisma.systemSetting.upsert({
        where: { key },
        create: { key, value },
        update: {},
      });
    }
  }

  private async tryInitRedis() {
    const url = this.config.get<string>('REDIS_URL', '');
    if (!url) return;
    try {
      // 可选依赖：未安装 ioredis 时忽略
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Redis = require('ioredis');
      const client = new Redis(url, { maxRetriesPerRequest: 1, lazyConnect: true });
      await client.connect().catch(() => undefined);
      this.redis = client;
      this.logger.log('Redis cache backend ready');
    } catch (e) {
      this.logger.warn(`Redis unavailable, fallback SQLite: ${String(e)}`);
      this.redis = null;
    }
  }

  async getSettings(): Promise<CacheSettings> {
    const rows = await this.prisma.systemSetting.findMany({
      where: { key: { in: Object.values(SETTINGS_KEYS) } },
    });
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    return {
      enabled: (map[SETTINGS_KEYS.enabled] ?? 'true') === 'true',
      ttlSeconds: Number(map[SETTINGS_KEYS.ttl] ?? 86400),
      shortRequestChars: Number(map[SETTINGS_KEYS.short] ?? 32),
      longContextChars: Number(map[SETTINGS_KEYS.long] ?? 4000),
      backend: map[SETTINGS_KEYS.backend] ?? 'memory_sqlite',
    };
  }

  async updateSettings(partial: Partial<{
    enabled: boolean;
    ttlSeconds: number;
    shortRequestChars: number;
    longContextChars: number;
    backend: string;
  }>) {
    const pairs: Array<[string, string]> = [];
    if (partial.enabled !== undefined) {
      pairs.push([SETTINGS_KEYS.enabled, partial.enabled ? 'true' : 'false']);
    }
    if (partial.ttlSeconds !== undefined) {
      pairs.push([SETTINGS_KEYS.ttl, String(Math.max(0, partial.ttlSeconds))]);
    }
    if (partial.shortRequestChars !== undefined) {
      pairs.push([SETTINGS_KEYS.short, String(Math.max(0, partial.shortRequestChars))]);
    }
    if (partial.longContextChars !== undefined) {
      pairs.push([SETTINGS_KEYS.long, String(Math.max(0, partial.longContextChars))]);
    }
    if (partial.backend !== undefined) {
      pairs.push([SETTINGS_KEYS.backend, partial.backend]);
    }
    for (const [key, value] of pairs) {
      await this.prisma.systemSetting.upsert({
        where: { key },
        create: { key, value },
        update: { value },
      });
    }
    return this.getSettings();
  }

  /** 规范化 messages + 关键参数生成 hash 载荷 */
  buildCanonicalPayload(body: {
    model: string;
    messages: Array<{ role: string; content: unknown }>;
    temperature?: number;
    top_p?: number;
    max_tokens?: number;
    [key: string]: unknown;
  }) {
    const stableMessages = (body.messages || []).map((m) => ({
      role: m.role,
      content:
        typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? ''),
    }));
    const systemParts = stableMessages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n');
    const params = {
      temperature: body.temperature ?? null,
      top_p: body.top_p ?? null,
      max_tokens: body.max_tokens ?? null,
      // 其它影响输出的常见参数
      seed: body.seed ?? null,
      stop: body.stop ?? null,
      response_format: body.response_format ?? null,
    };
    return {
      model: body.model,
      system: systemParts,
      messages: stableMessages,
      params,
      conversationId:
        typeof body.conversation_id === 'string'
          ? body.conversation_id
          : typeof body.conversationId === 'string'
            ? body.conversationId
            : '',
    };
  }

  private hash(input: string) {
    return createHash('sha256').update(input).digest('hex');
  }

  /**
   * 缓存 Key：必须含 user_id + api_key_id + model_id，禁止跨用户命中
   */
  buildCacheKey(opts: {
    userId: string;
    apiKeyId: string;
    modelId: string;
    modelName: string;
    canonical: ReturnType<AiCacheService['buildCanonicalPayload']>;
  }) {
    const raw = JSON.stringify({
      userId: opts.userId,
      apiKeyId: opts.apiKeyId || '',
      modelId: opts.modelId,
      modelName: opts.modelName,
      model: opts.canonical.model,
      system: opts.canonical.system,
      messages: opts.canonical.messages,
      params: opts.canonical.params,
      conversationId: opts.canonical.conversationId,
    });
    const requestHash = this.hash(raw);
    // 前缀便于排查，完整隔离靠 hash 内容
    const cacheKey = `u:${opts.userId}:k:${opts.apiKeyId || 'none'}:m:${opts.modelId}:${requestHash.slice(0, 32)}`;
    return { cacheKey, requestHash, raw };
  }

  private contentLength(messages: Array<{ content: string }>) {
    return messages.reduce((n, m) => n + (m.content?.length || 0), 0);
  }

  detectCacheType(
    canonical: ReturnType<AiCacheService['buildCanonicalPayload']>,
    longContextChars: number,
  ): CacheType {
    if (canonical.conversationId) return 'CONVERSATION';
    const len = this.contentLength(canonical.messages);
    if (len >= longContextChars || (canonical.system?.length || 0) >= longContextChars / 2) {
      return 'PROMPT';
    }
    return 'FULL';
  }

  private dayKey(d = new Date()) {
    return d.toISOString().slice(0, 10);
  }

  private async bumpStat(delta: {
    lookups?: number;
    hits?: number;
    misses?: number;
    savedTokens?: number;
    savedCost?: number;
  }) {
    const day = this.dayKey();
    await this.prisma.aiCacheStat.upsert({
      where: { day },
      create: {
        day,
        lookups: delta.lookups || 0,
        hits: delta.hits || 0,
        misses: delta.misses || 0,
        savedTokens: delta.savedTokens || 0,
        savedCost: delta.savedCost || 0,
      },
      update: {
        lookups: delta.lookups ? { increment: delta.lookups } : undefined,
        hits: delta.hits ? { increment: delta.hits } : undefined,
        misses: delta.misses ? { increment: delta.misses } : undefined,
        savedTokens: delta.savedTokens ? { increment: delta.savedTokens } : undefined,
        savedCost: delta.savedCost ? { increment: delta.savedCost } : undefined,
      },
    });
  }

  private memGet(key: string) {
    const row = this.memory.get(key);
    if (!row) return null;
    if (row.value.expireTime && row.value.expireTime < Date.now()) {
      this.memory.delete(key);
      return null;
    }
    row.touched = Date.now();
    return row.value;
  }

  private memSet(
    key: string,
    value: MemEntry['value'],
  ) {
    if (this.memory.size >= this.maxMemory) {
      // 简单 LRU：删最旧 touched
      let oldestKey = '';
      let oldest = Infinity;
      for (const [k, v] of this.memory) {
        if (v.touched < oldest) {
          oldest = v.touched;
          oldestKey = k;
        }
      }
      if (oldestKey) this.memory.delete(oldestKey);
    }
    this.memory.set(key, { value, touched: Date.now() });
  }

  private memDel(key: string) {
    this.memory.delete(key);
  }

  /**
   * 查找缓存：L1 内存 → Redis(可选) → SQLite
   */
  async lookup(params: {
    userId: string;
    apiKeyId: string;
    modelId: string;
    modelName: string;
    body: {
      model: string;
      messages: Array<{ role: string; content: unknown }>;
      temperature?: number;
      top_p?: number;
      max_tokens?: number;
      stream?: boolean;
      [key: string]: unknown;
    };
  }): Promise<CacheLookupResult> {
    const settings = await this.getSettings();
    const canonical = this.buildCanonicalPayload(params.body);
    const { cacheKey, requestHash } = this.buildCacheKey({
      userId: params.userId,
      apiKeyId: params.apiKeyId,
      modelId: params.modelId,
      modelName: params.modelName,
      canonical,
    });
    const cacheType = this.detectCacheType(canonical, settings.longContextChars);

    if (!settings.enabled) {
      return {
        hit: false,
        cacheKey,
        requestHash,
        cacheType,
        skipped: true,
        skipReason: 'cache_disabled',
      };
    }

    // 流式请求不走完整响应缓存（命中时 proxy 可改非流返回）
    const len = this.contentLength(canonical.messages);
    if (len > 0 && len < settings.shortRequestChars) {
      await this.bumpStat({ lookups: 1, misses: 1 });
      return {
        hit: false,
        cacheKey,
        requestHash,
        cacheType,
        skipped: true,
        skipReason: 'short_request',
      };
    }

    await this.bumpStat({ lookups: 1 });

    // L1
    const mem = this.memGet(cacheKey);
    if (mem && mem.responseBody) {
      await this.onHit(cacheKey, mem.totalTokens, mem.unitCost);
      return {
        hit: true,
        cacheKey,
        requestHash,
        cacheType: (mem.cacheType as CacheType) || cacheType,
        entry: {
          id: mem.id,
          cacheKey,
          responseBody: mem.responseBody,
          promptTokens: mem.promptTokens,
          completionTokens: mem.completionTokens,
          totalTokens: mem.totalTokens,
          unitCost: mem.unitCost,
          modelName: mem.modelName,
          cacheType: mem.cacheType,
        },
      };
    }

    // Redis
    if (this.redis && settings.backend.includes('redis')) {
      try {
        const raw = await this.redis.get(`mb:aicache:${cacheKey}`);
        if (raw) {
          const parsed = JSON.parse(raw) as CacheLookupResult['entry'] & {
            expireTime?: number | null;
          };
          if (parsed?.responseBody) {
            this.memSet(cacheKey, {
              ...parsed!,
              expireTime: parsed.expireTime ?? null,
            } as MemEntry['value']);
            await this.onHit(cacheKey, parsed.totalTokens || 0, parsed.unitCost || 0);
            return {
              hit: true,
              cacheKey,
              requestHash,
              cacheType: (parsed.cacheType as CacheType) || cacheType,
              entry: {
                id: parsed.id,
                cacheKey,
                responseBody: parsed.responseBody,
                promptTokens: parsed.promptTokens || 0,
                completionTokens: parsed.completionTokens || 0,
                totalTokens: parsed.totalTokens || 0,
                unitCost: parsed.unitCost || 0,
                modelName: parsed.modelName || params.modelName,
                cacheType: parsed.cacheType || cacheType,
              },
            };
          }
        }
      } catch {
        // ignore redis errors
      }
    }

    // SQLite L2
    const row = await this.prisma.aiCache.findUnique({ where: { cacheKey } });
    if (row) {
      if (row.expireTime && row.expireTime.getTime() < Date.now()) {
        await this.prisma.aiCache.delete({ where: { id: row.id } }).catch(() => undefined);
        await this.bumpStat({ misses: 1 });
        return { hit: false, cacheKey, requestHash, cacheType };
      }
      // 二次校验用户隔离
      if (row.userId !== params.userId) {
        await this.bumpStat({ misses: 1 });
        return { hit: false, cacheKey, requestHash, cacheType };
      }

      this.memSet(cacheKey, {
        id: row.id,
        cacheKey: row.cacheKey,
        responseBody: row.responseBody,
        promptTokens: row.promptTokens,
        completionTokens: row.completionTokens,
        totalTokens: row.totalTokens,
        unitCost: row.unitCost,
        modelName: row.modelName,
        cacheType: row.cacheType,
        expireTime: row.expireTime ? row.expireTime.getTime() : null,
      });

      await this.onHit(row.cacheKey, row.totalTokens, row.unitCost, row.id);
      return {
        hit: true,
        cacheKey,
        requestHash,
        cacheType: (row.cacheType as CacheType) || cacheType,
        entry: {
          id: row.id,
          cacheKey: row.cacheKey,
          responseBody: row.responseBody,
          promptTokens: row.promptTokens,
          completionTokens: row.completionTokens,
          totalTokens: row.totalTokens,
          unitCost: row.unitCost,
          modelName: row.modelName,
          cacheType: row.cacheType,
        },
      };
    }

    await this.bumpStat({ misses: 1 });
    return { hit: false, cacheKey, requestHash, cacheType };
  }

  private async onHit(
    cacheKey: string,
    tokens: number,
    unitCost: number,
    id?: string,
  ) {
    await this.bumpStat({
      hits: 1,
      savedTokens: tokens || 0,
      savedCost: unitCost || 0,
    });
    if (id) {
      await this.prisma.aiCache
        .update({
          where: { id },
          data: { hitCount: { increment: 1 }, lastHitAt: new Date() },
        })
        .catch(() => undefined);
    } else {
      await this.prisma.aiCache
        .update({
          where: { cacheKey },
          data: { hitCount: { increment: 1 }, lastHitAt: new Date() },
        })
        .catch(() => undefined);
    }
  }

  /** 写入缓存：内存 + SQLite + Redis */
  async store(params: {
    userId: string;
    apiKeyId: string;
    modelId: string;
    modelName: string;
    cacheKey: string;
    requestHash: string;
    cacheType: CacheType;
    conversationId?: string;
    requestBody: unknown;
    responseBody: unknown;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    unitCost: number;
  }) {
    const settings = await this.getSettings();
    if (!settings.enabled) return null;

    const expireTime =
      settings.ttlSeconds > 0
        ? new Date(Date.now() + settings.ttlSeconds * 1000)
        : null;

    const reqStr = JSON.stringify(params.requestBody).slice(0, 8000);
    const resStr = JSON.stringify(params.responseBody);

    const row = await this.prisma.aiCache.upsert({
      where: { cacheKey: params.cacheKey },
      create: {
        cacheKey: params.cacheKey,
        userId: params.userId,
        apiKeyId: params.apiKeyId || '',
        modelId: params.modelId,
        modelName: params.modelName,
        requestHash: params.requestHash,
        requestBody: reqStr,
        responseBody: resStr,
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens: params.totalTokens,
        unitCost: params.unitCost,
        hitCount: 0,
        cacheType: params.cacheType,
        conversationId: params.conversationId || '',
        expireTime,
      },
      update: {
        responseBody: resStr,
        requestBody: reqStr,
        promptTokens: params.promptTokens,
        completionTokens: params.completionTokens,
        totalTokens: params.totalTokens,
        unitCost: params.unitCost,
        cacheType: params.cacheType,
        expireTime,
        updatedAt: new Date(),
      },
    });

    this.memSet(params.cacheKey, {
      id: row.id,
      cacheKey: row.cacheKey,
      responseBody: row.responseBody,
      promptTokens: row.promptTokens,
      completionTokens: row.completionTokens,
      totalTokens: row.totalTokens,
      unitCost: row.unitCost,
      modelName: row.modelName,
      cacheType: row.cacheType,
      expireTime: expireTime ? expireTime.getTime() : null,
    });

    if (this.redis && settings.backend.includes('redis')) {
      try {
        const payload = JSON.stringify({
          id: row.id,
          cacheKey: row.cacheKey,
          responseBody: row.responseBody,
          promptTokens: row.promptTokens,
          completionTokens: row.completionTokens,
          totalTokens: row.totalTokens,
          unitCost: row.unitCost,
          modelName: row.modelName,
          cacheType: row.cacheType,
          expireTime: expireTime ? expireTime.getTime() : null,
        });
        if (settings.ttlSeconds > 0) {
          await this.redis.set(
            `mb:aicache:${params.cacheKey}`,
            payload,
            'EX',
            settings.ttlSeconds,
          );
        } else {
          await this.redis.set(`mb:aicache:${params.cacheKey}`, payload);
        }
      } catch {
        // ignore
      }
    }

    return row;
  }

  async list(params: {
    page?: number;
    pageSize?: number;
    keyword?: string;
    userId?: string;
    modelName?: string;
  }) {
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
    const where: Record<string, unknown> = {};
    if (params.userId) where.userId = params.userId;
    if (params.modelName) where.modelName = { contains: params.modelName };
    if (params.keyword) {
      where.OR = [
        { cacheKey: { contains: params.keyword } },
        { modelName: { contains: params.keyword } },
        { requestHash: { contains: params.keyword } },
        { conversationId: { contains: params.keyword } },
      ];
    }
    const [total, items] = await Promise.all([
      this.prisma.aiCache.count({ where }),
      this.prisma.aiCache.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          cacheKey: true,
          userId: true,
          apiKeyId: true,
          modelId: true,
          modelName: true,
          requestHash: true,
          promptTokens: true,
          completionTokens: true,
          totalTokens: true,
          unitCost: true,
          hitCount: true,
          cacheType: true,
          conversationId: true,
          expireTime: true,
          createdAt: true,
          updatedAt: true,
          lastHitAt: true,
          requestBody: true,
        },
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async remove(id: string) {
    const row = await this.prisma.aiCache.findUnique({ where: { id } });
    if (!row) return { ok: false };
    this.memDel(row.cacheKey);
    if (this.redis) {
      await this.redis.del(`mb:aicache:${row.cacheKey}`).catch(() => undefined);
    }
    await this.prisma.aiCache.delete({ where: { id } });
    return { ok: true };
  }

  async clearExpired() {
    const now = new Date();
    const expired = await this.prisma.aiCache.findMany({
      where: { expireTime: { lt: now } },
      select: { id: true, cacheKey: true },
    });
    for (const row of expired) {
      this.memDel(row.cacheKey);
      if (this.redis) {
        await this.redis.del(`mb:aicache:${row.cacheKey}`).catch(() => undefined);
      }
    }
    const result = await this.prisma.aiCache.deleteMany({
      where: { expireTime: { lt: now } },
    });
    return { deleted: result.count };
  }

  /** 每小时自动清理过期缓存 */
  @Cron(CronExpression.EVERY_HOUR)
  async scheduledCleanup() {
    try {
      const { deleted } = await this.clearExpired();
      if (deleted > 0) {
        this.logger.log(`Expired AI cache cleaned: ${deleted}`);
      }
    } catch (e) {
      this.logger.warn(`AI cache cleanup failed: ${String(e)}`);
    }
  }

  async clearAll() {
    this.memory.clear();
    const result = await this.prisma.aiCache.deleteMany({});
    return { deleted: result.count };
  }

  async stats() {
    const day = this.dayKey();
    const today = await this.prisma.aiCacheStat.findUnique({ where: { day } });
    const all = await this.prisma.aiCacheStat.aggregate({
      _sum: {
        lookups: true,
        hits: true,
        misses: true,
        savedTokens: true,
        savedCost: true,
      },
    });
    const activeCount = await this.prisma.aiCache.count();
    const settings = await this.getSettings();

    const tLookups = today?.lookups || 0;
    const tHits = today?.hits || 0;
    const aLookups = all._sum.lookups || 0;
    const aHits = all._sum.hits || 0;

    return {
      settings,
      activeEntries: activeCount,
      memoryEntries: this.memory.size,
      redisEnabled: Boolean(this.redis),
      today: {
        lookups: tLookups,
        hits: tHits,
        misses: today?.misses || 0,
        hitRate: tLookups > 0 ? Math.round((tHits / tLookups) * 10000) / 100 : 0,
        savedTokens: today?.savedTokens || 0,
        savedCost: today?.savedCost || 0,
      },
      total: {
        lookups: aLookups,
        hits: aHits,
        misses: all._sum.misses || 0,
        hitRate: aLookups > 0 ? Math.round((aHits / aLookups) * 10000) / 100 : 0,
        savedTokens: all._sum.savedTokens || 0,
        savedCost: all._sum.savedCost || 0,
      },
    };
  }
}