import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Status } from '@prisma/client';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { decryptSecret } from '../common/crypto.util';
import {
  canDeleteWorkspace,
  canEditSettings,
  canExportWorkspace,
  canManageMembers,
  canViewUsage,
  defaultRolePermissionFlags,
  defaultWorkspaceAvatar,
  isSeatFull,
  parsePermissionFlags,
  randomWorkspaceName,
  rolePermissionKey,
} from './workspace.util';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  private frontendBase(): string {
    return (
      this.config.get<string>('PUBLIC_APP_URL') ||
      this.config.get<string>('FRONTEND_URL') ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
  }

  private paymentSecret() {
    return (
      this.config.get<string>('PAYMENT_ENCRYPT_SECRET') ||
      this.config.get<string>('JWT_SECRET') ||
      'modelbridge-dev-secret'
    );
  }

  /** 当前用户在工作空间的成员记录（未软删） */
  private async requireMembership(workspaceId: string, userId: string) {
    const workspace = await this.prisma.workspace.findFirst({
      where: { id: workspaceId, softDeletedAt: null },
    });
    if (!workspace) throw new NotFoundException('工作空间不存在');

    const member = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: { workspaceId, userId },
      },
    });
    if (!member || member.status === 'DISABLED') {
      throw new ForbiddenException('您不是该工作空间的成员');
    }
    return { workspace, member };
  }

  private async countActiveMembers(workspaceId: string): Promise<number> {
    return this.prisma.workspaceMember.count({
      where: { workspaceId, status: 'ACTIVE' },
    });
  }

  private seatFullError() {
    throw new HttpException(
      {
        statusCode: HttpStatus.BAD_REQUEST,
        message: '席位已满，请先购买更多席位',
        needSeatPurchase: true,
        error: 'Bad Request',
      },
      HttpStatus.BAD_REQUEST,
    );
  }

  // ─── 列表 / CRUD ─────────────────────────────────────────

  async listMine(userId: string) {
    const memberships = await this.prisma.workspaceMember.findMany({
      where: {
        userId,
        status: { not: 'DISABLED' },
        workspace: { softDeletedAt: null },
      },
      orderBy: { joinedAt: 'desc' },
      include: {
        workspace: {
          select: {
            id: true,
            name: true,
            avatar: true,
            description: true,
            ownerId: true,
            planId: true,
            status: true,
            seatCount: true,
            timezone: true,
            defaultModelId: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: {
                members: { where: { status: 'ACTIVE' } },
              },
            },
          },
        },
      },
    });
    // 与 create/getDetail 对齐：顶层 id 必须是工作空间 ID（不是 membership.id）
    return memberships.map((m) => ({
      ...m.workspace,
      memberCount: m.workspace._count?.members ?? 0,
      myRole: m.role,
      membershipId: m.id,
      membershipStatus: m.status,
      joinedAt: m.joinedAt,
    }));
  }

  async create(
    userId: string,
    body: {
      name?: string;
      avatar?: string;
      description?: string;
      planId?: string;
      timezone?: string;
      defaultModelId?: string;
    },
  ) {
    if (!this.settings.getBool('workspace_enabled', true)) {
      throw new BadRequestException('工作空间功能已关闭');
    }

    const name = (body.name || '').trim() || randomWorkspaceName();
    const avatar =
      (body.avatar || '').trim() || defaultWorkspaceAvatar(name);
    const description = body.description || '';
    const timezone = body.timezone || 'Asia/Shanghai';
    const defaultModelId = body.defaultModelId || '';

    let planId: string | null = body.planId || null;
    let seatCount = 1;

    if (planId) {
      const plan = await this.prisma.plan.findUnique({ where: { id: planId } });
      if (!plan || plan.status !== Status.ACTIVE) {
        throw new BadRequestException('套餐不存在或已停用');
      }
      seatCount = plan.includedSeats > 0 ? plan.includedSeats : 1;
    } else {
      const defaultName =
        this.settings.get('workspace_default_plan_name', 'Team') || 'Team';
      const plan = await this.prisma.plan.findFirst({
        where: {
          status: Status.ACTIVE,
          OR: [
            { name: defaultName },
            { planType: 'WORKSPACE', name: { contains: defaultName } },
          ],
        },
        orderBy: { displayOrder: 'asc' },
      });
      if (plan) {
        planId = plan.id;
        seatCount = plan.includedSeats > 0 ? plan.includedSeats : 1;
      }
    }

    const maxMembers = this.settings.getNumber('workspace_max_members', 100);
    if (seatCount > maxMembers) seatCount = maxMembers;

    const workspace = await this.prisma.$transaction(async (tx) => {
      const ws = await tx.workspace.create({
        data: {
          name,
          avatar,
          description,
          ownerId: userId,
          planId,
          status: Status.ACTIVE,
          seatCount,
          timezone,
          defaultModelId,
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: ws.id,
          userId,
          role: 'OWNER',
          status: 'ACTIVE',
        },
      });

      for (const role of ['OWNER', 'ADMIN', 'MEMBER'] as const) {
        await tx.workspacePermission.create({
          data: {
            workspaceId: ws.id,
            roleOrMemberId: rolePermissionKey(role),
            flags: JSON.stringify(defaultRolePermissionFlags(role)),
          },
        });
      }

      return ws;
    });

    return this.getDetail(workspace.id, userId);
  }

  async getDetail(workspaceId: string, userId: string) {
    const { workspace, member } = await this.requireMembership(
      workspaceId,
      userId,
    );
    const activeMembers = await this.countActiveMembers(workspaceId);
    const plan = workspace.planId
      ? await this.prisma.plan.findUnique({
          where: { id: workspace.planId },
          select: {
            id: true,
            name: true,
            planType: true,
            includedSeats: true,
            seatPrice: true,
          },
        })
      : null;

    return {
      ...workspace,
      plan,
      membership: {
        id: member.id,
        role: member.role,
        status: member.status,
        joinedAt: member.joinedAt,
      },
      seats: {
        seatCount: workspace.seatCount,
        activeMembers,
        remaining: Math.max(0, workspace.seatCount - activeMembers),
        full: isSeatFull(activeMembers, workspace.seatCount),
      },
    };
  }

  async update(
    workspaceId: string,
    userId: string,
    body: {
      name?: string;
      avatar?: string;
      description?: string;
      timezone?: string;
      defaultModelId?: string;
    },
  ) {
    const { member } = await this.requireMembership(workspaceId, userId);
    if (!canEditSettings(member.role)) {
      throw new ForbiddenException('仅 OWNER/ADMIN 可修改设置');
    }

    const data: Record<string, string> = {};
    if (body.name !== undefined) {
      const n = body.name.trim();
      if (!n) throw new BadRequestException('名称不能为空');
      data.name = n;
    }
    if (body.avatar !== undefined) data.avatar = body.avatar;
    if (body.description !== undefined) data.description = body.description;
    if (body.timezone !== undefined) data.timezone = body.timezone;
    if (body.defaultModelId !== undefined) {
      data.defaultModelId = body.defaultModelId;
    }

    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data,
    });
    return this.getDetail(workspaceId, userId);
  }

  async exportWorkspace(workspaceId: string, userId: string) {
    const { workspace, member } = await this.requireMembership(
      workspaceId,
      userId,
    );
    if (!canExportWorkspace(member.role)) {
      throw new ForbiddenException('仅 OWNER 可导出工作空间');
    }

    const [members, usageAgg] = await Promise.all([
      this.prisma.workspaceMember.findMany({
        where: { workspaceId },
        select: {
          id: true,
          userId: true,
          role: true,
          status: true,
          joinedAt: true,
          user: { select: { id: true, email: true, username: true } },
        },
      }),
      this.prisma.workspaceUsage.aggregate({
        where: { workspaceId },
        _sum: { tokens: true, requests: true },
        _count: true,
      }),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      workspace: {
        id: workspace.id,
        name: workspace.name,
        avatar: workspace.avatar,
        description: workspace.description,
        ownerId: workspace.ownerId,
        planId: workspace.planId,
        status: workspace.status,
        seatCount: workspace.seatCount,
        timezone: workspace.timezone,
        defaultModelId: workspace.defaultModelId,
        createdAt: workspace.createdAt,
        updatedAt: workspace.updatedAt,
      },
      members,
      usageSummary: {
        totalRecords: usageAgg._count,
        totalTokens: usageAgg._sum.tokens || 0,
        totalRequests: usageAgg._sum.requests || 0,
      },
    };
  }

  async softDelete(
    workspaceId: string,
    userId: string,
    body?: { confirm?: boolean | string },
  ) {
    const { member } = await this.requireMembership(workspaceId, userId);
    if (!canDeleteWorkspace(member.role)) {
      throw new ForbiddenException('仅 OWNER 可删除工作空间');
    }
    if (body && body.confirm !== undefined) {
      const ok =
        body.confirm === true ||
        body.confirm === 'true' ||
        body.confirm === '1' ||
        body.confirm === 'yes';
      if (!ok) throw new BadRequestException('请确认删除（confirm=true）');
    }

    await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { softDeletedAt: new Date(), status: Status.DISABLED },
    });
    return { success: true, softDeleted: true };
  }

  // ─── 成员 ───────────────────────────────────────────────

  async listMembers(workspaceId: string, userId: string) {
    await this.requireMembership(workspaceId, userId);
    return this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
      include: {
        user: {
          select: {
            id: true,
            email: true,
            username: true,
            avatar: true,
            status: true,
          },
        },
      },
    });
  }

  async updateMember(
    workspaceId: string,
    actorUserId: string,
    memberId: string,
    body: { role?: string; status?: string },
  ) {
    const { member: actor } = await this.requireMembership(
      workspaceId,
      actorUserId,
    );
    if (!canManageMembers(actor.role)) {
      throw new ForbiddenException('仅 OWNER/ADMIN 可管理成员');
    }

    const target = await this.prisma.workspaceMember.findFirst({
      where: { id: memberId, workspaceId },
    });
    if (!target) throw new NotFoundException('成员不存在');

    const nextRole = body.role !== undefined ? body.role : target.role;
    const nextStatus =
      body.status !== undefined ? body.status : target.status;

    const allowedRoles = ['OWNER', 'ADMIN', 'MEMBER', 'GUEST'];
    if (!allowedRoles.includes(nextRole)) {
      throw new BadRequestException('无效的角色');
    }
    const allowedStatus = ['ACTIVE', 'INVITED', 'DISABLED'];
    if (!allowedStatus.includes(nextStatus)) {
      throw new BadRequestException('无效的状态');
    }

    // 非 OWNER 不能改 OWNER 角色/状态
    if (target.role === 'OWNER' && actor.role !== 'OWNER') {
      throw new ForbiddenException('仅 OWNER 可修改所有者成员');
    }

    // 降级/移除唯一 OWNER：需至少保留一个 OWNER（转让场景：先把别人升为 OWNER 再降级自己）
    if (target.role === 'OWNER' && nextRole !== 'OWNER') {
      const ownerCount = await this.prisma.workspaceMember.count({
        where: { workspaceId, role: 'OWNER', status: 'ACTIVE' },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException(
          '不能取消唯一 OWNER，请先将其他成员设为 OWNER（转让）',
        );
      }
    }

    if (target.role === 'OWNER' && nextStatus !== 'ACTIVE') {
      const ownerCount = await this.prisma.workspaceMember.count({
        where: { workspaceId, role: 'OWNER', status: 'ACTIVE' },
      });
      if (ownerCount <= 1) {
        throw new BadRequestException('不能停用唯一 OWNER');
      }
    }

    // ADMIN 不能把别人升为 OWNER，也不能改自己为 OWNER 以外的越权
    if (actor.role === 'ADMIN' && nextRole === 'OWNER') {
      throw new ForbiddenException('ADMIN 不能设置 OWNER');
    }

    const updated = await this.prisma.workspaceMember.update({
      where: { id: memberId },
      data: { role: nextRole, status: nextStatus },
      include: {
        user: {
          select: { id: true, email: true, username: true, avatar: true },
        },
      },
    });

    // 转让 OWNER：同步 workspace.ownerId
    if (nextRole === 'OWNER' && target.role !== 'OWNER') {
      await this.prisma.workspace.update({
        where: { id: workspaceId },
        data: { ownerId: target.userId },
      });
    }

    return updated;
  }

  async removeMember(
    workspaceId: string,
    actorUserId: string,
    memberId: string,
  ) {
    const { member: actor } = await this.requireMembership(
      workspaceId,
      actorUserId,
    );
    if (!canManageMembers(actor.role)) {
      throw new ForbiddenException('仅 OWNER/ADMIN 可移除成员');
    }

    const target = await this.prisma.workspaceMember.findFirst({
      where: { id: memberId, workspaceId },
    });
    if (!target) throw new NotFoundException('成员不存在');
    if (target.role === 'OWNER') {
      throw new BadRequestException('不能移除 OWNER');
    }
    if (actor.role === 'ADMIN' && target.role === 'ADMIN') {
      // 允许 ADMIN 互踢？通常不允许踢其他 ADMIN，仅 OWNER 可以
      if (target.userId !== actorUserId) {
        throw new ForbiddenException('ADMIN 不能移除其他 ADMIN');
      }
    }

    await this.prisma.workspaceMember.delete({ where: { id: memberId } });
    return { success: true };
  }

  // ─── 邀请 ───────────────────────────────────────────────

  async createInvite(
    workspaceId: string,
    userId: string,
    body: { email?: string; maxUses?: number; expiresInDays?: number },
  ) {
    const { member } = await this.requireMembership(workspaceId, userId);
    if (!canManageMembers(member.role)) {
      throw new ForbiddenException('仅 OWNER/ADMIN 可创建邀请');
    }

    const workspace = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!workspace || workspace.softDeletedAt) {
      throw new NotFoundException('工作空间不存在');
    }

    const activeMembers = await this.countActiveMembers(workspaceId);
    if (isSeatFull(activeMembers, workspace.seatCount)) {
      this.seatFullError();
    }

    const defaultMax = this.settings.getNumber('workspace_invite_max_uses', 50);
    let maxUses =
      body.maxUses != null ? Math.floor(Number(body.maxUses)) : defaultMax;
    if (!Number.isFinite(maxUses) || maxUses < 1) maxUses = 1;

    let expiresAt: Date | null = null;
    if (body.expiresInDays != null) {
      const days = Number(body.expiresInDays);
      if (!Number.isFinite(days) || days <= 0) {
        throw new BadRequestException('过期天数无效');
      }
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    }

    const token = randomBytes(16).toString('hex');
    const email = (body.email || '').trim().toLowerCase();

    const invite = await this.prisma.workspaceInviteToken.create({
      data: {
        workspaceId,
        token,
        email,
        maxUses,
        usedCount: 0,
        expiresAt,
        createdBy: userId,
      },
    });

    return {
      id: invite.id,
      token: invite.token,
      email: invite.email || null,
      maxUses: invite.maxUses,
      usedCount: invite.usedCount,
      expiresAt: invite.expiresAt,
      inviteUrl: `${this.frontendBase()}/workspace/join?token=${invite.token}`,
      createdAt: invite.createdAt,
    };
  }

  async listInvites(workspaceId: string, userId: string) {
    const { member } = await this.requireMembership(workspaceId, userId);
    if (!canManageMembers(member.role)) {
      throw new ForbiddenException('仅 OWNER/ADMIN 可查看邀请');
    }
    return this.prisma.workspaceInviteToken.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async acceptInvite(token: string, userId: string) {
    const raw = (token || '').trim();
    if (!raw) throw new BadRequestException('邀请令牌无效');

    const invite = await this.prisma.workspaceInviteToken.findUnique({
      where: { token: raw },
      include: { workspace: true },
    });
    if (!invite) throw new NotFoundException('邀请不存在');
    if (invite.workspace.softDeletedAt) {
      throw new BadRequestException('工作空间已删除');
    }
    if (invite.expiresAt && invite.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException('邀请已过期');
    }
    if (invite.maxUses > 0 && invite.usedCount >= invite.maxUses) {
      throw new BadRequestException('邀请已达使用上限');
    }

    const existing = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId: invite.workspaceId,
          userId,
        },
      },
    });
    if (existing && existing.status !== 'DISABLED') {
      return {
        alreadyMember: true,
        membership: existing,
        workspaceId: invite.workspaceId,
        id: invite.workspaceId,
        name: invite.workspace.name,
        avatar: invite.workspace.avatar,
      };
    }

    const activeMembers = await this.countActiveMembers(invite.workspaceId);
    if (isSeatFull(activeMembers, invite.workspace.seatCount)) {
      this.seatFullError();
    }

    // 邮箱限定邀请
    if (invite.email) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (
        !user ||
        (user.email || '').toLowerCase() !== invite.email.toLowerCase()
      ) {
        throw new ForbiddenException('此邀请仅限指定邮箱使用');
      }
    }

    const membership = await this.prisma.$transaction(async (tx) => {
      let m;
      if (existing) {
        m = await tx.workspaceMember.update({
          where: { id: existing.id },
          data: { status: 'ACTIVE', role: 'MEMBER' },
        });
      } else {
        m = await tx.workspaceMember.create({
          data: {
            workspaceId: invite.workspaceId,
            userId,
            role: 'MEMBER',
            status: 'ACTIVE',
          },
        });
      }
      await tx.workspaceInviteToken.update({
        where: { id: invite.id },
        data: { usedCount: { increment: 1 } },
      });
      return m;
    });

    return {
      alreadyMember: false,
      membership,
      workspaceId: invite.workspaceId,
      // 与 listMine/create 对齐：前端可直接用 id 切换上下文
      id: invite.workspaceId,
      name: invite.workspace.name,
      avatar: invite.workspace.avatar,
    };
  }

  // ─── 席位 ───────────────────────────────────────────────

  async seatsCheckout(
    workspaceId: string,
    userId: string,
    body: { addSeats?: number },
  ) {
    const { workspace, member } = await this.requireMembership(
      workspaceId,
      userId,
    );
    if (!canManageMembers(member.role)) {
      throw new ForbiddenException('仅 OWNER/ADMIN 可购买席位');
    }

    const addSeats = Math.max(1, Math.floor(Number(body.addSeats ?? 1) || 1));
    const maxMembers = this.settings.getNumber('workspace_max_members', 100);
    if (workspace.seatCount + addSeats > maxMembers) {
      throw new BadRequestException(
        `席位总数不能超过 ${maxMembers}（当前 ${workspace.seatCount}，欲加 ${addSeats}）`,
      );
    }

    // 首席位免费：本地 seatCount 含免费席；Stripe 付费 quantity = max(0, seatCount - freeSeats)
    const freeMonths = this.settings.getNumber(
      'workspace_first_seat_free_months',
      48,
    );
    const freeSeats =
      freeMonths > 0 &&
      workspace.createdAt.getTime() +
        freeMonths * 30 * 86400_000 >
        Date.now()
        ? 1
        : 0;

    const plan = workspace.planId
      ? await this.prisma.plan.findUnique({ where: { id: workspace.planId } })
      : null;

    const account = await this.prisma.paymentAccount.findFirst({
      where: { status: Status.ACTIVE },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    const secretKey = account
      ? decryptSecret(account.secretKeyEncrypted, this.paymentSecret())
      : '';

    const priceId =
      (plan?.stripeSeatPriceId || '').trim() ||
      (plan?.stripePriceIdMonthly || '').trim();

    // 有 Stripe sk + price：尝试创建 subscription Checkout
    if (secretKey.startsWith('sk_') && priceId) {
      try {
        const base = this.frontendBase();
        // 前端无 /workspace/:id/billing，回成员页即可
        const successUrl = `${base}/workspace/members?seats=ok`;
        const cancelUrl = `${base}/workspace/members?seats=cancelled`;

        let customerId = workspace.stripeCustomerId || '';
        if (!customerId) {
          // 尝试用用户 stripeCustomerId
          const user = await this.prisma.user.findUnique({
            where: { id: userId },
          });
          customerId = user?.stripeCustomerId || '';
        }

        const form = new URLSearchParams();
        form.set('mode', 'subscription');
        form.set('success_url', successUrl);
        form.set('cancel_url', cancelUrl);
        // 付费席位 = 加购后总席位 - 免费首席
        const targetSeats = workspace.seatCount + addSeats;
        const paidQty = Math.max(1, targetSeats - freeSeats);
        form.set('line_items[0][price]', priceId);
        form.set('line_items[0][quantity]', String(paidQty));
        form.set('metadata[workspaceId]', workspaceId);
        form.set('metadata[addSeats]', String(addSeats));
        form.set('metadata[freeSeats]', String(freeSeats));
        form.set('metadata[userId]', userId);
        form.set('metadata[targetSeats]', String(targetSeats));
        // subscription.* webhook 只读 subscription.metadata，需同步写入
        form.set('subscription_data[metadata][workspaceId]', workspaceId);
        form.set('subscription_data[metadata][addSeats]', String(addSeats));
        form.set('subscription_data[metadata][freeSeats]', String(freeSeats));
        form.set('subscription_data[metadata][userId]', userId);
        form.set('subscription_data[metadata][targetSeats]', String(targetSeats));
        if (workspace.planId) {
          form.set('metadata[planId]', workspace.planId);
          form.set('subscription_data[metadata][planId]', workspace.planId);
        }
        if (customerId) form.set('customer', customerId);
        else {
          const user = await this.prisma.user.findUnique({
            where: { id: userId },
          });
          if (user?.email) form.set('customer_email', user.email);
        }

        const res = await fetch(
          'https://api.stripe.com/v1/checkout/sessions',
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${secretKey}`,
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: form.toString(),
          },
        );
        const json = (await res.json()) as {
          id?: string;
          url?: string;
          error?: { message?: string };
        };
        if (res.ok && json.url) {
          // 乐观：先不增加 seatCount，等 webhook；但为简化文档要求 mock 路径能加席位
          // Stripe 路径返回 checkout，不立即加席位
          return {
            mock: false,
            provider: 'stripe',
            checkoutUrl: json.url,
            checkoutSessionId: json.id,
            addSeats,
            seatCount: workspace.seatCount,
            message: '请完成 Stripe 支付后席位将生效（或由 webhook 同步）',
          };
        }
        // fallthrough to mock
      } catch {
        // fallthrough
      }
    }

    // Mock：直接增加席位
    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { seatCount: { increment: addSeats } },
    });

    // 可选 BillingSubscription 镜像
    try {
      await this.prisma.billingSubscription.create({
        data: {
          ownerType: 'WORKSPACE',
          ownerId: workspaceId,
          stripeCustomerId: workspace.stripeCustomerId || '',
          stripeSubscriptionId: `sub_mock_${randomBytes(8).toString('hex')}`,
          status: 'active',
          priceId: priceId || 'mock_seat',
          quantity: updated.seatCount,
          planId: workspace.planId,
          metadata: JSON.stringify({
            mock: true,
            addSeats,
            byUserId: userId,
          }),
        },
      });
    } catch {
      // ignore unique / optional write failures
    }

    return {
      mock: true,
      provider: 'mock',
      addSeats,
      seatCount: updated.seatCount,
      previousSeatCount: workspace.seatCount,
      message: '无 Stripe 配置，已本地增加席位',
    };
  }

  // ─── 用量 ───────────────────────────────────────────────

  async usageStats(workspaceId: string, userId: string) {
    const { member } = await this.requireMembership(workspaceId, userId);

    const roleKey = rolePermissionKey(member.role);
    const perm = await this.prisma.workspacePermission.findUnique({
      where: {
        workspaceId_roleOrMemberId: {
          workspaceId,
          roleOrMemberId: roleKey,
        },
      },
    });
    const flags = parsePermissionFlags(perm?.flags);
    if (!canViewUsage(member.role, flags)) {
      throw new ForbiddenException('无权查看用量统计');
    }

    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [rows, ws] = await Promise.all([
      this.prisma.workspaceUsage.findMany({
        where: { workspaceId, createdAt: { gte: since } },
        select: { userId: true, tokens: true, requests: true, cost: true },
      }),
      this.prisma.workspace.findUnique({
        where: { id: workspaceId },
        select: {
          plan: { select: { monthlyCredit: true, monthlyTokens: true, name: true } },
        },
      }),
    ]);

    let totalTokens = 0;
    let totalRequests = 0;
    let totalCost = 0;
    const byUser = new Map<
      string,
      { userId: string | null; tokens: number; requests: number; cost: number }
    >();

    for (const r of rows) {
      totalTokens += r.tokens || 0;
      totalRequests += r.requests || 0;
      totalCost += Number(r.cost || 0);
      const key = r.userId || '__null__';
      const cur = byUser.get(key) || {
        userId: r.userId,
        tokens: 0,
        requests: 0,
        cost: 0,
      };
      cur.tokens += r.tokens || 0;
      cur.requests += r.requests || 0;
      cur.cost += Number(r.cost || 0);
      byUser.set(key, cur);
    }

    const userIds = [...byUser.values()]
      .map((x) => x.userId)
      .filter((id): id is string => Boolean(id));
    const users = userIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, username: true, nickname: true },
        })
      : [];
    const nameMap = new Map(
      users.map((u) => [u.id, u.nickname || u.username || u.id.slice(0, 8)]),
    );

    const ranking = [...byUser.values()]
      .map((row) => ({
        ...row,
        displayName: row.userId ? nameMap.get(row.userId) || row.userId.slice(0, 8) : '系统',
      }))
      .sort((a, b) => b.cost - a.cost || b.tokens - a.tokens);

    const monthlyCredit = Number(ws?.plan?.monthlyCredit || 0);

    return {
      periodDays: 30,
      since: since.toISOString(),
      totalTokens,
      totalRequests,
      totalCost,
      monthlyCredit: monthlyCredit > 0 ? monthlyCredit : null,
      planName: ws?.plan?.name || null,
      ranking,
    };
  }

  /** 供代理 / 计费侧调用 */
  async recordUsage(
    workspaceId: string,
    userId: string | null,
    modelId: string,
    modelName: string,
    tokens: number,
    requests = 1,
  ) {
    if (!workspaceId) return null;
    return this.prisma.workspaceUsage.create({
      data: {
        workspaceId,
        userId: userId || null,
        modelId: modelId || '',
        modelName: modelName || '',
        tokens: Math.max(0, Math.floor(tokens || 0)),
        requests: Math.max(1, Math.floor(requests || 1)),
      },
    });
  }

  // ─── 管理端 ─────────────────────────────────────────────

  async adminList(page = 1, pageSize = 20, includeDeleted = false) {
    const take = Math.min(Math.max(pageSize, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const where = includeDeleted ? {} : { softDeletedAt: null };

    const [total, items] = await Promise.all([
      this.prisma.workspace.count({ where }),
      this.prisma.workspace.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          owner: {
            select: { id: true, email: true, username: true },
          },
          plan: { select: { id: true, name: true } },
          _count: { select: { members: true } },
        },
      }),
    ]);

    return { total, page, pageSize: take, items };
  }

  async adminRestore(id: string) {
    const ws = await this.prisma.workspace.findUnique({ where: { id } });
    if (!ws) throw new NotFoundException('工作空间不存在');
    return this.prisma.workspace.update({
      where: { id },
      data: { softDeletedAt: null, status: Status.ACTIVE },
    });
  }
}