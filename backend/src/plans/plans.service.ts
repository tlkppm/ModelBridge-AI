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
import {
  buildLimitFeatures,
  CACHE_BILLING_MODES,
  limitsToCompatQuotaItems,
  limitsToLegacyColumns,
  MODEL_ACCESS_MODES,
  nextResetAt,
  normalizeCacheBilling,
  normalizeLimitInputs,
  normalizeModelAccessMode,
  parseGroupKeys,
  periodWindow,
  PLAN_LIMIT_CATALOG,
  PLAN_LIMIT_TEMPLATES,
  PLAN_QUOTA_CATALOG,
  PLAN_QUOTA_TEMPLATES,
  PLAN_RESET_TYPES,
  resolveLimitFromRows,
  resolveQuotaLimit,
  type CacheBillingMode,
  type NormalizedPlanLimit,
  type NormalizedPlanQuota,
  type PlanLimitInput,
  type PlanLimitType,
  type PlanQuotaInput,
  type PlanQuotaType,
} from './plan-quota';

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
          imagePrice: true,
          audioPrice: true,
        },
      },
    },
  },
  quotaItems: { orderBy: { sortOrder: 'asc' as const } },
  limits: { orderBy: { sortOrder: 'asc' as const } },
  _count: { select: { userPlans: true } },
} satisfies Prisma.PlanInclude;

