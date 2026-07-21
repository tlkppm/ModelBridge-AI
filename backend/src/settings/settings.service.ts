import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { SETTING_DEFAULTS, SETTING_GROUPS, SettingDef } from './settings.defaults';
import { encryptSecret, decryptSecret, maskSecret } from '../common/crypto.util';

const SECRET_SETTING_KEYS = new Set([
  'captcha_secret_key',
  'smtp_pass',
  'stripe_connect_secret',
]);

@Injectable()
export class SettingsService implements OnModuleInit {
  private cache = new Map<string, string>();
  private meta = new Map<string, SettingDef>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    for (const d of SETTING_DEFAULTS) this.meta.set(d.key, d);
  }

  async onModuleInit() {
    await this.ensureDefaults();
    await this.reload();
  }

  async ensureDefaults() {
    for (const d of SETTING_DEFAULTS) {
      await this.prisma.systemSetting.upsert({
        where: { key: d.key },
        create: {
          key: d.key,
          value: d.value,
          type: d.type,
          description: d.description,
          group: d.group,
        },
        update: {
          // 不覆盖已有 value；补齐元数据
          type: d.type,
          description: d.description,
          group: d.group,
        },
      });
    }
  }

  async reload() {
    const rows = await this.prisma.systemSetting.findMany();
    this.cache.clear();
    for (const r of rows) this.cache.set(r.key, r.value);
    // 兼容历史：废弃全局 invite_code
    void this.purgeObsoleteInviteSettings();
  }

  get(key: string, fallback = ''): string {
    if (this.cache.has(key)) return this.cache.get(key)!;
    return this.meta.get(key)?.value ?? fallback;
  }

  getNumber(key: string, fallback = 0): number {
    const n = Number(this.get(key, String(fallback)));
    return Number.isFinite(n) ? n : fallback;
  }

  getBool(key: string, fallback = false): boolean {
    const v = this.get(key, fallback ? 'true' : 'false').toLowerCase();
    return v === '1' || v === 'true' || v === 'yes' || v === 'on';
  }

  /** 规范化注册模式：兼容历史/中文误填 */
  normalizeRegisterMode(raw?: string): string {
    const v = (raw || this.get('register_mode', 'OPEN') || 'OPEN')
      .trim()
      .toUpperCase()
      .replace(/[\s-]+/g, '_');
    if (
      v === 'INVITE' ||
      v === 'INVITE_ONLY' ||
      v === 'INVITEONLY' ||
      v.includes('INVITE') ||
      (raw || '').includes('邀请')
    ) {
      return 'INVITE_ONLY';
    }
    if (
      v === 'CLOSE' ||
      v === 'CLOSED' ||
      v === 'OFF' ||
      v === 'DISABLED' ||
      (raw || '').includes('关闭')
    ) {
      return 'CLOSE';
    }
    if (v === 'REVIEW' || (raw || '').includes('审核')) return 'REVIEW';
    if (v === 'OPEN' || (raw || '').includes('开放')) return 'OPEN';
    return v || 'OPEN';
  }

  /**
   * 当前是否要求邀请码（含矛盾组合自愈：关 invite_code_required 时 INVITE_ONLY → OPEN）
   */
  resolveRegisterPolicy(): { mode: string; inviteRequired: boolean } {
    let mode = this.normalizeRegisterMode();
    const inviteFlag = this.getBool('invite_code_required');
    if (!inviteFlag && mode === 'INVITE_ONLY') {
      mode = 'OPEN';
      this.cache.set('register_mode', 'OPEN');
      void this.persistKey('register_mode', 'OPEN', 'string', 'user');
    }
    const inviteRequired =
      mode === 'INVITE_ONLY' || (mode === 'OPEN' && this.getBool('invite_code_required'));
    return { mode, inviteRequired: Boolean(inviteRequired) };
  }

  /** 公开品牌/站点信息（登录页、官网） */
  publicBrand() {
    // 清理历史遗留：全局 invite_code 已废弃，改为「邀请码管理」可创建码
    void this.purgeObsoleteInviteSettings();

    const { mode: registerMode, inviteRequired } = this.resolveRegisterPolicy();

    // 仅「开关开启 + Client ID 已填」才对前端暴露；Logo 使用 simpleicons 官方品牌图标
    const oauth = [
      this.buildOauthProvider(
        'google',
        'Google',
        'https://cdn.simpleicons.org/google/4285F4',
        'oauth_google_enabled',
        'oauth_google_client_id',
      ),
      this.buildOauthProvider(
        'github',
        'GitHub',
        'https://cdn.simpleicons.org/github/181717',
        'oauth_github_enabled',
        'oauth_github_client_id',
      ),
      this.buildOauthProvider(
        'microsoft',
        'Microsoft',
        'https://cdn.simpleicons.org/microsoft/5E5E5E',
        'oauth_microsoft_enabled',
        'oauth_microsoft_client_id',
      ),
    ].filter(Boolean);

    return {
      siteName: this.get('site_name', 'ModelBridge AI'),
      siteLogo: this.get('site_logo'),
      siteDescription: this.get('site_description'),
      homeTitle: this.get('home_title'),
      loginTagline: this.get('login_tagline'),
      loginAnnouncement: this.get('login_announcement'),
      copyright: this.get('copyright'),
      supportContact: this.get('support_contact'),
      registerMode,
      // 前端据此显示邀请码输入框
      inviteRequired,
      maintenanceMode: this.getBool('maintenance_mode'),
      maintenanceMessage: this.get('maintenance_message'),
      maintenanceEta: this.get('maintenance_eta'),
      // 未配置完成时为空数组，登录页不展示第三方登录
      oauthProviders: oauth,
    };
  }

  private buildOauthProvider(
    id: string,
    label: string,
    logoUrl: string,
    enabledKey: string,
    clientIdKey: string,
  ) {
    const enabled = this.getBool(enabledKey);
    const clientId = this.get(clientIdKey, '').trim();
    if (!enabled || !clientId) return null;
    return { id, label, logoUrl, configured: true };
  }

  /** 删除废弃的全局 invite_code 配置项（避免与 invite_code_required 混淆） */
  private purgedObsolete = false;
  private async purgeObsoleteInviteSettings() {
    if (this.purgedObsolete) return;
    this.purgedObsolete = true;
    try {
      const obsolete = await this.prisma.systemSetting.findUnique({
        where: { key: 'invite_code' },
      });
      if (obsolete) {
        await this.prisma.systemSetting.delete({ where: { key: 'invite_code' } });
        this.cache.delete('invite_code');
      }
    } catch {
      // ignore
    }
  }

  private async persistKey(
    key: string,
    value: string,
    type: string,
    group: string,
  ) {
    try {
      await this.prisma.systemSetting.upsert({
        where: { key },
        create: { key, value, type, group, description: '' },
        update: { value },
      });
    } catch {
      // ignore
    }
  }

  async listAdmin(group?: string) {
    const where = group ? { group } : {};
    const rows = await this.prisma.systemSetting.findMany({
      where,
      orderBy: [{ group: 'asc' }, { key: 'asc' }],
    });
    return {
      groups: SETTING_GROUPS,
      items: rows.map((r) => ({
        key: r.key,
        // 密钥类仅返回掩码，避免明文下发前端
        value: SECRET_SETTING_KEYS.has(r.key)
          ? r.value
            ? maskSecret(r.value, 6, 4)
            : ''
          : r.value,
        type: r.type,
        description: r.description,
        group: r.group,
        updatedAt: r.updatedAt,
        secret: SECRET_SETTING_KEYS.has(r.key),
      })),
    };
  }

  async upsertMany(
    adminId: string | undefined,
    items: Array<{ key: string; value: string; type?: string; description?: string; group?: string }>,
  ) {
    // 先归一化本批次写入值，避免 INVITE_ONLY + invite_code_required=false 这种矛盾组合
    const batch = new Map<string, string>();
    for (const item of items) {
      if (!item.key?.trim()) continue;
      let nextValue = String(item.value ?? '');
      if (item.key === 'register_mode') {
        nextValue = this.normalizeRegisterMode(nextValue);
      }
      if (item.key === 'invite_code_required') {
        nextValue = this.getBoolFromRaw(nextValue) ? 'true' : 'false';
      }
      batch.set(item.key, nextValue);
    }

    const modeAfter =
      batch.get('register_mode') ?? this.normalizeRegisterMode();
    const inviteReqAfter = batch.has('invite_code_required')
      ? batch.get('invite_code_required') === 'true'
      : this.getBool('invite_code_required');

    // 用户关掉「要求邀请码」时：若仍是仅邀请码模式，自动降级为开放注册
    if (!inviteReqAfter && modeAfter === 'INVITE_ONLY') {
      batch.set('register_mode', 'OPEN');
    }
    // 用户切到「仅邀请码」时：同步打开 invite_code_required，避免 UI 语义分裂
    if ((batch.get('register_mode') ?? modeAfter) === 'INVITE_ONLY') {
      batch.set('invite_code_required', 'true');
    }

    const results = [];
    for (const [key, rawValue] of batch) {
      let nextValue = rawValue;
      // 密钥类：加密存储；占位符/空则跳过不覆盖
      if (SECRET_SETTING_KEYS.has(key)) {
        const t = nextValue.trim();
        if (!t || t === '***' || t.includes('...')) {
          continue;
        }
        nextValue = this.encryptSettingSecret(t);
      }

      const old = await this.prisma.systemSetting.findUnique({
        where: { key },
      });
      const def = this.meta.get(key);
      const src = items.find((i) => i.key === key);
      const row = await this.prisma.systemSetting.upsert({
        where: { key },
        create: {
          key,
          value: nextValue,
          type: src?.type || def?.type || 'string',
          description: src?.description || def?.description || '',
          group: src?.group || def?.group || 'advanced',
        },
        update: {
          value: nextValue,
          ...(src?.type ? { type: src.type } : {}),
          ...(src?.description != null ? { description: src.description } : {}),
          ...(src?.group ? { group: src.group } : {}),
        },
      });
      if ((old?.value ?? '') !== row.value) {
        await this.prisma.systemConfigLog.create({
          data: {
            adminId: adminId || null,
            settingKey: key,
            oldValue: SECRET_SETTING_KEYS.has(key)
              ? maskSecret(old?.value || '', 4, 2)
              : old?.value || '',
            newValue: SECRET_SETTING_KEYS.has(key)
              ? maskSecret(row.value, 4, 2)
              : row.value,
          },
        });
      }
      this.cache.set(row.key, row.value);
      results.push(row);
    }
    return { updated: results.length, items: results };
  }

  private cryptoSecret() {
    return (
      this.config.get<string>('PAYMENT_ENCRYPT_SECRET') ||
      this.config.get<string>('JWT_SECRET') ||
      'modelbridge-dev-secret'
    );
  }

  /** 设置项密钥加密（已加密则原样返回） */
  encryptSettingSecret(plain: string): string {
    const v = (plain || '').trim();
    if (!v) return '';
    try {
      const dec = decryptSecret(v, this.cryptoSecret());
      if (dec) return v;
    } catch {
      // not encrypted yet
    }
    return encryptSecret(v, this.cryptoSecret());
  }

  private getBoolFromRaw(raw: string): boolean {
    const v = String(raw || '').toLowerCase();
    return v === '1' || v === 'true' || v === 'yes' || v === 'on';
  }

  async logs(limit = 50) {
    return this.prisma.systemConfigLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: Math.min(limit, 200),
    });
  }
}