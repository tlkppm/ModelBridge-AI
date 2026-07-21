import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Role, Status } from '@prisma/client';

type AdminActor = { id?: string; ip?: string };

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async updateProfile(
    userId: string,
    data: {
      email?: string;
      ipWhitelist?: string;
      nickname?: string;
      phone?: string;
      timezone?: string;
      language?: string;
    },
  ) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.email != null ? { email: data.email } : {}),
        ...(data.ipWhitelist != null ? { ipWhitelist: data.ipWhitelist } : {}),
        ...(data.nickname != null ? { nickname: data.nickname } : {}),
        ...(data.phone != null ? { phone: data.phone } : {}),
        ...(data.timezone != null ? { timezone: data.timezone } : {}),
        ...(data.language != null ? { language: data.language } : {}),
      },
    });
    return this.publicUser(user);
  }

  async exportMyData(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('用户不存在');

    const [
      apiKeys,
      projects,
      quotas,
      plans,
      usageLogs,
      loginLogs,
      notifications,
      consents,
      privacy,
    ] = await Promise.all([
      this.prisma.apiKey.findMany({
        where: { userId },
        select: {
          id: true,
          name: true,
          status: true,
          permissions: true,
          expiresAt: true,
          createdAt: true,
          lastUsedAt: true,
          key: true,
        },
      }),
      this.prisma.project.findMany({ where: { userId } }),
      this.prisma.userQuota.findMany({ where: { userId } }),
      this.prisma.userPlan.findMany({
        where: { userId },
        include: { plan: { select: { name: true, monthlyPrice: true } } },
      }),
      this.prisma.usageLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
      this.prisma.loginLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 200,
      }),
      this.prisma.userNotification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.userConsent.findMany({ where: { userId } }),
      this.prisma.userPrivacySetting.findUnique({ where: { userId } }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      profile: this.publicUser(user),
      apiKeys: apiKeys.map((k) => ({
        ...k,
        key: this.maskKey(k.key),
      })),
      projects,
      quotas,
      subscriptionHistory: plans,
      usageLogs,
      loginLogs,
      notifications,
      consents,
      privacy,
    };
  }

  async deleteMyAccount(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('用户不存在');
    if (user.role === 'ADMIN' || user.roleCode === 'SUPER_ADMIN') {
      throw new ForbiddenException('管理员账号请通过后台处理，不可自助删除');
    }
    await this.prisma.user.delete({ where: { id: userId } });
    await this.prisma.auditLog.create({
      data: {
        action: 'DELETE_ACCOUNT',
        resource: 'user',
        detail: `username=${user.username}`,
      },
    });
    return { success: true };
  }

  async list(
    page = 1,
    pageSize = 20,
    opts?: {
      keyword?: string;
      status?: string;
      levelCode?: string;
      riskLevel?: string;
      sortBy?: string;
      sortOrder?: 'asc' | 'desc';
    },
  ) {
    const keyword = opts?.keyword?.trim();
    const where: Record<string, unknown> = {
      deletedAt: null,
    };
    if (keyword) {
      where.OR = [
        { username: { contains: keyword } },
        { email: { contains: keyword } },
        { nickname: { contains: keyword } },
      ];
    }
    if (opts?.status) where.status = opts.status;
    if (opts?.levelCode) where.levelCode = opts.levelCode;
    if (opts?.riskLevel) where.riskLevel = opts.riskLevel;

    const sortBy = opts?.sortBy || 'createdAt';
    const sortOrder = opts?.sortOrder === 'asc' ? 'asc' : 'desc';
    const orderBy: Record<string, 'asc' | 'desc'> = {
      [['createdAt', 'lastLoginAt', 'balance', 'riskScore', 'username'].includes(
        sortBy,
      )
        ? sortBy
        : 'createdAt']: sortOrder,
    };

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip: (page - 1) * pageSize,
        take: pageSize,
        orderBy,
        select: {
          id: true,
          username: true,
          email: true,
          avatar: true,
          nickname: true,
          role: true,
          roleCode: true,
          levelCode: true,
          balance: true,
          status: true,
          ipWhitelist: true,
          riskScore: true,
          riskLevel: true,
          lastLoginAt: true,
          banReason: true,
          bannedUntil: true,
          forcePasswordChange: true,
          createdAt: true,
          userPlans: {
            where: { status: 'ACTIVE' },
            take: 1,
            orderBy: { createdAt: 'desc' },
            include: { plan: { select: { id: true, name: true } } },
          },
          quotas: {
            where: { quotaType: 'TOKEN' },
            take: 1,
          },
          _count: { select: { apiKeys: true } },
        },
      }),
    ]);

    return {
      total,
      page,
      pageSize,
      items: items.map((u) => ({
        id: u.id,
        username: u.username,
        email: u.email,
        avatar: u.avatar,
        nickname: u.nickname,
        role: u.role,
        roleCode: u.roleCode,
        levelCode: u.levelCode,
        balance: u.balance,
        status: u.status,
        riskScore: u.riskScore,
        riskLevel: u.riskLevel,
        lastLoginAt: u.lastLoginAt,
        banReason: u.banReason,
        bannedUntil: u.bannedUntil,
        forcePasswordChange: u.forcePasswordChange,
        createdAt: u.createdAt,
        currentPlan: u.userPlans[0]?.plan?.name || null,
        tokenUsed: u.quotas[0]?.used ?? 0,
        tokenTotal: u.quotas[0]?.total ?? 0,
        apiKeyCount: u._count.apiKeys,
      })),
    };
  }

  async getAdminDetail(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        phone: true,
        nickname: true,
        avatar: true,
        role: true,
        roleCode: true,
        levelCode: true,
        balance: true,
        status: true,
        riskScore: true,
        riskLevel: true,
        lastLoginAt: true,
        lastLoginIp: true,
        timezone: true,
        language: true,
        emailVerified: true,
        forcePasswordChange: true,
        banReason: true,
        banNote: true,
        bannedAt: true,
        bannedUntil: true,
        apiPermissions: true,
        maxConcurrency: true,
        rateLimitPerMin: true,
        deletedAt: true,
        createdAt: true,
      },
    });
    if (!user) throw new NotFoundException('用户不存在');

    const [
      apiKeys,
      quotas,
      plans,
      loginLogs,
      usageLogs,
      twoFactor,
      sessions,
      actionLogs,
      balanceTx,
    ] = await Promise.all([
      this.prisma.apiKey.findMany({
        where: { userId },
        select: {
          id: true,
          name: true,
          status: true,
          permissions: true,
          expiresAt: true,
          lastUsedAt: true,
          usageCount: true,
          createdAt: true,
          project: { select: { id: true, name: true } },
        },
      }),
      this.prisma.userQuota.findMany({ where: { userId } }),
      this.prisma.userPlan.findMany({
        where: { userId },
        include: { plan: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      this.prisma.loginLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.usageLog.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      this.prisma.userTwoFactor.findUnique({
        where: { userId },
        select: { enabled: true },
      }),
      this.prisma.userSession.findMany({
        where: { userId, revoked: false },
        orderBy: { lastSeenAt: 'desc' },
        take: 20,
        select: {
          id: true,
          device: true,
          browser: true,
          ip: true,
          lastSeenAt: true,
          createdAt: true,
        },
      }),
      this.prisma.adminActionLog.findMany({
        where: { targetUserId: userId },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      this.prisma.balanceTransaction.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
    ]);

    const securityScore = this.calcSecurityScore({
      emailVerified: user.emailVerified,
      twoFactorEnabled: Boolean(twoFactor?.enabled),
      riskScore: user.riskScore,
      status: user.status,
    });

    return {
      user,
      apiKeys,
      quotas,
      subscriptionHistory: plans,
      loginLogs,
      usageLogs,
      sessions,
      actionLogs,
      balanceTransactions: balanceTx,
      security: {
        twoFactorEnabled: Boolean(twoFactor?.enabled),
        emailVerified: user.emailVerified,
        activeSessions: sessions.length,
        securityScore,
        securityLevel:
          securityScore >= 80 ? '高' : securityScore >= 50 ? '中' : '低',
      },
    };
  }

  async adminUpdateProfile(
    userId: string,
    data: {
      username?: string;
      nickname?: string;
      email?: string;
      phone?: string;
      avatar?: string;
      levelCode?: string;
      roleCode?: string;
      role?: Role;
      apiPermissions?: string;
      maxConcurrency?: number;
      rateLimitPerMin?: number;
    },
    actor?: AdminActor,
  ) {
    const user = await this.requireUser(userId);
    if (data.username && data.username !== user.username) {
      const clash = await this.prisma.user.findUnique({
        where: { username: data.username },
      });
      if (clash) throw new BadRequestException('用户名已存在');
    }
    if (data.email && data.email !== user.email) {
      const clash = await this.prisma.user.findUnique({
        where: { email: data.email },
      });
      if (clash) throw new BadRequestException('邮箱已存在');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(data.username != null ? { username: data.username } : {}),
        ...(data.nickname != null ? { nickname: data.nickname } : {}),
        ...(data.email != null ? { email: data.email } : {}),
        ...(data.phone != null ? { phone: data.phone } : {}),
        ...(data.avatar != null ? { avatar: data.avatar } : {}),
        ...(data.levelCode != null ? { levelCode: data.levelCode } : {}),
        ...(data.roleCode != null ? { roleCode: data.roleCode } : {}),
        ...(data.role != null ? { role: data.role } : {}),
        ...(data.apiPermissions != null
          ? { apiPermissions: data.apiPermissions }
          : {}),
        ...(data.maxConcurrency != null
          ? { maxConcurrency: data.maxConcurrency }
          : {}),
        ...(data.rateLimitPerMin != null
          ? { rateLimitPerMin: data.rateLimitPerMin }
          : {}),
      },
      select: {
        id: true,
        username: true,
        email: true,
        nickname: true,
        phone: true,
        avatar: true,
        levelCode: true,
        roleCode: true,
        role: true,
        apiPermissions: true,
        maxConcurrency: true,
        rateLimitPerMin: true,
      },
    });

    await this.logAdmin(actor, userId, 'UPDATE_PROFILE', JSON.stringify(data));
    return updated;
  }

  async setBalance(userId: string, balance: number, actor?: AdminActor) {
    if (balance < 0) {
      throw new BadRequestException('余额不能为负');
    }
    const user = await this.requireUser(userId);
    const before = user.balance;
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { balance },
      select: {
        id: true,
        username: true,
        balance: true,
      },
    });
    await this.prisma.balanceTransaction.create({
      data: {
        userId,
        type: 'adjust',
        amount: balance - before,
        beforeBalance: before,
        afterBalance: balance,
        description: '管理员设置余额',
      },
    });
    await this.logAdmin(
      actor,
      userId,
      'SET_BALANCE',
      `before=${before};after=${balance}`,
    );
    return updated;
  }

  /** 调整/赠送/冻结 Token 等额度 */
  async adjustQuota(
    userId: string,
    data: {
      quotaType?: string;
      delta?: number;
      total?: number;
      frozen?: boolean;
    },
    actor?: AdminActor,
  ) {
    await this.requireUser(userId);
    const quotaType = (data.quotaType || 'TOKEN').toUpperCase();
    const existing = await this.prisma.userQuota.findUnique({
      where: { userId_quotaType: { userId, quotaType } },
    });

    let nextTotal = existing?.total ?? 0;
    if (data.total != null) nextTotal = Math.max(0, data.total);
    else if (data.delta != null) nextTotal = Math.max(0, nextTotal + data.delta);

    const beforeTotal = existing?.total ?? 0;
    const row = await this.prisma.userQuota.upsert({
      where: { userId_quotaType: { userId, quotaType } },
      create: {
        userId,
        quotaType,
        total: nextTotal,
        used: 0,
        frozen: Boolean(data.frozen),
      },
      update: {
        total: nextTotal,
        ...(data.frozen != null ? { frozen: data.frozen } : {}),
      },
    });

    await this.logAdmin(
      actor,
      userId,
      'ADJUST_QUOTA',
      JSON.stringify({
        quotaType,
        total: row.total,
        frozen: row.frozen,
        delta: data.delta,
      }),
    );

    try {
      await this.prisma.quotaAdjustmentLog.create({
        data: {
          userId,
          adminId: actor?.id || null,
          type: (data.delta || 0) > 0 ? 'gift' : 'adjust',
          quotaType: quotaType.toLowerCase(),
          beforeValue: String(beforeTotal),
          afterValue: String(row.total),
          delta: row.total - beforeTotal,
          reason: '管理员调整 UserQuota',
          ip: actor?.ip || '',
        },
      });
      if (data.delta != null && data.delta !== 0) {
        await this.prisma.userNotification.create({
          data: {
            userId,
            title: '您的套餐额度已调整。',
            content: `调整内容：${quotaType} ${data.delta > 0 ? '+' : ''}${data.delta}\n操作原因：管理员调整`,
            type: 'quota',
          },
        });
      }
    } catch {
      // tables may be unavailable during partial deploy
    }

    return row;
  }

  async setStatus(userId: string, status: Status, actor?: AdminActor) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN' && status !== Status.ACTIVE) {
      throw new BadRequestException('不能禁用/封禁管理员');
    }
    const data: Record<string, unknown> = { status };
    if (status === Status.ACTIVE) {
      data.banReason = '';
      data.banNote = '';
      data.bannedAt = null;
      data.bannedUntil = null;
      data.loginLockedUntil = null;
      data.loginFailCount = 0;
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data,
      select: {
        id: true,
        username: true,
        status: true,
      },
    });
    await this.logAdmin(actor, userId, 'SET_STATUS', `status=${status}`);
    return updated;
  }

  async banUser(
    userId: string,
    data: {
      reason?: string;
      note?: string;
      /** 小时；0/空=永久 */
      hours?: number;
    },
    actor?: AdminActor,
  ) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN') {
      throw new BadRequestException('不能封禁管理员');
    }
    const hours = data.hours && data.hours > 0 ? data.hours : 0;
    const bannedUntil =
      hours > 0 ? new Date(Date.now() + hours * 3600_000) : null;
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status: Status.BANNED,
        banReason: data.reason || '管理员封禁',
        banNote: data.note || '',
        bannedAt: new Date(),
        bannedUntil,
      },
      select: {
        id: true,
        username: true,
        status: true,
        banReason: true,
        bannedUntil: true,
      },
    });
    // 封禁时踢下线
    await this.prisma.userSession.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    await this.logAdmin(
      actor,
      userId,
      'BAN_USER',
      `reason=${updated.banReason};until=${bannedUntil?.toISOString() || 'permanent'}`,
    );
    await this.prisma.userNotification.create({
      data: {
        userId,
        title: '账号已封禁',
        content: updated.banReason || '您的账号已被管理员封禁',
        type: 'security',
      },
    });
    return updated;
  }

  async unbanUser(userId: string, actor?: AdminActor) {
    await this.requireUser(userId);
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        status: Status.ACTIVE,
        banReason: '',
        banNote: '',
        bannedAt: null,
        bannedUntil: null,
      },
      select: { id: true, username: true, status: true },
    });
    await this.logAdmin(actor, userId, 'UNBAN_USER', 'restored');
    return updated;
  }

  /** 生成临时密码；管理员不可见原密码 */
  async resetPassword(
    userId: string,
    opts?: { temporaryPassword?: string; forceChange?: boolean },
    actor?: AdminActor,
  ) {
    await this.requireUser(userId);
    const temp =
      opts?.temporaryPassword?.trim() ||
      `Tmp${randomBytes(4).toString('hex')}!`;
    if (temp.length < 8) {
      throw new BadRequestException('临时密码至少 8 位');
    }
    const hash = await bcrypt.hash(temp, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        password: hash,
        forcePasswordChange: opts?.forceChange !== false,
        loginFailCount: 0,
        loginLockedUntil: null,
      },
    });
    await this.prisma.userSession.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    await this.logAdmin(actor, userId, 'RESET_PASSWORD', 'temporary password issued');
    return {
      temporaryPassword: temp,
      forcePasswordChange: opts?.forceChange !== false,
    };
  }

  async setForcePasswordChange(
    userId: string,
    force: boolean,
    actor?: AdminActor,
  ) {
    await this.requireUser(userId);
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { forcePasswordChange: force },
      select: { id: true, forcePasswordChange: true },
    });
    await this.logAdmin(
      actor,
      userId,
      'FORCE_PASSWORD_CHANGE',
      `force=${force}`,
    );
    return updated;
  }

  /** 撤销所有会话（强制退出） */
  async forceLogout(userId: string, actor?: AdminActor) {
    await this.requireUser(userId);
    const result = await this.prisma.userSession.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    await this.logAdmin(
      actor,
      userId,
      'FORCE_LOGOUT',
      `revoked=${result.count}`,
    );
    return { revoked: result.count };
  }

  async resetAllApiKeys(userId: string, actor?: AdminActor) {
    await this.requireUser(userId);
    const result = await this.prisma.apiKey.updateMany({
      where: { userId },
      data: { status: Status.DISABLED },
    });
    await this.logAdmin(
      actor,
      userId,
      'RESET_ALL_API_KEYS',
      `disabled=${result.count}`,
    );
    return { disabled: result.count };
  }

  async setApiKeyStatus(
    userId: string,
    keyId: string,
    status: Status,
    actor?: AdminActor,
  ) {
    const key = await this.prisma.apiKey.findFirst({
      where: { id: keyId, userId },
    });
    if (!key) throw new NotFoundException('API Key 不存在');
    const updated = await this.prisma.apiKey.update({
      where: { id: keyId },
      data: { status },
      select: { id: true, name: true, status: true },
    });
    await this.logAdmin(
      actor,
      userId,
      'SET_API_KEY_STATUS',
      `keyId=${keyId};status=${status}`,
    );
    return updated;
  }

  async deleteApiKey(userId: string, keyId: string, actor?: AdminActor) {
    const key = await this.prisma.apiKey.findFirst({
      where: { id: keyId, userId },
    });
    if (!key) throw new NotFoundException('API Key 不存在');
    await this.prisma.apiKey.delete({ where: { id: keyId } });
    await this.logAdmin(actor, userId, 'DELETE_API_KEY', `keyId=${keyId}`);
    return { success: true };
  }

  async assignPlan(
    userId: string,
    data: {
      planId: string;
      days?: number;
      expireNow?: boolean;
    },
    actor?: AdminActor,
  ) {
    await this.requireUser(userId);
    const plan = await this.prisma.plan.findUnique({
      where: { id: data.planId },
    });
    if (!plan) throw new NotFoundException('套餐不存在');

    if (data.expireNow) {
      await this.prisma.userPlan.updateMany({
        where: { userId, status: 'ACTIVE' },
        data: { status: 'EXPIRED', endTime: new Date() },
      });
      await this.logAdmin(
        actor,
        userId,
        'EXPIRE_PLAN',
        `planId=${data.planId}`,
      );
      return { success: true, expired: true };
    }

    await this.prisma.userPlan.updateMany({
      where: { userId, status: 'ACTIVE' },
      data: { status: 'CANCELLED', endTime: new Date() },
    });
    const days = data.days && data.days > 0 ? data.days : 30;
    const endTime = new Date(Date.now() + days * 86400_000);
    const row = await this.prisma.userPlan.create({
      data: {
        userId,
        planId: plan.id,
        status: 'ACTIVE',
        startTime: new Date(),
        endTime,
        billingCycle: 'MONTHLY',
      },
      include: { plan: { select: { id: true, name: true } } },
    });
    await this.logAdmin(
      actor,
      userId,
      'ASSIGN_PLAN',
      `plan=${plan.name};days=${days}`,
    );
    return row;
  }

  async notifyUser(
    userId: string,
    data: { title: string; content?: string; type?: string },
    actor?: AdminActor,
  ) {
    await this.requireUser(userId);
    const n = await this.prisma.userNotification.create({
      data: {
        userId,
        title: data.title,
        content: data.content || '',
        type: data.type || 'system',
      },
    });
    await this.logAdmin(
      actor,
      userId,
      'NOTIFY_USER',
      `title=${data.title}`,
    );
    return n;
  }

  async softDelete(userId: string, actor?: AdminActor) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN') {
      throw new BadRequestException('不能删除管理员');
    }
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        deletedAt: new Date(),
        status: Status.DISABLED,
      },
      select: { id: true, username: true, deletedAt: true },
    });
    await this.prisma.userSession.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    await this.logAdmin(actor, userId, 'SOFT_DELETE', 'soft deleted');
    return updated;
  }

  /**
   * 风险控制：调风险分/等级、限流、冻结 API、封禁
   */
  async riskControl(
    userId: string,
    data: {
      action: 'set_risk' | 'limit' | 'freeze_api' | 'unfreeze_api' | 'ban';
      riskScore?: number;
      riskLevel?: string;
      rateLimitPerMin?: number;
      maxConcurrency?: number;
      reason?: string;
    },
    actor?: AdminActor,
  ) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN' && data.action === 'ban') {
      throw new BadRequestException('不能对管理员执行封禁');
    }

    if (data.action === 'ban') {
      return this.banUser(
        userId,
        { reason: data.reason || '风险控制封禁' },
        actor,
      );
    }

    if (data.action === 'freeze_api') {
      await this.prisma.apiKey.updateMany({
        where: { userId },
        data: { status: Status.DISABLED },
      });
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          apiPermissions: 'none',
          riskLevel: data.riskLevel || 'HIGH',
          riskScore: data.riskScore ?? Math.max(user.riskScore, 80),
        },
        select: {
          id: true,
          riskLevel: true,
          riskScore: true,
          apiPermissions: true,
        },
      });
      await this.logAdmin(
        actor,
        userId,
        'RISK_FREEZE_API',
        data.reason || '冻结 API',
      );
      return updated;
    }

    if (data.action === 'unfreeze_api') {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          apiPermissions: '*',
          riskLevel: data.riskLevel || 'LOW',
          riskScore: data.riskScore ?? 0,
        },
        select: {
          id: true,
          riskLevel: true,
          riskScore: true,
          apiPermissions: true,
        },
      });
      await this.logAdmin(actor, userId, 'RISK_UNFREEZE_API', '恢复 API');
      return updated;
    }

    if (data.action === 'limit') {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          rateLimitPerMin: data.rateLimitPerMin ?? 30,
          maxConcurrency: data.maxConcurrency ?? 2,
          riskLevel: data.riskLevel || user.riskLevel,
          riskScore: data.riskScore ?? user.riskScore,
        },
        select: {
          id: true,
          rateLimitPerMin: true,
          maxConcurrency: true,
          riskLevel: true,
          riskScore: true,
        },
      });
      await this.logAdmin(
        actor,
        userId,
        'RISK_LIMIT',
        `rpm=${updated.rateLimitPerMin};conc=${updated.maxConcurrency}`,
      );
      return updated;
    }

    // set_risk
    const level = (data.riskLevel || user.riskLevel || 'LOW').toUpperCase();
    const score =
      data.riskScore != null
        ? Math.max(0, Math.min(100, data.riskScore))
        : level === 'HIGH'
          ? 80
          : level === 'MEDIUM'
            ? 50
            : 10;
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { riskLevel: level, riskScore: score },
      select: { id: true, riskLevel: true, riskScore: true },
    });
    await this.logAdmin(
      actor,
      userId,
      'SET_RISK',
      `level=${level};score=${score}`,
    );
    return updated;
  }

  /** 永久删除用户（高危，保留审计日志） */
  async hardDelete(userId: string, actor?: AdminActor) {
    const user = await this.requireUser(userId);
    if (user.role === 'ADMIN') {
      throw new BadRequestException('不能删除管理员');
    }
    await this.prisma.userSession.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    // 先记日志再删用户
    await this.logAdmin(
      actor,
      userId,
      'HARD_DELETE',
      `username=${user.username};email=${user.email}`,
    );
    await this.prisma.user.delete({ where: { id: userId } });
    return { success: true, deleted: user.username };
  }

  async batchAction(
    ids: string[],
    action: 'disable' | 'enable' | 'notify' | 'adjust_quota',
    payload?: {
      title?: string;
      content?: string;
      quotaType?: string;
      delta?: number;
    },
    actor?: AdminActor,
  ) {
    const unique = [...new Set(ids.filter(Boolean))];
    if (!unique.length) throw new BadRequestException('未选择用户');
    const results: Array<{ id: string; ok: boolean; error?: string }> = [];
    for (const id of unique) {
      try {
        if (action === 'disable') {
          await this.setStatus(id, Status.DISABLED, actor);
        } else if (action === 'enable') {
          await this.setStatus(id, Status.ACTIVE, actor);
        } else if (action === 'notify') {
          await this.notifyUser(
            id,
            {
              title: payload?.title || '系统通知',
              content: payload?.content || '',
            },
            actor,
          );
        } else if (action === 'adjust_quota') {
          await this.adjustQuota(
            id,
            {
              quotaType: payload?.quotaType || 'TOKEN',
              delta: payload?.delta ?? 0,
            },
            actor,
          );
        }
        results.push({ id, ok: true });
      } catch (e) {
        results.push({
          id,
          ok: false,
          error: e instanceof Error ? e.message : 'failed',
        });
      }
    }
    return { total: unique.length, results };
  }

  async listActionLogs(page = 1, pageSize = 50, targetUserId?: string) {
    const where = targetUserId ? { targetUserId } : {};
    const [total, items] = await Promise.all([
      this.prisma.adminActionLog.count({ where }),
      this.prisma.adminActionLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, page, pageSize, items };
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.deletedAt) throw new NotFoundException('用户不存在');
    return user;
  }

  private async logAdmin(
    actor: AdminActor | undefined,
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
        resource: 'user',
        detail: `target=${targetUserId};${description}`,
        ip: actor?.ip || '',
      },
    });
  }

  private calcSecurityScore(input: {
    emailVerified: boolean;
    twoFactorEnabled: boolean;
    riskScore: number;
    status: string;
  }) {
    let score = 40;
    if (input.emailVerified) score += 25;
    if (input.twoFactorEnabled) score += 30;
    score -= Math.min(40, Math.max(0, input.riskScore));
    if (input.status !== 'ACTIVE') score = Math.min(score, 20);
    return Math.max(0, Math.min(100, score));
  }

  private publicUser(user: {
    id: string;
    username: string;
    email: string;
    role: string;
    roleCode?: string | null;
    balance: number;
    status: string;
    ipWhitelist?: string | null;
    nickname?: string | null;
    phone?: string | null;
    timezone?: string | null;
    language?: string | null;
    levelCode?: string | null;
    emailVerified?: boolean | null;
    riskScore?: number | null;
    riskLevel?: string | null;
    lastLoginAt?: Date | null;
    lastLoginIp?: string | null;
    onboardingDone?: boolean | null;
    forcePasswordChange?: boolean | null;
    createdAt: Date;
  }) {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      roleCode: user.roleCode || (user.role === 'ADMIN' ? 'ADMIN' : 'USER'),
      balance: user.balance,
      status: user.status,
      ipWhitelist: user.ipWhitelist || '',
      nickname: user.nickname || '',
      phone: user.phone || '',
      timezone: user.timezone || 'Asia/Shanghai',
      language: user.language || 'zh-CN',
      levelCode: user.levelCode || 'STANDARD',
      emailVerified: Boolean(user.emailVerified),
      riskScore: user.riskScore ?? 0,
      riskLevel: user.riskLevel || 'LOW',
      lastLoginAt: user.lastLoginAt || null,
      lastLoginIp: user.lastLoginIp || '',
      onboardingDone: Boolean(user.onboardingDone),
      forcePasswordChange: Boolean(user.forcePasswordChange),
      createdAt: user.createdAt,
    };
  }

  private maskKey(key: string) {
    if (!key || key.length < 12) return '***';
    return `${key.slice(0, 10)}...${key.slice(-4)}`;
  }
}