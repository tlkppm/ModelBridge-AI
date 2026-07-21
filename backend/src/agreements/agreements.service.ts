import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { Status } from '@prisma/client';

@Injectable()
export class AgreementsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async list(type?: string, includeDraft = false) {
    return this.prisma.agreement.findMany({
      where: {
        ...(type ? { type } : {}),
        ...(includeDraft ? {} : { status: 'PUBLISHED' }),
      },
      orderBy: [{ createdAt: 'desc' }],
    });
  }

  async getPublished(type: string) {
    return this.prisma.agreement.findFirst({
      where: { type, status: 'PUBLISHED' },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(
    adminId: string | undefined,
    data: {
      type: string;
      title: string;
      content: string;
      version: string;
      status?: string;
    },
  ) {
    const type = (data.type || 'RECHARGE').toUpperCase();
    const title = (data.title || '').trim();
    const content = (data.content || '').trim();
    const version = (data.version || '').trim();
    if (!title || !content || !version) {
      throw new BadRequestException('标题、内容、版本号均不能为空');
    }
    const status = (data.status || 'DRAFT').toUpperCase();
    if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(status)) {
      throw new BadRequestException('无效状态');
    }

    if (status === 'PUBLISHED') {
      await this.prisma.agreement.updateMany({
        where: { type, status: 'PUBLISHED' },
        data: { status: 'ARCHIVED' },
      });
      await this.settings.upsertMany(adminId, [
        { key: 'recharge_agreement_enabled', value: 'true' },
        { key: 'recharge_agreement_version', value: version },
      ]);
    }

    const row = await this.prisma.agreement.create({
      data: {
        type,
        title,
        content,
        version,
        status,
        createdBy: adminId || null,
      },
    });

    await this.audit(adminId, 'AGREEMENT_CREATE', null, row);
    return row;
  }

  async update(
    id: string,
    adminId: string | undefined,
    data: {
      title?: string;
      content?: string;
      version?: string;
      status?: string;
    },
  ) {
    const old = await this.prisma.agreement.findUnique({ where: { id } });
    if (!old) throw new NotFoundException('协议不存在');

    const nextStatus = data.status ? data.status.toUpperCase() : old.status;
    if (data.status && !['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(nextStatus)) {
      throw new BadRequestException('无效状态');
    }

    if (nextStatus === 'PUBLISHED' && old.status !== 'PUBLISHED') {
      await this.prisma.agreement.updateMany({
        where: { type: old.type, status: 'PUBLISHED', NOT: { id } },
        data: { status: 'ARCHIVED' },
      });
    }

    const row = await this.prisma.agreement.update({
      where: { id },
      data: {
        ...(data.title != null ? { title: data.title.trim() } : {}),
        ...(data.content != null ? { content: data.content } : {}),
        ...(data.version != null ? { version: data.version.trim() } : {}),
        ...(data.status != null ? { status: nextStatus } : {}),
      },
    });

    if (row.status === 'PUBLISHED' && row.type === 'RECHARGE') {
      await this.settings.upsertMany(adminId, [
        { key: 'recharge_agreement_enabled', value: 'true' },
        { key: 'recharge_agreement_version', value: row.version },
      ]);
    }

    await this.audit(adminId, 'AGREEMENT_UPDATE', old, row);
    return row;
  }

  async publish(id: string, adminId?: string) {
    return this.update(id, adminId, { status: 'PUBLISHED' });
  }

  async acceptances(type = 'RECHARGE', page = 1, pageSize = 20) {
    const take = Math.min(Math.max(pageSize, 1), 100);
    const skip = (Math.max(page, 1) - 1) * take;
    const where = { agreementType: type };
    const [total, items] = await Promise.all([
      this.prisma.userConsent.count({ where }),
      this.prisma.userConsent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take,
        include: {
          user: {
            select: { id: true, username: true, email: true },
          },
        },
      }),
    ]);
    return { total, page, pageSize: take, items };
  }

  /** 用户是否已同意最新已发布协议 */
  async hasAcceptedLatest(userId: string, type: string) {
    const published = await this.getPublished(type);
    if (!published) return { accepted: false, agreement: null };
    const consent = await this.prisma.userConsent.findFirst({
      where: {
        userId,
        agreementType: type,
        version: published.version,
      },
      orderBy: { createdAt: 'desc' },
    });
    return { accepted: Boolean(consent), agreement: published, consent };
  }

  async accept(
    userId: string,
    type: string,
    meta?: { ip?: string; ua?: string; version?: string },
  ) {
    const published = await this.getPublished(type);
    if (!published) throw new BadRequestException('暂无已发布的协议');
    const version = meta?.version || published.version;
    if (version !== published.version) {
      throw new BadRequestException('协议版本已更新，请刷新后重新确认');
    }
    const row = await this.prisma.userConsent.create({
      data: {
        userId,
        agreementType: type,
        version,
        ip: meta?.ip || '',
        userAgent: meta?.ua || '',
      },
    });
    return { success: true, consent: row, agreement: published };
  }

  /** 充值功能总开关状态 + 前置条件 */
  async rechargeStatus() {
    const enabled = this.settings.getBool('recharge_enabled', false);
    const agreementEnabled = this.settings.getBool(
      'recharge_agreement_enabled',
      false,
    );
    const agreement = await this.getPublished('RECHARGE');
    const stripeAccount = await this.prisma.paymentAccount.findFirst({
      where: { status: Status.ACTIVE, provider: 'stripe' },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    const hasStripe = Boolean(
      stripeAccount &&
        (stripeAccount.secretKeyEncrypted || stripeAccount.accessTokenEnc),
    );
    const hasWebhook = Boolean(stripeAccount?.webhookSecretEnc);

    const blockers: string[] = [];
    if (!agreement || !agreement.content?.trim()) {
      blockers.push('未配置充值协议');
    }
    if (!agreementEnabled && !agreement) {
      blockers.push('未启用充值协议');
    }
    if (!hasStripe) {
      blockers.push('未配置 Stripe 支付渠道');
    }
    if (!hasWebhook) {
      blockers.push('未配置 Webhook（建议配置）');
    }

    const canEnable =
      Boolean(agreement?.content?.trim()) && (hasStripe || true);
    // 本地开发允许无 Stripe mock：仅强制协议
    const hardOk = Boolean(agreement?.content?.trim());

    return {
      rechargeEnabled: enabled,
      agreementEnabled: agreementEnabled || Boolean(agreement),
      agreement: agreement
        ? {
            id: agreement.id,
            title: agreement.title,
            version: agreement.version,
            status: agreement.status,
            updatedAt: agreement.updatedAt,
          }
        : null,
      payment: {
        stripeConfigured: hasStripe,
        webhookConfigured: hasWebhook,
        accountName: stripeAccount?.name || null,
      },
      blockers: hardOk ? blockers.filter((b) => b.includes('Webhook')) : blockers,
      canEnable: hardOk,
      /** 用户端是否展示充值入口 */
      userVisible:
        enabled &&
        Boolean(agreement?.content?.trim()) &&
        (agreementEnabled || Boolean(agreement)),
    };
  }

  async setRechargeEnabled(adminId: string | undefined, enabled: boolean) {
    if (enabled) {
      const st = await this.rechargeStatus();
      if (!st.canEnable) {
        throw new BadRequestException(
          `请先完成充值配置：${st.blockers.join('；') || '缺少协议'}`,
        );
      }
      if (!st.agreement) {
        throw new BadRequestException('请先配置并发布充值协议');
      }
    }

    const old = this.settings.getBool('recharge_enabled', false);
    await this.settings.upsertMany(adminId, [
      { key: 'recharge_enabled', value: enabled ? 'true' : 'false' },
    ]);
    await this.audit(
      adminId,
      enabled ? 'RECHARGE_ENABLE' : 'RECHARGE_DISABLE',
      { recharge_enabled: old },
      { recharge_enabled: enabled },
    );
    return this.rechargeStatus();
  }

  private async audit(
    adminId: string | undefined,
    action: string,
    oldValue: unknown,
    newValue: unknown,
  ) {
    const detail = JSON.stringify({
      old_value: oldValue,
      new_value: newValue,
    }).slice(0, 1800);
    try {
      await this.prisma.adminActionLog.create({
        data: {
          adminId: adminId || null,
          action,
          description: detail,
        },
      });
    } catch {
      try {
        await this.prisma.auditLog.create({
          data: {
            userId: adminId || null,
            action,
            resource: 'agreement',
            detail: detail.slice(0, 1000),
            ip: '',
          },
        });
      } catch {
        // ignore
      }
    }
  }
}