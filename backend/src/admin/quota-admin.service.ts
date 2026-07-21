import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { PlansService } from '../plans/plans.service';

export type QuotaActor = { id?: string; ip?: string };

export const PLAN_QUOTA_TYPES = [
  'dailyRequests',
  'monthlyTokens',
  'monthlyCredit',
  'balance',
  'token',
] as const;

export type PlanQuotaType = (typeof PLAN_QUOTA_TYPES)[number];

@Injectable()
export class QuotaAdminService implements OnModuleInit {
  constructor(
    private readonly prisma: PrismaService,
    private readonly plans: PlansService,
  ) {}

  async onModuleInit() {
    await this.ensurePermissionSeed();
  }

  private async ensurePermissionSeed() {
    try {
      const perm = await this.prisma.permission.upsert({
        where: { code: 'quota.manage' },
        create: {
          code: 'quota.manage',
          name: '额度管理',
          description: '重置/调整用户套餐额度',
        },
        update: {
          name: '额度管理',
          description: '重置/调整用户套餐额度',
        },
      });
      const roles = await this.prisma.appRole.findMany({
        where: { code: { in: ['SUPER_ADMIN', 'ADMIN', 'SUPPORT'] } },
        select: { id: true, code: true },
      });
      for (const role of roles) {
        await this.prisma.rolePermission.upsert({
          where: {
            roleId_permissionId: {
              roleId: role.id,
              permissionId: perm.id,
            },
          },
          create: { roleId: role.id, permissionId: perm.id },
          update: {},
        });
      }
    } catch {
      // ignore seed race on fresh DB
    }
  }

  async assertCanManageQuota(adminId?: string) {
    if (!adminId) {
      throw new ForbiddenException('需要权限 quota.manage');
    }
    const admin = await this.prisma.user.findUnique({
      where: { id: adminId },
      select: { role: true, roleCode: true },
    });
    if (!admin) {
      throw new ForbiddenException('需要权限 quota.manage');
    }
    if (
      admin.role === 'ADMIN' ||
      admin.roleCode === 'SUPER_ADMIN' ||
      admin.roleCode === 'ADMIN'
    ) {
      return;
    }
    const hit = await this.prisma.rolePermission.findFirst({
      where: {
        role: { code: admin.roleCode || '' },
        permission: { code: 'quota.manage' },
      },
      select: { id: true },
    });
    if (!hit) {
      throw new ForbiddenException('需要权限 quota.manage');
    }
  }

