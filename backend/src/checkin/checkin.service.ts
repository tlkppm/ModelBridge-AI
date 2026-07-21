import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { Status } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

type ContinuousReward = { day: number; amount: number };
type Actor = { id?: string; ip?: string };

const DEFAULT_CONTINUOUS = [
  { day: 1, amount: 0.05 },
  { day: 3, amount: 0.1 },
  { day: 7, amount: 0.5 },
  { day: 30, amount: 2 },
];

@Injectable()
export class CheckinService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.ensureSettings();
  }

  async ensureSettings() {
    await this.prisma.checkinSettings.upsert({
      where: { id: 'default' },
      create: {
        id: 'default',
        enabled: false,
        dailyRewardAmount: 0.05,
        maxBalance: 10,
        minBalance: 0,
        continuousEnabled: false,
        continuousRewards: JSON.stringify(DEFAULT_CONTINUOUS),
      },
      update: {},
    });
  }

  async getSettings() {
    await this.ensureSettings();
    const row = await this.prisma.checkinSettings.findUnique({
      where: { id: 'default' },
    });
    return this.mapSettings(row!);
  }

  async updateSettings(
    input: {
      enabled?: boolean;
      dailyRewardAmount?: number;
      maxBalance?: number;
      minBalance?: number;
      continuousEnabled?: boolean;
      continuousRewards?: ContinuousReward[];
    },
    actor?: Actor,
  ) {
    await this.ensureSettings();
    const data: Record<string, unknown> = {};
    if (input.enabled != null) data.enabled = Boolean(input.enabled);
    if (input.dailyRewardAmount != null) {
      if (input.dailyRewardAmount < 0) {
        throw new BadRequestException('每日奖励不能为负');
      }
      data.dailyRewardAmount = Number(input.dailyRewardAmount);
    }
    if (input.maxBalance != null) {
      if (input.maxBalance < 0) throw new BadRequestException('最大余额不能为负');
      data.maxBalance = Number(input.maxBalance);
    }
    if (input.minBalance != null) {
      if (input.minBalance < 0) throw new BadRequestException('最低余额不能为负');
      data.minBalance = Number(input.minBalance);
    }
    if (input.continuousEnabled != null) {
      data.continuousEnabled = Boolean(input.continuousEnabled);
    }
    if (input.continuousRewards != null) {
      data.continuousRewards = JSON.stringify(
        this.normalizeContinuous(input.continuousRewards),
      );
    }

    const row = await this.prisma.checkinSettings.update({
      where: { id: 'default' },
      data,
    });

    await this.prisma.adminActionLog.create({
      data: {
        adminId: actor?.id || null,
        action: 'UPDATE_CHECKIN_SETTINGS',
        description: JSON.stringify(data),
        ip: actor?.ip || '',
      },
    });

    return this.mapSettings(row);
  }

  async getStatus(userId: string) {
    const settings = await this.getSettings();
    const user = await this.requireActiveUser(userId);
    const today = this.todayKey();
    const checkedToday = await this.prisma.userCheckin.findUnique({
      where: { userId_checkDate: { userId, checkDate: today } },
    });

    const streak = await this.computeStreak(userId, today, Boolean(checkedToday));
    const nextReward = this.resolveRewardAmount(settings, streak.nextStreakDay);
    const eligibility = this.checkEligibility(user.balance, settings);

    const [totalRewardAgg, historyCount, recent] = await Promise.all([
      this.prisma.userCheckin.aggregate({
        where: { userId },
        _sum: { rewardAmount: true },
        _count: { _all: true },
      }),
      this.prisma.balanceTransaction.aggregate({
        where: { userId, type: 'CHECK_IN_REWARD' },
        _sum: { amount: true },
      }),
      this.prisma.userCheckin.findMany({
        where: { userId },
        orderBy: { checkDate: 'desc' },
        take: 31,
      }),
    ]);

    const monthKeys = this.monthDateKeys();
    const monthRows = await this.prisma.userCheckin.findMany({
      where: { userId, checkDate: { in: monthKeys } },
      select: { checkDate: true, rewardAmount: true },
    });
    const checkedSet = new Set(monthRows.map((r) => r.checkDate));

    return {
      enabled: settings.enabled,
      settings: {
        dailyRewardAmount: settings.dailyRewardAmount,
        maxBalance: settings.maxBalance,
        minBalance: settings.minBalance,
        continuousEnabled: settings.continuousEnabled,
        continuousRewards: settings.continuousRewards,
      },
      balance: user.balance,
      today,
      checkedToday: Boolean(checkedToday),
      todayReward: checkedToday?.rewardAmount ?? nextReward,
      previewReward: nextReward,
      streakDays: streak.currentStreak,
      totalCheckins: totalRewardAgg._count._all || 0,
      totalReward:
        Number(totalRewardAgg._sum.rewardAmount || 0) ||
        Number(historyCount._sum.amount || 0),
      canCheckin: settings.enabled && !checkedToday && eligibility.ok,
      blockReason: !settings.enabled
        ? '签到功能未开启'
        : checkedToday
          ? '今日已签到'
          : eligibility.ok
            ? ''
            : eligibility.reason,
      calendar: monthKeys.map((d) => ({
        date: d,
        checked: checkedSet.has(d),
        isToday: d === today,
      })),
      history: recent.map((r) => ({
        date: r.checkDate,
        rewardAmount: r.rewardAmount,
        streakDay: r.streakDay,
        source: r.source,
        status: '已签到',
        createdAt: r.createdAt,
      })),
    };
  }

  async checkin(userId: string, actorIp = '') {
    const settings = await this.getSettings();
    if (!settings.enabled) {
      throw new ForbiddenException('签到功能未开启');
    }

    const user = await this.requireActiveUser(userId);
    const eligibility = this.checkEligibility(user.balance, settings);
    if (!eligibility.ok) {
      throw new BadRequestException(eligibility.reason);
    }

    const today = this.todayKey();
    const existing = await this.prisma.userCheckin.findUnique({
      where: { userId_checkDate: { userId, checkDate: today } },
    });
    if (existing) {
      throw new BadRequestException('今日已签到，请勿重复操作');
    }

    const streak = await this.computeStreak(userId, today, false);
    const streakDay = streak.nextStreakDay;
    const reward = this.resolveRewardAmount(settings, streakDay);
    if (reward <= 0) {
      throw new BadRequestException('当前签到奖励为 0，请联系管理员');
    }

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const locked = await tx.user.findUnique({ where: { id: userId } });
        if (!locked || locked.status !== Status.ACTIVE || locked.deletedAt) {
          throw new ForbiddenException('账号状态异常，无法签到');
        }
        const elig2 = this.checkEligibility(locked.balance, settings);
        if (!elig2.ok) throw new BadRequestException(elig2.reason);

        const dup = await tx.userCheckin.findUnique({
          where: { userId_checkDate: { userId, checkDate: today } },
        });
        if (dup) {
          throw new BadRequestException('今日已签到，请勿重复操作');
        }

        const before = locked.balance;
        const after = before + reward;
        await tx.user.update({
          where: { id: userId },
          data: { balance: after },
        });
        await tx.balanceTransaction.create({
          data: {
            userId,
            type: 'CHECK_IN_REWARD',
            amount: reward,
            beforeBalance: before,
            afterBalance: after,
            description: '每日签到奖励',
          },
        });
        const row = await tx.userCheckin.create({
          data: {
            userId,
            checkDate: today,
            rewardAmount: reward,
            streakDay,
            source: 'checkin',
            reason: streakDay > 1 ? `连续签到第 ${streakDay} 天` : '每日签到',
          },
        });
        await tx.userNotification.create({
          data: {
            userId,
            title: '指挥官，今日智能补给已到账。',
            content: `账户余额：+$${reward.toFixed(4)}\n连续签到：${streakDay} 天`,
            type: 'activity',
          },
        });
        await tx.auditLog.create({
          data: {
            userId,
            action: 'CHECKIN',
            resource: 'checkin',
            detail: `date=${today};reward=${reward};streak=${streakDay}`,
            ip: actorIp,
          },
        });
        return { row, before, after, reward, streakDay };
      });

      return {
        success: true,
        message: '指挥官，今日智能补给已到账。',
        reward: result.reward,
        balance: result.after,
        beforeBalance: result.before,
        streakDays: result.streakDay,
        checkDate: today,
        brand: {
          title: '指挥官，',
          body: '今日智能补给已到账。',
          amountLabel: `账户余额：+$${result.reward.toFixed(4)}`,
        },
      };
    } catch (e: any) {
      if (e?.code === 'P2002') {
        throw new BadRequestException('今日已签到，请勿重复操作');
      }
      throw e;
    }
  }

  async history(userId: string, page = 1, pageSize = 30) {
    const take = Math.min(100, Math.max(1, pageSize));
    const skip = (Math.max(1, page) - 1) * take;
    const [total, items] = await Promise.all([
      this.prisma.userCheckin.count({ where: { userId } }),
      this.prisma.userCheckin.findMany({
        where: { userId },
        orderBy: { checkDate: 'desc' },
        skip,
        take,
      }),
    ]);
    return {
      total,
      page,
      pageSize: take,
      items: items.map((r) => ({
        date: r.checkDate,
        rewardAmount: r.rewardAmount,
        streakDay: r.streakDay,
        source: r.source,
        status: '已签到',
        createdAt: r.createdAt,
      })),
    };
  }

  async adminList(
    page = 1,
    pageSize = 50,
    opts?: { userId?: string; username?: string },
  ) {
    const take = Math.min(100, Math.max(1, pageSize));
    const skip = (Math.max(1, page) - 1) * take;
    let userId = opts?.userId;
    if (!userId && opts?.username) {
      const u = await this.prisma.user.findFirst({
        where: {
          OR: [
            { username: { contains: opts.username } },
            { email: { contains: opts.username } },
          ],
        },
        select: { id: true },
      });
      userId = u?.id;
    }
    const where = userId ? { userId } : {};
    const [total, items] = await Promise.all([
      this.prisma.userCheckin.count({ where }),
      this.prisma.userCheckin.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          user: { select: { id: true, username: true, email: true } },
        },
      }),
    ]);
    return {
      total,
      page,
      pageSize: take,
      items: items.map((r) => ({
        id: r.id,
        userId: r.userId,
        username: r.user.username,
        email: r.user.email,
        checkDate: r.checkDate,
        rewardAmount: r.rewardAmount,
        streakDay: r.streakDay,
        source: r.source,
        reason: r.reason,
        createdAt: r.createdAt,
      })),
    };
  }

  async adminGrant(
    userId: string,
    amount: number,
    reason: string,
    actor?: Actor,
  ) {
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('补发金额必须大于 0');
    }
    const user = await this.requireActiveUser(userId);
    const before = user.balance;
    const after = before + amount;
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { balance: after },
      }),
      this.prisma.balanceTransaction.create({
        data: {
          userId,
          type: 'CHECK_IN_REWARD',
          amount,
          beforeBalance: before,
          afterBalance: after,
          description: reason?.trim() || '管理员补发签到奖励',
        },
      }),
      this.prisma.userNotification.create({
        data: {
          userId,
          title: '您收到签到奖励补发',
          content: `金额：+$${amount.toFixed(4)}\n原因：${reason?.trim() || '活动奖励'}`,
          type: 'activity',
        },
      }),
      this.prisma.adminActionLog.create({
        data: {
          adminId: actor?.id || null,
          targetUserId: userId,
          action: 'CHECKIN_GRANT',
          description: `amount=${amount};reason=${reason || ''}`,
          ip: actor?.ip || '',
        },
      }),
      this.prisma.auditLog.create({
        data: {
          userId: actor?.id || null,
          action: 'CHECKIN_GRANT',
          resource: 'checkin',
          detail: `target=${userId};amount=${amount};reason=${reason || ''}`,
          ip: actor?.ip || '',
        },
      }),
    ]);

    return {
      success: true,
      userId,
      username: user.username,
      amount,
      beforeBalance: before,
      afterBalance: after,
      reason: reason?.trim() || '活动奖励',
    };
  }

  private mapSettings(row: {
    id: string;
    enabled: boolean;
    dailyRewardAmount: number;
    maxBalance: number;
    minBalance: number;
    continuousEnabled: boolean;
    continuousRewards: string;
  }) {
    return {
      id: row.id,
      enabled: row.enabled,
      dailyRewardAmount: row.dailyRewardAmount,
      maxBalance: row.maxBalance,
      minBalance: row.minBalance,
      continuousEnabled: row.continuousEnabled,
      continuousRewards: this.parseContinuous(row.continuousRewards),
    };
  }

  private parseContinuous(raw: string): ContinuousReward[] {
    try {
      const arr = JSON.parse(raw || '[]');
      if (!Array.isArray(arr)) return DEFAULT_CONTINUOUS;
      return this.normalizeContinuous(arr);
    } catch {
      return DEFAULT_CONTINUOUS;
    }
  }

  private normalizeContinuous(list: any[]): ContinuousReward[] {
    return list
      .map((x) => ({
        day: Math.max(1, Math.floor(Number(x.day) || 1)),
        amount: Math.max(0, Number(x.amount) || 0),
      }))
      .filter((x) => x.day > 0)
      .sort((a, b) => a.day - b.day);
  }

  private resolveRewardAmount(
    settings: {
      dailyRewardAmount: number;
      continuousEnabled: boolean;
      continuousRewards: ContinuousReward[];
    },
    streakDay: number,
  ) {
    if (settings.continuousEnabled && settings.continuousRewards.length) {
      const exact = settings.continuousRewards.find((r) => r.day === streakDay);
      if (exact) return Number(exact.amount);
      let ladder = settings.dailyRewardAmount;
      for (const r of settings.continuousRewards) {
        if (r.day <= streakDay) ladder = r.amount;
      }
      return Number(ladder);
    }
    return Number(settings.dailyRewardAmount || 0);
  }

  private checkEligibility(
    balance: number,
    settings: { maxBalance: number; minBalance: number },
  ): { ok: boolean; reason: string } {
    if (settings.maxBalance > 0 && balance >= settings.maxBalance) {
      return {
        ok: false,
        reason: '当前账户余额已达到签到奖励上限。',
      };
    }
    if (settings.minBalance > 0 && balance >= settings.minBalance) {
      return {
        ok: false,
        reason: `仅余额低于 $${settings.minBalance.toFixed(2)} 时可签到领取奖励。`,
      };
    }
    return { ok: true, reason: '' };
  }

  private async computeStreak(
    userId: string,
    today: string,
    checkedToday: boolean,
  ) {
    let current = 0;
    let cursor = checkedToday ? today : this.shiftDate(today, -1);
    for (let i = 0; i < 400; i++) {
      const row = await this.prisma.userCheckin.findUnique({
        where: { userId_checkDate: { userId, checkDate: cursor } },
      });
      if (!row) break;
      current += 1;
      cursor = this.shiftDate(cursor, -1);
    }
    const nextStreakDay = checkedToday ? current : current + 1;
    return {
      currentStreak: current,
      nextStreakDay: Math.max(1, nextStreakDay),
    };
  }

  private todayKey() {
    return this.formatDateInShanghai(new Date());
  }

  private formatDateInShanghai(d: Date) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(d);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    return `${y}-${m}-${day}`;
  }

  private shiftDate(ymd: string, deltaDays: number) {
    const [y, m, d] = ymd.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  private monthDateKeys() {
    const today = this.todayKey();
    const [y, m] = today.split('-').map(Number);
    const days = new Date(y, m, 0).getDate();
    const keys: string[] = [];
    for (let d = 1; d <= days; d++) {
      keys.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    }
    return keys;
  }

  private async requireActiveUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new NotFoundException('用户不存在');
    if (user.status !== Status.ACTIVE) {
      throw new ForbiddenException('账号状态异常，无法签到');
    }
    return user;
  }
}