import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';

export type BillingCycle = 'WEEKLY' | 'MONTHLY' | 'YEARLY';

const planInclude = {
  models: {
    include: {
      model: {
        select: {
          id: true,
          name: true,
          displayName: true,
          brand: true,
          enabled: true,
          inputPrice: true,
          outputPrice: true,
          price: true,
        },
      },
    },
  },
  _count: { select: { userPlans: true } },
} satisfies Prisma.PlanInclude;

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** 公开：启用中的套餐 */
  listPublic() {
    return this.prisma.plan.findMany({
      where: { status: Status.ACTIVE },
      orderBy: [{ displayOrder: 'asc' }, { monthlyPrice: 'asc' }],
      include: {
        models: {
          include: {
            model: {
              select: {
                id: true,
                name: true,
                displayName: true,
                brand: true,
              },
            },
          },
        },
      },
    });
  }

  /** 管理端：全部套餐 */
  listAdmin() {
    return this.prisma.plan.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      include: planInclude,
    });
  }

  async getById(id: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id },
      include: planInclude,
    });
    if (!plan) throw new NotFoundException('套餐不存在');
    return plan;
  }

  async create(data: {
    name: string;
    description?: string;
    monthlyPrice?: number;
    yearlyPrice?: number;
    status?: Status;
    displayOrder?: number;
    planType?: string;
    stripePriceIdMonthly?: string;
    stripePriceIdYearly?: string;
    seatPrice?: number;
    includedSeats?: number;
    stripeSeatPriceId?: string;
    dailyHours?: number;
    weeklyHours?: number;
    monthlyHours?: number;
    monthlyTokens?: number;
    monthlyCredit?: number;
    dailyRequests?: number;
    monthlyRequests?: number;
    allowAllModels?: boolean;
    cacheHitFree?: boolean;
    highlight?: boolean;
    badge?: string;
    modelIds?: string[];
  }) {
    const exists = await this.prisma.plan.findUnique({ where: { name: data.name } });
    if (exists) throw new BadRequestException('套餐名称已存在');

    const plan = await this.prisma.plan.create({
      data: {
        name: data.name,
        description: data.description || '',
        monthlyPrice: data.monthlyPrice ?? 0,
        yearlyPrice: data.yearlyPrice ?? 0,
        status: data.status ?? Status.ACTIVE,
        displayOrder: data.displayOrder ?? 100,
        planType: data.planType === 'WORKSPACE' ? 'WORKSPACE' : 'PERSONAL',
        stripePriceIdMonthly: data.stripePriceIdMonthly || '',
        stripePriceIdYearly: data.stripePriceIdYearly || '',
        seatPrice: data.seatPrice ?? 0,
        includedSeats: data.includedSeats ?? 1,
        stripeSeatPriceId: data.stripeSeatPriceId || '',
        dailyHours: data.dailyHours ?? 0,
        weeklyHours: data.weeklyHours ?? 0,
        monthlyHours: data.monthlyHours ?? 0,
        monthlyTokens: data.monthlyTokens ?? 0,
        monthlyCredit: data.monthlyCredit ?? 0,
        dailyRequests: data.dailyRequests ?? 0,
        monthlyRequests: data.monthlyRequests ?? 0,
        allowAllModels: data.allowAllModels ?? false,
        cacheHitFree: data.cacheHitFree ?? true,
        highlight: data.highlight ?? false,
        badge: data.badge || '',
      },
    });

    if (data.modelIds?.length) {
      await this.setModels(plan.id, data.modelIds);
    }
    return this.getById(plan.id);
  }

  async update(
    id: string,
    data: Partial<{
      name: string;
      description: string;
      monthlyPrice: number;
      yearlyPrice: number;
      status: Status;
      displayOrder: number;
      planType: string;
      stripePriceIdMonthly: string;
      stripePriceIdYearly: string;
      seatPrice: number;
      includedSeats: number;
      stripeSeatPriceId: string;
      dailyHours: number;
      weeklyHours: number;
      monthlyHours: number;
      monthlyTokens: number;
      monthlyCredit: number;
      dailyRequests: number;
      monthlyRequests: number;
      allowAllModels: boolean;
      cacheHitFree: boolean;
      highlight: boolean;
      badge: string;
      modelIds: string[];
    }>,
  ) {
    await this.getById(id);

    if (data.name) {
      const clash = await this.prisma.plan.findFirst({
        where: { name: data.name, NOT: { id } },
      });
      if (clash) throw new BadRequestException('套餐名称已存在');
    }

    const { modelIds, ...rest } = data;
    await this.prisma.plan.update({
      where: { id },
      data: rest,
    });

    if (modelIds) {
      await this.setModels(id, modelIds);
    }
    return this.getById(id);
  }

  async remove(id: string) {
    await this.getById(id);
    await this.prisma.plan.delete({ where: { id } });
    return { ok: true };
  }

  /** 绑定套餐可用模型 */
  async setModels(planId: string, modelIds: string[]) {
    await this.getById(planId);
    const unique = [...new Set(modelIds.filter(Boolean))];

    if (unique.length) {
      const models = await this.prisma.model.findMany({
        where: { id: { in: unique } },
        select: { id: true },
      });
      if (models.length !== unique.length) {
        throw new BadRequestException('部分模型不存在');
      }
    }

    await this.prisma.$transaction([
      this.prisma.planModel.deleteMany({ where: { planId } }),
      ...(unique.length
        ? [
            this.prisma.planModel.createMany({
              data: unique.map((modelId) => ({ planId, modelId })),
            }),
          ]
        : []),
    ]);

    return this.getById(planId);
  }

  listSubscribers(planId: string) {
    return this.prisma.userPlan.findMany({
      where: { planId },
      orderBy: { createdAt: 'desc' },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            email: true,
            status: true,
          },
        },
        plan: { select: { id: true, name: true } },
      },
    });
  }

  /** 计算订阅结束时间 */
  calcEndTime(start: Date, cycle: BillingCycle): Date {
    const end = new Date(start);
    if (cycle === 'WEEKLY') end.setDate(end.getDate() + 7);
    else if (cycle === 'YEARLY') end.setFullYear(end.getFullYear() + 1);
    else end.setMonth(end.getMonth() + 1);
    return end;
  }

  /**
   * 用户侧购买：已生效同套餐不可再买（管理员分配 / 自动挂 Free 不走此校验）
   */
  async assertNotAlreadySubscribed(userId: string, planId: string) {
    const now = new Date();
    await this.prisma.userPlan.updateMany({
      where: {
        userId,
        status: 'ACTIVE',
        endTime: { lt: now },
      },
      data: { status: 'EXPIRED' },
    });

    const active = await this.prisma.userPlan.findFirst({
      where: { userId, status: 'ACTIVE', planId },
      include: { plan: { select: { name: true } } },
    });
    if (!active) return;

    const name = active.plan?.name || '该套餐';
    const endHint = active.endTime
      ? `（有效期至 ${active.endTime.toLocaleString('zh-CN')}）`
      : '';
    throw new BadRequestException(
      `您已订阅「${name}」${endHint}，有效期内不可重复购买同一套餐。如需更换，请选择其他套餐。`,
    );
  }

  /** 激活/切换用户套餐 */
  async activateForUser(
    userId: string,
    planId: string,
    billingCycle: BillingCycle = 'MONTHLY',
  ) {
    const plan = await this.getById(planId);
    if (plan.status !== Status.ACTIVE) {
      throw new BadRequestException('套餐未启用');
    }

    const now = new Date();
    // 结束当前生效订阅
    await this.prisma.userPlan.updateMany({
      where: { userId, status: 'ACTIVE' },
      data: { status: 'CANCELLED', endTime: now },
    });

    const endTime = this.calcEndTime(now, billingCycle);
    const userPlan = await this.prisma.userPlan.create({
      data: {
        userId,
        planId,
        startTime: now,
        endTime,
        status: 'ACTIVE',
        billingCycle,
      },
      include: {
        plan: { include: planInclude },
      },
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'PLAN_SUBSCRIBE',
        resource: 'plan',
        detail: `plan=${plan.name};cycle=${billingCycle}`,
      },
    });

    return userPlan;
  }

  /** 用户订阅：用账户余额购买（免费套餐不扣费） */
  async subscribe(
    userId: string,
    planId: string,
    billingCycle: BillingCycle = 'MONTHLY',
  ) {
    const plan = await this.getById(planId);
    if (plan.status !== Status.ACTIVE) {
      throw new BadRequestException('套餐未启用');
    }

    await this.assertNotAlreadySubscribed(userId, planId);

    const price =
      billingCycle === 'YEARLY' ? plan.yearlyPrice : plan.monthlyPrice;

    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('用户不存在');

    if (price > 0 && user.balance < price) {
      throw new BadRequestException(
        `余额不足：需要 $${price.toFixed(2)}，当前余额 $${user.balance.toFixed(4)}`,
      );
    }

    let balanceAfter = user.balance;
    if (price > 0) {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: { balance: { decrement: price } },
      });
      balanceAfter = updated.balance;
    }

    const userPlan = await this.activateForUser(userId, planId, billingCycle);

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'PLAN_PURCHASE',
        resource: 'plan',
        detail: `plan=${plan.name};cycle=${billingCycle};amount=${price};balance=${balanceAfter}`,
      },
    });

    return {
      payment: {
        provider: 'balance',
        status: 'succeeded',
        amount: price,
        currency: 'USD',
        message:
          price <= 0
            ? '免费套餐已激活，未扣余额'
            : `已从账户余额扣除 $${price.toFixed(2)}`,
      },
      balance: balanceAfter,
      subscription: userPlan,
    };
  }

  /** 预留：第三方支付；mock/balance 走余额购买 */
  async createCheckout(
    userId: string,
    planId: string,
    billingCycle: BillingCycle = 'MONTHLY',
    provider: 'stripe' | 'paypal' | 'alipay' | 'wechat' | 'mock' | 'balance' = 'balance',
  ) {
    if (
      provider === 'mock' ||
      provider === 'balance' ||
      provider === undefined
    ) {
      return this.subscribe(userId, planId, billingCycle);
    }

    const plan = await this.getById(planId);
    const amount =
      billingCycle === 'YEARLY' ? plan.yearlyPrice : plan.monthlyPrice;

    return {
      payment: {
        provider,
        status: 'pending',
        amount,
        currency: 'USD',
        checkoutUrl: null,
        message: `${provider} 尚未接入，请使用账户余额购买`,
      },
      plan: { id: plan.id, name: plan.name },
      billingCycle,
    };
  }

  /** 惰性过期 + 获取生效订阅 */
  async getActiveUserPlan(userId: string) {
    const now = new Date();
    await this.prisma.userPlan.updateMany({
      where: {
        userId,
        status: 'ACTIVE',
        endTime: { lt: now },
      },
      data: { status: 'EXPIRED' },
    });

    let active = await this.prisma.userPlan.findFirst({
      where: { userId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        plan: { include: planInclude },
      },
    });

    // 无订阅时自动挂 Free（若存在）
    if (!active) {
      const free = await this.prisma.plan.findFirst({
        where: {
          status: Status.ACTIVE,
          OR: [{ name: 'Free' }, { monthlyPrice: 0 }],
        },
        orderBy: { monthlyPrice: 'asc' },
      });
      if (free) {
        active = await this.activateForUser(userId, free.id, 'MONTHLY');
      }
    }

    return active;
  }

  private startOfDay(d = new Date()) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  private startOfWeek(d = new Date()) {
    const x = this.startOfDay(d);
    const day = x.getDay(); // 0=Sun
    const diff = day === 0 ? -6 : 1 - day; // Monday
    x.setDate(x.getDate() + diff);
    return x;
  }

  private startOfMonth(d = new Date()) {
    return new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
  }

  /** 下一天 00:00 */
  private nextDayReset(d = new Date()) {
    const x = this.startOfDay(d);
    x.setDate(x.getDate() + 1);
    return x;
  }

  /** 下周一 00:00（本周额度在此重置） */
  private nextWeekReset(d = new Date()) {
    const start = this.startOfWeek(d);
    const next = new Date(start);
    next.setDate(next.getDate() + 7);
    return next;
  }

  /** 下月 1 日 00:00 */
  private nextMonthReset(d = new Date()) {
    return new Date(d.getFullYear(), d.getMonth() + 1, 1, 0, 0, 0, 0);
  }

  private hoursFromMs(ms: number) {
    return ms / 3_600_000;
  }

  private formatHours(h: number) {
    if (!Number.isFinite(h) || h < 0) return '0分钟';
    const totalMin = Math.floor(h * 60);
    const hh = Math.floor(totalMin / 60);
    const mm = totalMin % 60;
    if (hh <= 0) return `${mm}分钟`;
    if (mm === 0) return `${hh}小时`;
    return `${hh}小时${mm}分钟`;
  }

  private formatTokens(n: number) {
    if (n >= 1_000_000) {
      const v = n / 1_000_000;
      return `${Number.isInteger(v) ? v : v.toFixed(1)}M`;
    }
    if (n >= 1000) return `${Math.round(n / 1000)}K`;
    return String(Math.round(n));
  }

  private formatUsd(n: number) {
    if (!Number.isFinite(n) || n <= 0) return '$0.00';
    if (n < 0.01) return `$${n.toFixed(4)}`;
    return `$${n.toFixed(2)}`;
  }

  /** Token → 美元估算（按套餐模型均价 $/1M，无模型时用 1.0） */
  private async estimateUsdPerMillion(plan: {
    allowAllModels: boolean;
    models: Array<{
      model?: {
        inputPrice?: number | null;
        outputPrice?: number | null;
        price?: number | null;
      } | null;
    }>;
  }) {
    const prices: number[] = [];
    for (const row of plan.models || []) {
      const m = row.model;
      if (!m) continue;
      const out = m.outputPrice ?? m.price ?? 0;
      const inn = m.inputPrice ?? out;
      const avg = (Number(inn) + Number(out)) / 2;
      if (avg > 0) prices.push(avg);
    }
    if (!prices.length && plan.allowAllModels) {
      const all = await this.prisma.model.findMany({
        where: { enabled: true },
        select: { inputPrice: true, outputPrice: true, price: true },
        take: 50,
      });
      for (const m of all) {
        const out = m.outputPrice ?? m.price ?? 0;
        const inn = m.inputPrice ?? out;
        const avg = (Number(inn) + Number(out)) / 2;
        if (avg > 0) prices.push(avg);
      }
    }
    if (!prices.length) return 1; // 默认 $1 / 1M tokens
    return prices.reduce((a, b) => a + b, 0) / prices.length;
  }

  private tokensToUsd(tokens: number, usdPerMillion: number) {
    return (tokens / 1_000_000) * usdPerMillion;
  }

  private quotaBar(
    used: number,
    limit: number,
    unlimited: boolean,
  ): { used: number; limit: number | null; remaining: number | null; percent: number } {
    if (unlimited || limit <= 0) {
      return { used, limit: null, remaining: null, percent: 0 };
    }
    const remaining = Math.max(0, limit - used);
    const percent = Math.min(100, Math.round((used / limit) * 100));
    return { used, limit, remaining, percent };
  }

  /** 聚合用户在时间窗内的用量 */
  private async aggregateUsage(userId: string, from: Date) {
    const rows = await this.prisma.planUsageLog.aggregate({
      where: { userId, createdAt: { gte: from } },
      _sum: { tokens: true, durationMs: true, cost: true },
      _count: { _all: true },
    });
    return {
      tokens: rows._sum.tokens || 0,
      durationMs: rows._sum.durationMs || 0,
      cost: rows._sum.cost || 0,
      requests: rows._count._all || 0,
    };
  }

  /** 本月用户侧 AI 消费（UsageLog.cost，含余额/套餐模式） */
  private async monthSpendUsd(userId: string, from?: Date) {
    const since = from || this.startOfMonth(new Date());
    const agg = await this.prisma.usageLog.aggregate({
      where: {
        userId,
        success: true,
        createdAt: { gte: since },
      },
      _sum: { cost: true },
      _count: { _all: true },
      _avg: { cost: true },
    });
    return {
      cost: Number(agg._sum.cost || 0),
      requests: agg._count._all || 0,
      avgCost: Number(agg._avg.cost || 0),
    };
  }

  private creditStatus(remainingRatio: number): {
    level: 'healthy' | 'normal' | 'low' | 'critical';
    label: string;
  } {
    if (remainingRatio >= 0.9) return { level: 'healthy', label: '额度充足' };
    if (remainingRatio >= 0.3) return { level: 'normal', label: '正常使用' };
    if (remainingRatio >= 0.1) return { level: 'low', label: '即将不足' };
    return { level: 'critical', label: '建议充值或升级' };
  }

  private buildCreditView(params: {
    monthlyCredit: number;
    monthlyTokens: number;
    monthTokensUsed: number;
    usdPerMillion: number;
    monthSpend: { cost: number; requests: number; avgCost: number };
    topUpBalance: number;
    resetAt: Date;
  }) {
    let total = Number(params.monthlyCredit || 0);
    let used = Number(params.monthSpend.cost || 0);
    let source: 'monthly_credit' | 'token_estimate' | 'topup_only' = 'monthly_credit';

    if (total <= 0 && params.monthlyTokens > 0) {
      total = this.tokensToUsd(params.monthlyTokens, params.usdPerMillion);
      used = this.tokensToUsd(params.monthTokensUsed, params.usdPerMillion);
      source = 'token_estimate';
    }

    const unlimited = total <= 0;
    const remainingPlan = unlimited ? null : Math.max(0, total - used);
    const remainingRatio = unlimited
      ? 1
      : total > 0
        ? Math.max(0, Math.min(1, (remainingPlan || 0) / total))
        : 0;
    const remainingPercent = Math.round(remainingRatio * 100);
    const status = unlimited
      ? { level: 'healthy' as const, label: '不限额度' }
      : this.creditStatus(remainingRatio);

    const avg = params.monthSpend.avgCost > 0
      ? params.monthSpend.avgCost
      : this.tokensToUsd(1500, params.usdPerMillion) || 0.01;
    const pool =
      (remainingPlan == null ? params.topUpBalance : remainingPlan + params.topUpBalance) || 0;
    const estimatedRequestsLeft =
      avg > 0 ? Math.max(0, Math.floor(pool / avg)) : null;

    return {
      currency: 'USD',
      unlimited,
      source,
      total: unlimited ? null : total,
      used: unlimited ? used : Math.min(used, total),
      remaining: remainingPlan,
      remainingPercent,
      usedPercent: unlimited ? 0 : Math.min(100, Math.round((used / Math.max(total, 1e-9)) * 100)),
      topUpBalance: params.topUpBalance,
      effectiveRemaining: unlimited
        ? params.topUpBalance
        : (remainingPlan || 0) + params.topUpBalance,
      status: status.level,
      statusLabel: status.label,
      resetAt: params.resetAt.toISOString(),
      estimatedRequestsLeft,
      labels: {
        total: unlimited ? '不限' : this.formatUsd(total),
        used: this.formatUsd(used),
        remaining: unlimited
          ? '不限'
          : this.formatUsd(remainingPlan || 0),
        topUp: this.formatUsd(params.topUpBalance),
        pair: unlimited
          ? '不限'
          : `${this.formatUsd(remainingPlan || 0)} / ${this.formatUsd(total)}`,
      },
      note: 'AI 额度会根据不同模型实际使用量自动扣除（GPT / Claude / Gemini 等按模型成本计价）。',
    };
  }

  /** 用户中心：当前套餐 + 进度条友好额度 */
  async getMyPlanStatus(userId: string) {
    const active = await this.getActiveUserPlan(userId);
    if (!active) {
      return {
        hasPlan: false,
        plan: null,
        usage: null,
        remaining: null,
        quotas: [],
        resets: null,
      };
    }

    const plan = active.plan as typeof active.plan & { dailyHours?: number; monthlyCredit?: number };
    const dailyHoursLimit = Number((plan as { dailyHours?: number }).dailyHours || 0);
    const monthlyCredit = Number((plan as { monthlyCredit?: number }).monthlyCredit || 0);
    const now = new Date();
    const [week, month, day, monthSpend, userRow] = await Promise.all([
      this.aggregateUsage(userId, this.startOfWeek(now)),
      this.aggregateUsage(userId, this.startOfMonth(now)),
      this.aggregateUsage(userId, this.startOfDay(now)),
      this.monthSpendUsd(userId, this.startOfMonth(now)),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { balance: true },
      }),
    ]);

    const dayHoursUsed = this.hoursFromMs(day.durationMs);
    const weekHoursUsed = this.hoursFromMs(week.durationMs);
    const monthHoursUsed = this.hoursFromMs(month.durationMs);
    const usdPerMillion = await this.estimateUsdPerMillion(plan);

    const resetDaily = this.nextDayReset(now);
    const resetWeekly = this.nextWeekReset(now);
    const resetMonthly = this.nextMonthReset(now);

    const credit = this.buildCreditView({
      monthlyCredit,
      monthlyTokens: plan.monthlyTokens,
      monthTokensUsed: month.tokens,
      usdPerMillion,
      monthSpend,
      topUpBalance: Number(userRow?.balance || 0),
      resetAt: resetMonthly,
    });

    const resets = {
      dailyAt: resetDaily.toISOString(),
      weeklyAt: resetWeekly.toISOString(),
      monthlyAt: resetMonthly.toISOString(),
      dailyHint: `每天 00:00 重置（下次 ${resetDaily.toLocaleString('zh-CN')}）`,
      weeklyHint: `每周一 00:00 重置（下次 ${resetWeekly.toLocaleString('zh-CN')}）`,
      monthlyHint: `每月 1 日 00:00 重置（下次 ${resetMonthly.toLocaleString('zh-CN')}）`,
      note: 'AI Credit 按月重置；时长/次数额度仍按各自周期清零。',
    };

    const mkHours = (
      key: string,
      title: string,
      usedH: number,
      limitH: number,
      resetAt: Date,
      resetHint: string,
    ) => {
      const bar = this.quotaBar(usedH, limitH, limitH <= 0);
      return {
        key,
        title,
        kind: 'hours' as const,
        ...bar,
        usedLabel: this.formatHours(usedH),
        limitLabel: limitH > 0 ? this.formatHours(limitH) : '不限',
        remainingLabel:
          limitH > 0 ? this.formatHours(Math.max(0, limitH - usedH)) : '不限',
        resetAt: resetAt.toISOString(),
        resetHint,
      };
    };

    const mkCount = (
      key: string,
      title: string,
      used: number,
      limit: number,
      resetAt: Date,
      resetHint: string,
      kind: 'tokens' | 'requests',
    ) => {
      const bar = this.quotaBar(used, limit, limit <= 0);
      const isTokens = kind === 'tokens';
      return {
        key,
        title,
        kind,
        ...bar,
        usedLabel: isTokens ? this.formatTokens(used) : `${used} 次`,
        limitLabel: limit > 0 ? (isTokens ? this.formatTokens(limit) : `${limit} 次`) : '不限',
        remainingLabel:
          limit > 0
            ? isTokens
              ? this.formatTokens(Math.max(0, limit - used))
              : `${Math.max(0, limit - used)} 次`
            : '不限',
        usedUsd: isTokens ? this.tokensToUsd(used, usdPerMillion) : null,
        remainingUsd:
          isTokens && limit > 0
            ? this.tokensToUsd(Math.max(0, limit - used), usdPerMillion)
            : isTokens
              ? null
              : null,
        limitUsd:
          isTokens && limit > 0
            ? this.tokensToUsd(limit, usdPerMillion)
            : null,
        usedUsdLabel: isTokens ? this.formatUsd(this.tokensToUsd(used, usdPerMillion)) : null,
        remainingUsdLabel:
          isTokens && limit > 0
            ? this.formatUsd(this.tokensToUsd(Math.max(0, limit - used), usdPerMillion))
            : isTokens
              ? '不限'
              : null,
        limitUsdLabel:
          isTokens && limit > 0
            ? this.formatUsd(this.tokensToUsd(limit, usdPerMillion))
            : isTokens
              ? '不限'
              : null,
        usdPerMillion,
        resetAt: resetAt.toISOString(),
        resetHint,
      };
    };

    const quotas = [
      mkHours(
        'dailyHours',
        '今日可用时长',
        dayHoursUsed,
        dailyHoursLimit,
        resetDaily,
        resets.dailyHint,
      ),
      mkHours(
        'weeklyHours',
        '本周可用时长',
        weekHoursUsed,
        plan.weeklyHours,
        resetWeekly,
        resets.weeklyHint,
      ),
      mkHours(
        'monthlyHours',
        '本月可用时长',
        monthHoursUsed,
        plan.monthlyHours,
        resetMonthly,
        resets.monthlyHint,
      ),
      mkCount(
        'monthlyTokens',
        '本月 Token 额度（内部）',
        month.tokens,
        plan.monthlyTokens,
        resetMonthly,
        resets.monthlyHint,
        'tokens',
      ),
      // AI Credit 主额度条（用户侧优先展示；percent=剩余占比）
      ...(credit.unlimited
        ? []
        : [
            {
              key: 'monthlyCredit',
              title: 'AI 余额额度',
              kind: 'credit' as const,
              used: credit.used,
              limit: credit.total,
              remaining: credit.remaining,
              percent: credit.remainingPercent,
              usedLabel: credit.labels.used,
              limitLabel: credit.labels.total,
              remainingLabel: credit.labels.remaining,
              usedUsd: credit.used,
              remainingUsd: credit.remaining,
              limitUsd: credit.total,
              usedUsdLabel: credit.labels.used,
              remainingUsdLabel: credit.labels.remaining,
              limitUsdLabel: credit.labels.total,
              usdPerMillion,
              resetAt: resetMonthly.toISOString(),
              resetHint: resets.monthlyHint,
              status: credit.status,
              statusLabel: credit.statusLabel,
            },
          ]),
      mkCount(
        'dailyRequests',
        '今日请求次数',
        day.requests,
        plan.dailyRequests,
        resetDaily,
        resets.dailyHint,
        'requests',
      ),
      mkCount(
        'monthlyRequests',
        '本月请求次数',
        month.requests,
        plan.monthlyRequests,
        resetMonthly,
        resets.monthlyHint,
        'requests',
      ),
    ];

    // credit 条优先；Token 条在已配置 monthlyCredit 时降级隐藏由前端过滤
    const quotasOrdered = [
      ...quotas.filter((q) => q.key === 'monthlyCredit'),
      ...quotas.filter((q) => q.key !== 'monthlyCredit' && q.key !== 'monthlyTokens'),
      ...quotas.filter((q) => q.key === 'monthlyTokens' && monthlyCredit <= 0),
    ];

    const remaining = {
      dailyHours:
        dailyHoursLimit > 0 ? Math.max(0, dailyHoursLimit - dayHoursUsed) : null,
      weeklyHours:
        plan.weeklyHours > 0 ? Math.max(0, plan.weeklyHours - weekHoursUsed) : null,
      monthlyHours:
        plan.monthlyHours > 0 ? Math.max(0, plan.monthlyHours - monthHoursUsed) : null,
      monthlyTokens:
        plan.monthlyTokens > 0 ? Math.max(0, plan.monthlyTokens - month.tokens) : null,
      monthlyCredit: credit.remaining,
      dailyRequests:
        plan.dailyRequests > 0 ? Math.max(0, plan.dailyRequests - day.requests) : null,
      monthlyRequests:
        plan.monthlyRequests > 0
          ? Math.max(0, plan.monthlyRequests - month.requests)
          : null,
      dailyHoursLabel:
        dailyHoursLimit > 0
          ? this.formatHours(Math.max(0, dailyHoursLimit - dayHoursUsed))
          : '不限',
      weeklyHoursLabel:
        plan.weeklyHours > 0
          ? this.formatHours(Math.max(0, plan.weeklyHours - weekHoursUsed))
          : '不限',
      monthlyHoursLabel:
        plan.monthlyHours > 0
          ? this.formatHours(Math.max(0, plan.monthlyHours - monthHoursUsed))
          : '不限',
      monthlyTokensLabel:
        plan.monthlyTokens > 0
          ? this.formatTokens(Math.max(0, plan.monthlyTokens - month.tokens))
          : '不限',
      monthlyTokensUsdLabel:
        plan.monthlyTokens > 0
          ? this.formatUsd(
              this.tokensToUsd(
                Math.max(0, plan.monthlyTokens - month.tokens),
                usdPerMillion,
              ),
            )
          : '不限',
      monthlyCreditLabel: credit.labels.remaining,
    };

    return {
      hasPlan: true,
      subscription: {
        id: active.id,
        status: active.status,
        billingCycle: active.billingCycle,
        startTime: active.startTime,
        endTime: active.endTime,
      },
      plan: {
        id: plan.id,
        name: plan.name,
        description: plan.description,
        monthlyPrice: plan.monthlyPrice,
        yearlyPrice: plan.yearlyPrice,
        dailyHours: dailyHoursLimit,
        weeklyHours: plan.weeklyHours,
        monthlyHours: plan.monthlyHours,
        monthlyTokens: plan.monthlyTokens,
        monthlyCredit,
        dailyRequests: plan.dailyRequests,
        monthlyRequests: plan.monthlyRequests,
        allowAllModels: plan.allowAllModels,
        badge: plan.badge,
        models: plan.models.map((m) => m.model),
      },
      usage: {
        week: { ...week, hours: weekHoursUsed },
        month: { ...month, hours: monthHoursUsed, cost: monthSpend.cost },
        day: { ...day, hours: dayHoursUsed },
      },
      remaining,
      quotas: quotasOrdered,
      credit,
      resets,
      estimate: {
        usdPerMillion,
        note: '费用按模型 input/output 单价（USD / 1M Tokens）计算；用户仅见消费金额',
      },
    };
  }

  /** 套餐拒绝：透传 OpenAI 风格 error 对象 */
  private deny(message: string): never {
    throw new HttpException(
      {
        error: {
          message,
          type: 'plan_error',
          code: 403,
        },
      },
      HttpStatus.FORBIDDEN,
    );
  }

  /**
   * API 调用前：按 billingMode 校验
   * - BALANCE：不校验套餐，走余额（个人 balance；workspace Key 仍可用余额模式但推荐 PLAN）
   * - PLAN：模型权限 + 额度
   * - workspaceId：走工作空间套餐与 WorkspaceUsage，与个人隔离
   * skipQuota=true 时仅校验模型权限（缓存命中且 cacheHitFree 用）
   */
  async assertAccess(
    userId: string,
    modelId: string,
    modelName: string,
    options?: {
      skipQuota?: boolean;
      billingMode?: string;
      workspaceId?: string | null;
    },
  ) {
    const billingMode =
      options?.billingMode === 'PLAN' ? 'PLAN' : 'BALANCE';
    const workspaceId = options?.workspaceId?.trim() || '';

    // 余额模式：无需套餐
    if (billingMode === 'BALANCE') {
      return {
        userPlanId: undefined as string | undefined,
        planId: undefined as string | undefined,
        planName: '',
        cacheHitFree: false,
        billingMode: 'BALANCE' as const,
        workspaceId: workspaceId || undefined,
      };
    }

    // ── Workspace 套餐路径 ──
    if (workspaceId) {
      const ws = await this.prisma.workspace.findFirst({
        where: { id: workspaceId, softDeletedAt: null },
        include: {
          plan: {
            include: {
              models: { include: { model: { select: { id: true, name: true } } } },
            },
          },
        },
      });
      if (!ws) {
        this.deny('工作空间不存在或已删除');
      }
      if (!ws.planId || !ws.plan) {
        this.deny('工作空间未绑定套餐，请联系管理员');
      }
      const plan = ws.plan;
      if (plan.status !== Status.ACTIVE) {
        this.deny('工作空间套餐已禁用');
      }
      if (!plan.allowAllModels) {
        const ok = plan.models.some(
          (m) => m.modelId === modelId || m.model?.name === modelName,
        );
        if (!ok) {
          this.deny('工作空间套餐不支持该模型');
        }
      }
      if (!options?.skipQuota) {
        const sinceMonth = this.startOfMonth(new Date());
        const sinceDay = this.startOfDay(new Date());
        const [monthAgg, dayAgg] = await Promise.all([
          this.prisma.workspaceUsage.aggregate({
            where: { workspaceId, createdAt: { gte: sinceMonth } },
            _sum: { tokens: true, requests: true, cost: true },
          }),
          this.prisma.workspaceUsage.aggregate({
            where: { workspaceId, createdAt: { gte: sinceDay } },
            _sum: { tokens: true, requests: true },
          }),
        ]);
        const monthTokens = monthAgg._sum?.tokens || 0;
        const monthRequests = monthAgg._sum?.requests || 0;
        const dayRequests = dayAgg._sum?.requests || 0;
        if (plan.monthlyTokens > 0 && monthTokens >= plan.monthlyTokens) {
          this.deny('工作空间月 Token 额度已用尽');
        }
        const monthlyCredit = Number((plan as { monthlyCredit?: number }).monthlyCredit || 0);
        if (monthlyCredit > 0) {
          const usedCost = Number(monthAgg._sum?.cost || 0);
          if (usedCost >= monthlyCredit) {
            const soft = this.settings.getBool('credit_allow_overdraft', false);
            if (!soft) {
              this.deny('AI额度不足，请升级套餐。');
            }
          }
        }
        if (plan.dailyRequests > 0 && dayRequests >= plan.dailyRequests) {
          this.deny('工作空间日请求额度已用尽');
        }
        if (plan.monthlyRequests > 0 && monthRequests >= plan.monthlyRequests) {
          this.deny('工作空间月请求额度已用尽');
        }
      }
      return {
        userPlanId: undefined as string | undefined,
        planId: plan.id,
        planName: plan.name,
        cacheHitFree: plan.cacheHitFree !== false,
        billingMode: 'PLAN' as const,
        workspaceId,
      };
    }

    // ── 个人套餐路径 ──
    const active = await this.getActiveUserPlan(userId);
    if (!active) {
      this.deny('当前 Key 使用套餐计费，但未订阅套餐。请订阅套餐或改用余额计费 Key。');
    }

    const plan = active.plan as typeof active.plan & {
      dailyHours?: number;
      cacheHitFree?: boolean;
    };
    if (plan.status !== Status.ACTIVE) {
      this.deny('Your plan is disabled');
    }

    if (!plan.allowAllModels) {
      const ok = plan.models.some(
        (m) => m.modelId === modelId || m.model?.name === modelName,
      );
      if (!ok) {
        this.deny('Your plan does not support this model');
      }
    }

    if (!options?.skipQuota) {
      const now = new Date();
      const [week, month, day] = await Promise.all([
        this.aggregateUsage(userId, this.startOfWeek(now)),
        this.aggregateUsage(userId, this.startOfMonth(now)),
        this.aggregateUsage(userId, this.startOfDay(now)),
      ]);

      const dailyHoursLimit = Number(plan.dailyHours || 0);
      if (dailyHoursLimit > 0 && this.hoursFromMs(day.durationMs) >= dailyHoursLimit) {
        this.deny('Daily hour quota exceeded');
      }
      if (plan.weeklyHours > 0 && this.hoursFromMs(week.durationMs) >= plan.weeklyHours) {
        this.deny('Weekly hour quota exceeded');
      }
      if (plan.monthlyHours > 0 && this.hoursFromMs(month.durationMs) >= plan.monthlyHours) {
        this.deny('Monthly hour quota exceeded');
      }
      if (plan.monthlyTokens > 0 && month.tokens >= plan.monthlyTokens) {
        this.deny('Monthly token quota exceeded');
      }
      const monthlyCredit = Number((plan as { monthlyCredit?: number }).monthlyCredit || 0);
      if (monthlyCredit > 0) {
        const spend = await this.monthSpendUsd(userId, this.startOfMonth(now));
        if (spend.cost >= monthlyCredit) {
          const soft = this.settings.getBool('credit_allow_overdraft', false);
          if (!soft) {
            this.deny('AI额度不足，请升级套餐。');
          }
        }
      }
      if (plan.dailyRequests > 0 && day.requests >= plan.dailyRequests) {
        this.deny('Daily request quota exceeded');
      }
      if (plan.monthlyRequests > 0 && month.requests >= plan.monthlyRequests) {
        this.deny('Monthly request quota exceeded');
      }
    }

    return {
      userPlanId: active.id,
      planId: plan.id,
      planName: plan.name,
      cacheHitFree: plan.cacheHitFree !== false,
      billingMode: 'PLAN' as const,
      workspaceId: undefined as string | undefined,
    };
  }

  /** 成功调用后写套餐用量（个人 PlanUsageLog 或 WorkspaceUsage） */
  async recordUsage(params: {
    userId: string;
    planId: string;
    modelId?: string;
    modelName: string;
    tokens: number;
    durationMs: number;
    cost?: number;
    workspaceId?: string | null;
  }) {
    if (params.workspaceId) {
      return this.prisma.workspaceUsage.create({
        data: {
          workspaceId: params.workspaceId,
          userId: params.userId,
          modelId: params.modelId || '',
          modelName: params.modelName,
          tokens: Math.max(0, params.tokens || 0),
          cost: Math.max(0, Number(params.cost || 0)),
          requests: 1,
        },
      });
    }
    if (!params.planId) return;
    return this.prisma.planUsageLog.create({
      data: {
        userId: params.userId,
        planId: params.planId,
        modelId: params.modelId || '',
        modelName: params.modelName,
        tokens: Math.max(0, params.tokens || 0),
        cost: Math.max(0, Number(params.cost || 0)),
        durationMs: Math.max(0, params.durationMs || 0),
      },
    });
  }
}