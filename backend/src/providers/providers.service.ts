import {
  Injectable,
  NotFoundException,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import { Status } from '@prisma/client';
import {
  brandLabel,
  brandLogoUrl,
  detectBrand,
} from '../common/brand';

export interface CreateProviderDto {
  name: string;
  baseUrl: string;
  apiKey: string;
  brand?: string;
  priority?: number;
  weight?: number;
  remark?: string;
  status?: Status;
}

@Injectable()
export class ProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.provider.findMany({
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { models: true, keys: true } },
        keys: {
          select: {
            id: true,
            name: true,
            status: true,
            isolated: true,
            consecutiveFailures: true,
            lastLatency: true,
            lastCheck: true,
            successCount: true,
            failCount: true,
          },
        },
      },
    });
    return rows.map((p) => {
      const brand = p.brand || detectBrand(p.name, p.baseUrl);
      return {
        ...p,
        brand,
        logoUrl: brandLogoUrl(brand),
        brandLabel: brandLabel(brand),
      };
    });
  }

  async create(dto: CreateProviderDto) {
    const brand = dto.brand || detectBrand(dto.name, dto.baseUrl);
    // 主 Key 写入 provider，同时进入多 Key 健康池
    return this.prisma.provider.create({
      data: {
        name: dto.name,
        baseUrl: dto.baseUrl.replace(/\/$/, ''),
        apiKey: dto.apiKey,
        brand,
        priority: dto.priority ?? 100,
        weight: dto.weight ?? 1,
        remark: dto.remark ?? '',
        status: dto.status ?? Status.ACTIVE,
        keys: {
          create: {
            name: 'primary',
            apiKey: dto.apiKey,
            status: Status.ACTIVE,
          },
        },
      },
      include: { keys: true },
    });
  }

  async update(id: string, dto: Partial<CreateProviderDto>) {
    const existing = await this.ensure(id);
    const brand =
      dto.brand !== undefined
        ? dto.brand
        : dto.name || dto.baseUrl
          ? detectBrand(dto.name, dto.baseUrl)
          : undefined;
    const nextStatus = dto.status;
    let lastHealthError: string | undefined;
    // 管理员手动禁用：打 MANUAL 标记，避免健康自动恢复误开启
    if (nextStatus === Status.DISABLED && existing.status !== Status.DISABLED) {
      lastHealthError = 'MANUAL:管理员手动禁用';
    }
    // 管理员手动启用：清掉暂停/手动标记
    if (nextStatus === Status.ACTIVE && existing.status !== Status.ACTIVE) {
      lastHealthError = '';
    }
    const updated = await this.prisma.provider.update({
      where: { id },
      data: {
        name: dto.name,
        baseUrl: dto.baseUrl?.replace(/\/$/, ''),
        apiKey: dto.apiKey,
        brand,
        priority: dto.priority,
        weight: dto.weight,
        remark: dto.remark,
        status: dto.status,
        ...(lastHealthError !== undefined ? { lastHealthError } : {}),
      },
    });
    // 同步主 Key 到健康池（有则更新 primary，无则创建）
    if (dto.apiKey) {
      const primary = await this.prisma.providerKey.findFirst({
        where: { providerId: id, name: 'primary' },
      });
      if (primary) {
        await this.prisma.providerKey.update({
          where: { id: primary.id },
          data: { apiKey: dto.apiKey, isolated: false },
        });
      } else {
        await this.prisma.providerKey.create({
          data: {
            providerId: id,
            name: 'primary',
            apiKey: dto.apiKey,
            status: Status.ACTIVE,
          },
        });
      }
    }
    return updated;
  }

  async remove(id: string) {
    await this.ensure(id);
    await this.prisma.provider.delete({ where: { id } });
    return { success: true };
  }

  /**
   * 测试渠道连通性：请求 baseUrl/models
   */
  async testConnection(id: string) {
    const provider = await this.ensure(id);
    const url = `${provider.baseUrl.replace(/\/$/, '')}/models`;
    const started = Date.now();
    try {
      const res = await axios.get(url, {
        headers: {
          Authorization: `Bearer ${provider.apiKey}`,
        },
        timeout: 15000,
        validateStatus: () => true,
      });
      return {
        success: res.status >= 200 && res.status < 300,
        statusCode: res.status,
        latencyMs: Date.now() - started,
        message:
          res.status >= 200 && res.status < 300
            ? '连接成功'
            : `上游返回 ${res.status}`,
      };
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : String(e);
      return {
        success: false,
        statusCode: 0,
        latencyMs: Date.now() - started,
        message: msg,
      };
    }
  }

  /**
   * 选择可用模型 + 健康 Key
   * 优先：健康主模型 → 同组健康备用 → 主模型兜底尝试 → 友好 503
   */
  async pickByModelName(modelName: string) {
    const primary = await this.prisma.model.findFirst({
      where: { name: modelName, enabled: true },
      include: {
        provider: { include: { keys: true } },
        modelStatus: true,
      },
    });
    if (!primary) {
      throw new NotFoundException(`模型 ${modelName} 不存在或未启用`);
    }

    const candidates = [primary];
    if (primary.failoverGroup) {
      const backups = await this.prisma.model.findMany({
        where: {
          failoverGroup: primary.failoverGroup,
          id: { not: primary.id },
          enabled: true,
          provider: { status: Status.ACTIVE },
        },
        include: {
          provider: { include: { keys: true } },
          modelStatus: true,
        },
        orderBy: { provider: { priority: 'asc' } },
      });
      candidates.push(...backups);
    }

    // 健康优先：非 OFFLINE 先试，OFFLINE 主模型最后兜底
    const ordered = [...candidates].sort((a, b) => {
      const score = (m: typeof primary) => {
        if (m.provider.status !== Status.ACTIVE) return 100;
        if (m.modelStatus?.currentStatus === 'OFFLINE') return 50;
        if (m.modelStatus?.currentStatus === 'DEGRADED') return 20;
        if (m.modelStatus?.currentStatus === 'HEALTHY') return 0;
        return 10;
      };
      return score(a) - score(b);
    });

    for (const model of ordered) {
      if (model.provider.status !== Status.ACTIVE) continue;
      // 备用渠道 OFFLINE 直接跳过；主模型 OFFLINE 仍可兜底试一次
      if (
        model.id !== primary.id &&
        model.modelStatus?.currentStatus === 'OFFLINE'
      ) {
        continue;
      }
      const apiKey = this.pickHealthyKey(model.provider);
      // 全部 Key 已隔离：不回落坏 Key，避免把流量打进已知故障池
      if (!apiKey) continue;
      return {
        ...model,
        provider: {
          ...model.provider,
          apiKey,
        },
        resolvedApiKey: apiKey,
        // 供 proxy 在上游失败时拼友好提示
        healthHint: this.healthHint(model),
      };
    }

    const incident = await this.prisma.incidentEvent.findFirst({
      where: {
        OR: [{ modelId: primary.id }, { modelName: primary.name }],
        status: { not: 'resolved' },
      },
      orderBy: { startedAt: 'desc' },
    });

    const hasBackup = candidates.some(
      (m) =>
        m.id !== primary.id &&
        m.provider.status === Status.ACTIVE &&
        m.modelStatus?.currentStatus !== 'OFFLINE',
    );
    const friendly =
      incident?.userMessage ||
      (hasBackup
        ? `当前模型服务异常，系统已自动切换备用渠道`
        : `当前模型「${primary.displayName || modelName}」服务异常，暂时无法调用。请稍后重试。`);

    throw new HttpException(
      {
        error: {
          message: `${friendly}。详情见状态页 /status`,
          status: 'offline',
          type: 'service_unavailable',
          code: 'model_offline',
          status_page: '/status',
          incident_id: incident?.id,
          model: modelName,
        },
      },
      HttpStatus.SERVICE_UNAVAILABLE,
    );
  }

  private healthHint(model: {
    name: string;
    displayName: string;
    modelStatus?: { currentStatus?: string | null } | null;
  }) {
    const s = model.modelStatus?.currentStatus;
    if (s === 'OFFLINE') {
      return {
        status: 'offline' as const,
        message: `当前模型服务异常，系统已自动切换备用渠道`,
      };
    }
    if (s === 'DEGRADED') {
      return {
        status: 'degraded' as const,
        message: `当前模型性能下降，响应可能变慢，系统可能切换备用渠道`,
      };
    }
    return null;
  }

  /** 多 Key 池：未隔离且 ACTIVE 优先；全部隔离时返回空（不给流量用坏 Key） */
  private pickHealthyKey(provider: {
    apiKey: string;
    keys: Array<{
      apiKey: string;
      status: Status;
      isolated: boolean;
      consecutiveFailures: number;
    }>;
  }): string | null {
    const healthy = provider.keys
      .filter((k) => k.status === Status.ACTIVE && !k.isolated)
      .sort((a, b) => a.consecutiveFailures - b.consecutiveFailures);
    if (healthy[0]?.apiKey) return healthy[0].apiKey;
    // 尚未配置 Key 池时回落主 apiKey
    if (!provider.keys.length) return provider.apiKey || null;
    // 有 Key 池但全部隔离：拒绝回落，交由上层 503 / 备用渠道
    return null;
  }

  private async ensure(id: string) {
    const p = await this.prisma.provider.findUnique({ where: { id } });
    if (!p) throw new NotFoundException('渠道不存在');
    return p;
  }

  /** 向渠道健康池追加 Key */
  async addKey(providerId: string, name: string, apiKey: string) {
    await this.ensure(providerId);
    return this.prisma.providerKey.create({
      data: {
        providerId,
        name: name || 'backup',
        apiKey,
        status: Status.ACTIVE,
      },
    });
  }

  /** 解除 Key 隔离 / 启用禁用 */
  async updateKey(
    providerId: string,
    keyId: string,
    data: { status?: Status; isolated?: boolean; name?: string; apiKey?: string },
  ) {
    const key = await this.prisma.providerKey.findFirst({
      where: { id: keyId, providerId },
    });
    if (!key) throw new NotFoundException('Key 不存在');
    return this.prisma.providerKey.update({
      where: { id: keyId },
      data: {
        status: data.status,
        isolated: data.isolated,
        name: data.name,
        apiKey: data.apiKey,
        consecutiveFailures:
          data.isolated === false ? 0 : undefined,
      },
    });
  }

  async removeKey(providerId: string, keyId: string) {
    const key = await this.prisma.providerKey.findFirst({
      where: { id: keyId, providerId },
    });
    if (!key) throw new NotFoundException('Key 不存在');
    await this.prisma.providerKey.delete({ where: { id: keyId } });
    return { success: true };
  }
}