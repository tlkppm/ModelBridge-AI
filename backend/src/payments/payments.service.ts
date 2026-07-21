import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Status } from '@prisma/client';
import { createHmac, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CaptchaService } from '../captcha/captcha.service';
import { AgreementsService } from '../agreements/agreements.service';
import { decryptSecret, encryptSecret, maskSecret } from '../common/crypto.util';

const RECHARGE_PACKAGES = [5, 10, 50, 100];

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
    private readonly captcha: CaptchaService,
    private readonly agreements: AgreementsService,
  ) {}

  private secret() {
    return (
      this.config.get<string>('PAYMENT_ENCRYPT_SECRET') ||
      this.config.get<string>('JWT_SECRET') ||
      'modelbridge-dev-secret'
    );
  }

  /** 默认 PaymentAccount 解密 secret，或 settings/env 中的平台 sk */
  private async getStripeSecretKey(): Promise<string> {
    const account = await this.prisma.paymentAccount.findFirst({
      where: { status: Status.ACTIVE },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    if (account?.secretKeyEncrypted) {
      const sk = decryptSecret(account.secretKeyEncrypted, this.secret());
      if (sk?.trim()) return sk.trim();
    }
    const fromSettingsOrEnv = this.stripeConnectSecret();
    if (fromSettingsOrEnv) return fromSettingsOrEnv;
    return (
      this.config.get<string>('STRIPE_SECRET_KEY') ||
      this.config.get<string>('STRIPE_SECRET') ||
      ''
    ).trim();
  }

  private stripeAuthHeaders(secretKey: string) {
    return {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    };
  }

  /**
   * 确保用户有 Stripe Customer；无 sk 时抛错（Portal 等场景必须明确失败）
   */
  async ensureStripeCustomer(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('用户不存在');
    if (user.stripeCustomerId?.trim()) {
      return user.stripeCustomerId.trim();
    }

    const sk = await this.getStripeSecretKey();
    if (!sk) {
      throw new BadRequestException('未配置 Stripe Secret Key');
    }

    const body = new URLSearchParams();
    if (user.email) body.set('email', user.email);
    body.set('name', user.username || user.nickname || user.email || userId);
    body.set('metadata[userId]', userId);

    const res = await fetch('https://api.stripe.com/v1/customers', {
      method: 'POST',
      headers: this.stripeAuthHeaders(sk),
      body: body.toString(),
    });
    const json = (await res.json()) as {
      id?: string;
      error?: { message?: string };
    };
    if (!res.ok || !json.id) {
      const msg = json.error?.message || `Stripe HTTP ${res.status}`;
      await this.writeLog({
        event: 'customer.create',
        status: 'fail',
        error: msg,
        request: JSON.stringify({ userId }),
      });
      throw new BadRequestException(`创建 Stripe Customer 失败: ${msg}`);
    }

    await this.prisma.user.update({
      where: { id: userId },
      data: { stripeCustomerId: json.id },
    });
    await this.writeLog({
      event: 'customer.create',
      status: 'ok',
      request: JSON.stringify({ userId }),
      response: JSON.stringify({ customerId: json.id }),
    });
    return json.id;
  }

  /** Customer Portal Session */
  async createPortalSession(
    userId: string,
    opts?: { returnPath?: string },
  ): Promise<{ url: string }> {
    const customerId = await this.ensureStripeCustomer(userId);
    const sk = await this.getStripeSecretKey();
    if (!sk) {
      throw new BadRequestException('未配置 Stripe Secret Key');
    }

    const returnPathRaw =
      opts?.returnPath?.trim() ||
      this.settings.get('stripe_portal_return_path', '') ||
      '/billing';
    const returnPath = returnPathRaw.startsWith('/')
      ? returnPathRaw
      : `/${returnPathRaw}`;
    const returnUrl = `${this.frontendBase()}${returnPath}`;

    const body = new URLSearchParams();
    body.set('customer', customerId);
    body.set('return_url', returnUrl);

    const res = await fetch(
      'https://api.stripe.com/v1/billing_portal/sessions',
      {
        method: 'POST',
        headers: this.stripeAuthHeaders(sk),
        body: body.toString(),
      },
    );
    const json = (await res.json()) as {
      url?: string;
      error?: { message?: string };
    };
    if (!res.ok || !json.url) {
      const msg = json.error?.message || `Stripe HTTP ${res.status}`;
      await this.writeLog({
        event: 'portal.session',
        status: 'fail',
        error: msg,
        request: JSON.stringify({ userId, customerId }),
      });
      throw new BadRequestException(`创建客户门户失败: ${msg}`);
    }

    await this.writeLog({
      event: 'portal.session',
      status: 'ok',
      request: JSON.stringify({ userId, customerId }),
    });
    return { url: json.url };
  }

  /** 账单摘要：套餐 / 订阅 / 发票 / Portal 可用性（不存卡号） */
  async getBillingSummary(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('用户不存在');

    const activePlan = await this.prisma.userPlan.findFirst({
      where: { userId, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' },
      include: {
        plan: {
          select: {
            id: true,
            name: true,
            monthlyPrice: true,
            yearlyPrice: true,
            planType: true,
            stripePriceIdMonthly: true,
            stripePriceIdYearly: true,
          },
        },
      },
    });

    const subscription = await this.prisma.billingSubscription.findFirst({
      where: { ownerType: 'USER', ownerId: userId },
      orderBy: { updatedAt: 'desc' },
    });

    const sk = await this.getStripeSecretKey();
    const customerId = user.stripeCustomerId?.trim() || '';
    let invoices: Array<{
      id: string;
      number: string | null;
      status: string | null;
      amountPaid: number;
      currency: string;
      hostedInvoiceUrl: string | null;
      created: number;
    }> = [];

    if (sk && customerId) {
      try {
        const q = new URLSearchParams({
          customer: customerId,
          limit: '10',
        });
        const res = await fetch(
          `https://api.stripe.com/v1/invoices?${q.toString()}`,
          {
            method: 'GET',
            headers: { Authorization: `Bearer ${sk}` },
          },
        );
        const json = (await res.json()) as {
          data?: Array<{
            id?: string;
            number?: string | null;
            status?: string | null;
            amount_paid?: number;
            currency?: string;
            hosted_invoice_url?: string | null;
            created?: number;
          }>;
        };
        if (res.ok && Array.isArray(json.data)) {
          invoices = json.data.map((inv) => ({
            id: String(inv.id || ''),
            number: inv.number ?? null,
            status: inv.status ?? null,
            amountPaid: Number(inv.amount_paid || 0),
            currency: String(inv.currency || 'usd'),
            hostedInvoiceUrl: inv.hosted_invoice_url ?? null,
            created: Number(inv.created || 0),
          }));
        }
      } catch {
        invoices = [];
      }
    }

    const planPayload = activePlan
      ? {
          id: activePlan.id,
          planId: activePlan.planId,
          status: activePlan.status,
          billingCycle: activePlan.billingCycle,
          startTime: activePlan.startTime,
          endTime: activePlan.endTime,
          plan: activePlan.plan
            ? {
                id: activePlan.plan.id,
                name: activePlan.plan.name,
                monthlyPrice: activePlan.plan.monthlyPrice,
                yearlyPrice: activePlan.plan.yearlyPrice,
                planType: activePlan.plan.planType,
              }
            : null,
        }
      : null;

    const paymentStatus =
      subscription?.status || (planPayload ? 'local' : 'none');
    const portalAvailable = Boolean(sk && customerId);

    return {
      plan: planPayload,
      subscription: subscription || null,
      paymentStatus,
      invoices,
      stripeCustomerId: customerId || null,
      portalAvailable,
    };
  }

  packages() {
    // 优先系统设置 recharge_packages，其次环境变量
    const fromDb = this.settings.get('recharge_packages', '');
    const fromEnv = this.config.get<string>('RECHARGE_PACKAGES') || '';
    const raw = fromDb || fromEnv;
    let amounts = RECHARGE_PACKAGES;
    if (raw.trim()) {
      const parsed = raw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      if (parsed.length) amounts = parsed;
    }
    return {
      currency: this.settings.get('default_currency', 'USD') || 'USD',
      amounts,
    };
  }

  async listAccounts() {
    const rows = await this.prisma.paymentAccount.findMany({
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });
    return rows.map((r) => this.publicAccount(r));
  }

  async createAccount(
    data: {
      provider?: string;
      name: string;
      accountId?: string;
      secretKey?: string;
      publishableKey?: string;
      webhookSecret?: string;
      accessToken?: string;
      refreshToken?: string;
      mode?: string;
      isDefault?: boolean;
      region?: string;
    },
    adminId?: string,
  ) {
    if (!data.name?.trim()) throw new BadRequestException('名称必填');
    if (data.isDefault) {
      await this.prisma.paymentAccount.updateMany({
        data: { isDefault: false },
      });
    }
    const row = await this.prisma.paymentAccount.create({
      data: {
        provider: data.provider || 'stripe',
        name: data.name.trim(),
        accountId: data.accountId || '',
        secretKeyEncrypted: data.secretKey
          ? encryptSecret(data.secretKey, this.secret())
          : '',
        publishableKey: data.publishableKey || '',
        webhookSecretEnc: data.webhookSecret
          ? encryptSecret(data.webhookSecret, this.secret())
          : '',
        accessTokenEnc: data.accessToken
          ? encryptSecret(data.accessToken, this.secret())
          : '',
        refreshTokenEnc: data.refreshToken
          ? encryptSecret(data.refreshToken, this.secret())
          : '',
        mode: data.mode === 'live' ? 'live' : 'test',
        isDefault: Boolean(data.isDefault),
        region: data.region || '',
        status: Status.ACTIVE,
        createdBy: adminId || null,
      },
    });
    await this.writeLog({
      event: 'account.create',
      status: 'ok',
      request: JSON.stringify({ name: row.name, provider: row.provider }),
    });
    return this.publicAccount(row);
  }

  async updateAccount(
    id: string,
    data: {
      name?: string;
      accountId?: string;
      secretKey?: string;
      publishableKey?: string;
      webhookSecret?: string;
      mode?: string;
      status?: Status;
      isDefault?: boolean;
      region?: string;
    },
  ) {
    const existing = await this.prisma.paymentAccount.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('支付账户不存在');
    if (data.isDefault) {
      await this.prisma.paymentAccount.updateMany({
        data: { isDefault: false },
      });
    }
    const row = await this.prisma.paymentAccount.update({
      where: { id },
      data: {
        ...(data.name != null ? { name: data.name } : {}),
        ...(data.accountId != null ? { accountId: data.accountId } : {}),
        ...(data.publishableKey != null
          ? { publishableKey: data.publishableKey }
          : {}),
        ...(data.mode != null
          ? { mode: data.mode === 'live' ? 'live' : 'test' }
          : {}),
        ...(data.status != null ? { status: data.status } : {}),
        ...(data.isDefault != null ? { isDefault: data.isDefault } : {}),
        ...(data.region != null ? { region: data.region } : {}),
        ...(data.secretKey
          ? {
              secretKeyEncrypted: encryptSecret(data.secretKey, this.secret()),
            }
          : {}),
        ...(data.webhookSecret
          ? {
              webhookSecretEnc: encryptSecret(
                data.webhookSecret,
                this.secret(),
              ),
            }
          : {}),
      },
    });
    await this.writeLog({
      event: 'account.update',
      status: 'ok',
      request: JSON.stringify({ id }),
    });
    return this.publicAccount(row);
  }

  async deleteAccount(id: string) {
    await this.prisma.paymentAccount.delete({ where: { id } });
    return { success: true };
  }

  /** 解除 Stripe OAuth：清 access/refresh token 与 OAuth 写入的 secret，保留商户记录 */
  async disconnectOAuth(id: string) {
    const existing = await this.prisma.paymentAccount.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('支付账户不存在');
    if (!existing.accessTokenEnc) {
      throw new BadRequestException('该商户未通过 OAuth 连接');
    }
    const row = await this.prisma.paymentAccount.update({
      where: { id },
      data: {
        accessTokenEnc: '',
        refreshTokenEnc: '',
        // Connect access_token 曾同步写入 secretKeyEncrypted，一并清空
        secretKeyEncrypted: '',
      },
    });
    await this.writeLog({
      event: 'stripe.oauth.disconnect',
      status: 'ok',
      request: JSON.stringify({ id, accountId: existing.accountId }),
    });
    return this.publicAccount(row);
  }

  async testAccount(id: string) {
    const row = await this.prisma.paymentAccount.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('支付账户不存在');
    const sk = decryptSecret(row.secretKeyEncrypted, this.secret());
    const hasKey = Boolean(sk || row.accessTokenEnc);
    await this.writeLog({
      event: 'account.test',
      status: hasKey ? 'ok' : 'fail',
      request: JSON.stringify({ id }),
      error: hasKey ? '' : '未配置密钥',
    });
    if (!hasKey) {
      return { success: false, message: '未配置 Secret Key / Access Token' };
    }
    // 真实 Stripe 连通性依赖网络；本地返回密钥形态校验结果
    return {
      success: true,
      message: sk.startsWith('sk_')
        ? '密钥格式正常（sk_*）'
        : '密钥已保存，可对接 Stripe API',
      mode: row.mode,
      maskedKey: maskSecret(sk || 'token'),
    };
  }

  /** 用户侧下单：已生效同套餐不可再买 */
  private async assertNotAlreadyOnPlan(userId: string, planId: string) {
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
    if (!active) {
      const pending = await this.prisma.paymentOrder.findFirst({
        where: {
          userId,
          orderType: 'plan',
          planId,
          orderStatus: 'pending',
        },
        orderBy: { createdAt: 'desc' },
      });
      if (pending) {
        throw new BadRequestException(
          '您已有该套餐的待支付订单，请先完成支付或等待订单关闭后再试',
        );
      }
      return;
    }

    const name = active.plan?.name || '该套餐';
    const endHint = active.endTime
      ? `（有效期至 ${active.endTime.toLocaleString('zh-CN')}）`
      : '';
    throw new BadRequestException(
      `您已订阅「${name}」${endHint}，有效期内不可重复购买同一套餐。如需更换，请选择其他套餐。`,
    );
  }

  async createCheckout(
    userId: string,
    data: {
      amount: number;
      currency?: string;
      orderType?: 'recharge' | 'plan';
      planId?: string;
      successUrl?: string;
      cancelUrl?: string;
      captchaToken?: string;
      agreeRecharge?: boolean;
      agreementVersion?: string;
    },
    meta?: { ip?: string; ua?: string },
  ) {
    const amount = Number(data.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      throw new BadRequestException('金额无效');
    }

    const orderType = data.orderType || 'recharge';

    // 套餐：有效期内禁止重复购买同一套餐
    if (orderType === 'plan') {
      if (!data.planId?.trim()) {
        throw new BadRequestException('缺少套餐 ID');
      }
      await this.assertNotAlreadyOnPlan(userId, data.planId.trim());
    }

    // 充值：验证码 + 总开关 + 协议同意（套餐购买不走充值协议/充值验证码 UI）
    if (orderType === 'recharge') {
      await this.captcha.assertIfRequired('payment', data.captchaToken, {
        ip: meta?.ip,
        userId,
      });

      const st = await this.agreements.rechargeStatus();
      if (!st.userVisible) {
        throw new BadRequestException(
          st.rechargeEnabled
            ? '充值协议未就绪，暂不可充值'
            : '充值功能未开启',
        );
      }
      const accepted = await this.agreements.hasAcceptedLatest(
        userId,
        'RECHARGE',
      );
      if (!accepted.accepted) {
        if (data.agreeRecharge && accepted.agreement) {
          await this.agreements.accept(userId, 'RECHARGE', {
            ip: meta?.ip,
            ua: meta?.ua,
            version: data.agreementVersion || accepted.agreement.version,
          });
        } else {
          throw new BadRequestException({
            message: '请先阅读并同意充值服务协议',
            needAgreement: true,
            agreement: accepted.agreement
              ? {
                  id: accepted.agreement.id,
                  title: accepted.agreement.title,
                  version: accepted.agreement.version,
                }
              : null,
          });
        }
      }
    }

    const account = await this.prisma.paymentAccount.findFirst({
      where: { status: Status.ACTIVE },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
    });

    const currency = (data.currency || 'USD').toUpperCase();
    const secretKey = (await this.getStripeSecretKey()) || '';

    // 有 sk 时尽量绑定 Stripe Customer
    let stripeCustomerId = '';
    if (secretKey) {
      try {
        stripeCustomerId = await this.ensureStripeCustomer(userId);
      } catch {
        // checkout 可降级 mock，不因 customer 失败阻断
      }
    }

    // plan 且有 Stripe Price：后续用 subscription mode
    let stripePriceId = '';
    if (orderType === 'plan' && data.planId) {
      const plan = await this.prisma.plan.findUnique({
        where: { id: data.planId },
        select: { stripePriceIdMonthly: true },
      });
      stripePriceId = plan?.stripePriceIdMonthly?.trim() || '';
    }

    const order = await this.prisma.paymentOrder.create({
      data: {
        userId,
        amount,
        currency,
        paymentProvider: account?.provider || 'mock',
        paymentAccountId: account?.id || null,
        orderType,
        planId: data.planId || null,
        orderStatus: 'pending',
        checkoutSessionId: `cs_mock_${randomBytes(8).toString('hex')}`,
        metadata: JSON.stringify({
          source: 'checkout',
          orderType,
          planId: data.planId || null,
          stripeCustomerId: stripeCustomerId || null,
          stripePriceId: stripePriceId || null,
        }),
      },
    });

    // 有 Stripe Secret Key：创建真实 Checkout Session
    if (secretKey) {
      try {
        const base = this.frontendBase();
        const successUrl =
          data.successUrl ||
          `${base}/billing?paid=1&orderId=${order.id}`;
        const cancelUrl =
          data.cancelUrl ||
          `${base}/billing?cancelled=1&orderId=${order.id}`;
        const unitAmount = Math.round(amount * 100);
        const body = new URLSearchParams();
        body.set('success_url', successUrl);
        body.set('cancel_url', cancelUrl);
        body.set('client_reference_id', order.id);
        body.set('metadata[orderId]', order.id);
        body.set('metadata[userId]', userId);
        if (data.planId) body.set('metadata[planId]', data.planId);
        body.set('line_items[0][quantity]', '1');

        if (stripeCustomerId) {
          body.set('customer', stripeCustomerId);
        }

        if (orderType === 'plan' && stripePriceId) {
          // 订阅：用 Stripe Price id（本地仍保留 amount 订单）
          body.set('mode', 'subscription');
          body.set('line_items[0][price]', stripePriceId);
          body.set('subscription_data[metadata][userId]', userId);
          body.set('subscription_data[metadata][orderId]', order.id);
          if (data.planId) {
            body.set('subscription_data[metadata][planId]', data.planId);
          }
        } else {
          // 一次性支付（充值 / 无 price id 的套餐）
          body.set('mode', 'payment');
          body.set(
            'line_items[0][price_data][currency]',
            currency.toLowerCase(),
          );
          body.set(
            'line_items[0][price_data][unit_amount]',
            String(unitAmount),
          );
          body.set(
            'line_items[0][price_data][product_data][name]',
            orderType === 'plan' ? 'Plan Purchase' : 'Account Recharge',
          );
        }

        const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
          method: 'POST',
          headers: this.stripeAuthHeaders(secretKey),
          body: body.toString(),
        });
        const json = (await res.json()) as {
          id?: string;
          url?: string;
          error?: { message?: string };
        };
        if (!res.ok || !json.url) {
          throw new Error(json.error?.message || `Stripe HTTP ${res.status}`);
        }
        await this.prisma.paymentOrder.update({
          where: { id: order.id },
          data: { checkoutSessionId: json.id || order.checkoutSessionId },
        });
        await this.writeLog({
          orderId: order.id,
          event: 'checkout.create',
          status: 'stripe',
          request: JSON.stringify({
            amount,
            userId,
            currency,
            mode: stripePriceId ? 'subscription' : 'payment',
          }),
          response: JSON.stringify({ sessionId: json.id }),
        });
        return {
          orderId: order.id,
          checkoutSessionId: json.id,
          amount: order.amount,
          currency: order.currency,
          provider: 'stripe',
          checkoutUrl: json.url,
          mock: false,
        };
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await this.writeLog({
          orderId: order.id,
          event: 'checkout.create',
          status: 'stripe_fail',
          error: msg,
        });
        // 降级 mock，避免卡死用户
      }
    }

    await this.writeLog({
      orderId: order.id,
      event: 'checkout.create',
      status: 'pending',
      request: JSON.stringify({ amount, userId, mock: true }),
    });

    // 无可用 Stripe：本地 mock
    const mockPayUrl = `/billing?mockPay=${order.id}`;
    return {
      orderId: order.id,
      checkoutSessionId: order.checkoutSessionId,
      amount: order.amount,
      currency: order.currency,
      provider: order.paymentProvider,
      checkoutUrl: mockPayUrl,
      mock: true,
    };
  }

  /** 用户侧 mock 完成支付（仅本人订单） */
  async mockCompleteForUser(userId: string, orderId: string) {
    const order = await this.prisma.paymentOrder.findFirst({
      where: { id: orderId, userId },
    });
    if (!order) throw new NotFoundException('订单不存在');
    return this.completeOrder(orderId);
  }

  async completeOrder(orderId: string, transactionId?: string) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('订单不存在');
    if (order.orderStatus === 'paid') {
      return { success: true, alreadyPaid: true };
    }
    if (order.orderStatus === 'refunded') {
      throw new BadRequestException('订单已退款');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: order.userId },
    });
    if (!user) throw new NotFoundException('用户不存在');

    // 套餐购买：不增加余额，激活套餐
    if (order.orderType === 'plan' && order.planId) {
      await this.prisma.paymentOrder.update({
        where: { id: orderId },
        data: {
          orderStatus: 'paid',
          transactionId:
            transactionId || `txn_${randomBytes(6).toString('hex')}`,
        },
      });

      const now = new Date();
      await this.prisma.userPlan.updateMany({
        where: {
          userId: user.id,
          status: 'ACTIVE',
          endTime: { lt: now },
        },
        data: { status: 'EXPIRED' },
      });
      const sameActive = await this.prisma.userPlan.findFirst({
        where: {
          userId: user.id,
          status: 'ACTIVE',
          planId: order.planId,
        },
      });

      // 并发/重复支付：已生效同套餐则只落账，不重置有效期
      if (!sameActive) {
        await this.prisma.userPlan.updateMany({
          where: { userId: user.id, status: 'ACTIVE' },
          data: { status: 'CANCELLED', endTime: now },
        });
        const endTime = new Date(Date.now() + 30 * 86400_000);
        await this.prisma.userPlan.create({
          data: {
            userId: user.id,
            planId: order.planId,
            status: 'ACTIVE',
            startTime: now,
            endTime,
            billingCycle: 'MONTHLY',
          },
        });
      }

      await this.prisma.balanceTransaction.create({
        data: {
          userId: user.id,
          type: 'consume',
          amount: 0,
          beforeBalance: user.balance,
          afterBalance: user.balance,
          description: sameActive
            ? `购买套餐支付 ${order.currency} ${order.amount}（已生效同套餐，未重置周期）`
            : `购买套餐支付 ${order.currency} ${order.amount}`,
          orderId: order.id,
        },
      });
      await this.writeLog({
        orderId,
        event: 'checkout.completed',
        status: 'paid',
        response: JSON.stringify({
          planId: order.planId,
          amount: order.amount,
          alreadyActive: Boolean(sameActive),
        }),
      });
      return {
        success: true,
        balance: user.balance,
        planId: order.planId,
        alreadyActive: Boolean(sameActive),
      };
    }

    const before = user.balance;
    const after = before + order.amount;

    await this.prisma.$transaction([
      this.prisma.paymentOrder.update({
        where: { id: orderId },
        data: {
          orderStatus: 'paid',
          transactionId: transactionId || `txn_${randomBytes(6).toString('hex')}`,
        },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { balance: after },
      }),
      this.prisma.balanceTransaction.create({
        data: {
          userId: user.id,
          type: 'recharge',
          amount: order.amount,
          beforeBalance: before,
          afterBalance: after,
          description: `充值 ${order.currency} ${order.amount}`,
          orderId: order.id,
        },
      }),
    ]);

    await this.writeLog({
      orderId,
      event: 'checkout.completed',
      status: 'paid',
      response: JSON.stringify({ amount: order.amount }),
    });

    return { success: true, balance: after };
  }

  async handleWebhook(
    body: Record<string, unknown>,
    signature?: string,
  ) {
    await this.writeLog({
      event: String(body.type || body.event || 'webhook'),
      status: 'received',
      request: JSON.stringify(body).slice(0, 4000),
      response: signature ? `sig=${signature.slice(0, 24)}` : '',
    });

    const type = String(body.type || '');
    const dataObj = (body.data as any)?.object || body.data || body;

    if (
      type === 'checkout.session.completed' ||
      type === 'payment_intent.succeeded'
    ) {
      const sessionId =
        dataObj?.id ||
        dataObj?.checkout_session_id ||
        body.checkoutSessionId;
      const orderId =
        dataObj?.client_reference_id ||
        dataObj?.metadata?.orderId ||
        body.orderId;
      let order = null as Awaited<
        ReturnType<typeof this.prisma.paymentOrder.findFirst>
      >;
      if (orderId) {
        order = await this.prisma.paymentOrder.findUnique({
          where: { id: String(orderId) },
        });
      } else if (sessionId) {
        order = await this.prisma.paymentOrder.findFirst({
          where: { checkoutSessionId: String(sessionId) },
        });
      }
      if (order && order.orderStatus !== 'paid') {
        await this.completeOrder(
          order.id,
          String(dataObj?.payment_intent || dataObj?.id || ''),
        );
      }
      // subscription checkout 也会带 subscription id；镜像留给 subscription.* 事件
      return { received: true };
    }

    if (
      type === 'customer.subscription.created' ||
      type === 'customer.subscription.updated' ||
      type === 'customer.subscription.deleted'
    ) {
      await this.syncStripeSubscription(dataObj, type);
      return { received: true };
    }

    if (type === 'invoice.paid' || type === 'invoice.payment_failed') {
      await this.writeLog({
        event: type,
        status: type === 'invoice.paid' ? 'paid' : 'failed',
        request: JSON.stringify({
          id: dataObj?.id,
          customer: dataObj?.customer,
          subscription: dataObj?.subscription,
          amount_paid: dataObj?.amount_paid,
          amount_due: dataObj?.amount_due,
          status: dataObj?.status,
        }).slice(0, 2000),
      });
      return { received: true };
    }

    if (type === 'charge.refunded' || type === 'payment_intent.failed') {
      const orderId = dataObj?.client_reference_id || body.orderId;
      if (orderId) {
        await this.prisma.paymentOrder.updateMany({
          where: { id: String(orderId), orderStatus: { not: 'refunded' } },
          data: {
            orderStatus:
              type === 'charge.refunded' ? 'refunded' : 'failed',
          },
        });
      }
      return { received: true };
    }

    return { received: true, ignored: true };
  }

  /** 同步 Stripe Subscription → BillingSubscription + UserPlan */
  private async syncStripeSubscription(
    sub: any,
    eventType: string,
  ) {
    const stripeSubscriptionId = String(sub?.id || '');
    if (!stripeSubscriptionId) return;

    const stripeCustomerId = String(sub?.customer || '');
    const status = String(
      eventType === 'customer.subscription.deleted'
        ? 'canceled'
        : sub?.status || 'incomplete',
    );
    const items = sub?.items?.data;
    const firstItem = Array.isArray(items) ? items[0] : null;
    const quantity = Number(firstItem?.quantity || sub?.quantity || 1) || 1;
    const priceId = String(
      firstItem?.price?.id || firstItem?.plan?.id || sub?.plan?.id || '',
    );
    const meta =
      (sub?.metadata && typeof sub.metadata === 'object'
        ? sub.metadata
        : {}) as Record<string, string>;
    const planId = meta.planId || meta.plan_id || null;
    const workspaceId = meta.workspaceId || meta.workspace_id || null;
    let ownerUserId = meta.userId || meta.user_id || null;

    if (!ownerUserId && stripeCustomerId) {
      const u = await this.prisma.user.findFirst({
        where: { stripeCustomerId },
        select: { id: true },
      });
      ownerUserId = u?.id || null;
    }

    const ownerType = workspaceId ? 'WORKSPACE' : 'USER';
    const ownerId = workspaceId || ownerUserId;
    if (!ownerId) {
      await this.writeLog({
        event: eventType,
        status: 'skip',
        error: '无法解析订阅 owner（缺 metadata.userId / customer 反查）',
        request: JSON.stringify({
          stripeSubscriptionId,
          stripeCustomerId,
        }),
      });
      return;
    }

    const periodEndSec = Number(
      sub?.current_period_end ||
        firstItem?.current_period_end ||
        0,
    );
    const currentPeriodEnd =
      periodEndSec > 0 ? new Date(periodEndSec * 1000) : null;
    const cancelAtPeriodEnd = Boolean(sub?.cancel_at_period_end);

    await this.prisma.billingSubscription.upsert({
      where: { stripeSubscriptionId },
      create: {
        ownerType,
        ownerId,
        stripeCustomerId,
        stripeSubscriptionId,
        status,
        priceId,
        quantity,
        planId: planId || null,
        currentPeriodEnd,
        cancelAtPeriodEnd,
        metadata: JSON.stringify(meta || {}),
      },
      update: {
        ownerType,
        ownerId,
        stripeCustomerId,
        status,
        priceId,
        quantity,
        planId: planId || undefined,
        currentPeriodEnd,
        cancelAtPeriodEnd,
        metadata: JSON.stringify(meta || {}),
      },
    });

    const terminal =
      status === 'canceled' ||
      status === 'unpaid' ||
      status === 'incomplete_expired' ||
      eventType === 'customer.subscription.deleted';
    const activeLike = status === 'active' || status === 'trialing';

    // USER 订阅 → UserPlan
    if (ownerType === 'USER' && ownerUserId) {
      if (terminal) {
        await this.prisma.userPlan.updateMany({
          where: {
            userId: ownerUserId,
            status: 'ACTIVE',
            ...(planId ? { planId } : {}),
          },
          data: { status: 'CANCELLED', endTime: new Date() },
        });
      } else if (activeLike && planId) {
        const existing = await this.prisma.userPlan.findFirst({
          where: { userId: ownerUserId, status: 'ACTIVE', planId },
          orderBy: { createdAt: 'desc' },
        });
        const endTime =
          currentPeriodEnd || new Date(Date.now() + 30 * 86400_000);
        if (existing) {
          await this.prisma.userPlan.update({
            where: { id: existing.id },
            data: { endTime },
          });
        } else {
          // 与 completeOrder 类似：取消旧 ACTIVE，激活新 plan
          await this.prisma.userPlan.updateMany({
            where: { userId: ownerUserId, status: 'ACTIVE' },
            data: { status: 'CANCELLED', endTime: new Date() },
          });
          await this.prisma.userPlan.create({
            data: {
              userId: ownerUserId,
              planId,
              status: 'ACTIVE',
              startTime: new Date(),
              endTime,
              billingCycle: 'MONTHLY',
            },
          });
        }
      }
    }

    // WORKSPACE 订阅 → seatCount / customer / plan 镜像
    // 规则：本地 seatCount = paid quantity + freeSeats（首席免费期内 freeSeats=1）
    if (ownerType === 'WORKSPACE' && workspaceId && activeLike) {
      const freeSeats = Math.max(0, Math.floor(Number(meta.freeSeats || 0) || 0));
      const targetFromMeta = Math.floor(Number(meta.targetSeats || 0) || 0);
      const nextSeats = Math.max(
        1,
        targetFromMeta > 0 ? targetFromMeta : quantity + freeSeats,
      );
      try {
        await this.prisma.workspace.update({
          where: { id: workspaceId },
          data: {
            seatCount: nextSeats,
            ...(stripeCustomerId ? { stripeCustomerId } : {}),
            ...(planId ? { planId } : {}),
          },
        });
      } catch {
        // workspace 可能已软删；忽略
      }
    }

    await this.writeLog({
      event: eventType,
      status: 'synced',
      request: JSON.stringify({
        stripeSubscriptionId,
        ownerType,
        ownerId,
        status,
        planId,
        quantity,
        workspaceId,
      }).slice(0, 2000),
    });
  }

  async refund(
    orderId: string,
    opts?: { amount?: number; reason?: string },
  ) {
    const order = await this.prisma.paymentOrder.findUnique({
      where: { id: orderId },
    });
    if (!order) throw new NotFoundException('订单不存在');
    if (order.orderStatus !== 'paid') {
      throw new BadRequestException('仅已支付订单可退款');
    }
    const refundAmount =
      opts?.amount != null && opts.amount > 0
        ? Math.min(opts.amount, order.amount)
        : order.amount;

    const user = await this.prisma.user.findUnique({
      where: { id: order.userId },
    });
    if (!user) throw new NotFoundException('用户不存在');
    const before = user.balance;
    const after = Math.max(0, before - refundAmount);

    await this.prisma.$transaction([
      this.prisma.paymentOrder.update({
        where: { id: orderId },
        data: { orderStatus: 'refunded' },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { balance: after },
      }),
      this.prisma.balanceTransaction.create({
        data: {
          userId: user.id,
          type: 'refund',
          amount: -refundAmount,
          beforeBalance: before,
          afterBalance: after,
          description: opts?.reason || '管理员退款',
          orderId,
        },
      }),
    ]);

    await this.writeLog({
      orderId,
      event: 'refund',
      status: 'refunded',
      request: JSON.stringify({ refundAmount, reason: opts?.reason }),
    });
    return { success: true, refundAmount, balance: after };
  }

  async listOrders(
    page = 1,
    pageSize = 20,
    opts?: { userId?: string; status?: string },
  ) {
    const where: Record<string, unknown> = {};
    if (opts?.userId) where.userId = opts.userId;
    if (opts?.status) where.orderStatus = opts.status;
    const [total, items] = await Promise.all([
      this.prisma.paymentOrder.count({ where }),
      this.prisma.paymentOrder.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: { select: { id: true, username: true, email: true } },
          account: { select: { id: true, name: true, provider: true } },
        },
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async listTransactions(userId: string, page = 1, pageSize = 20) {
    const where = { userId };
    const [total, items] = await Promise.all([
      this.prisma.balanceTransaction.count({ where }),
      this.prisma.balanceTransaction.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, page, pageSize, items };
  }

  async listLogs(page = 1, pageSize = 50) {
    const [total, items] = await Promise.all([
      this.prisma.paymentLog.count(),
      this.prisma.paymentLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { total, page, pageSize, items };
  }

  // -------- Stripe Connect OAuth --------

  private stripeConnectClientId() {
    return (
      this.settings.get('stripe_connect_client_id', '') ||
      this.config.get<string>('STRIPE_CONNECT_CLIENT_ID') ||
      ''
    ).trim();
  }

  private stripeConnectSecret() {
    return (
      this.settings.get('stripe_connect_secret', '') ||
      this.config.get<string>('STRIPE_CONNECT_SECRET') ||
      ''
    ).trim();
  }

  private stripeConnectRedirectUri() {
    const configured = (
      this.settings.get('stripe_connect_redirect_uri', '') ||
      this.config.get<string>('STRIPE_CONNECT_REDIRECT_URI') ||
      ''
    ).trim();
    if (configured) return configured;
    const apiBase = (
      this.config.get<string>('PUBLIC_API_URL') ||
      `http://localhost:${this.config.get('PORT', 3000)}`
    ).replace(/\/$/, '');
    return `${apiBase}/api/payments/stripe/oauth/callback`;
  }

  private frontendBase() {
    return (
      this.config.get<string>('PUBLIC_APP_URL') ||
      this.config.get<string>('FRONTEND_URL') ||
      'http://localhost:5173'
    ).replace(/\/$/, '');
  }

  /** 生成 Stripe Connect 授权 URL（管理员） */
  buildStripeOAuthUrl(opts: {
    adminId: string;
    name?: string;
    mode?: string;
    isDefault?: boolean;
  }) {
    const clientId = this.stripeConnectClientId();
    if (!clientId) {
      throw new BadRequestException(
        '未配置 stripe_connect_client_id（系统设置 · billing 或环境变量 STRIPE_CONNECT_CLIENT_ID）',
      );
    }
    const secret = this.stripeConnectSecret();
    if (!secret) {
      throw new BadRequestException(
        '未配置 stripe_connect_secret（平台 sk_...，用于换 token）',
      );
    }
    const redirectUri = this.stripeConnectRedirectUri();
    // state 使用 HMAC 防伪（不依赖 JwtModule）
    const payload = {
      adminId: opts.adminId,
      name: (opts.name || 'Stripe Connect').slice(0, 80),
      mode: opts.mode === 'live' ? 'live' : 'test',
      isDefault: Boolean(opts.isDefault),
      exp: Date.now() + 15 * 60_000,
      nonce: randomBytes(8).toString('hex'),
    };
    const raw = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const sig = createHmac('sha256', this.secret())
      .update(raw)
      .digest('base64url');
    const state = `${raw}.${sig}`;

    const q = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      scope: 'read_write',
      redirect_uri: redirectUri,
      state,
    });
    return {
      url: `https://connect.stripe.com/oauth/authorize?${q.toString()}`,
      redirectUri,
    };
  }

  /** OAuth 回调：用 code 换 token 并写入 PaymentAccount */
  async handleStripeOAuthCallback(code: string, state: string) {
    if (!code?.trim() || !state?.trim()) {
      throw new BadRequestException('缺少 code 或 state');
    }
    const [raw, sig] = state.split('.');
    if (!raw || !sig) throw new BadRequestException('state 无效');
    const expected = createHmac('sha256', this.secret())
      .update(raw)
      .digest('base64url');
    if (expected !== sig) throw new BadRequestException('state 校验失败');

    let payload: {
      adminId: string;
      name: string;
      mode: string;
      isDefault: boolean;
      exp: number;
    };
    try {
      payload = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
    } catch {
      throw new BadRequestException('state 解析失败');
    }
    if (!payload.exp || payload.exp < Date.now()) {
      throw new BadRequestException('授权已过期，请重新发起连接');
    }

    const clientSecret = this.stripeConnectSecret();
    if (!clientSecret) {
      throw new BadRequestException('未配置 stripe_connect_secret');
    }

    const body = new URLSearchParams({
      client_secret: clientSecret,
      code: code.trim(),
      grant_type: 'authorization_code',
    });

    let tokenJson: Record<string, unknown>;
    try {
      const res = await fetch('https://connect.stripe.com/oauth/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      tokenJson = (await res.json()) as Record<string, unknown>;
      if (!res.ok) {
        const errMsg =
          (tokenJson.error_description as string) ||
          (tokenJson.error as string) ||
          `HTTP ${res.status}`;
        await this.writeLog({
          event: 'stripe.oauth.token',
          status: 'fail',
          error: errMsg,
          response: JSON.stringify(tokenJson).slice(0, 2000),
        });
        throw new BadRequestException(`Stripe OAuth 失败: ${errMsg}`);
      }
    } catch (e) {
      if (e instanceof BadRequestException) throw e;
      throw new BadRequestException(
        `无法连接 Stripe: ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    const accountId = String(tokenJson.stripe_user_id || '');
    const accessToken = String(tokenJson.access_token || '');
    const refreshToken = String(tokenJson.refresh_token || '');
    const publishableKey = String(tokenJson.stripe_publishable_key || '');
    const livemode = Boolean(tokenJson.livemode);
    const mode = livemode ? 'live' : payload.mode || 'test';

    if (!accountId || !accessToken) {
      throw new BadRequestException('Stripe 未返回账户令牌');
    }

    // 同一 acct_ 已存在则更新 token
    const existing = await this.prisma.paymentAccount.findFirst({
      where: { provider: 'stripe', accountId },
    });

    if (payload.isDefault) {
      await this.prisma.paymentAccount.updateMany({
        data: { isDefault: false },
      });
    }

    let row;
    if (existing) {
      row = await this.prisma.paymentAccount.update({
        where: { id: existing.id },
        data: {
          name: payload.name || existing.name,
          accessTokenEnc: encryptSecret(accessToken, this.secret()),
          refreshTokenEnc: refreshToken
            ? encryptSecret(refreshToken, this.secret())
            : existing.refreshTokenEnc,
          publishableKey: publishableKey || existing.publishableKey,
          // Connect access_token 可当 secret 用（受限）
          secretKeyEncrypted: encryptSecret(accessToken, this.secret()),
          mode,
          isDefault: payload.isDefault ? true : existing.isDefault,
          status: Status.ACTIVE,
        },
      });
    } else {
      row = await this.prisma.paymentAccount.create({
        data: {
          provider: 'stripe',
          name: payload.name || `Stripe ${accountId.slice(0, 12)}`,
          accountId,
          accessTokenEnc: encryptSecret(accessToken, this.secret()),
          refreshTokenEnc: refreshToken
            ? encryptSecret(refreshToken, this.secret())
            : '',
          publishableKey,
          secretKeyEncrypted: encryptSecret(accessToken, this.secret()),
          mode,
          isDefault: Boolean(payload.isDefault),
          status: Status.ACTIVE,
          createdBy: payload.adminId || null,
        },
      });
    }

    await this.writeLog({
      event: 'stripe.oauth.connect',
      status: 'ok',
      request: JSON.stringify({ accountId, mode }),
      response: JSON.stringify({
        id: row.id,
        scope: tokenJson.scope,
      }).slice(0, 2000),
    });

    return {
      account: this.publicAccount(row),
      redirectUrl: `${this.frontendBase()}/admin/payments?oauth=success&accountId=${encodeURIComponent(row.id)}`,
    };
  }

  oauthErrorRedirect(message: string) {
    const q = new URLSearchParams({
      oauth: 'error',
      message: message.slice(0, 200),
    });
    return `${this.frontendBase()}/admin/payments?${q.toString()}`;
  }

  private publicAccount(row: {
    id: string;
    provider: string;
    name: string;
    accountId: string;
    secretKeyEncrypted: string;
    publishableKey: string;
    webhookSecretEnc: string;
    accessTokenEnc: string;
    mode: string;
    status: Status;
    isDefault: boolean;
    region: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const sk = decryptSecret(row.secretKeyEncrypted, this.secret());
    return {
      id: row.id,
      provider: row.provider,
      name: row.name,
      accountId: row.accountId,
      publishableKey: row.publishableKey
        ? maskSecret(row.publishableKey, 8, 4)
        : '',
      secretKeyMasked: sk ? maskSecret(sk) : '',
      hasSecretKey: Boolean(sk),
      hasWebhookSecret: Boolean(row.webhookSecretEnc),
      hasOAuthToken: Boolean(row.accessTokenEnc),
      mode: row.mode,
      status: row.status,
      isDefault: row.isDefault,
      region: row.region,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private async writeLog(data: {
    orderId?: string;
    event: string;
    request?: string;
    response?: string;
    status?: string;
    error?: string;
  }) {
    try {
      await this.prisma.paymentLog.create({
        data: {
          orderId: data.orderId || null,
          event: data.event,
          request: data.request || '',
          response: data.response || '',
          status: data.status || '',
          error: data.error || '',
        },
      });
    } catch {
      // ignore
    }
  }

  /** Stripe webhook 签名校验（可选） */
  verifyStripeSignature(
    payload: string,
    signature: string | undefined,
    webhookSecret: string,
  ): boolean {
    if (!signature || !webhookSecret) return false;
    // 简化：仅校验是否配置；生产应严格实现 t=v1 HMAC
    const parts = Object.fromEntries(
      signature.split(',').map((p) => {
        const [k, v] = p.split('=');
        return [k, v];
      }),
    );
    if (!parts.t || !parts.v1) return false;
    const signed = `${parts.t}.${payload}`;
    const expected = createHmac('sha256', webhookSecret)
      .update(signed)
      .digest('hex');
    return expected === parts.v1;
  }
}