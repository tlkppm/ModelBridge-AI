import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { HealthStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type IncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type IncidentStatus =
  | 'investigating'
  | 'identified'
  | 'monitoring'
  | 'resolved';

export interface OpenIncidentInput {
  modelId?: string | null;
  modelName?: string;
  displayName?: string;
  title?: string;
  description?: string;
  severity?: IncidentSeverity;
  status?: Exclude<IncidentStatus, 'resolved'>;
  affectedFeature?: string;
  impactScope?: 'all' | 'partial';
  userMessage?: string;
  source?: 'auto' | 'manual';
}

@Injectable()
export class IncidentService {
  private readonly logger = new Logger(IncidentService.name);
  /** SSE 订阅者 */
  private readonly sseClients = new Set<(payload: string) => void>();

  constructor(private readonly prisma: PrismaService) {}

  subscribeSse(send: (payload: string) => void) {
    this.sseClients.add(send);
    return () => this.sseClients.delete(send);
  }

  private broadcast(event: string, data: unknown) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const send of this.sseClients) {
      try {
        send(payload);
      } catch {
        this.sseClients.delete(send);
      }
    }
  }

  severityLabel(s: string) {
    switch (s) {
      case 'LOW':
        return '低影响';
      case 'MEDIUM':
        return '部分用户受影响';
      case 'HIGH':
        return '大量用户受影响';
      case 'CRITICAL':
        return '服务不可用';
      default:
        return s;
    }
  }

  statusLabel(s: string) {
    switch (s) {
      case 'investigating':
        return '排查中';
      case 'identified':
        return '已定位';
      case 'monitoring':
        return '观察中';
      case 'resolved':
        return '已恢复';
      default:
        return s;
    }
  }

  impactForHealth(status?: HealthStatus | string | null) {
    switch (status) {
      case HealthStatus.HEALTHY:
      case 'HEALTHY':
        return {
          emoji: '',
          label: '正常运行',
          impact: '服务运行正常',
          eta: '',
        };
      case HealthStatus.DEGRADED:
      case 'DEGRADED':
        return {
          emoji: '',
          label: '性能下降',
          impact: '响应速度可能变慢，系统可能切换备用渠道',
          eta: '正在恢复',
        };
      case HealthStatus.OFFLINE:
      case 'OFFLINE':
        return {
          emoji: '',
          label: '服务异常',
          impact: '暂时无法稳定调用',
          eta: '系统自动排查并尝试故障转移',
        };
      default:
        return {
          emoji: '',
          label: '未知',
          impact: '暂无足够探测数据',
          eta: '',
        };
    }
  }

  /**
   * 健康状态变化时自动开/关事件
   * 连续失败 ≥5 或 OFFLINE → 开 CRITICAL
   * DEGRADED → 开 MEDIUM
   * 恢复 HEALTHY → 自动 resolved
   */
  async syncFromHealth(params: {
    modelId: string;
    modelName: string;
    displayName: string;
    previous?: HealthStatus | string | null;
    current: HealthStatus | string;
    consecutiveFailures: number;
    errorMessage?: string;
    hasBackup?: boolean;
  }) {
    const { current, previous, consecutiveFailures } = params;

    if (current === HealthStatus.HEALTHY || current === 'HEALTHY') {
      if (
        previous &&
        previous !== HealthStatus.HEALTHY &&
        previous !== 'HEALTHY'
      ) {
        await this.resolveOpenForModel(params.modelId, '自动恢复：连续探测成功');
      }
      return;
    }

    // 降级
    if (current === HealthStatus.DEGRADED || current === 'DEGRADED') {
      await this.openOrUpdate({
        modelId: params.modelId,
        modelName: params.modelName,
        displayName: params.displayName,
        severity: 'MEDIUM',
        status: 'identified',
        title: `${params.displayName} 性能下降`,
        description:
          params.errorMessage ||
          '延迟升高或可用性下降，部分请求可能变慢',
        userMessage: params.hasBackup
          ? `${params.displayName} 当前响应异常，系统正在自动切换备用渠道。`
          : `${params.displayName} 当前性能下降，响应可能变慢，请稍后重试。`,
        impactScope: 'partial',
        source: 'auto',
      });
      return;
    }

    // 离线 / 连续失败
    if (
      current === HealthStatus.OFFLINE ||
      current === 'OFFLINE' ||
      consecutiveFailures >= 5
    ) {
      await this.openOrUpdate({
        modelId: params.modelId,
        modelName: params.modelName,
        displayName: params.displayName,
        severity: consecutiveFailures >= 5 ? 'CRITICAL' : 'HIGH',
        status: 'investigating',
        title: `${params.displayName} 服务异常`,
        description:
          params.errorMessage ||
          `连续失败 ${consecutiveFailures} 次，API 连接异常`,
        userMessage: params.hasBackup
          ? `当前模型服务异常，系统已自动切换备用渠道。详情见状态页。`
          : `当前模型服务异常，暂时无法调用。我们正在排查，请关注状态页。`,
        impactScope: consecutiveFailures >= 5 ? 'all' : 'partial',
        source: 'auto',
      });
    }
  }

  /** 同模型未解决事件复用更新，避免刷屏 */
  async openOrUpdate(input: OpenIncidentInput) {
    const modelId = input.modelId || null;
    const open = modelId
      ? await this.prisma.incidentEvent.findFirst({
          where: {
            modelId,
            status: { not: 'resolved' },
          },
          orderBy: { startedAt: 'desc' },
        })
      : null;

    const title =
      input.title ||
      `${input.displayName || input.modelName || '模型'} 服务异常`;
    const userMessage =
      input.userMessage ||
      '当前模型服务异常，系统正在处理。可查看 /status 获取最新状态。';

    if (open) {
      const updated = await this.prisma.incidentEvent.update({
        where: { id: open.id },
        data: {
          title,
          description: input.description || open.description,
          severity: input.severity || open.severity,
          status: input.status || open.status,
          userMessage,
          impactScope: input.impactScope || open.impactScope,
          affectedFeature: input.affectedFeature || open.affectedFeature,
        },
      });
      this.broadcast('incident', { action: 'update', incident: this.map(updated) });
      return updated;
    }

    const created = await this.prisma.incidentEvent.create({
      data: {
        modelId,
        modelName: input.modelName || '',
        title,
        description: input.description || '',
        severity: input.severity || 'MEDIUM',
        status: input.status || 'investigating',
        affectedFeature: input.affectedFeature || 'chat',
        impactScope: input.impactScope || 'partial',
        userMessage,
        source: input.source || 'auto',
      },
    });

    await this.prisma.systemNotification.create({
      data: {
        level:
          created.severity === 'CRITICAL' || created.severity === 'HIGH'
            ? 'error'
            : 'warning',
        title: created.title,
        message: created.userMessage || created.description,
        resource: `incident:${created.id}`,
      },
    });

    this.broadcast('incident', { action: 'open', incident: this.map(created) });
    this.logger.warn(`Incident opened: ${created.title}`);
    return created;
  }

  async resolveOpenForModel(modelId: string, note = '已恢复') {
    const opens = await this.prisma.incidentEvent.findMany({
      where: { modelId, status: { not: 'resolved' } },
    });
    for (const row of opens) {
      const updated = await this.prisma.incidentEvent.update({
        where: { id: row.id },
        data: {
          status: 'resolved',
          resolvedAt: new Date(),
          description: row.description
            ? `${row.description}\n\n[恢复] ${note}`
            : note,
          userMessage: `${row.modelName || '模型'} 已恢复正常。`,
        },
      });
      this.broadcast('incident', {
        action: 'resolve',
        incident: this.map(updated),
      });
    }
    return { resolved: opens.length };
  }

  async resolve(id: string, note?: string) {
    const row = await this.prisma.incidentEvent.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('事件不存在');
    const updated = await this.prisma.incidentEvent.update({
      where: { id },
      data: {
        status: 'resolved',
        resolvedAt: new Date(),
        description: note
          ? `${row.description}\n\n[手动关闭] ${note}`
          : row.description,
      },
    });
    this.broadcast('incident', { action: 'resolve', incident: this.map(updated) });
    return this.map(updated);
  }

  async updateStatus(id: string, status: IncidentStatus, note?: string) {
    const row = await this.prisma.incidentEvent.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('事件不存在');
    const data: Record<string, unknown> = { status };
    if (status === 'resolved') {
      data.resolvedAt = new Date();
    }
    if (note) {
      data.description = `${row.description}\n\n[${status}] ${note}`;
    }
    const updated = await this.prisma.incidentEvent.update({
      where: { id },
      data,
    });
    this.broadcast('incident', { action: 'update', incident: this.map(updated) });
    return this.map(updated);
  }

  async createManual(input: OpenIncidentInput) {
    return this.openOrUpdate({ ...input, source: 'manual' });
  }

  map(row: {
    id: string;
    modelId: string | null;
    modelName: string;
    title: string;
    description: string;
    severity: string;
    status: string;
    affectedFeature: string;
    impactScope: string;
    userMessage: string;
    source: string;
    startedAt: Date;
    resolvedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const durationMs = (row.resolvedAt || new Date()).getTime() - row.startedAt.getTime();
    const durationMin = Math.max(1, Math.round(durationMs / 60000));
    return {
      id: row.id,
      modelId: row.modelId,
      modelName: row.modelName,
      title: row.title,
      description: row.description,
      severity: row.severity,
      severityLabel: this.severityLabel(row.severity),
      status: row.status,
      statusLabel: this.statusLabel(row.status),
      affectedFeature: row.affectedFeature,
      affectedFeatureLabel:
        row.affectedFeature === 'chat'
          ? '聊天生成'
          : row.affectedFeature === 'all'
            ? '全部功能'
            : row.affectedFeature,
      impactScope: row.impactScope,
      impactScopeLabel:
        row.impactScope === 'all' ? '全部用户' : '部分用户',
      userMessage: row.userMessage,
      source: row.source,
      startedAt: row.startedAt,
      resolvedAt: row.resolvedAt,
      durationMinutes: durationMin,
      updatedAt: row.updatedAt,
      createdAt: row.createdAt,
    };
  }

  async listActive() {
    const rows = await this.prisma.incidentEvent.findMany({
      where: { status: { not: 'resolved' } },
      orderBy: [{ severity: 'desc' }, { startedAt: 'desc' }],
      take: 50,
    });
    return rows.map((r) => this.map(r));
  }

  async listHistory(limit = 30) {
    const rows = await this.prisma.incidentEvent.findMany({
      orderBy: { startedAt: 'desc' },
      take: Math.min(100, Math.max(1, limit)),
    });
    return rows.map((r) => this.map(r));
  }

  async listAdmin(params?: {
    page?: number;
    pageSize?: number;
    status?: string;
  }) {
    const page = Math.max(1, params?.page || 1);
    const pageSize = Math.min(100, Math.max(1, params?.pageSize || 20));
    const where: Record<string, unknown> = {};
    if (params?.status) where.status = params.status;
    const [total, items] = await Promise.all([
      this.prisma.incidentEvent.count({ where }),
      this.prisma.incidentEvent.findMany({
        where,
        orderBy: { startedAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return {
      total,
      page,
      pageSize,
      items: items.map((r) => this.map(r)),
    };
  }

  /** Dashboard / 全站公告：活跃异常摘要 */
  async publicAlerts() {
    const active = await this.listActive();
    return {
      hasAlert: active.length > 0,
      count: active.length,
      items: active.map((a) => ({
        id: a.id,
        title: a.title,
        message:
          a.userMessage ||
          `${a.title}（${a.severityLabel}）`,
        severity: a.severity,
        modelName: a.modelName,
        status: a.status,
      })),
    };
  }

  overallFromModels(
    models: Array<{ currentStatus?: string | null }>,
  ): 'operational' | 'degraded' | 'outage' | 'unknown' {
    if (!models.length) return 'unknown';
    if (models.some((m) => m.currentStatus === 'OFFLINE')) return 'outage';
    if (models.some((m) => m.currentStatus === 'DEGRADED')) return 'degraded';
    if (models.every((m) => m.currentStatus === 'HEALTHY')) return 'operational';
    return 'unknown';
  }
}