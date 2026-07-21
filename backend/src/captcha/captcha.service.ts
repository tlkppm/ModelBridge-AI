import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { decryptSecret, encryptSecret, maskSecret } from '../common/crypto.util';

export type CaptchaAction =
  | 'login'
  | 'register'
  | 'forgot_password'
  | 'reset_password'
  | 'api_key'
  | 'payment'
  | 'test';

type Bucket = { count: number; resetAt: number };

@Injectable()
export class CaptchaService {
  private readonly logger = new Logger(CaptchaService.name);
  /** IP 失败登录计数 */
  private loginFails = new Map<string, Bucket>();
  /** IP 注册计数 */
  private registerHits = new Map<string, Bucket>();
  /** IP 通用请求计数（敏感入口） */
  private requestHits = new Map<string, Bucket>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService,
  ) {}

  private cryptoSecret() {
    return (
      this.config.get<string>('PAYMENT_ENCRYPT_SECRET') ||
      this.config.get<string>('JWT_SECRET') ||
      'modelbridge-dev-secret'
    );
  }

  /** 读取并解密 Secret（支持明文过渡） */
  getSecretKey(): string {
    const raw = this.settings.get('captcha_secret_key', '').trim();
    if (!raw) return '';
    try {
      const dec = decryptSecret(raw, this.cryptoSecret());
      if (dec) return dec;
    } catch {
      // fallthrough 明文
    }
    return raw;
  }

  getSiteKey(): string {
    return this.settings.get('captcha_site_key', '').trim();
  }

  getProvider(): string {
    return (
      this.settings.get('captcha_provider', 'cloudflare_turnstile') ||
      'cloudflare_turnstile'
    );
  }

  getMode(): 'OFF' | 'ALWAYS' | 'RISK_BASED' {
    const enabled = this.settings.getBool('captcha_enabled', false);
    if (!enabled) return 'OFF';
    const raw = (this.settings.get('captcha_mode', 'RISK_BASED') || 'RISK_BASED')
      .trim()
      .toUpperCase();
    if (raw === 'OFF' || raw === 'ALWAYS' || raw === 'RISK_BASED') return raw;
    return 'RISK_BASED';
  }

  encryptSecretIfNeeded(plain: string): string {
    const v = (plain || '').trim();
    if (!v || v === '***' || v.includes('...')) return v;
    // 已是加密 payload（base64 较长）则尝试解密验证
    try {
      const dec = decryptSecret(v, this.cryptoSecret());
      if (dec) return v;
    } catch {
      // not encrypted
    }
    return encryptSecret(v, this.cryptoSecret());
  }

  private bump(map: Map<string, Bucket>, key: string, windowMs: number) {
    const now = Date.now();
    const cur = map.get(key);
    if (!cur || cur.resetAt < now) {
      map.set(key, { count: 1, resetAt: now + windowMs });
      return 1;
    }
    cur.count += 1;
    return cur.count;
  }

  private getCount(map: Map<string, Bucket>, key: string) {
    const cur = map.get(key);
    if (!cur || cur.resetAt < Date.now()) return 0;
    return cur.count;
  }

  noteLoginFail(ip: string) {
    if (!ip) return;
    this.bump(this.loginFails, ip, 15 * 60_000);
  }

  noteLoginSuccess(ip: string) {
    if (ip) this.loginFails.delete(ip);
  }

  noteRegister(ip: string) {
    if (!ip) return;
    this.bump(this.registerHits, ip, 60 * 60_000);
  }

  noteSensitiveRequest(ip: string) {
    if (!ip) return;
    this.bump(this.requestHits, ip, 5 * 60_000);
  }

  private riskRequired(action: CaptchaAction, ip: string): boolean {
    const failThreshold = this.settings.getNumber('captcha_risk_login_fails', 3);
    const regThreshold = this.settings.getNumber('captcha_risk_register_count', 5);
    const reqThreshold = this.settings.getNumber('captcha_risk_request_count', 30);

    const fails = this.getCount(this.loginFails, ip);
    const regs = this.getCount(this.registerHits, ip);
    const reqs = this.getCount(this.requestHits, ip);

    if (action === 'login' && fails >= failThreshold) return true;
    if (action === 'register' && regs >= regThreshold) return true;
    if (reqs >= reqThreshold) return true;

    // 高风险用户：riskLevel HIGH 在登录后已有 2FA；此处对高 fail 统一要求
    if (fails >= Math.max(1, failThreshold - 1) && action !== 'api_key') {
      return fails >= failThreshold;
    }
    return false;
  }

  /** 前端策略：是否需要展示验证码（不计入敏感请求频次，避免策略轮询误触发） */
  getPolicy(action: CaptchaAction, ip = '') {
    const mode = this.getMode();
    const provider = this.getProvider();
    const siteKey = this.getSiteKey();
    const secretOk = Boolean(this.getSecretKey());
    const configured = Boolean(siteKey && secretOk);

    let required = false;
    if (mode === 'ALWAYS') required = configured;
    else if (mode === 'RISK_BASED') {
      required = configured && this.riskRequired(action, ip);
    }
    // OFF → required false

    return {
      enabled: mode !== 'OFF',
      mode,
      provider,
      // 需要展示时才下发 siteKey
      siteKey: required ? siteKey : '',
      required,
      configured,
      showWidget: required,
    };
  }

  adminStatus() {
    const mode = this.getMode();
    const provider = this.getProvider();
    const siteKey = this.getSiteKey();
    const secret = this.getSecretKey();
    return {
      captchaEnabled: mode !== 'OFF',
      captchaMode: mode,
      provider,
      siteKey: siteKey ? maskSecret(siteKey, 8, 4) : '',
      secretConfigured: Boolean(secret),
      configured: Boolean(siteKey && secret),
      connection: siteKey && secret ? 'ready' : 'not_configured',
    };
  }

  async testConnection() {
    const secret = this.getSecretKey();
    const siteKey = this.getSiteKey();
    if (!secret || !siteKey) {
      throw new BadRequestException('请先配置 Site Key 与 Secret Key');
    }
    // Cloudflare 无专用 health；用空 token 探测 API 可达（预期 success=false）
    try {
      const res = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            secret,
            response: 'modelbridge-test-token',
          }).toString(),
        },
      );
      const json = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
      await this.log(null, '', 'test', false, 'connectivity_probe');
      return {
        ok: res.ok,
        reachable: true,
        provider: this.getProvider(),
        message: res.ok
          ? 'Cloudflare Turnstile API 可达（测试 token 按预期未通过）'
          : 'Turnstile API 响应异常',
        errorCodes: json['error-codes'] || [],
      };
    } catch (e) {
      this.logger.warn(`Turnstile test failed: ${(e as Error).message}`);
      throw new BadRequestException('无法连接 Cloudflare Turnstile');
    }
  }

  private async log(
    userId: string | null,
    ip: string,
    action: string,
    success: boolean,
    message = '',
  ) {
    try {
      await this.prisma.captchaLog.create({
        data: {
          userId: userId || null,
          ip: ip || '',
          provider: this.getProvider(),
          action,
          success,
          message: message.slice(0, 200),
        },
      });
    } catch {
      // ignore
    }
    try {
      await this.prisma.auditLog.create({
        data: {
          userId: userId || null,
          action: success ? 'CAPTCHA_OK' : 'CAPTCHA_FAIL',
          resource: 'captcha',
          detail: `action=${action} provider=${this.getProvider()} ${message}`.slice(
            0,
            500,
          ),
          ip: ip || '',
        },
      });
    } catch {
      // ignore
    }
  }

  /** 按策略强制校验；不需要时直接通过 */
  async assertIfRequired(
    action: CaptchaAction,
    token: string | undefined,
    meta?: { ip?: string; userId?: string; countRequest?: boolean },
  ) {
    const ip = meta?.ip || '';
    if (meta?.countRequest !== false) {
      this.noteSensitiveRequest(ip);
    }
    const policy = this.getPolicy(action, ip);
    if (!policy.required) return { skipped: true as const };

    const ok = await this.verifyToken(token || '', ip, action, meta?.userId);
    if (!ok) {
      throw new BadRequestException('验证码验证失败');
    }
    return { skipped: false as const, ok: true as const };
  }

  async verifyToken(
    token: string,
    ip: string,
    action: CaptchaAction | string,
    userId?: string,
  ): Promise<boolean> {
    const provider = this.getProvider();
    const secret = this.getSecretKey();
    if (!secret) {
      await this.log(userId || null, ip, action, false, 'secret_missing');
      return false;
    }
    if (!token?.trim()) {
      await this.log(userId || null, ip, action, false, 'token_missing');
      return false;
    }

    if (provider === 'google_recaptcha') {
      // 预留：当前按失败处理
      await this.log(userId || null, ip, action, false, 'provider_not_implemented');
      return false;
    }

    try {
      const body = new URLSearchParams({
        secret,
        response: token.trim(),
      });
      if (ip) body.set('remoteip', ip);

      const res = await fetch(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: body.toString(),
        },
      );
      const json = (await res.json()) as {
        success?: boolean;
        'error-codes'?: string[];
      };
      const success = Boolean(json.success);
      await this.log(
        userId || null,
        ip,
        action,
        success,
        success ? 'ok' : (json['error-codes'] || []).join(',') || 'failed',
      );
      return success;
    } catch (e) {
      this.logger.warn(`Turnstile verify error: ${(e as Error).message}`);
      await this.log(userId || null, ip, action, false, 'network_error');
      return false;
    }
  }

  async recentLogs(limit = 50) {
    return this.prisma.captchaLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 200),
    });
  }
}