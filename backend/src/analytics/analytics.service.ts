import { createHash } from 'crypto';
import {
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  dayKey,
  daysAgo,
  extractFromMessages,
  taskLabel,
} from './nlp.util';

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** 匿名用户 ID：单向哈希截断 */
  anonymousId(userId: string) {
    return createHash('sha256').update(`mb-anon:${userId}`).digest('hex').slice(0, 16);
  }

  async getPrivacy(userId: string) {
    const row = await this.prisma.userPrivacySetting.upsert({
      where: { userId },
      create: {
        userId,
        analyticsEnabled: true,
        trainingEnabled: false,
      },
      update: {},
    });
    return {
      analyticsEnabled: row.analyticsEnabled,
      trainingEnabled: row.trainingEnabled,
      updatedAt: row.updatedAt,
    };
  }

  async updatePrivacy(
    userId: string,
    data: { analyticsEnabled?: boolean; trainingEnabled?: boolean },
  ) {
    const current = await this.getPrivacy(userId);
    const analyticsEnabled =
      data.analyticsEnabled !== undefined
        ? Boolean(data.analyticsEnabled)
        : current.analyticsEnabled;
    // 关闭分析则同时关闭训练
    const trainingEnabled = !analyticsEnabled
      ? false
      : data.trainingEnabled !== undefined
        ? Boolean(data.trainingEnabled)
        : current.trainingEnabled;

    const row = await this.prisma.userPrivacySetting.upsert({
      where: { userId },
      create: { userId, analyticsEnabled, trainingEnabled },
      update: { analyticsEnabled, trainingEnabled },
    });

    // 退出数据计划：删除该用户匿名样本
    if (!analyticsEnabled) {
      const anon = this.anonymousId(userId);
      await this.prisma.aiUsageDataset.deleteMany({ where: { anonymousId: anon } });
    }

    return {
      analyticsEnabled: row.analyticsEnabled,
      trainingEnabled: row.trainingEnabled,
      updatedAt: row.updatedAt,
    };
  }

  /**
   * 成功请求后采集（异步调用，失败不影响主链路）
   * 不存密码 / API Key / 完整私聊内容
   */
  async collectAnonymous(params: {
    userId: string;
    modelId?: string;
    modelName: string;
    messages: Array<{ role: string; content: unknown }>;
    tokens: number;
    latencyMs: number;
    stream?: boolean;
    rating?: number;
  }) {
    try {
      const privacy = await this.getPrivacy(params.userId);
      if (!privacy.analyticsEnabled) return { skipped: true, reason: 'opt_out' };

      const extracted = extractFromMessages(params.messages || []);
      const day = dayKey();
      const tokens = Math.max(0, params.tokens || 0);
      const anon = this.anonymousId(params.userId);
      const keywordStr = extracted.keywords
        .map((k) => k.keyword)
        .slice(0, 8)
        .join(',');

      // 匿名用量样本
      await this.prisma.aiUsageDataset.create({
        data: {
          anonymousId: anon,
          modelId: params.modelId || '',
          modelName: params.modelName || 'unknown',
          taskType: extracted.taskType,
          requestType: params.stream ? 'stream' : 'chat',
          language: extracted.language,
          tokens,
          latencyMs: Math.max(0, params.latencyMs || 0),
          keywords: keywordStr,
          rating:
            params.rating != null && params.rating >= 1 && params.rating <= 5
              ? params.rating
              : null,
          reviewStatus: 'approved',
          forTraining: privacy.trainingEnabled,
          day,
        },
      });

      // 关键词日聚合：按权重分摊 tokens
      const kws = extracted.keywords;
      if (kws.length) {
        const weightSum = kws.reduce((s, k) => s + Math.max(1, k.weight), 0) || 1;
        for (const k of kws) {
          const share = Math.max(
            1,
            Math.round((tokens * Math.max(1, k.weight)) / weightSum),
          );
          await this.prisma.aiKeyword.upsert({
            where: {
              keyword_language_day: {
                keyword: k.keyword.slice(0, 64),
                language: k.language === 'mixed' ? 'zh' : k.language,
                day,
              },
            },
            create: {
              keyword: k.keyword.slice(0, 64),
              language: k.language === 'mixed' ? 'zh' : k.language,
              category: k.category || extracted.taskType,
              tokenCount: share,
              requestCount: 1,
              day,
            },
            update: {
              tokenCount: { increment: share },
              requestCount: { increment: 1 },
              category: k.category || extracted.taskType,
            },
          });
        }
      }

      return { skipped: false, taskType: extracted.taskType, keywords: keywordStr };
    } catch (e) {
      this.logger.warn(`analytics collect failed: ${String(e)}`);
      return { skipped: true, reason: 'error' };
    }
  }

  // ---------- 公开排行 / 趋势 ----------

  async publicOverview(days = 30) {
    const sinceDay = daysAgo(Math.max(1, days - 1));
    const rows = await this.prisma.aiUsageDataset.findMany({
      where: {
        day: { gte: sinceDay },
        reviewStatus: { not: 'rejected' },
      },
      select: {
        tokens: true,
        day: true,
        modelName: true,
        taskType: true,
        latencyMs: true,
      },
    });

    const byDay = new Map<string, { tokens: number; requests: number }>();
    const byModel = new Map<string, { tokens: number; requests: number; latency: number }>();
    const byTask = new Map<string, { tokens: number; requests: number }>();

    for (const r of rows) {
      const d = byDay.get(r.day) || { tokens: 0, requests: 0 };
      d.tokens += r.tokens;
      d.requests += 1;
      byDay.set(r.day, d);

      const m = byModel.get(r.modelName) || { tokens: 0, requests: 0, latency: 0 };
      m.tokens += r.tokens;
      m.requests += 1;
      m.latency += r.latencyMs;
      byModel.set(r.modelName, m);

      const t = byTask.get(r.taskType) || { tokens: 0, requests: 0 };
      t.tokens += r.tokens;
      t.requests += 1;
      byTask.set(r.taskType, t);
    }

    // 补齐日期轴
    const daily: Array<{ date: string; tokens: number; requests: number }> = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = daysAgo(i);
      const v = byDay.get(d) || { tokens: 0, requests: 0 };
      daily.push({ date: d, tokens: v.tokens, requests: v.requests });
    }

    const models = [...byModel.entries()]
      .map(([name, v]) => ({
        model: name,
        tokens: v.tokens,
        requests: v.requests,
        avgLatency: v.requests ? Math.round(v.latency / v.requests) : 0,
      }))
      .sort((a, b) => b.tokens - a.tokens)
      .slice(0, 20);

    const tasks = [...byTask.entries()]
      .map(([code, v]) => ({
        taskType: code,
        label: taskLabel(code),
        tokens: v.tokens,
        requests: v.requests,
      }))
      .sort((a, b) => b.requests - a.requests);

    const totalTokens = rows.reduce((s, r) => s + r.tokens, 0);
    const totalRequests = rows.length;

    return {
      rangeDays: days,
      summary: {
        totalTokens,
        totalRequests,
        modelCount: byModel.size,
        taskCount: byTask.size,
      },
      daily,
      models,
      tasks,
    };
  }

  async topKeywords(params?: { limit?: number; days?: number }) {
    const limit = Math.min(100, Math.max(1, params?.limit || 50));
    const days = Math.max(1, params?.days || 30);
    const since = daysAgo(days - 1);
    const prevSince = daysAgo(days * 2 - 1);
    const prevEnd = daysAgo(days);

    const [current, previous] = await Promise.all([
      this.prisma.aiKeyword.findMany({ where: { day: { gte: since } } }),
      this.prisma.aiKeyword.findMany({
        where: { day: { gte: prevSince, lte: prevEnd } },
      }),
    ]);

    type Agg = {
      keyword: string;
      language: string;
      category: string;
      tokenCount: number;
      requestCount: number;
    };
    const curMap = new Map<string, Agg>();
    for (const r of current) {
      const key = `${r.language}::${r.keyword}`;
      const a = curMap.get(key) || {
        keyword: r.keyword,
        language: r.language,
        category: r.category,
        tokenCount: 0,
        requestCount: 0,
      };
      a.tokenCount += r.tokenCount;
      a.requestCount += r.requestCount;
      a.category = r.category || a.category;
      curMap.set(key, a);
    }

    const prevMap = new Map<string, number>();
    for (const r of previous) {
      const key = `${r.language}::${r.keyword}`;
      prevMap.set(key, (prevMap.get(key) || 0) + r.requestCount);
    }

    const items = [...curMap.entries()]
      .map(([key, a]) => {
        const prev = prevMap.get(key) || 0;
        const growth =
          prev <= 0
            ? a.requestCount > 0
              ? 100
              : 0
            : Math.round(((a.requestCount - prev) / prev) * 1000) / 10;
        return {
          ...a,
          categoryLabel: taskLabel(a.category),
          growthRate: growth,
        };
      })
      .sort((a, b) => b.tokenCount - a.tokenCount)
      .slice(0, limit);

    return { days, limit, items };
  }

  /** 关键词热力：最近 N 天 × top keywords */
  async keywordHeatmap(params?: { days?: number; top?: number }) {
    const days = Math.max(7, Math.min(30, params?.days || 14));
    const top = Math.min(20, Math.max(5, params?.top || 12));
    const since = daysAgo(days - 1);
    const rows = await this.prisma.aiKeyword.findMany({
      where: { day: { gte: since } },
    });

    const totals = new Map<string, number>();
    for (const r of rows) {
      totals.set(r.keyword, (totals.get(r.keyword) || 0) + r.tokenCount);
    }
    const topKeys = [...totals.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, top)
      .map(([k]) => k);

    const dayList: string[] = [];
    for (let i = days - 1; i >= 0; i--) dayList.push(daysAgo(i));

    const matrix: number[][] = topKeys.map(() => dayList.map(() => 0));
    const dayIndex = new Map(dayList.map((d, i) => [d, i]));
    const keyIndex = new Map(topKeys.map((k, i) => [k, i]));

    for (const r of rows) {
      const ki = keyIndex.get(r.keyword);
      const di = dayIndex.get(r.day);
      if (ki == null || di == null) continue;
      matrix[ki][di] += r.tokenCount;
    }

    return { days: dayList, keywords: topKeys, matrix };
  }

  async trends() {
    const weekKw = await this.topKeywords({ limit: 10, days: 7 });
    const overview = await this.publicOverview(14);

    // 模型增长：近 7 天 vs 前 7 天
    const recentDays = new Set(
      Array.from({ length: 7 }, (_, i) => daysAgo(i)),
    );
    const prevDays = new Set(
      Array.from({ length: 7 }, (_, i) => daysAgo(i + 7)),
    );

    const all = await this.prisma.aiUsageDataset.findMany({
      where: {
        day: { gte: daysAgo(13) },
        reviewStatus: { not: 'rejected' },
      },
      select: { day: true, modelName: true, tokens: true, taskType: true },
    });

    const modelRecent = new Map<string, number>();
    const modelPrev = new Map<string, number>();
    const taskRecent = new Map<string, number>();
    const taskPrev = new Map<string, number>();

    for (const r of all) {
      if (recentDays.has(r.day)) {
        modelRecent.set(r.modelName, (modelRecent.get(r.modelName) || 0) + r.tokens);
        taskRecent.set(r.taskType, (taskRecent.get(r.taskType) || 0) + 1);
      } else if (prevDays.has(r.day)) {
        modelPrev.set(r.modelName, (modelPrev.get(r.modelName) || 0) + r.tokens);
        taskPrev.set(r.taskType, (taskPrev.get(r.taskType) || 0) + 1);
      }
    }

    const modelGrowth = [...modelRecent.entries()]
      .map(([model, tokens]) => {
        const prev = modelPrev.get(model) || 0;
        const growth =
          prev <= 0 ? (tokens > 0 ? 100 : 0) : Math.round(((tokens - prev) / prev) * 1000) / 10;
        return { model, tokens, prevTokens: prev, growthRate: growth };
      })
      .sort((a, b) => b.growthRate - a.growthRate)
      .slice(0, 8);

    const demandChanges = [...taskRecent.entries()]
      .map(([taskType, requests]) => {
        const prev = taskPrev.get(taskType) || 0;
        const growth =
          prev <= 0
            ? requests > 0
              ? 100
              : 0
            : Math.round(((requests - prev) / prev) * 1000) / 10;
        return {
          taskType,
          label: taskLabel(taskType),
          requests,
          prevRequests: prev,
          growthRate: growth,
        };
      })
      .sort((a, b) => b.growthRate - a.growthRate);

    const insights: string[] = [];
    for (const k of weekKw.items.slice(0, 3)) {
      if (k.growthRate > 0) {
        insights.push(
          `「${k.keyword}」近 7 日请求较前一周增长 ${k.growthRate}%`,
        );
      }
    }
    for (const m of modelGrowth.slice(0, 2)) {
      if (m.growthRate > 0) {
        insights.push(`模型 ${m.model} Token 消耗增长 ${m.growthRate}%`);
      }
    }
    for (const d of demandChanges.slice(0, 2)) {
      if (d.growthRate > 0) {
        insights.push(`${d.label} 类需求增长 ${d.growthRate}%`);
      }
    }

    return {
      hotKeywords7d: weekKw.items,
      fastestModels: modelGrowth,
      demandChanges,
      insights,
      daily: overview.daily.slice(-14),
    };
  }

  // ---------- 管理端数据集 ----------

  async adminStats() {
    const [total, approved, pending, rejected, training, keywords] =
      await Promise.all([
        this.prisma.aiUsageDataset.count(),
        this.prisma.aiUsageDataset.count({ where: { reviewStatus: 'approved' } }),
        this.prisma.aiUsageDataset.count({ where: { reviewStatus: 'pending' } }),
        this.prisma.aiUsageDataset.count({ where: { reviewStatus: 'rejected' } }),
        this.prisma.aiUsageDataset.count({ where: { forTraining: true } }),
        this.prisma.aiKeyword.count(),
      ]);
    const tokenAgg = await this.prisma.aiUsageDataset.aggregate({
      _sum: { tokens: true },
    });
    return {
      total,
      approved,
      pending,
      rejected,
      training,
      keywordRows: keywords,
      totalTokens: tokenAgg._sum.tokens || 0,
    };
  }

  async adminList(params: {
    page?: number;
    pageSize?: number;
    taskType?: string;
    modelName?: string;
    reviewStatus?: string;
    forTraining?: boolean;
  }) {
    const page = Math.max(1, params.page || 1);
    const pageSize = Math.min(100, Math.max(1, params.pageSize || 20));
    const where: Record<string, unknown> = {};
    if (params.taskType) where.taskType = params.taskType;
    if (params.modelName) where.modelName = { contains: params.modelName };
    if (params.reviewStatus) where.reviewStatus = params.reviewStatus;
    if (params.forTraining !== undefined) where.forTraining = params.forTraining;

    const [total, items] = await Promise.all([
      this.prisma.aiUsageDataset.count({ where }),
      this.prisma.aiUsageDataset.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      total,
      page,
      pageSize,
      items: items.map((x) => ({
        ...x,
        taskLabel: taskLabel(x.taskType),
      })),
    };
  }

  async review(id: string, reviewStatus: 'approved' | 'rejected' | 'pending') {
    const row = await this.prisma.aiUsageDataset.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('记录不存在');
    return this.prisma.aiUsageDataset.update({
      where: { id },
      data: { reviewStatus },
    });
  }

  async removeDataset(id: string) {
    await this.prisma.aiUsageDataset.delete({ where: { id } }).catch(() => {
      throw new NotFoundException('记录不存在');
    });
    return { ok: true };
  }

  async purgeDataset(params?: { olderThanDays?: number; reviewStatus?: string }) {
    const where: Record<string, unknown> = {};
    if (params?.reviewStatus) where.reviewStatus = params.reviewStatus;
    if (params?.olderThanDays && params.olderThanDays > 0) {
      const d = new Date();
      d.setDate(d.getDate() - params.olderThanDays);
      where.createdAt = { lt: d };
    }
    const result = await this.prisma.aiUsageDataset.deleteMany({ where });
    return { deleted: result.count };
  }

  async exportDataset(params: {
    format: 'jsonl' | 'csv';
    forTrainingOnly?: boolean;
    limit?: number;
  }) {
    const limit = Math.min(50000, Math.max(1, params.limit || 5000));
    const where: Record<string, unknown> = {
      reviewStatus: 'approved',
    };
    if (params.forTrainingOnly) where.forTraining = true;

    const rows = await this.prisma.aiUsageDataset.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        taskType: true,
        keywords: true,
        tokens: true,
        modelName: true,
        language: true,
        requestType: true,
        day: true,
        latencyMs: true,
      },
    });

    if (params.format === 'csv') {
      const header =
        'prompt_category,keyword,tokens,model,language,request_type,day,latency_ms';
      const lines = rows.map((r) => {
        const kw = (r.keywords || '').split(',')[0] || '';
        return [
          r.taskType,
          csvEscape(kw),
          r.tokens,
          csvEscape(r.modelName),
          r.language,
          r.requestType,
          r.day,
          r.latencyMs,
        ].join(',');
      });
      return {
        format: 'csv' as const,
        filename: `ai-dataset-${dayKey()}.csv`,
        content: [header, ...lines].join('\n'),
        count: rows.length,
      };
    }

    // JSONL：仅匿名字段
    const content = rows
      .map((r) =>
        JSON.stringify({
          prompt_category: r.taskType,
          keyword: (r.keywords || '').split(',')[0] || '',
          keywords: (r.keywords || '').split(',').filter(Boolean),
          tokens: r.tokens,
          model: r.modelName,
          language: r.language,
          request_type: r.requestType,
          day: r.day,
          latency_ms: r.latencyMs,
        }),
      )
      .join('\n');

    return {
      format: 'jsonl' as const,
      filename: `ai-dataset-${dayKey()}.jsonl`,
      content,
      count: rows.length,
    };
  }

  async seedDemoIfEmpty() {
    const count = await this.prisma.aiUsageDataset.count();
    if (count > 0) return { seeded: false };
    // 可选：空库时不自动造假数据，保持真实
    return { seeded: false };
  }
}

function csvEscape(s: string) {
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}