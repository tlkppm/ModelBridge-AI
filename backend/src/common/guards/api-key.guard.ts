import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Status } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { Request } from 'express';

export interface ApiKeyUser {
  id: string;
  username: string;
  email: string;
  role: string;
  balance: number;
  status: Status;
  ipWhitelist: string;
  apiKeyId: string;
  apiKey: string;
  /** PLAN | BALANCE */
  billingMode: string;
  /** * 或 chat,embeddings,models 等逗号分隔 */
  permissions: string;
  /** 用户级 API 权限（none=全禁） */
  userApiPermissions: string;
  rateLimitPerMin: number;
  maxConcurrency: number;
  /** 空=个人 Key；有值=工作空间 Key */
  workspaceId?: string | null;
}

/**
 * API Key 鉴权（Bearer mb-ai-sk-xxx 或 Authorization: mb-ai-sk-xxx）
 * 用于 /v1/* OpenAI 兼容接口
 */
@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const raw =
      (request.headers['authorization'] as string) ||
      (request.headers['x-api-key'] as string) ||
      '';

    let key = raw.trim();
    if (key.toLowerCase().startsWith('bearer ')) {
      key = key.slice(7).trim();
    }

    if (!key || !key.startsWith('mb-ai-sk-')) {
      throw new UnauthorizedException({
        error: {
          message: 'Invalid API Key. Expected: Bearer mb-ai-sk-...',
          type: 'invalid_api_key',
          code: 401,
        },
      });
    }

    const apiKey = await this.prisma.apiKey.findUnique({
      where: { key },
      include: { user: true },
    });

    if (!apiKey || apiKey.status !== Status.ACTIVE) {
      throw new UnauthorizedException({
        error: {
          message: 'API Key 无效或已禁用',
          type: 'invalid_api_key',
          code: 401,
        },
      });
    }

    const user = apiKey.user;
    if (user.deletedAt) {
      throw new ForbiddenException({
        error: {
          message: '账号已删除',
          type: 'user_disabled',
          code: 403,
        },
      });
    }
    if (user.status === Status.BANNED) {
      throw new ForbiddenException({
        error: {
          message: user.banReason
            ? `账号已封禁：${user.banReason}`
            : '账号已封禁',
          type: 'user_banned',
          code: 403,
        },
      });
    }
    if (user.status === Status.LOCKED) {
      throw new ForbiddenException({
        error: {
          message: '账号已临时锁定',
          type: 'user_locked',
          code: 403,
        },
      });
    }
    if (user.status !== Status.ACTIVE) {
      throw new ForbiddenException({
        error: {
          message: '用户已被禁用',
          type: 'user_disabled',
          code: 403,
        },
      });
    }

    // 用户级 API 权限：none / 空且明确禁用
    const userPerm = (user.apiPermissions || '*').trim().toLowerCase();
    if (userPerm === 'none' || userPerm === 'disabled' || userPerm === '-') {
      throw new ForbiddenException({
        error: {
          message: '账号 API 权限已被管理员冻结',
          type: 'api_frozen',
          code: 403,
        },
      });
    }

    // Token 额度冻结
    const frozenQuota = await this.prisma.userQuota.findFirst({
      where: { userId: user.id, quotaType: 'TOKEN', frozen: true },
    });
    if (frozenQuota) {
      throw new ForbiddenException({
        error: {
          message: 'Token 额度已冻结，请联系管理员',
          type: 'quota_frozen',
          code: 403,
        },
      });
    }

    // 用户级速率限制（简单滑动窗口）
    const rpm = user.rateLimitPerMin || 0;
    if (rpm > 0 && !this.consumeRateLimit(user.id, rpm)) {
      throw new HttpException(
        {
          error: {
            message: `请求过于频繁（上限 ${rpm}/分钟）`,
            type: 'rate_limit_exceeded',
            code: 429,
          },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (apiKey.expiresAt && apiKey.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException({
        error: {
          message: 'API Key 已过期',
          type: 'invalid_api_key',
          code: 401,
        },
      });
    }

    // IP 白名单：Key 级优先，其次用户级
    const clientIp = this.getClientIp(request);
    const keyWl = (apiKey.ipWhitelist || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const userWl = (user.ipWhitelist || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const whitelist = keyWl.length > 0 ? keyWl : userWl;
    if (whitelist.length > 0 && !whitelist.includes(clientIp)) {
      throw new ForbiddenException({
        error: {
          message: `IP ${clientIp} 不在白名单中`,
          type: 'ip_not_allowed',
          code: 403,
        },
      });
    }

    // 权限：用户级 ∩ Key 级；* 表示全部
    const keyPermissions =
      (apiKey as { permissions?: string }).permissions || '*';
    const path = request.path || request.url || '';
    if (!this.allowScope(userPerm === '*' ? '*' : user.apiPermissions, path)) {
      throw new ForbiddenException({
        error: {
          message: `用户无权访问该接口（apiPermissions=${user.apiPermissions}）`,
          type: 'permission_denied',
          code: 403,
        },
      });
    }
    if (!this.allowScope(keyPermissions, path)) {
      throw new ForbiddenException({
        error: {
          message: `当前 API Key 无权访问该接口（permissions=${keyPermissions}）`,
          type: 'permission_denied',
          code: 403,
        },
      });
    }

    (request as Request & { user: ApiKeyUser }).user = {
      id: user.id,
      username: user.username,
      email: user.email,
      role: user.role,
      balance: user.balance,
      status: user.status,
      ipWhitelist: user.ipWhitelist,
      apiKeyId: apiKey.id,
      apiKey: apiKey.key,
      billingMode: (apiKey as { billingMode?: string }).billingMode || 'BALANCE',
      permissions: keyPermissions,
      userApiPermissions: user.apiPermissions || '*',
      rateLimitPerMin: user.rateLimitPerMin || 0,
      maxConcurrency: user.maxConcurrency || 0,
      workspaceId: (apiKey as { workspaceId?: string | null }).workspaceId || null,
    };

    return true;
  }

  /** 简易每分钟限流：userId → 时间戳队列 */
  private static rateBuckets = new Map<string, number[]>();
  private consumeRateLimit(userId: string, limit: number): boolean {
    const now = Date.now();
    const windowMs = 60_000;
    const prev = ApiKeyGuard.rateBuckets.get(userId) || [];
    const recent = prev.filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      ApiKeyGuard.rateBuckets.set(userId, recent);
      return false;
    }
    recent.push(now);
    ApiKeyGuard.rateBuckets.set(userId, recent);
    return true;
  }

  /** path → scope：chat / embeddings / models / * */
  private allowScope(permissions: string, path: string): boolean {
    const raw = (permissions || '*').trim();
    if (!raw || raw === '*') return true;
    const scopes = raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (scopes.includes('*')) return true;

    const p = path.toLowerCase();
    let need = 'chat';
    if (p.includes('/embeddings')) need = 'embeddings';
    else if (p.includes('/models')) need = 'models';
    else if (p.includes('/chat')) need = 'chat';
    else if (p.includes('/images')) need = 'images';
    else if (p.includes('/audio')) need = 'audio';

    return scopes.includes(need);
  }

  private getClientIp(req: Request): string {
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.length > 0) {
      return xff.split(',')[0].trim();
    }
    return req.ip || req.socket.remoteAddress || '';
  }
}