@Injectable()
export class PlansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** 公开：启用中的套餐 */
  async listPublic() {
    const rows = await this.prisma.plan.findMany({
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
        quotaItems: { orderBy: { sortOrder: 'asc' } },
        limits: { orderBy: { sortOrder: 'asc' } },
      },
    });
    return rows.map((p) => this.decoratePlan(p));
  }

  /** 管理端：全部套餐 */
  async listAdmin() {
    const rows = await this.prisma.plan.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      include: planInclude,
    });
    return rows.map((p) => this.decoratePlan(p));
  }

  listQuotaCatalog() {
    return {
      catalog: PLAN_LIMIT_CATALOG,
      quotaCatalog: PLAN_QUOTA_CATALOG,
      resetTypes: PLAN_RESET_TYPES,
      modelAccessModes: MODEL_ACCESS_MODES,
      cacheBillingModes: CACHE_BILLING_MODES,
      templates: Object.values(PLAN_LIMIT_TEMPLATES),
      legacyTemplates: Object.values(PLAN_QUOTA_TEMPLATES),
    };
  }

  async getById(id: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id },
      include: planInclude,
    });
    if (!plan) throw new NotFoundException('套餐不存在');
    return this.decoratePlan(plan);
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
    modelAccessMode?: string;
    modelGroupKeys?: string[] | string;
    cacheHitFree?: boolean;
    cacheBilling?: string;
    cacheDiscount?: number;
    highlight?: boolean;
    badge?: string;
    modelIds?: string[];
    quotaItems?: PlanQuotaInput[];
    limits?: PlanLimitInput[];
  }) {
    const exists = await this.prisma.plan.findUnique({ where: { name: data.name } });
    if (exists) throw new BadRequestException('套餐名称已存在');

    const limits = normalizeLimitInputs(data.limits, {
      monthlyCredit: data.monthlyCredit,
      monthlyTokens: 0,
      dailyRequests: data.dailyRequests,
      monthlyRequests: data.monthlyRequests,
      dailyHours: data.dailyHours,
      weeklyHours: data.weeklyHours,
      monthlyHours: data.monthlyHours,
    }, data.quotaItems);
    const cols = limitsToLegacyColumns(limits);
    const modelAccessMode = normalizeModelAccessMode(
      data.modelAccessMode,
      data.allowAllModels,
    );
    const cacheBilling = normalizeCacheBilling(data.cacheBilling, data.cacheHitFree);
    const cacheDiscount = Math.min(1, Math.max(0, Number(data.cacheDiscount ?? 0.5)));
    const groupKeys = this.serializeGroupKeys(data.modelGroupKeys);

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
        dailyHours: cols.dailyHours,
        weeklyHours: cols.weeklyHours,
        monthlyHours: cols.monthlyHours,
        monthlyTokens: 0,
        monthlyCredit: cols.monthlyCredit,
        dailyRequests: cols.dailyRequests,
        monthlyRequests: cols.monthlyRequests,
        modelAccessMode,
        modelGroupKeys: groupKeys,
        allowAllModels: modelAccessMode === 'ALL',
        cacheBilling,
        cacheDiscount,
        cacheHitFree: cacheBilling === 'FREE_ON_HIT',
        highlight: data.highlight ?? false,
        badge: data.badge || '',
      },
    });

    await this.replaceLimits(plan.id, limits);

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
      modelAccessMode: string;
      modelGroupKeys: string[] | string;
      cacheHitFree: boolean;
      cacheBilling: string;
      cacheDiscount: number;
      highlight: boolean;
      badge: string;
      modelIds: string[];
      quotaItems: PlanQuotaInput[];
      limits: PlanLimitInput[];
    }>,
  ) {
    await this.getById(id);

    if (data.name) {
      const clash = await this.prisma.plan.findFirst({
        where: { name: data.name, NOT: { id } },
      });
      if (clash) throw new BadRequestException('套餐名称已存在');
    }

    const {
      modelIds,
      quotaItems,
      limits: limitInputs,
      modelGroupKeys,
      modelAccessMode,
      cacheBilling,
      cacheDiscount,
      cacheHitFree,
      allowAllModels,
      ...rest
    } = data;
    const patch: Record<string, unknown> = { ...rest };
    delete patch.monthlyTokens;

    if (modelAccessMode != null || allowAllModels != null) {
      const mode = normalizeModelAccessMode(modelAccessMode, allowAllModels);
      patch.modelAccessMode = mode;
      patch.allowAllModels = mode === 'ALL';
    }
    if (modelGroupKeys != null) {
      patch.modelGroupKeys = this.serializeGroupKeys(modelGroupKeys);
    }
    if (cacheBilling != null || cacheHitFree != null) {
      const billing = normalizeCacheBilling(cacheBilling, cacheHitFree);
      patch.cacheBilling = billing;
      patch.cacheHitFree = billing === 'FREE_ON_HIT';
    }
    if (cacheDiscount != null) {
      patch.cacheDiscount = Math.min(1, Math.max(0, Number(cacheDiscount)));
    }

    if (limitInputs || quotaItems) {
      const limits = normalizeLimitInputs(limitInputs, rest as any, quotaItems);
      const cols = limitsToLegacyColumns(limits);
      Object.assign(patch, { ...cols, monthlyTokens: 0 });
      await this.replaceLimits(id, limits);
    } else if (
      data.monthlyCredit != null ||
      data.dailyRequests != null ||
      data.monthlyRequests != null
    ) {
      const current = await this.prisma.plan.findUnique({
        where: { id },
        include: { limits: true, quotaItems: true },
      });
      const limits = normalizeLimitInputs(
        (current?.limits || []).map((l) => ({
          id: l.id,
          limitType: l.limitType,
          value: l.value,
          unit: l.unit,
          resetType: l.resetType,
          resetTime: l.resetTime,
          startAt: l.startAt,
          endAt: l.endAt,
          enabled: l.enabled,
          sortOrder: l.sortOrder,
          meta: l.meta,
        })),
        {
          monthlyCredit: data.monthlyCredit ?? current?.monthlyCredit,
          monthlyTokens: 0,
          dailyRequests: data.dailyRequests ?? current?.dailyRequests,
          monthlyRequests: data.monthlyRequests ?? current?.monthlyRequests,
        },
      );
      if (data.monthlyCredit != null) {
        const hit = limits.find((l) => l.limitType === 'CREDIT');
        if (hit) {
          hit.value = Number(data.monthlyCredit);
          hit.enabled = true;
        } else {
          limits.push(
            ...normalizeLimitInputs(null, { monthlyCredit: data.monthlyCredit }),
          );
        }
      }
      const cols = limitsToLegacyColumns(limits);
      Object.assign(patch, { ...cols, monthlyTokens: 0 });
      await this.replaceLimits(id, limits);
    }

    if (Object.keys(patch).length) {
      await this.prisma.plan.update({
        where: { id },
        data: patch,
      });
    }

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

  /** 管理员额度覆盖（有效期内叠加到套餐限额） */
  async getQuotaBonuses(userId: string): Promise<Record<string, number>> {
    const now = new Date();
    try {
      const rows = await this.prisma.userQuotaOverride.findMany({
        where: {
          userId,
          OR: [{ expireTime: null }, { expireTime: { gt: now } }],
        },
        select: { quotaType: true, amount: true },
      });
      const map: Record<string, number> = {};
      for (const r of rows) {
        map[r.quotaType] = (map[r.quotaType] || 0) + Number(r.amount || 0);
      }
      return map;
    } catch {
      return {};
    }
  }

  private applyBonus(base: number, bonus: number) {
    if (base <= 0) {
      return bonus > 0 ? bonus : 0;
    }
    return Math.max(0, base + bonus);
  }

  private serializeGroupKeys(raw?: string[] | string | null) {
    if (raw == null) return '[]';
    if (Array.isArray(raw)) {
      return JSON.stringify(raw.map((x) => String(x).trim()).filter(Boolean));
    }
    const keys = parseGroupKeys(raw);
    return JSON.stringify(keys);
  }

  private decoratePlan<T extends Record<string, any>>(plan: T) {
    const rawLimits = Array.isArray(plan.limits) ? plan.limits : [];
    const limits =
      rawLimits.length > 0
        ? normalizeLimitInputs(
            rawLimits.map((l: any) => ({
              id: l.id,
              limitType: l.limitType,
              value: l.value,
              unit: l.unit,
              resetType: l.resetType,
              resetTime: l.resetTime,
              startAt: l.startAt,
              endAt: l.endAt,
              enabled: l.enabled,
              sortOrder: l.sortOrder,
              meta: l.meta,
            })),
          )
        : normalizeLimitInputs(null, {
            monthlyCredit: plan.monthlyCredit,
            dailyRequests: plan.dailyRequests,
            monthlyRequests: plan.monthlyRequests,
          }, plan.quotaItems);

    const enabledLimits = limits.filter((l) => l.enabled);
    const features = buildLimitFeatures(enabledLimits);
    const quotaItems = limitsToCompatQuotaItems(limits);
    const modelAccessMode = normalizeModelAccessMode(
      plan.modelAccessMode,
      plan.allowAllModels,
    );
    const cacheBilling = normalizeCacheBilling(plan.cacheBilling, plan.cacheHitFree);
    const modelGroupKeys = parseGroupKeys(plan.modelGroupKeys);

    return {
      ...plan,
      monthlyTokens: 0,
      modelAccessMode,
      modelGroupKeys,
      cacheBilling,
      cacheDiscount: Number(plan.cacheDiscount ?? 0.5),
      cacheHitFree: cacheBilling === 'FREE_ON_HIT',
      allowAllModels: modelAccessMode === 'ALL',
      limits: limits.map((l) => ({
        ...l,
        startAt: l.startAt?.toISOString?.() ?? l.startAt,
        endAt: l.endAt?.toISOString?.() ?? l.endAt,
      })),
      enabledLimits: enabledLimits.map((l) => ({
        ...l,
        startAt: l.startAt?.toISOString?.() ?? l.startAt,
        endAt: l.endAt?.toISOString?.() ?? l.endAt,
      })),
      quotaItems,
      quotaFeatures: features,
      limitFeatures: features,
    };
  }

  private async replaceLimits(planId: string, limits: NormalizedPlanLimit[]) {
    const quotas = limitsToCompatQuotaItems(limits);
    await this.prisma.$transaction([
      this.prisma.planLimit.deleteMany({ where: { planId } }),
      ...(limits.length
        ? [
            this.prisma.planLimit.createMany({
              data: limits.map((l) => ({
                planId,
                limitType: l.limitType,
                value: l.value,
                unit: l.unit,
                resetType: l.resetType,
                resetTime: l.resetTime || '',
                startAt: l.startAt,
                endAt: l.endAt,
                enabled: l.enabled,
                sortOrder: l.sortOrder,
                meta: l.meta || '{}',
              })),
            }),
          ]
        : []),
      this.prisma.planQuotaItem.deleteMany({ where: { planId } }),
      ...(quotas.length
        ? [
            this.prisma.planQuotaItem.createMany({
              data: quotas.map((q) => ({
                planId,
                quotaType: q.quotaType,
                enabled: q.enabled,
                limitValue: q.limitValue,
                unit: q.unit,
                resetCycle: q.resetCycle,
                sortOrder: q.sortOrder,
              })),
            }),
          ]
        : []),
    ]);
  }

  private async replaceQuotaItems(planId: string, quotas: NormalizedPlanQuota[]) {
    const limits = normalizeLimitInputs(
      null,
      undefined,
      quotas.map((q) => ({
        quotaType: q.quotaType,
        enabled: q.enabled,
        limitValue: q.limitValue,
        unit: q.unit,
        resetCycle: q.resetCycle,
        sortOrder: q.sortOrder,
      })),
    );
    await this.replaceLimits(planId, limits);
  }

  private planLimitRows(plan: {
    limits?: Array<{ limitType: string; enabled: boolean; value: number }>;
    quotaItems?: Array<{ quotaType: string; enabled: boolean; limitValue: number }>;
    monthlyCredit?: number;
    monthlyTokens?: number;
    dailyRequests?: number;
    monthlyRequests?: number;
  }): Array<{ limitType: string; enabled: boolean; value: number }> {
    if (plan.limits?.length) {
      return plan.limits.map((l) => ({
        limitType: l.limitType,
        enabled: l.enabled,
        value: l.value,
      }));
    }
    if (plan.quotaItems?.length) {
      return normalizeLimitInputs(
        null,
        undefined,
        plan.quotaItems.map((q) => ({
          quotaType: q.quotaType,
          enabled: q.enabled,
          limitValue: q.limitValue,
        })),
      ).map((l) => ({
        limitType: l.limitType,
        enabled: l.enabled,
        value: l.value,
      }));
    }
    return normalizeLimitInputs(null, {
      monthlyCredit: plan.monthlyCredit,
      dailyRequests: plan.dailyRequests,
      monthlyRequests: plan.monthlyRequests,
    }).map((l) => ({
      limitType: l.limitType,
      enabled: l.enabled,
      value: l.value,
    }));
  }

  private resolveLimit(
    plan: {
      limits?: Array<{ limitType: string; enabled: boolean; value: number }>;
      quotaItems?: Array<{ quotaType: string; enabled: boolean; limitValue: number }>;
      monthlyCredit?: number;
      monthlyTokens?: number;
      dailyRequests?: number;
      monthlyRequests?: number;
    },
    type: PlanLimitType | PlanQuotaType,
  ) {
    if (type === 'TOKEN') return { enabled: false, limit: 0 };
    const limitType =
      type === 'REQUEST_DAILY'
        ? 'REQUEST_DAY'
        : type === 'REQUEST_MONTHLY'
          ? 'REQUEST_MONTH'
          : (type as PlanLimitType);

    const rows = this.planLimitRows(plan);
    if (rows.length && Array.isArray(plan.limits) && plan.limits.length) {
      return resolveLimitFromRows(rows, limitType);
    }
    if (plan.limits?.length) {
      return resolveLimitFromRows(rows, limitType);
    }
    if (plan.quotaItems?.length) {
      const qType =
        limitType === 'REQUEST_DAY'
          ? 'REQUEST_DAILY'
          : limitType === 'REQUEST_MONTH'
            ? 'REQUEST_MONTHLY'
            : limitType === 'CREDIT'
              ? 'CREDIT'
              : null;
      if (qType) {
        return resolveQuotaLimit(plan.quotaItems, qType as PlanQuotaType);
      }
    }
    const legacyMap: Partial<Record<PlanLimitType, number | undefined>> = {
      CREDIT: plan.monthlyCredit,
      REQUEST_DAY: plan.dailyRequests,
      REQUEST_MONTH: plan.monthlyRequests,
    };
    return resolveLimitFromRows(null, limitType, legacyMap[limitType]);
  }

  private enabledPlanLimits(plan: any): NormalizedPlanLimit[] {
    if (Array.isArray(plan.limits) && plan.limits.length) {
      return normalizeLimitInputs(
        plan.limits.map((l: any) => ({
          id: l.id,
          limitType: l.limitType,
          value: l.value,
          unit: l.unit,
          resetType: l.resetType,
          resetTime: l.resetTime,
          startAt: l.startAt,
          endAt: l.endAt,
          enabled: l.enabled,
          sortOrder: l.sortOrder,
          meta: l.meta,
        })),
      ).filter((l) => l.enabled);
    }
    return normalizeLimitInputs(
      null,
      {
        monthlyCredit: plan.monthlyCredit,
        dailyRequests: plan.dailyRequests,
        monthlyRequests: plan.monthlyRequests,
      },
      plan.quotaItems,
    ).filter((l) => l.enabled);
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
    monthSpend: { cost: number; requests: number; avgCost: number };
    topUpBalance: number;
    resetAt: Date;
  }) {
    const total = Number(params.monthlyCredit || 0);
    const used = Number(params.monthSpend.cost || 0);
    const source: 'monthly_credit' | 'topup_only' =
      total > 0 ? 'monthly_credit' : 'topup_only';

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

    const avg =
      params.monthSpend.avgCost > 0 ? params.monthSpend.avgCost : 0.01;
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
        remaining: unlimited ? '不限' : this.formatUsd(remainingPlan || 0),
        topUp: this.formatUsd(params.topUpBalance),
        pair: unlimited
          ? '不限'
          : `${this.formatUsd(remainingPlan || 0)} / ${this.formatUsd(total)}`,
      },
      note: '所有模型统一按 AI Credit（美元）计费：GPT / Claude / 图片等按实际成本扣除；Token 仅作统计展示。',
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

    const plan = active.plan as any;
    const enabledLimits = this.enabledPlanLimits(plan);
    const creditLimit = enabledLimits.find((l) => l.limitType === 'CREDIT');
    const creditCfg = creditLimit
      ? { enabled: true, limit: Number(creditLimit.value || 0) }
      : { enabled: false, limit: 0 };

    const now = new Date();
    const creditWindow = creditLimit
      ? periodWindow(
          creditLimit.resetType,
          creditLimit.resetTime,
          creditLimit.startAt,
          creditLimit.endAt,
          now,
        )
      : { from: this.startOfMonth(now), to: null, active: true };
    const spendFrom = creditWindow.from || this.startOfMonth(now);

    const [month, day, monthSpend, userRow, bonuses] = await Promise.all([
      this.aggregateUsage(userId, this.startOfMonth(now)),
      this.aggregateUsage(userId, this.startOfDay(now)),
      this.monthSpendUsd(userId, spendFrom),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { balance: true },
      }),
      this.getQuotaBonuses(userId),
    ]);

    const monthlyCredit = creditCfg.enabled
      ? this.applyBonus(creditCfg.limit, Number(bonuses.monthlyCredit || 0))
      : 0;

    const usdPerMillion = await this.estimateUsdPerMillion(plan);
    const resetDaily = this.nextDayReset(now);
    const resetMonthly = this.nextMonthReset(now);
    const creditReset =
      (creditLimit && nextResetAt(creditLimit.resetType, creditLimit.resetTime, now)) ||
      resetMonthly;

    const credit = creditCfg.enabled
      ? this.buildCreditView({
          monthlyCredit,
          monthSpend,
          topUpBalance: Number(userRow?.balance || 0),
          resetAt: creditReset,
        })
      : null;

    const resets = {
      dailyAt: resetDaily.toISOString(),
      monthlyAt: resetMonthly.toISOString(),
      dailyHint: `每天 00:00 UTC 重置（下次 ${resetDaily.toLocaleString('zh-CN')}）`,
      monthlyHint: `每月 1 日 00:00 UTC 重置（下次 ${resetMonthly.toLocaleString('zh-CN')}）`,
      note: '仅展示已启用的额度规则。AI Credit 不足时自动使用账户充值余额。Token 仅作统计，不作为套餐限制。',
    };

    const quotas: any[] = [];

    if (credit) {
      quotas.push({
        key: 'monthlyCredit',
        title: 'AI Credit',
        kind: 'credit' as const,
        used: credit.used,
        limit: credit.unlimited ? null : credit.total,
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
        resetAt: creditReset.toISOString(),
        resetHint: credit.unlimited
          ? '不限'
          : `下次重置 ${creditReset.toLocaleString('zh-CN')}`,
        status: credit.status,
        statusLabel: credit.statusLabel,
        limitType: 'CREDIT',
      });
    }

    for (const lim of enabledLimits) {
      if (lim.limitType === 'CREDIT') continue;
      if (lim.limitType === 'REQUEST_MINUTE' || lim.limitType === 'REQUEST_HOUR' || lim.limitType === 'CONCURRENCY') {
        continue;
      }

      const win = periodWindow(lim.resetType, lim.resetTime, lim.startAt, lim.endAt, now);
      if (!win.active) continue;
      const from = win.from || this.startOfMonth(now);
      const usedVal = await this.measureLimitUsage(userId, lim.limitType, from, null);
      const bonusKey =
        lim.limitType === 'REQUEST_DAY'
          ? 'dailyRequests'
          : lim.limitType === 'REQUEST_MONTH' || lim.limitType === 'REQUEST' || lim.limitType === 'MODEL_CALLS'
            ? 'monthlyRequests'
            : '';
      const limitVal = this.applyBonus(
        Number(lim.value || 0),
        bonusKey ? Number((bonuses as any)[bonusKey] || 0) : 0,
      );
      const next = nextResetAt(lim.resetType, lim.resetTime, now) || resetMonthly;
      const bar = this.quotaBar(usedVal, limitVal, limitVal <= 0);
      const unitIsMin = lim.limitType === 'AUDIO_MINUTES';
      quotas.push({
        key: lim.id || lim.limitType,
        title: lim.label,
        kind: unitIsMin ? 'minutes' : 'requests',
        ...bar,
        usedLabel: unitIsMin ? `${usedVal.toFixed(1)} 分钟` : `${Math.floor(usedVal)} 次`,
        limitLabel:
          limitVal > 0
            ? unitIsMin
              ? `${limitVal} 分钟`
              : `${Math.floor(limitVal)} 次`
            : '不限',
        remainingLabel:
          limitVal > 0
            ? unitIsMin
              ? `${Math.max(0, limitVal - usedVal).toFixed(1)} 分钟`
              : `${Math.max(0, Math.floor(limitVal - usedVal))} 次`
            : '不限',
        usedUsd: null,
        remainingUsd: null,
        limitUsd: null,
        usedUsdLabel: null,
        remainingUsdLabel: null,
        limitUsdLabel: null,
        usdPerMillion,
        resetAt: next.toISOString(),
        resetHint: `下次重置 ${next.toLocaleString('zh-CN')}`,
        limitType: lim.limitType,
        resetType: lim.resetType,
        resetTime: lim.resetTime,
      });
    }

    const quotasOrdered = [
      ...quotas.filter((q) => q.key === 'monthlyCredit'),
      ...quotas.filter((q) => q.key !== 'monthlyCredit'),
    ];

    const reqDay = enabledLimits.find((l) => l.limitType === 'REQUEST_DAY');
    const reqMonth = enabledLimits.find((l) => l.limitType === 'REQUEST_MONTH');

    const remaining = {
      monthlyTokens: undefined,
      monthlyCredit: creditCfg.enabled ? credit?.remaining ?? null : undefined,
      dailyRequests: reqDay
        ? reqDay.value > 0
          ? Math.max(0, this.applyBonus(reqDay.value, Number(bonuses.dailyRequests || 0)) - day.requests)
          : null
        : undefined,
      monthlyRequests: reqMonth
        ? reqMonth.value > 0
          ? Math.max(
              0,
              this.applyBonus(reqMonth.value, Number(bonuses.monthlyRequests || 0)) - month.requests,
            )
          : null
        : undefined,
      monthlyCreditLabel: creditCfg.enabled ? credit?.labels.remaining : undefined,
      tokenStats: {
        monthTokens: month.tokens,
        note: 'Token 仅统计展示，不作为套餐限制',
      },
    };

    const decoratedPlan = this.decoratePlan(plan);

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
        monthlyTokens: undefined,
        monthlyCredit: creditCfg.enabled ? monthlyCredit : undefined,
        dailyRequests: reqDay ? reqDay.value : undefined,
        monthlyRequests: reqMonth ? reqMonth.value : undefined,
        allowAllModels: decoratedPlan.allowAllModels,
        modelAccessMode: decoratedPlan.modelAccessMode,
        modelGroupKeys: decoratedPlan.modelGroupKeys,
        cacheBilling: decoratedPlan.cacheBilling,
        cacheDiscount: decoratedPlan.cacheDiscount,
        cacheHitFree: decoratedPlan.cacheHitFree,
        badge: plan.badge,
        models: plan.models.map((m: any) => m.model),
        limits: decoratedPlan.enabledLimits,
        quotaItems: decoratedPlan.quotaItems,
        quotaFeatures: decoratedPlan.quotaFeatures,
      },
      usage: {
        month: { ...month, cost: monthSpend.cost },
        day,
      },
      remaining,
      quotas: quotasOrdered,
      credit,
      resets,
      estimate: {
        usdPerMillion,
        note: '费用按模型 input/output（USD/1M Tokens）及图片/音频单价计算；先扣套餐 AI Credit，不足部分扣充值余额',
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
   * - BALANCE：不校验套餐
   * - PLAN：模型权限 + 动态 plan_limits（不含 Token 限制）
   * - skipQuota=true 时仅校验模型权限（缓存命中）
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

    if (billingMode === 'BALANCE') {
      return {
        userPlanId: undefined as string | undefined,
        planId: undefined as string | undefined,
        planName: '',
        cacheHitFree: false,
        cacheBilling: 'NORMAL' as CacheBillingMode,
        cacheDiscount: 1,
        billingMode: 'BALANCE' as const,
        workspaceId: workspaceId || undefined,
      };
    }

    if (workspaceId) {
      const ws = await this.prisma.workspace.findFirst({
        where: { id: workspaceId, softDeletedAt: null },
        include: {
          plan: {
            include: {
              models: {
                include: {
                  model: {
                    select: {
                      id: true,
                      name: true,
                      brand: true,
                      inputPrice: true,
                      outputPrice: true,
                    },
                  },
                },
              },
              quotaItems: true,
              limits: true,
            },
          },
        },
      });
      if (!ws) this.deny('工作空间不存在或已删除');
      if (!ws.planId || !ws.plan) this.deny('工作空间未绑定套餐，请联系管理员');
      const plan = ws.plan as any;
      if (plan.status !== Status.ACTIVE) this.deny('工作空间套餐已禁用');

      await this.assertModelAllowed(plan, modelId, modelName);

      if (!options?.skipQuota) {
        await this.enforceEnabledLimits({
          userId,
          plan,
          modelId,
          modelName,
          workspaceId,
          scopeLabel: '工作空间',
        });
      }

      const cacheBilling = normalizeCacheBilling(plan.cacheBilling, plan.cacheHitFree);
      const creditCfg = this.resolveLimit(plan, 'CREDIT');
      return {
        userPlanId: undefined as string | undefined,
        planId: plan.id,
        planName: plan.name,
        cacheHitFree: cacheBilling === 'FREE_ON_HIT',
        cacheBilling,
        cacheDiscount: Number(plan.cacheDiscount ?? 0.5),
        billingMode: 'PLAN' as const,
        workspaceId,
        creditEnabled: creditCfg.enabled,
        creditLimit: creditCfg.limit,
      };
    }

    const active = await this.getActiveUserPlan(userId);
    if (!active) {
      this.deny('当前 Key 使用套餐计费，但未订阅套餐。请订阅套餐或改用余额计费 Key。');
    }

    const plan = active.plan as any;
    if (plan.status !== Status.ACTIVE) {
      this.deny('Your plan is disabled');
    }

    await this.assertModelAllowed(plan, modelId, modelName);

    if (!options?.skipQuota) {
      await this.enforceEnabledLimits({
        userId,
        plan,
        modelId,
        modelName,
        workspaceId: null,
        scopeLabel: '',
      });
    }

    const cacheBilling = normalizeCacheBilling(plan.cacheBilling, plan.cacheHitFree);
    const creditCfg = this.resolveLimit(plan, 'CREDIT');
    return {
      userPlanId: active.id,
      planId: plan.id,
      planName: plan.name,
      cacheHitFree: cacheBilling === 'FREE_ON_HIT',
      cacheBilling,
      cacheDiscount: Number(plan.cacheDiscount ?? 0.5),
      billingMode: 'PLAN' as const,
      workspaceId: undefined as string | undefined,
      creditEnabled: creditCfg.enabled,
      creditLimit: creditCfg.limit,
    };
  }

  private async assertModelAllowed(plan: any, modelId: string, modelName: string) {
    const mode = normalizeModelAccessMode(plan.modelAccessMode, plan.allowAllModels);
    if (mode === 'ALL') return;

    if (mode === 'SPECIFIC') {
      const ok = (plan.models || []).some(
        (m: any) => m.modelId === modelId || m.model?.name === modelName || m.model?.id === modelId,
      );
      if (!ok) this.deny('当前套餐不支持该模型');
      return;
    }

    const model = await this.prisma.model.findFirst({
      where: { OR: [{ id: modelId }, { name: modelName }] },
      select: {
        id: true,
        name: true,
        brand: true,
        inputPrice: true,
        outputPrice: true,
        imagePrice: true,
        audioPrice: true,
        price: true,
      },
    });
    if (!model) this.deny('模型不存在');

    if (mode === 'GROUP') {
      const keys = parseGroupKeys(plan.modelGroupKeys);
      const brand = String(model.brand || '').toLowerCase();
      const name = String(model.name || '').toLowerCase();
      const ok =
        keys.length > 0 &&
        keys.some((k) => brand === k || brand.includes(k) || name.startsWith(k) || name.includes(`/${k}`));
      if (!ok) this.deny('当前套餐模型分组不包含该模型');
      return;
    }

    if (mode === 'PREMIUM') {
      const bound = (plan.models || []).some(
        (m: any) => m.modelId === modelId || m.model?.name === modelName,
      );
      if (bound) return;
      const unit = Number(model.inputPrice || 0) + Number(model.outputPrice || 0);
      const legacy = Number(model.price || 0);
      const premium = unit >= 1 || legacy >= 1 || Number(model.imagePrice || 0) > 0;
      if (!premium) this.deny('当前套餐仅开放高级模型组');
    }
  }

  private async enforceEnabledLimits(params: {
    userId: string;
    plan: any;
    modelId: string;
    modelName: string;
    workspaceId?: string | null;
    scopeLabel: string;
  }) {
    const limits = this.enabledPlanLimits(params.plan);
    const now = new Date();
    const bonuses = await this.getQuotaBonuses(params.userId);

    for (const lim of limits) {
      if (!lim.enabled) continue;
      const win = periodWindow(lim.resetType, lim.resetTime, lim.startAt, lim.endAt, now);
      if (!win.active) {
        if (lim.resetType === 'custom' || lim.resetType === 'once') {
          const head = params.scopeLabel ? `${params.scopeLabel}` : '';
          this.deny(`${head}${lim.label}不在有效期内`);
        }
        continue;
      }

      const value = Number(lim.value || 0);
      if (value <= 0) continue;

      if (lim.limitType === 'CREDIT') {
        const from = win.from || this.startOfMonth(now);
        const used = params.workspaceId
          ? Number(
              (
                await this.prisma.workspaceUsage.aggregate({
                  where: { workspaceId: params.workspaceId, createdAt: { gte: from } },
                  _sum: { cost: true },
                })
              )._sum?.cost || 0,
            )
          : (await this.monthSpendUsd(params.userId, from)).cost;
        const limit = this.applyBonus(value, Number(bonuses.monthlyCredit || 0));
        if (used >= limit) {
          const soft = this.settings.getBool('credit_allow_overdraft', false);
          const owner = await this.prisma.user.findUnique({
            where: { id: params.userId },
            select: { balance: true },
          });
          if (!soft && Number(owner?.balance || 0) <= 0) {
            this.deny('AI Credit 已用尽且账户余额不足，请充值或升级套餐。');
          }
        }
        continue;
      }

      if (lim.limitType === 'REQUEST_MINUTE') {
        const from = new Date(now.getTime() - 60_000);
        const used = await this.countRequests(params.userId, from, params.workspaceId);
        if (used >= value) this.deny('每分钟请求上限已达');
        continue;
      }
      if (lim.limitType === 'REQUEST_HOUR') {
        const from = new Date(now.getTime() - 3_600_000);
        const used = await this.countRequests(params.userId, from, params.workspaceId);
        if (used >= value) this.deny('每小时请求上限已达');
        continue;
      }
      if (lim.limitType === 'CONCURRENCY') {
        const from = new Date(now.getTime() - 3_000);
        const used = await this.countRequests(params.userId, from, params.workspaceId);
        if (used >= value) this.deny('并发数量上限已达');
        continue;
      }

      const from = win.from || this.startOfMonth(now);
      const used = await this.measureLimitUsage(
        params.userId,
        lim.limitType,
        from,
        params.workspaceId,
        params.modelName,
      );
      const bonus =
        lim.limitType === 'REQUEST_DAY'
          ? Number(bonuses.dailyRequests || 0)
          : lim.limitType === 'REQUEST_MONTH' || lim.limitType === 'REQUEST' || lim.limitType === 'MODEL_CALLS'
            ? Number(bonuses.monthlyRequests || 0)
            : 0;
      const limit = this.applyBonus(value, bonus);
      if (used >= limit) {
        this.deny(`${lim.label}额度已用尽`);
      }
    }
  }

  private async countRequests(
    userId: string,
    from: Date,
    workspaceId?: string | null,
  ) {
    if (workspaceId) {
      const agg = await this.prisma.workspaceUsage.aggregate({
        where: { workspaceId, createdAt: { gte: from } },
        _sum: { requests: true },
      });
      return Number(agg._sum.requests || 0);
    }
    return this.prisma.usageLog.count({
      where: { userId, success: true, createdAt: { gte: from } },
    });
  }

  private async measureLimitUsage(
    userId: string,
    limitType: PlanLimitType,
    from: Date,
    workspaceId?: string | null,
    modelName?: string,
  ): Promise<number> {
    if (workspaceId) {
      const agg = await this.prisma.workspaceUsage.aggregate({
        where: { workspaceId, createdAt: { gte: from } },
        _sum: { requests: true, cost: true },
      });
      if (limitType === 'CREDIT') return Number(agg._sum.cost || 0);
      return Number(agg._sum.requests || 0);
    }

    if (limitType === 'CREDIT') {
      return (await this.monthSpendUsd(userId, from)).cost;
    }

    if (
      limitType === 'REQUEST' ||
      limitType === 'REQUEST_DAY' ||
      limitType === 'REQUEST_MONTH' ||
      limitType === 'MODEL_CALLS'
    ) {
      return this.prisma.usageLog.count({
        where: { userId, success: true, createdAt: { gte: from } },
      });
    }

    if (limitType === 'AUDIO_MINUTES') {
      const agg = await this.prisma.usageLog.aggregate({
        where: {
          userId,
          success: true,
          createdAt: { gte: from },
          OR: [
            { model: { contains: 'audio' } },
            { model: { contains: 'whisper' } },
            { model: { contains: 'tts' } },
          ],
        },
        _sum: { latencyMs: true },
      });
      return Number(agg._sum.latencyMs || 0) / 60_000;
    }

    if (limitType === 'IMAGE' || limitType === 'EMBEDDING') {
      const models = await this.prisma.model.findMany({
        where:
          limitType === 'IMAGE'
            ? {
                OR: [
                  { imagePrice: { gt: 0 } },
                  { capabilities: { is: { imageGeneration: true } } },
                  { name: { contains: 'dall-e' } },
                  { name: { contains: 'image' } },
                ],
              }
            : {
                OR: [
                  { capabilities: { is: { embedding: true } } },
                  { name: { contains: 'embed' } },
                ],
              },
        select: { name: true },
      });
      const names = models.map((m) => m.name);
      if (modelName && !names.includes(modelName)) {
        // 当前调用若不是该类模型，用量不额外阻断其它类型；此处返回周期内同类用量
      }
      if (!names.length) {
        return this.prisma.usageLog.count({
          where: {
            userId,
            success: true,
            createdAt: { gte: from },
            model: {
              contains: limitType === 'IMAGE' ? 'image' : 'embed',
            },
          },
        });
      }
      return this.prisma.usageLog.count({
        where: {
          userId,
          success: true,
          createdAt: { gte: from },
          model: { in: names },
        },
      });
    }

    return 0;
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