  async getOverview(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        balance: true,
        deletedAt: true,
      },
    });
    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }

    const planStatus = await this.plans.getMyPlanStatus(userId);
    const overrides = await this.listActiveOverrides(userId);
    const logs = await this.prisma.quotaAdjustmentLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        admin: { select: { id: true, username: true } },
      },
    });
    const timeline = await this.buildTimeline(userId, logs, planStatus);

    const activePlan = planStatus.hasPlan
      ? {
          name: planStatus.plan?.name || '',
          planId: planStatus.plan?.id || '',
          startTime: (planStatus as any).subscription?.startTime || null,
          endTime: (planStatus as any).subscription?.endTime || null,
          billingCycle: (planStatus as any).subscription?.billingCycle || null,
          status: (planStatus as any).subscription?.status || null,
        }
      : null;

    const quotas = (planStatus.quotas || []).map((q: any) => ({
      key: q.key,
      title: q.title,
      kind: q.kind,
      used: q.used,
      limit: q.limit,
      remaining: q.remaining,
      usedLabel: q.usedLabel,
      limitLabel: q.limitLabel,
      remainingLabel: q.remainingLabel,
      percent: q.percent,
      resetAt: q.resetAt,
      resetHint: q.resetHint,
      overrideBonus: Number(overrides[q.key] || 0),
    }));

    const tokenQuota = await this.prisma.userQuota.findUnique({
      where: { userId_quotaType: { userId, quotaType: 'TOKEN' } },
    });

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        balance: user.balance,
      },
      plan: activePlan,
      quotas,
      usage: planStatus.usage || null,
      remaining: planStatus.remaining || null,
      credit: planStatus.credit || null,
      tokenQuota: tokenQuota
        ? {
            total: tokenQuota.total,
            used: tokenQuota.used,
            frozen: tokenQuota.frozen,
            remaining: Math.max(0, tokenQuota.total - tokenQuota.used),
          }
        : { total: 0, used: 0, frozen: false, remaining: 0 },
      overrides: Object.entries(overrides).map(([quotaType, amount]) => ({
        quotaType,
        amount,
      })),
      logs: logs.map((l) => this.mapLog(l)),
      timeline,
      canManage: true,
    };
  }

  async resetQuota(
    userId: string,
    input: {
      all?: boolean;
      types?: string[];
      reason?: string;
    },
    actor?: QuotaActor,
  ) {
    await this.assertCanManageQuota(actor?.id);
    const user = await this.requireUser(userId);
    const types = this.resolveResetTypes(input);
    if (!types.length) {
      throw new BadRequestException('请选择要重置的额度类型');
    }
    const reason = (input.reason || '管理员重置套餐额度').trim();
    const snapshot = await this.plans.getMyPlanStatus(userId);
    const results: Array<Record<string, unknown>> = [];

    for (const type of types) {
      if (type === 'balance') {
        results.push({
          type,
          skipped: true,
          message: '账户余额不支持“恢复为套餐值”，请使用自定义调整',
        });
        continue;
      }
      if (type === 'token') {
        const before = await this.prisma.userQuota.findUnique({
          where: { userId_quotaType: { userId, quotaType: 'TOKEN' } },
        });
        const beforeVal = before
          ? `used=${before.used};total=${before.total}`
          : 'none';
        const row = await this.prisma.userQuota.upsert({
          where: { userId_quotaType: { userId, quotaType: 'TOKEN' } },
          create: {
            userId,
            quotaType: 'TOKEN',
            total: before?.total || 0,
            used: 0,
            frozen: false,
          },
          update: { used: 0 },
        });
        await this.writeLog({
          userId,
          adminId: actor?.id,
          type: 'reset',
          quotaType: 'token',
          beforeValue: beforeVal,
          afterValue: `used=0;total=${row.total}`,
          delta: -(before?.used || 0),
          reason,
          ip: actor?.ip,
        });
        results.push({ type, before: beforeVal, after: `used=0;total=${row.total}` });
        continue;
      }

      const used = this.currentUsed(snapshot, type);
      const limit = this.currentLimit(snapshot, type);
      if (limit <= 0 && used <= 0) {
        results.push({ type, skipped: true, message: '当前无限额或无用量' });
        continue;
      }
      const bonus = Math.max(0, used);
      const expireTime = this.defaultExpire(type);
      if (bonus > 0) {
        await this.prisma.userQuotaOverride.create({
          data: {
            userId,
            quotaType: type,
            amount: bonus,
            expireTime,
            createdBy: actor?.id || null,
            reason,
            source: 'reset',
          },
        });
      }
      const beforeValue = `used=${used};limit=${limit}`;
      const afterValue = `used=${used};limit=${limit + bonus};bonus=+${bonus}`;
      await this.writeLog({
        userId,
        adminId: actor?.id,
        type: 'reset',
        quotaType: type,
        beforeValue,
        afterValue,
        delta: bonus,
        reason,
        ip: actor?.ip,
      });
      results.push({ type, beforeValue, afterValue, bonus });
    }

    await this.notifyUser(
      userId,
      '您的套餐额度已调整。',
      `调整内容：重置 ${types.join('、')}\n操作原因：${reason}`,
    );
    await this.audit(actor, userId, 'RESET_PLAN_QUOTA', JSON.stringify({ types, reason }));

    return {
      success: true,
      user: { id: user.id, username: user.username },
      types,
      results,
      overview: await this.getOverview(userId),
    };
  }

  async adjustQuota(
    userId: string,
    input: {
      adjustments: Array<{ quotaType: string; delta: number }>;
      reason?: string;
      expireTime?: string | null;
    },
    actor?: QuotaActor,
  ) {
    await this.assertCanManageQuota(actor?.id);
    const user = await this.requireUser(userId);
    const reason = (input.reason || '管理员调整额度').trim();
    if (!input.adjustments?.length) {
      throw new BadRequestException('请提供至少一项调整');
    }

    const results: Array<Record<string, unknown>> = [];
    const notifyParts: string[] = [];

    for (const item of input.adjustments) {
      const type = this.normalizeType(item.quotaType);
      const delta = Number(item.delta);
      if (!Number.isFinite(delta) || delta === 0) {
        throw new BadRequestException(`无效调整量：${item.quotaType}`);
      }

      if (type === 'balance') {
        const before = user.balance;
        const after = Math.max(0, before + delta);
        await this.prisma.user.update({
          where: { id: userId },
          data: { balance: after },
        });
        await this.prisma.balanceTransaction.create({
          data: {
            userId,
            type: 'adjust',
            amount: after - before,
            beforeBalance: before,
            afterBalance: after,
            description: reason || '管理员调整余额',
          },
        });
        await this.writeLog({
          userId,
          adminId: actor?.id,
          type: delta > 0 ? 'gift' : 'adjust',
          quotaType: 'balance',
          beforeValue: String(before),
          afterValue: String(after),
          delta: after - before,
          reason,
          ip: actor?.ip,
        });
        results.push({ type, before, after, delta: after - before });
        notifyParts.push(`账户余额 ${delta > 0 ? '+' : ''}${delta.toFixed(4)} 美元`);
        user.balance = after;
        continue;
      }

      if (type === 'token') {
        const existing = await this.prisma.userQuota.findUnique({
          where: { userId_quotaType: { userId, quotaType: 'TOKEN' } },
        });
        const beforeTotal = existing?.total ?? 0;
        const nextTotal = Math.max(0, beforeTotal + delta);
        const row = await this.prisma.userQuota.upsert({
          where: { userId_quotaType: { userId, quotaType: 'TOKEN' } },
          create: {
            userId,
            quotaType: 'TOKEN',
            total: nextTotal,
            used: 0,
            frozen: false,
          },
          update: { total: nextTotal },
        });
        await this.writeLog({
          userId,
          adminId: actor?.id,
          type: delta > 0 ? 'gift' : 'adjust',
          quotaType: 'token',
          beforeValue: String(beforeTotal),
          afterValue: String(row.total),
          delta,
          reason,
          ip: actor?.ip,
        });
        results.push({ type, before: beforeTotal, after: row.total, delta });
        notifyParts.push(`Token 额度 ${delta > 0 ? '+' : ''}${delta}`);
        continue;
      }

      const expireTime = input.expireTime
        ? new Date(input.expireTime)
        : this.defaultExpire(type);
      const beforeBonus = await this.sumOverride(userId, type);
      await this.prisma.userQuotaOverride.create({
        data: {
          userId,
          quotaType: type,
          amount: delta,
          expireTime,
          createdBy: actor?.id || null,
          reason,
          source: delta > 0 ? 'gift' : 'adjust',
        },
      });
      const afterBonus = beforeBonus + delta;
      await this.writeLog({
        userId,
        adminId: actor?.id,
        type: delta > 0 ? 'gift' : 'adjust',
        quotaType: type,
        beforeValue: `override=${beforeBonus}`,
        afterValue: `override=${afterBonus}`,
        delta,
        reason,
        ip: actor?.ip,
      });
      results.push({ type, beforeBonus, afterBonus, delta, expireTime });
      notifyParts.push(`${this.typeLabel(type)} ${delta > 0 ? '+' : ''}${delta}`);
    }

    await this.notifyUser(
      userId,
      '您的套餐额度已调整。',
      `调整内容：\n${notifyParts.join('\n')}\n\n操作原因：${reason}`,
    );
    await this.audit(
      actor,
      userId,
      'ADJUST_PLAN_QUOTA',
      JSON.stringify({ adjustments: input.adjustments, reason }),
    );

    return {
      success: true,
      user: { id: user.id, username: user.username },
      results,
      overview: await this.getOverview(userId),
    };
  }

  async listLogs(userId: string, page = 1, pageSize = 50) {
    const take = Math.min(100, Math.max(1, pageSize));
    const skip = (Math.max(1, page) - 1) * take;
    const [total, items] = await Promise.all([
      this.prisma.quotaAdjustmentLog.count({ where: { userId } }),
      this.prisma.quotaAdjustmentLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          admin: { select: { id: true, username: true } },
        },
      }),
    ]);
    return {
      total,
      page,
      pageSize: take,
      items: items.map((l) => this.mapLog(l)),
    };
  }

  private resolveResetTypes(input: { all?: boolean; types?: string[] }) {
    if (input.all || !input.types?.length) {
      return [
        'dailyRequests',
        'monthlyTokens',
        'monthlyCredit',
        'token',
      ] as PlanQuotaType[];
    }
    return [...new Set(input.types.map((t) => this.normalizeType(t)))];
  }

  private normalizeType(raw: string): PlanQuotaType {
    const t = (raw || '').trim().toLowerCase().replace(/[-_]/g, '');
    const map: Record<string, PlanQuotaType> = {
      dailyrequests: 'dailyRequests',
      monthlytokens: 'monthlyTokens',
      monthlycredit: 'monthlyCredit',
      credit: 'monthlyCredit',
      balance: 'balance',
      token: 'token',
      tokens: 'token',
    };
    const hit = map[t];
    if (!hit) {
      throw new BadRequestException(`不支持的额度类型：${raw}`);
    }
    return hit;
  }

  private typeLabel(type: string) {
    const map: Record<string, string> = {
      dailyRequests: '每日请求次数',
      monthlyTokens: 'Token 额度',
      monthlyCredit: 'AI Credit（美元）',
      balance: '账户余额',
      token: 'Token 额度（账户）',
      multi: '多项额度',
    };
    return map[type] || type;
  }

  private currentUsed(snapshot: any, type: PlanQuotaType): number {
    const q = (snapshot?.quotas || []).find((x: any) => x.key === type);
    if (q) return Number(q.used || 0);
    if (type === 'monthlyCredit') {
      return Number(snapshot?.credit?.used || 0);
    }
    return 0;
  }

  private currentLimit(snapshot: any, type: PlanQuotaType): number {
    const q = (snapshot?.quotas || []).find((x: any) => x.key === type);
    if (q) return Number(q.limit || 0);
    if (type === 'monthlyCredit') {
      return Number(snapshot?.credit?.total || 0);
    }
    return 0;
  }

  private defaultExpire(type: PlanQuotaType): Date | null {
    const now = new Date();
    if (type === 'dailyRequests') {
      const x = new Date(now);
      x.setHours(24, 0, 0, 0);
      return x;
    }
    if (type === 'monthlyTokens' || type === 'monthlyCredit') {
      return new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
    }
    return null;
  }

  async sumOverride(userId: string, quotaType: string) {
    const now = new Date();
    const rows = await this.prisma.userQuotaOverride.findMany({
      where: {
        userId,
        quotaType,
        OR: [{ expireTime: null }, { expireTime: { gt: now } }],
      },
      select: { amount: true },
    });
    return rows.reduce((s, r) => s + Number(r.amount || 0), 0);
  }

  async listActiveOverrides(userId: string) {
    const now = new Date();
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
  }

  private async buildTimeline(
    userId: string,
    logs: Array<any>,
    planStatus: any,
  ) {
    const items: Array<{
      at: string;
      kind: string;
      title: string;
      detail: string;
    }> = [];

    for (const l of logs.slice(0, 30)) {
      items.push({
        at: l.createdAt.toISOString(),
        kind: 'admin',
        title: `管理员${this.actionVerb(l.type)}${this.typeLabel(l.quotaType || 'multi')}`,
        detail: [
          l.admin?.username ? `操作人 ${l.admin.username}` : '',
          l.delta ? `变更 ${l.delta > 0 ? '+' : ''}${l.delta}` : '',
          l.reason || '',
        ]
          .filter(Boolean)
          .join(' · '),
      });
    }

    const recentSpend = await this.prisma.planUsageLog.findMany({
      where: {
        userId,
        createdAt: { gte: new Date(Date.now() - 30 * 86400000) },
      },
      orderBy: { createdAt: 'desc' },
      take: 80,
      select: { cost: true, tokens: true, createdAt: true },
    });
    const byDay = new Map<string, { cost: number; tokens: number }>();
    for (const r of recentSpend) {
      const day = r.createdAt.toISOString().slice(0, 10);
      const cur = byDay.get(day) || { cost: 0, tokens: 0 };
      cur.cost += Number(r.cost || 0);
      cur.tokens += Number(r.tokens || 0);
      byDay.set(day, cur);
    }
    for (const [day, v] of [...byDay.entries()].slice(0, 8)) {
      if (v.cost <= 0 && v.tokens <= 0) continue;
      items.push({
        at: `${day}T12:00:00.000Z`,
        kind: 'usage',
        title: `消耗 $${v.cost.toFixed(4)}`,
        detail: `Token ${v.tokens}`,
      });
    }

    const start = (planStatus as any)?.subscription?.startTime;
    if (start) {
      items.push({
        at: new Date(start).toISOString(),
        kind: 'plan',
        title: '套餐生效 / 续期',
        detail: planStatus.plan?.name || '',
      });
    }

    items.sort((a, b) => +new Date(b.at) - +new Date(a.at));
    return items.slice(0, 40);
  }

  private actionVerb(type: string) {
    if (type === 'reset') return '重置';
    if (type === 'gift') return '增加';
    if (type === 'compensate') return '补偿';
    return '调整';
  }

  private mapLog(l: any) {
    return {
      id: l.id,
      userId: l.userId,
      adminId: l.adminId,
      adminName: l.admin?.username || '',
      type: l.type,
      quotaType: l.quotaType,
      quotaTypeLabel: this.typeLabel(l.quotaType || 'multi'),
      beforeValue: l.beforeValue,
      afterValue: l.afterValue,
      delta: l.delta,
      reason: l.reason,
      ip: l.ip,
      createdAt: l.createdAt,
    };
  }

  private async writeLog(data: {
    userId: string;
    adminId?: string;
    type: string;
    quotaType: string;
    beforeValue: string;
    afterValue: string;
    delta: number;
    reason: string;
    ip?: string;
  }) {
    await this.prisma.quotaAdjustmentLog.create({
      data: {
        userId: data.userId,
        adminId: data.adminId || null,
        type: data.type,
        quotaType: data.quotaType,
        beforeValue: data.beforeValue,
        afterValue: data.afterValue,
        delta: data.delta,
        reason: data.reason,
        ip: data.ip || '',
      },
    });
  }

  private async notifyUser(userId: string, title: string, content: string) {
    await this.prisma.userNotification.create({
      data: {
        userId,
        title,
        content,
        type: 'quota',
      },
    });
  }

  private async audit(
    actor: QuotaActor | undefined,
    targetUserId: string,
    action: string,
    description: string,
  ) {
    await this.prisma.adminActionLog.create({
      data: {
        adminId: actor?.id || null,
        targetUserId,
        action,
        description,
        ip: actor?.ip || '',
      },
    });
    await this.prisma.auditLog.create({
      data: {
        userId: actor?.id || null,
        action,
        resource: 'quota',
        detail: `target=${targetUserId};${description}`,
        ip: actor?.ip || '',
      },
    });
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) {
      throw new NotFoundException('用户不存在');
    }
    return user;
  }
}