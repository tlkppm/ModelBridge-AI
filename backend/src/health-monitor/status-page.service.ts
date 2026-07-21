import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { HealthStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { brandLabel, brandLogoUrl, detectBrand } from '../common/brand';
import { IncidentService } from './incident.service';
import { HealthService } from './health.service';

type DayLevel = 'operational' | 'degraded' | 'partial' | 'outage' | 'none';

@Injectable()
export class StatusPageService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly incidents: IncidentService,
    private readonly health: HealthService,
  ) {}

  private dayKey(d: Date) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private startOfDay(d: Date) {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  }

  private daysBack(days: number) {
    const n = Math.min(180, Math.max(1, days || 90));
    const end = this.startOfDay(new Date());
    const start = new Date(end);
    start.setDate(start.getDate() - (n - 1));
    return { n, start, end };
  }

  /** 过去 N 天每日平均可用率（全模型汇总） */
  async uptimeTrend(days = 90) {
    const { n, start } = this.daysBack(days);
    const logs = await this.prisma.modelHealthLog.findMany({
      where: { checkedAt: { gte: start } },
      select: { checkedAt: true, success: true },
      orderBy: { checkedAt: 'asc' },
    });

    const byDay = new Map<string, { total: number; success: number }>();
    for (let i = 0; i < n; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      byDay.set(this.dayKey(d), { total: 0, success: 0 });
    }
    for (const row of logs) {
      const key = this.dayKey(row.checkedAt);
      const bucket = byDay.get(key);
      if (!bucket) continue;
      bucket.total += 1;
      if (row.success) bucket.success += 1;
    }

    const points = [...byDay.entries()].map(([date, v]) => {
      const availability =
        v.total > 0
          ? Math.round((v.success / v.total) * 10000) / 100
          : null;
      return {
        date,
        totalChecks: v.total,
        successChecks: v.success,
        failChecks: v.total - v.success,
        availability,
      };
    });

    const withData = points.filter((p) => p.availability != null);
    const avg =
      withData.length > 0
        ? Math.round(
            (withData.reduce((s, p) => s + (p.availability || 0), 0) /
              withData.length) *
              100,
          ) / 100
        : null;

    return {
      days: n,
      averageAvailability: avg,
      points,
    };
  }

  /** 90 天状态日历：每日最差状态 */
  async statusCalendar(days = 90) {
    const { n, start, end } = this.daysBack(days);
    const endExclusive = new Date(end);
    endExclusive.setDate(endExclusive.getDate() + 1);

    const [logs, dayIncidents] = await Promise.all([
      this.prisma.modelHealthLog.findMany({
        where: { checkedAt: { gte: start, lt: endExclusive } },
        select: {
          modelId: true,
          status: true,
          success: true,
          checkedAt: true,
        },
      }),
      this.prisma.incidentEvent.findMany({
        where: {
          OR: [
            {
              startedAt: { gte: start, lt: endExclusive },
            },
            {
              AND: [
                { startedAt: { lt: endExclusive } },
                {
                  OR: [
                    { resolvedAt: null },
                    { resolvedAt: { gte: start } },
                  ],
                },
              ],
            },
          ],
        },
        select: {
          id: true,
          title: true,
          status: true,
          severity: true,
          startedAt: true,
          resolvedAt: true,
          modelName: true,
        },
      }),
    ]);

    type DayAgg = {
      models: Map<string, HealthStatus>;
      total: number;
      success: number;
    };
    const byDay = new Map<string, DayAgg>();
    for (let i = 0; i < n; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      byDay.set(this.dayKey(d), {
        models: new Map(),
        total: 0,
        success: 0,
      });
    }

    const rank = (s: HealthStatus) => {
      if (s === HealthStatus.OFFLINE) return 3;
      if (s === HealthStatus.DEGRADED) return 2;
      if (s === HealthStatus.HEALTHY) return 1;
      return 0;
    };

    for (const row of logs) {
      const key = this.dayKey(row.checkedAt);
      const bucket = byDay.get(key);
      if (!bucket) continue;
      bucket.total += 1;
      if (row.success) bucket.success += 1;
      const prev = bucket.models.get(row.modelId);
      if (!prev || rank(row.status) > rank(prev)) {
        bucket.models.set(row.modelId, row.status);
      }
    }

    const cells = [...byDay.entries()].map(([date, v]) => {
      let level: DayLevel = 'none';
      if (v.models.size > 0) {
        const statuses = [...v.models.values()];
        const offline = statuses.filter((s) => s === HealthStatus.OFFLINE).length;
        const degraded = statuses.filter((s) => s === HealthStatus.DEGRADED).length;
        if (offline === statuses.length) level = 'outage';
        else if (offline > 0) level = 'partial';
        else if (degraded > 0) level = 'degraded';
        else level = 'operational';
      }
      const availability =
        v.total > 0
          ? Math.round((v.success / v.total) * 10000) / 100
          : null;
      const incidents = dayIncidents
        .filter((inc) => {
          const s = this.startOfDay(inc.startedAt).getTime();
          const r = inc.resolvedAt
            ? this.startOfDay(inc.resolvedAt).getTime()
            : end.getTime();
          const day = this.startOfDay(new Date(date + 'T00:00:00')).getTime();
          return day >= s && day <= r;
        })
        .map((inc) => ({
          id: inc.id,
          title: inc.title,
          status: inc.status,
          severity: inc.severity,
          modelName: inc.modelName,
        }));

      return {
        date,
        level,
        label: this.levelLabel(level),
        availability,
        checks: v.total,
        incidentCount: incidents.length,
        incidents,
      };
    });

    return { days: n, cells };
  }

  private levelLabel(level: DayLevel) {
    switch (level) {
      case 'operational':
        return '正常';
      case 'degraded':
        return '性能下降';
      case 'partial':
        return '部分故障';
      case 'outage':
        return '服务中断';
      default:
        return '无数据';
    }
  }

  /** 组件详情：/model-status/:slug */
  async componentDetail(slug: string) {
    const model = await this.prisma.model.findFirst({
      where: {
        OR: [{ id: slug }, { name: slug }, { displayName: slug }],
        enabled: true,
      },
      include: {
        provider: {
          select: { name: true, brand: true, status: true },
        },
        modelStatus: true,
      },
    });
    if (!model) throw new NotFoundException('服务组件不存在');

    const since = new Date();
    since.setDate(since.getDate() - 89);
    since.setHours(0, 0, 0, 0);

    const [logs, incidents, usageAgg] = await Promise.all([
      this.prisma.modelHealthLog.findMany({
        where: { modelId: model.id, checkedAt: { gte: since } },
        orderBy: { checkedAt: 'desc' },
        take: 200,
      }),
      this.prisma.incidentEvent.findMany({
        where: {
          OR: [{ modelId: model.id }, { modelName: model.name }],
        },
        orderBy: { startedAt: 'desc' },
        take: 30,
        include: {
          updates: { orderBy: { createdAt: 'asc' }, take: 20 },
        },
      }),
      this.prisma.usageLog.aggregate({
        where: {
          model: model.name,
          createdAt: { gte: new Date(Date.now() - 60 * 60_000) },
        },
        _count: { _all: true },
      }),
    ]);

    const total = logs.length;
    const success = logs.filter((l) => l.success).length;
    const availability90 =
      total > 0 ? Math.round((success / total) * 10000) / 100 : null;

    const brand =
      model.brand ||
      model.provider.brand ||
      detectBrand(model.name, model.displayName, model.provider.name);
    const currentStatus =
      model.modelStatus?.currentStatus || HealthStatus.UNKNOWN;
    const impact = this.incidents.impactForHealth(currentStatus);

    // 按日可用率
    const byDay = new Map<string, { t: number; s: number }>();
    for (const row of logs) {
      const k = this.dayKey(row.checkedAt);
      const b = byDay.get(k) || { t: 0, s: 0 };
      b.t += 1;
      if (row.success) b.s += 1;
      byDay.set(k, b);
    }
    const uptimePoints = [...byDay.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([date, v]) => ({
        date,
        availability: v.t > 0 ? Math.round((v.s / v.t) * 10000) / 100 : null,
        checks: v.t,
      }));

    return {
      modelId: model.id,
      name: model.name,
      displayName: model.displayName,
      brand,
      logoUrl: brandLogoUrl(brand),
      brandLabel: brandLabel(brand),
      providerName: model.provider.name,
      providerStatus: model.provider.status,
      currentStatus,
      label: this.health.statusLabel(currentStatus),
      impactLabel: impact.label,
      impactDescription: impact.impact,
      metrics: {
        averageLatency: model.modelStatus?.averageLatency ?? 0,
        availability: model.modelStatus?.availability ?? 0,
        effectiveSuccessRate:
          model.modelStatus?.effectiveSuccessRate ??
          model.modelStatus?.responseValidRate ??
          model.modelStatus?.availability ??
          0,
        healthScore: model.modelStatus?.healthScore ?? 0,
        lastCheck: model.modelStatus?.lastCheck,
        requestsLastHour: usageAgg._count._all,
        requestsPerMinute:
          Math.round((usageAgg._count._all / 60) * 100) / 100,
        layer1Ok: Boolean(model.modelStatus?.layer1Ok),
        layer2Ok: Boolean(model.modelStatus?.layer2Ok),
        layer3Ok: Boolean(model.modelStatus?.layer3Ok),
      },
      availability90,
      uptimePoints,
      recentChecks: logs.slice(0, 30).map((l) => ({
        id: l.id,
        status: l.status,
        success: l.success,
        responseTime: l.responseTime,
        statusCode: l.statusCode,
        errorMessage: l.errorMessage,
        checkedAt: l.checkedAt,
      })),
      incidents: incidents.map((inc) => ({
        ...this.incidents.map(inc),
        updates: (inc.updates || []).map((u) => ({
          id: u.id,
          status: u.status,
          message: u.message,
          source: u.source,
          createdAt: u.createdAt,
        })),
      })),
    };
  }

  async subscribe(input: {
    channel: 'email' | 'webhook' | 'inapp';
    target: string;
    userId?: string;
  }) {
    const channel = input.channel;
    const target = (input.target || '').trim();
    if (!['email', 'webhook', 'inapp'].includes(channel)) {
      throw new BadRequestException('不支持的订阅渠道');
    }
    if (!target) {
      throw new BadRequestException('订阅目标不能为空');
    }
    if (channel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      throw new BadRequestException('邮箱格式无效');
    }
    if (channel === 'webhook' && !/^https?:\/\//i.test(target)) {
      throw new BadRequestException('Webhook 需为 http(s) URL');
    }

    const existing = await this.prisma.statusSubscription.findFirst({
      where: { channel, target },
    });
    if (existing) {
      return this.prisma.statusSubscription.update({
        where: { id: existing.id },
        data: { active: true, userId: input.userId || existing.userId },
      });
    }
    return this.prisma.statusSubscription.create({
      data: {
        channel,
        target,
        userId: input.userId || null,
        active: true,
      },
    });
  }

  async listSubscriptions() {
    return this.prisma.statusSubscription.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
  }

  async setSubscriptionActive(id: string, active: boolean) {
    return this.prisma.statusSubscription.update({
      where: { id },
      data: { active },
    });
  }

  /** 事件发生时通知订阅者（站内 + webhook 尽力投递） */
  async notifySubscribers(payload: {
    title: string;
    message: string;
    incidentId?: string;
    severity?: string;
  }) {
    const subs = await this.prisma.statusSubscription.findMany({
      where: { active: true },
      take: 200,
    });
    for (const sub of subs) {
      if (sub.channel === 'inapp') {
        await this.prisma.systemNotification.create({
          data: {
            level:
              payload.severity === 'CRITICAL' ||
              payload.severity === 'MAJOR' ||
              payload.severity === 'HIGH'
                ? 'error'
                : 'warning',
            title: payload.title,
            message: payload.message,
            resource: payload.incidentId
              ? `incident:${payload.incidentId}`
              : 'status',
          },
        });
      } else if (sub.channel === 'webhook') {
        try {
          await fetch(sub.target, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              event: 'status.incident',
              ...payload,
              ts: Date.now(),
            }),
          });
        } catch {
          // 不阻断主流程
        }
      } else if (sub.channel === 'email') {
        await this.prisma.systemNotification.create({
          data: {
            level: 'info',
            title: `[邮件订阅待发] ${payload.title}`,
            message: `to=${sub.target}; ${payload.message}`,
            resource: `status-email:${sub.id}`,
          },
        });
      }
    }
  }

  /** 某日事件（日历点击） */
  async incidentsOnDate(date: string) {
    const start = this.startOfDay(new Date(date + 'T00:00:00'));
    if (Number.isNaN(start.getTime())) {
      throw new NotFoundException('日期无效');
    }
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    const rows = await this.prisma.incidentEvent.findMany({
      where: {
        OR: [
          { startedAt: { gte: start, lt: end } },
          {
            AND: [
              { startedAt: { lt: end } },
              {
                OR: [{ resolvedAt: null }, { resolvedAt: { gte: start } }],
              },
            ],
          },
        ],
      },
      orderBy: { startedAt: 'desc' },
    });
    return rows.map((r) => this.incidents.map(r));
  }

  async proOverview() {
    const [base, uptime, calendar] = await Promise.all([
      this.health.publicStatus(),
      this.uptimeTrend(90),
      this.statusCalendar(90),
    ]);
    const overallLabel =
      base.overall === 'operational'
        ? '所有智能节点运行稳定。'
        : base.overall === 'degraded'
          ? '检测到智能节点波动。我们正在重新稳定连接。'
          : base.overall === 'outage'
            ? '检测到智能节点波动。我们正在重新稳定连接。'
            : '状态未知';
    return {
      ...base,
      overallLabel,
      overallIcon:
        base.overall === 'operational'
          ? 'check'
          : base.overall === 'degraded'
            ? 'warning'
            : base.overall === 'outage'
              ? 'close'
              : 'question',
      uptime90: {
        averageAvailability: uptime.averageAvailability,
        points: uptime.points,
      },
      calendar90: calendar.cells,
      components: (base.models || []).map((m: Record<string, unknown>) => ({
        ...m,
        operationalLabel:
          m.currentStatus === 'HEALTHY'
            ? 'Operational'
            : m.currentStatus === 'DEGRADED'
              ? 'Degraded Performance'
              : m.currentStatus === 'OFFLINE'
                ? 'Major Outage'
                : 'Unknown',
        href: `/model-status/${encodeURIComponent(String(m.name || m.modelId))}`,
      })),
    };
  }
}