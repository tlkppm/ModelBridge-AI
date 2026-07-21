import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class UsageService {
  constructor(private readonly prisma: PrismaService) {}

  async myLogs(userId: string, page = 1, pageSize = 20) {
    const where = { userId };
    const [total, items] = await Promise.all([
      this.prisma.usageLog.count({ where }),
      this.prisma.usageLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async myStats(userId: string) {
    const logs = await this.prisma.usageLog.findMany({
      where: { userId, success: true },
      select: {
        totalTokens: true,
        cost: true,
        promptTokens: true,
        completionTokens: true,
      },
    });

    const since = new Date();
    since.setDate(since.getDate() - 6);
    since.setHours(0, 0, 0, 0);
    const recent = await this.prisma.usageLog.findMany({
      where: { userId, success: true, createdAt: { gte: since } },
      select: { createdAt: true, totalTokens: true, cost: true },
    });
    const dayMap = new Map<string, { requests: number; tokens: number; cost: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      dayMap.set(d.toISOString().slice(0, 10), { requests: 0, tokens: 0, cost: 0 });
    }
    for (const log of recent) {
      const key = log.createdAt.toISOString().slice(0, 10);
      const cur = dayMap.get(key);
      if (cur) {
        cur.requests += 1;
        cur.tokens += log.totalTokens;
        cur.cost += log.cost;
      }
    }

    return {
      requests: logs.length,
      totalTokens: logs.reduce((s, l) => s + l.totalTokens, 0),
      promptTokens: logs.reduce((s, l) => s + l.promptTokens, 0),
      completionTokens: logs.reduce((s, l) => s + l.completionTokens, 0),
      totalCost: logs.reduce((s, l) => s + l.cost, 0),
      daily: Array.from(dayMap.entries()).map(([date, v]) => ({ date, ...v })),
    };
  }

  async adminStats() {
    const [userCount, modelCount, providerCount, requestCount, agg] =
      await Promise.all([
        this.prisma.user.count(),
        this.prisma.model.count(),
        this.prisma.provider.count(),
        this.prisma.usageLog.count(),
        this.prisma.usageLog.aggregate({
          _sum: {
            totalTokens: true,
            cost: true,
            promptTokens: true,
            completionTokens: true,
          },
        }),
      ]);

    // 近 7 天每日请求
    const since = new Date();
    since.setDate(since.getDate() - 6);
    since.setHours(0, 0, 0, 0);
    const recent = await this.prisma.usageLog.findMany({
      where: { createdAt: { gte: since } },
      select: { createdAt: true, totalTokens: true, cost: true },
    });

    const dayMap = new Map<string, { requests: number; tokens: number; cost: number }>();
    for (let i = 0; i < 7; i++) {
      const d = new Date(since);
      d.setDate(since.getDate() + i);
      const key = d.toISOString().slice(0, 10);
      dayMap.set(key, { requests: 0, tokens: 0, cost: 0 });
    }
    for (const log of recent) {
      const key = log.createdAt.toISOString().slice(0, 10);
      const cur = dayMap.get(key);
      if (cur) {
        cur.requests += 1;
        cur.tokens += log.totalTokens;
        cur.cost += log.cost;
      }
    }

    return {
      userCount,
      modelCount,
      providerCount,
      requestCount,
      totalTokens: agg._sum.totalTokens || 0,
      totalCost: agg._sum.cost || 0,
      promptTokens: agg._sum.promptTokens || 0,
      completionTokens: agg._sum.completionTokens || 0,
      daily: Array.from(dayMap.entries()).map(([date, v]) => ({ date, ...v })),
    };
  }

  async adminLogs(page = 1, pageSize = 50) {
    const [total, items] = await Promise.all([
      this.prisma.usageLog.count(),
      this.prisma.usageLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: { select: { username: true } },
        },
      }),
    ]);
    return { total, page, pageSize, items };
  }
}