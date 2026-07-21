import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto, LoginDto } from './dto/auth.dto';
import { Role, Status } from '@prisma/client';
import { PlansService } from '../plans/plans.service';
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { InvitesService } from '../invites/invites.service';
import { CaptchaService } from '../captcha/captcha.service';
import {
  buildOtpAuthUrl,
  generateTotpSecret,
  verifyTotp,
} from '../common/totp.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly plans: PlansService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly invites: InvitesService,
    private readonly captcha: CaptchaService,
  ) {}

  async register(
    dto: RegisterDto & {
      inviteCode?: string;
      agreeTerms?: boolean;
      captchaToken?: string;
    },
    meta?: { ip?: string; ua?: string },
  ) {
    await this.captcha.assertIfRequired('register', dto.captchaToken, {
      ip: meta?.ip,
    });

    const { mode, inviteRequired } = this.settings.resolveRegisterPolicy();
    if (mode === 'CLOSE') {
      throw new ForbiddenException('当前已关闭注册');
    }

    // 邀请码仅在：INVITE_ONLY，或 OPEN + invite_code_required
    let inviteId: string | null = null;
    if (inviteRequired) {
      const invite = await this.invites.assertUsable(dto.inviteCode);
      inviteId = invite.id;
    } else if (dto.inviteCode?.trim()) {
      // 开放注册时若填写了邀请码，也做校验并占用（便于渠道统计）
      const invite = await this.invites.assertUsable(dto.inviteCode);
      inviteId = invite.id;
    }

    if (dto.agreeTerms === false) {
      throw new BadRequestException('请同意用户协议与隐私政策');
    }

    const minLen = this.settings.getNumber('password_min_length', 8);
    if (!dto.password || dto.password.length < minLen) {
      throw new BadRequestException(`密码至少 ${minLen} 位`);
    }

    const exists = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: dto.username }, { email: dto.email }],
      },
    });
    if (exists) {
      throw new ConflictException('用户名或邮箱已存在');
    }

    const hash = await bcrypt.hash(dto.password, 10);
    const balance = this.settings.getNumber(
      'register_gift_balance',
      Number(this.config.get('DEFAULT_BALANCE', 10)),
    );
    const levelCode = this.settings.get('default_user_level', 'STANDARD');

    const user = await this.prisma.user.create({
      data: {
        username: dto.username,
        email: dto.email,
        password: hash,
        role: Role.USER,
        roleCode: 'USER',
        levelCode,
        balance,
        status: Status.ACTIVE,
        emailVerified: !this.settings.getBool('require_email_verify'),
      },
    });

    await this.prisma.userConsent.createMany({
      data: [
        {
          userId: user.id,
          agreementType: 'terms',
          version: '1.0',
        },
        {
          userId: user.id,
          agreementType: 'privacy',
          version: '1.0',
        },
      ],
    });

    // Token 额度
    const giftTokens = this.settings.getNumber('register_gift_tokens', 100000);
    if (giftTokens > 0) {
      await this.prisma.userQuota.upsert({
        where: { userId_quotaType: { userId: user.id, quotaType: 'TOKEN' } },
        create: {
          userId: user.id,
          quotaType: 'TOKEN',
          total: giftTokens,
          used: 0,
        },
        update: { total: { increment: giftTokens } },
      });
    }

    // 默认套餐
    try {
      const planName = this.settings.get('default_plan_name', 'Free');
      const free = await this.prisma.plan.findFirst({
        where: {
          status: Status.ACTIVE,
          OR: [{ name: planName }, { name: 'Free' }, { monthlyPrice: 0 }],
        },
        orderBy: { monthlyPrice: 'asc' },
      });
      if (free) {
        await this.plans.activateForUser(user.id, free.id, 'MONTHLY');
      }
    } catch {
      // ignore
    }

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'REGISTER',
        resource: 'user',
        detail: `username=${user.username}`,
        ip: meta?.ip || '',
      },
    });

    await this.notifications.create(user.id, {
      title: '欢迎使用 ModelBridge AI',
      content: '建议先创建 API Key，并在模型市场查看可用模型。',
      type: 'system',
    });

    if (inviteId) {
      await this.invites.consume(inviteId);
    }

    this.captcha.noteRegister(meta?.ip || '');

    const token = this.signToken(user.id, user.username, user.role);
    await this.createSession(user.id, token, meta);
    return {
      accessToken: token,
      user: this.sanitize(user),
    };
  }

  async login(
    dto: LoginDto,
    meta?: { ip?: string; ua?: string },
  ) {
    await this.captcha.assertIfRequired('login', dto.captchaToken, {
      ip: meta?.ip,
    });

    const failLimit = this.settings.getNumber('login_fail_limit', 5);
    const lockMinutes = this.settings.getNumber('login_lock_minutes', 15);

    // 支持用户名或邮箱登录
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: dto.username }, { email: dto.username }],
      },
    });

    const device = this.parseDevice(meta?.ua);
    const browser = this.parseBrowser(meta?.ua);

    if (!user) {
      this.captcha.noteLoginFail(meta?.ip || '');
      await this.writeLoginLog({
        username: dto.username,
        ip: meta?.ip,
        device,
        browser,
        status: 'FAIL',
        message: '用户不存在',
      });
      throw new UnauthorizedException('用户名或密码错误');
    }

    if (user.loginLockedUntil && user.loginLockedUntil > new Date()) {
      await this.writeLoginLog({
        userId: user.id,
        username: user.username,
        ip: meta?.ip,
        device,
        browser,
        status: 'LOCKED',
        message: '账号锁定中',
      });
      throw new UnauthorizedException(
        `登录失败次数过多，请 ${lockMinutes} 分钟后再试`,
      );
    }

    if (user.deletedAt) {
      throw new UnauthorizedException('账号已删除');
    }
    if (user.status === Status.BANNED) {
      const until = user.bannedUntil;
      if (until && until <= new Date()) {
        // 临时封禁已到期：自动解封
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            status: Status.ACTIVE,
            banReason: '',
            banNote: '',
            bannedAt: null,
            bannedUntil: null,
          },
        });
      } else {
        throw new UnauthorizedException(
          user.banReason
            ? `账号已封禁：${user.banReason}`
            : '账号已封禁',
        );
      }
    } else if (user.status === Status.LOCKED) {
      throw new UnauthorizedException('账号已临时锁定，请稍后再试');
    } else if (user.status === Status.PENDING) {
      throw new UnauthorizedException('账号待审核，请等待管理员处理');
    } else if (user.status !== Status.ACTIVE) {
      throw new UnauthorizedException('账号已禁用');
    }

    const ok = await bcrypt.compare(dto.password, user.password);
    if (!ok) {
      this.captcha.noteLoginFail(meta?.ip || '');
      const failCount = (user.loginFailCount || 0) + 1;
      const locked =
        failCount >= failLimit
          ? new Date(Date.now() + lockMinutes * 60_000)
          : null;
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          loginFailCount: failCount,
          loginLockedUntil: locked,
        },
      });
      await this.writeLoginLog({
        userId: user.id,
        username: user.username,
        ip: meta?.ip,
        device,
        browser,
        status: locked ? 'LOCKED' : 'FAIL',
        message: '密码错误',
      });
      if (locked) {
        await this.notifications.create(user.id, {
          title: '账号临时锁定',
          content: `连续登录失败 ${failLimit} 次，已锁定 ${lockMinutes} 分钟。`,
          type: 'security',
        });
      }
      throw new UnauthorizedException('用户名或密码错误');
    }

    this.captcha.noteLoginSuccess(meta?.ip || '');

    // 密码正确后先清失败计数；2FA 用户需第二步才签发会话
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        loginFailCount: 0,
        loginLockedUntil: null,
      },
    });

    const twoFactor = await this.prisma.userTwoFactor.findUnique({
      where: { userId: user.id },
    });
    if (twoFactor?.enabled && twoFactor.secret) {
      await this.writeLoginLog({
        userId: user.id,
        username: user.username,
        ip: meta?.ip,
        device,
        browser,
        status: 'PENDING_2FA',
        message: '密码正确，等待两步验证',
      });
      const tempToken = this.signTemp2faToken(user.id);
      return {
        requires2fa: true as const,
        tempToken,
        message: '请输入两步验证码',
      };
    }

    return this.finalizeLogin(user, meta, { device, browser });
  }

  /**
   * 登录第二步：校验 TOTP 或备份码后签发完整 JWT
   */
  async verifyLogin2fa(
    tempToken: string,
    code: string,
    meta?: { ip?: string; ua?: string },
  ) {
    if (!tempToken?.trim() || !code?.trim()) {
      throw new BadRequestException('请提供临时令牌与验证码');
    }

    let payload: { sub?: string; purpose?: string };
    try {
      payload = this.jwt.verify(tempToken) as {
        sub?: string;
        purpose?: string;
      };
    } catch {
      throw new UnauthorizedException('两步验证已过期，请重新登录');
    }
    if (payload.purpose !== '2fa_pending' || !payload.sub) {
      throw new UnauthorizedException('无效的两步验证令牌');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });
    if (!user || user.deletedAt) {
      throw new UnauthorizedException('用户不存在');
    }
    if (user.status === Status.BANNED) {
      throw new UnauthorizedException('账号已封禁');
    }
    if (user.status !== Status.ACTIVE) {
      throw new UnauthorizedException('账号不可用');
    }

    const row = await this.prisma.userTwoFactor.findUnique({
      where: { userId: user.id },
    });
    if (!row?.enabled || !row.secret) {
      throw new BadRequestException('未开启两步验证');
    }

    const okTotp = verifyTotp(row.secret, code);
    const usedBackup = okTotp
      ? false
      : await this.consumeBackupCode(user.id, row.backupCodes, code);
    if (!okTotp && !usedBackup) {
      await this.writeLoginLog({
        userId: user.id,
        username: user.username,
        ip: meta?.ip,
        device: this.parseDevice(meta?.ua),
        browser: this.parseBrowser(meta?.ua),
        status: 'FAIL',
        message: '两步验证码错误',
      });
      throw new UnauthorizedException('验证码错误');
    }

    return this.finalizeLogin(user, meta, {
      device: this.parseDevice(meta?.ua),
      browser: this.parseBrowser(meta?.ua),
      via2fa: true,
      usedBackup,
    });
  }

  private async finalizeLogin(
    user: {
      id: string;
      username: string;
      email: string;
      role: Role;
      roleCode?: string;
      balance: number;
      status: Status;
      ipWhitelist?: string;
      phone?: string;
      avatar?: string;
      nickname?: string;
      levelCode?: string;
      timezone?: string;
      language?: string;
      emailVerified?: boolean;
      riskScore?: number;
      riskLevel?: string;
      lastLoginAt?: Date | null;
      lastLoginIp?: string;
      onboardingDone?: boolean;
      forcePasswordChange?: boolean | null;
      createdAt: Date;
    },
    meta?: { ip?: string; ua?: string },
    opts?: {
      device?: string;
      browser?: string;
      via2fa?: boolean;
      usedBackup?: boolean;
    },
  ) {
    const device = opts?.device || this.parseDevice(meta?.ua);
    const browser = opts?.browser || this.parseBrowser(meta?.ua);
    const prevIp = user.lastLoginIp;
    const isNewDevice =
      Boolean(prevIp) && Boolean(meta?.ip) && prevIp !== meta?.ip;

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        loginFailCount: 0,
        loginLockedUntil: null,
        lastLoginAt: new Date(),
        lastLoginIp: meta?.ip || user.lastLoginIp,
      },
    });

    await this.writeLoginLog({
      userId: user.id,
      username: user.username,
      ip: meta?.ip,
      device,
      browser,
      status: 'SUCCESS',
      message: opts?.via2fa
        ? opts.usedBackup
          ? '登录成功（备份码）'
          : '登录成功（2FA）'
        : '登录成功',
    });

    if (isNewDevice) {
      await this.notifications.create(user.id, {
        title: '检测到新环境登录',
        content: `IP: ${meta?.ip || '-'} · ${browser || device || '未知设备'}`,
        type: 'security',
      });
    }

    await this.prisma.auditLog.create({
      data: {
        userId: user.id,
        action: 'LOGIN',
        resource: 'user',
        detail: `username=${user.username}${opts?.via2fa ? ';2fa=1' : ''}`,
        ip: meta?.ip || '',
      },
    });

    const token = this.signToken(user.id, user.username, user.role);
    await this.createSession(user.id, token, meta);
    return {
      requires2fa: false as const,
      accessToken: token,
      user: this.sanitize({
        ...user,
        lastLoginAt: new Date(),
        lastLoginIp: meta?.ip || user.lastLoginIp,
      }),
    };
  }

  async profile(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('用户不存在');
    return this.sanitize(user);
  }

  async changePassword(
    userId: string,
    oldPassword: string,
    newPassword: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('用户不存在');
    const minLen = this.settings.getNumber('password_min_length', 8);
    if (!newPassword || newPassword.length < minLen) {
      throw new BadRequestException(`新密码至少 ${minLen} 位`);
    }
    const ok = await bcrypt.compare(oldPassword, user.password);
    if (!ok) throw new BadRequestException('原密码不正确');
    const hash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: userId },
      data: { password: hash, forcePasswordChange: false },
    });
    await this.prisma.userSession.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
    await this.notifications.create(userId, {
      title: '密码已修改',
      content: '如非本人操作，请立即联系管理员。',
      type: 'security',
    });
    return { success: true };
  }

  async loginLogs(userId: string, limit = 30) {
    return this.prisma.loginLog.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 100),
    });
  }

  async sessions(userId: string) {
    return this.prisma.userSession.findMany({
      where: { userId, revoked: false },
      orderBy: { lastSeenAt: 'desc' },
      select: {
        id: true,
        device: true,
        browser: true,
        ip: true,
        lastSeenAt: true,
        createdAt: true,
      },
    });
  }

  async revokeOtherSessions(userId: string, currentToken?: string) {
    const currentHash = currentToken ? this.hashToken(currentToken) : '';
    await this.prisma.userSession.updateMany({
      where: {
        userId,
        revoked: false,
        ...(currentHash ? { tokenHash: { not: currentHash } } : {}),
      },
      data: { revoked: true },
    });
    return { success: true };
  }

  /** 找回密码：开发模式返回 resetToken；生产可接 SMTP */
  async requestPasswordReset(
    email: string,
    meta?: { ip?: string; captchaToken?: string },
  ) {
    await this.captcha.assertIfRequired(
      'forgot_password',
      meta?.captchaToken,
      { ip: meta?.ip },
    );

    const user = await this.prisma.user.findUnique({ where: { email } });
    // 防枚举：始终成功
    if (!user) {
      return { success: true, message: '若邮箱存在将发送重置指引' };
    }
    const resetToken = randomBytes(24).toString('hex');
    await this.prisma.systemSetting.upsert({
      where: { key: `pwd_reset_${user.id}` },
      create: {
        key: `pwd_reset_${user.id}`,
        value: JSON.stringify({
          token: resetToken,
          exp: Date.now() + 30 * 60_000,
        }),
        type: 'json',
        group: 'security',
        description: 'password reset token',
      },
      update: {
        value: JSON.stringify({
          token: resetToken,
          exp: Date.now() + 30 * 60_000,
        }),
      },
    });
    // 无 SMTP 时返回 token 便于联调（生产应仅邮件）
    const smtpHost = this.settings.get('smtp_host');
    return {
      success: true,
      message: smtpHost
        ? '重置邮件已发送（若已配置 SMTP）'
        : '已生成重置令牌（开发模式）',
      ...(smtpHost ? {} : { resetToken, userId: user.id }),
    };
  }

  async resetPassword(
    email: string,
    token: string,
    newPassword: string,
    meta?: { ip?: string; captchaToken?: string },
  ) {
    await this.captcha.assertIfRequired(
      'reset_password',
      meta?.captchaToken,
      { ip: meta?.ip },
    );

    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) throw new BadRequestException('重置失败');
    const minLen = this.settings.getNumber('password_min_length', 8);
    if (!newPassword || newPassword.length < minLen) {
      throw new BadRequestException(`密码至少 ${minLen} 位`);
    }
    const row = await this.prisma.systemSetting.findUnique({
      where: { key: `pwd_reset_${user.id}` },
    });
    if (!row?.value) throw new BadRequestException('重置令牌无效');
    let payload: { token?: string; exp?: number } = {};
    try {
      payload = JSON.parse(row.value);
    } catch {
      throw new BadRequestException('重置令牌无效');
    }
    if (payload.token !== token || !payload.exp || payload.exp < Date.now()) {
      throw new BadRequestException('重置令牌无效或已过期');
    }
    const hash = await bcrypt.hash(newPassword, 10);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { password: hash, loginFailCount: 0, loginLockedUntil: null },
    });
    await this.prisma.systemSetting.delete({
      where: { key: `pwd_reset_${user.id}` },
    });
    return { success: true };
  }

  async completeOnboarding(userId: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data: { onboardingDone: true },
    });
    return { success: true };
  }

  async twoFactorStatus(userId: string) {
    const row = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });
    const remaining = this.parseBackupHashes(row?.backupCodes).length;
    return {
      enabled: Boolean(row?.enabled),
      backupCodesRemaining: row?.enabled ? remaining : 0,
    };
  }

  async twoFactorSetup(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException('用户不存在');
    const existing = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });
    if (existing?.enabled) {
      throw new BadRequestException('两步验证已开启，请先关闭后再重新绑定');
    }
    const secret = generateTotpSecret();
    await this.prisma.userTwoFactor.upsert({
      where: { userId },
      create: { userId, secret, enabled: false, backupCodes: '[]' },
      update: { secret, enabled: false, backupCodes: '[]' },
    });
    const otpauthUrl = buildOtpAuthUrl({
      secret,
      account: user.email || user.username,
      issuer: this.settings.get('site_name', 'ModelBridge AI'),
    });
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(otpauthUrl)}`;
    return { secret, otpauthUrl, qrUrl };
  }

  async twoFactorEnable(userId: string, code: string) {
    const row = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });
    if (!row?.secret) {
      throw new BadRequestException('请先获取二维码/密钥');
    }
    if (row.enabled) {
      return { enabled: true, backupCodes: [] as string[] };
    }
    if (!verifyTotp(row.secret, code)) {
      throw new BadRequestException('验证码错误');
    }
    const plainCodes = this.generateBackupCodes(8);
    const hashes = plainCodes.map((c) => this.hashBackupCode(c));
    await this.prisma.userTwoFactor.update({
      where: { userId },
      data: { enabled: true, backupCodes: JSON.stringify(hashes) },
    });
    await this.notifications.create(userId, {
      title: '两步验证已开启',
      content: '登录时将需要验证器动态码。请妥善保存备份码。',
      type: 'security',
    });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: '2FA_ENABLE',
        resource: 'user',
        detail: 'two-factor enabled',
      },
    });
    // 明文备份码仅返回一次
    return { enabled: true, backupCodes: plainCodes };
  }

  async twoFactorDisable(userId: string, code: string) {
    const row = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });
    if (!row?.enabled) return { enabled: false };
    const okTotp = verifyTotp(row.secret, code);
    const usedBackup = okTotp
      ? false
      : await this.consumeBackupCode(userId, row.backupCodes, code);
    if (!okTotp && !usedBackup) {
      throw new BadRequestException('验证码错误');
    }
    await this.prisma.userTwoFactor.update({
      where: { userId },
      data: { enabled: false, secret: '', backupCodes: '[]' },
    });
    await this.notifications.create(userId, {
      title: '两步验证已关闭',
      content: '如非本人操作，请立即修改密码。',
      type: 'security',
    });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action: '2FA_DISABLE',
        resource: 'user',
        detail: 'two-factor disabled',
      },
    });
    return { enabled: false };
  }

  /** 重新生成备份码（需当前 TOTP） */
  async twoFactorRegenerateBackup(userId: string, code: string) {
    const row = await this.prisma.userTwoFactor.findUnique({
      where: { userId },
    });
    if (!row?.enabled || !row.secret) {
      throw new BadRequestException('请先开启两步验证');
    }
    if (!verifyTotp(row.secret, code)) {
      throw new BadRequestException('验证码错误');
    }
    const plainCodes = this.generateBackupCodes(8);
    const hashes = plainCodes.map((c) => this.hashBackupCode(c));
    await this.prisma.userTwoFactor.update({
      where: { userId },
      data: { backupCodes: JSON.stringify(hashes) },
    });
    return { backupCodes: plainCodes };
  }

  private generateBackupCodes(count: number): string[] {
    const codes: string[] = [];
    for (let i = 0; i < count; i++) {
      const raw = randomBytes(4).toString('hex').toUpperCase();
      codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
    }
    return codes;
  }

  private hashBackupCode(code: string) {
    const normalized = String(code || '')
      .replace(/[-\s]/g, '')
      .toUpperCase();
    return createHash('sha256').update(normalized).digest('hex');
  }

  private parseBackupHashes(raw?: string | null): string[] {
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }

  /** 匹配并消耗一个备份码；成功返回 true */
  private async consumeBackupCode(
    userId: string,
    rawHashes: string | null | undefined,
    code: string,
  ): Promise<boolean> {
    const hashes = this.parseBackupHashes(rawHashes);
    if (!hashes.length) return false;
    const h = this.hashBackupCode(code);
    const idx = hashes.indexOf(h);
    if (idx < 0) return false;
    hashes.splice(idx, 1);
    await this.prisma.userTwoFactor.update({
      where: { userId },
      data: { backupCodes: JSON.stringify(hashes) },
    });
    return true;
  }

  private async createSession(
    userId: string,
    token: string,
    meta?: { ip?: string; ua?: string },
  ) {
    try {
      await this.prisma.userSession.create({
        data: {
          userId,
          tokenHash: this.hashToken(token),
          device: this.parseDevice(meta?.ua),
          browser: this.parseBrowser(meta?.ua),
          ip: meta?.ip || '',
        },
      });
    } catch {
      // ignore
    }
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private async writeLoginLog(data: {
    userId?: string;
    username?: string;
    ip?: string;
    device?: string;
    browser?: string;
    status: string;
    message?: string;
  }) {
    try {
      await this.prisma.loginLog.create({
        data: {
          userId: data.userId,
          username: data.username || '',
          ip: data.ip || '',
          device: data.device || '',
          browser: data.browser || '',
          status: data.status,
          message: data.message || '',
        },
      });
    } catch {
      // ignore
    }
  }

  private parseDevice(ua?: string) {
    if (!ua) return '';
    if (/Mobile|Android|iPhone/i.test(ua)) return 'Mobile';
    if (/iPad|Tablet/i.test(ua)) return 'Tablet';
    return 'Desktop';
  }

  private parseBrowser(ua?: string) {
    if (!ua) return '';
    if (/Edg\//i.test(ua)) return 'Edge';
    if (/Chrome\//i.test(ua)) return 'Chrome';
    if (/Firefox\//i.test(ua)) return 'Firefox';
    if (/Safari\//i.test(ua) && !/Chrome/i.test(ua)) return 'Safari';
    return 'Other';
  }

  private signToken(id: string, username: string, role: string) {
    const expiresIn = this.settings.get(
      'jwt_expires_in',
      this.config.get<string>('JWT_EXPIRES_IN', '7d'),
    );
    return this.jwt.sign(
      { sub: id, username, role },
      { expiresIn: expiresIn as any },
    );
  }

  /** 仅用于登录 2FA 挑战，短效 */
  private signTemp2faToken(userId: string) {
    return this.jwt.sign(
      { sub: userId, purpose: '2fa_pending' },
      { expiresIn: '5m' },
    );
  }

  private sanitize(user: {
    id: string;
    username: string;
    email: string;
    role: string;
    roleCode?: string;
    balance: number;
    status: string;
    ipWhitelist?: string;
    phone?: string;
    avatar?: string;
    nickname?: string;
    levelCode?: string;
    timezone?: string;
    language?: string;
    emailVerified?: boolean;
    riskScore?: number;
    riskLevel?: string;
    lastLoginAt?: Date | null;
    lastLoginIp?: string;
    onboardingDone?: boolean;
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
      phone: user.phone || '',
      avatar: user.avatar || '',
      nickname: user.nickname || '',
      levelCode: user.levelCode || 'STANDARD',
      timezone: user.timezone || 'Asia/Shanghai',
      language: user.language || 'zh-CN',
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
}