import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { HealthStatus, Status } from '@prisma/client';
import axios from 'axios';
import { PrismaService } from '../prisma/prisma.service';
import { brandLabel, brandLogoUrl, detectBrand } from '../common/brand';
import { SettingsService } from '../settings/settings.service';
import { IncidentService } from './incident.service';
import {
  classifyErrorType,
  extractChatText,
  healthStatusFromScore,
  inspectUpstreamResponse,
  scoreFromProbe,
} from './response-analyzer';

export interface HealthSnapshot {
  modelId: string;
  modelName: string;
  displayName: string;
  providerName: string;
  currentStatus: HealthStatus;
  averageLatency: number;
  availability: number;
  effectiveSuccessRate: number;
  healthScore: number;
  consecutiveFailures: number;
  lastCheck: Date | null;
  lastError: string;
  lastErrorType: string;
  layer1Ok: boolean;
  layer2Ok: boolean;
  layer3Ok: boolean;
}

@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private checking = false;
  private latest: HealthSnapshot[] = [];
  private lastRunAt = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly settings: SettingsService,
    private readonly incidents: IncidentService,
  ) {}

  getLatest() {
    return this.latest;
  }

  async publicStatus() {
    const [models, activeIncidents, history] = await Promise.all([
      this.prisma.model.findMany({
        where: { enabled: true },
        include: {
          provider: {
            select: {
              name: true,
              brand: true,
              status: true,
              healthStatus: true,
            },
          },
          modelStatus: true,
        },
        orderBy: { name: 'asc' },
      }),
      this.incidents.listActive(),
      this.incidents.listHistory(20),
    ]);

    const mapped = models.map((m) => {
      const brand =
        m.brand ||
        m.provider.brand ||
        detectBrand(m.name, m.displayName, m.provider.name);
      const currentStatus =
        m.modelStatus?.currentStatus || HealthStatus.UNKNOWN;
      const impact = this.incidents.impactForHealth(currentStatus);
      const open = activeIncidents.find(
        (i) => i.modelId === m.id || i.serviceId === m.id,
      );
      return {
        modelId: m.id,
        name: m.name,
        displayName: m.displayName,
        brand,
        logoUrl: brandLogoUrl(brand),
        brandLabel: brandLabel(brand),
        providerName: m.provider.name,
        providerStatus: m.provider.status,
        currentStatus,
        averageLatency: m.modelStatus?.averageLatency ?? 0,
        availability: m.modelStatus?.availability ?? 0,
        // 对用户展示「真实可用」成功率，优先 effectiveSuccessRate
        effectiveSuccessRate:
          m.modelStatus?.effectiveSuccessRate ??
          m.modelStatus?.responseValidRate ??
          m.modelStatus?.availability ??
          0,
        healthScore: m.modelStatus?.healthScore ?? 0,
        lastErrorType: m.modelStatus?.lastErrorType || '',
        lastError: m.modelStatus?.lastError || '',
        layer1Ok: Boolean(m.modelStatus?.layer1Ok),
        layer2Ok: Boolean(m.modelStatus?.layer2Ok),
        layer3Ok: Boolean(m.modelStatus?.layer3Ok),
        lastCheck: m.modelStatus?.lastCheck,
        label: this.statusLabel(currentStatus),
        impactEmoji: impact.emoji,
        impactLabel: impact.label,
        impactDescription:
          open?.userMessage ||
          m.modelStatus?.lastError ||
          impact.impact,
        impactEta: impact.eta,
        activeIncident: open
          ? {
              id: open.id,
              title: open.title,
              severity: open.severity,
              severityLabel: open.severityLabel,
              status: open.status,
              statusLabel: open.statusLabel,
              statusLabelZh: open.statusLabelZh,
              recoveryStatus: open.recoveryStatus || open.statusLabelZh,
              impactScope: open.impactScope,
              impactScopeLabel: open.impactScopeLabel,
              rootCause: open.rootCause,
              rootCauseSummary: open.rootCauseSummary,
              userMessage: open.userMessage,
              startedAt: open.startedAt,
            }
          : null,
      };
    });

    const overall = this.incidents.overallFromModels(mapped);
    const overallLabel =
      overall === 'operational'
        ? '所有智能节点运行稳定。'
        : overall === 'degraded'
          ? '检测到智能节点波动。我们正在重新稳定连接。'
          : overall === 'outage'
            ? '检测到智能节点波动。我们正在重新稳定连接。'
            : '状态未知';

    return {
      updatedAt: new Date().toISOString(),
      overall,
      overallLabel,
      overallEmoji: '',
      summary: {
        total: mapped.length,
        healthy: mapped.filter((m) => m.currentStatus === HealthStatus.HEALTHY)
          .length,
        degraded: mapped.filter(
          (m) => m.currentStatus === HealthStatus.DEGRADED,
        ).length,
        offline: mapped.filter((m) => m.currentStatus === HealthStatus.OFFLINE)
          .length,
        activeIncidents: activeIncidents.length,
      },
      models: mapped,
      incidents: {
        active: activeIncidents,
        history,
      },
      alerts: {
        hasAlert: activeIncidents.length > 0,
        count: activeIncidents.length,
        items: activeIncidents.map((a) => ({
          id: a.id,
          title: a.title,
          message: a.userMessage || a.title,
          severity: a.severity,
          modelName: a.modelName,
          status: a.status,
        })),
      },
    };
  }

  async adminList() {
    const models = await this.prisma.model.findMany({
      include: { provider: true, modelStatus: true },
      orderBy: { name: 'asc' },
    });
    const logs = await this.prisma.modelHealthLog.findMany({
      take: 50,
      orderBy: { checkedAt: 'desc' },
      include: { model: { select: { name: true, displayName: true } } },
    });
    const notifications = await this.prisma.systemNotification.findMany({
      take: 30,
      orderBy: { createdAt: 'desc' },
    });
    const providerKeys = await this.prisma.providerKey.findMany({
      include: { provider: { select: { name: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    const incidents = await this.incidents.listAdmin({ page: 1, pageSize: 30 });
    return { models, logs, notifications, providerKeys, incidents };
  }

  async notifications(unreadOnly = false) {
    return this.prisma.systemNotification.findMany({
      where: unreadOnly ? { read: false } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async markNotificationRead(id: string) {
    return this.prisma.systemNotification.update({
      where: { id },
      data: { read: true },
    });
  }

  async runCheckNow() {
    await this.checkAll();
    return this.publicStatus();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async scheduledCheck() {
    if (this.config.get('HEALTH_CHECK_ENABLED', 'true') === 'false') return;
    // 系统设置：检测间隔秒（默认 60）
    const intervalSec = Math.max(
      15,
      this.settings.getNumber('health_interval_sec', 60),
    );
    if (Date.now() - this.lastRunAt < intervalSec * 1000) return;
    await this.checkAll();
  }

  async checkAll() {
    if (this.checking) {
      this.logger.warn('Health check already running, skip');
      return;
    }
    this.checking = true;
    try {
      const models = await this.prisma.model.findMany({
        where: { enabled: true },
        include: { provider: { include: { keys: true } } },
      });

      const snapshots: HealthSnapshot[] = [];
      for (const model of models) {
        snapshots.push(await this.checkOneModel(model));
      }
      this.latest = snapshots;
      this.lastRunAt = Date.now();
      this.logger.log(`Health check done: ${snapshots.length} models`);
    } catch (e) {
      this.logger.error(
        `Health check failed: ${e instanceof Error ? e.message : e}`,
      );
    } finally {
      this.checking = false;
    }
  }

  private async checkOneModel(model: {
    id: string;
    name: string;
    displayName: string;
    failoverGroup: string;
    provider: {
      id: string;
      name: string;
      baseUrl: string;
      apiKey: string;
      status: Status;
      keys: Array<{
        id: string;
        name: string;
        apiKey: string;
        status: Status;
        isolated: boolean;
        consecutiveFailures: number;
      }>;
    };
  }): Promise<HealthSnapshot> {
    let success = false;
    let statusCode = 0;
    let errorMessage = '';
    let errorType = '';
    let latency = 0;
    let healthScore = 0;
    let layer1Ok = false;
    let layer2Ok = false;
    let layer3Ok = false;
    let layer4Score = 0;

    const healthyKeys = model.provider.keys
      .filter((k) => k.status === Status.ACTIVE && !k.isolated)
      .sort((a, b) => a.consecutiveFailures - b.consecutiveFailures);
    // 健康 Key 用尽时仍用已隔离 Key 做恢复探测，避免“禁用后永远无法探测”
    const recoveryKeys = model.provider.keys
      .filter((k) => k.status === Status.ACTIVE && k.isolated)
      .sort((a, b) => a.consecutiveFailures - b.consecutiveFailures);
    const poolKeys = healthyKeys.length > 0 ? healthyKeys : recoveryKeys;
    const apiKey = poolKeys[0]?.apiKey || model.provider.apiKey;
    const usedKeyId = poolKeys[0]?.id;

    // 健康检测与流量开关解耦：即使渠道被自动暂停/禁用，仍真实探测上游
    const probe = await this.probeUpstream(
      model.provider.baseUrl,
      apiKey,
      model.name,
    );
    success = probe.responseValid;
    statusCode = probe.statusCode;
    errorMessage = probe.errorMessage;
    errorType = probe.errorType;
    latency = probe.latencyMs;
    healthScore = probe.healthScore;
    layer1Ok = probe.layer1Ok;
    layer2Ok = probe.layer2Ok;
    layer3Ok = probe.layer3Ok;
    layer4Score = probe.layer4Score;

    if (usedKeyId) {
      if (success) {
        await this.prisma.providerKey.update({
          where: { id: usedKeyId },
          data: {
            consecutiveFailures: 0,
            lastLatency: latency,
            lastCheck: new Date(),
            lastError: '',
            successCount: { increment: 1 },
            isolated: false,
          },
        });
      } else {
        const key = await this.prisma.providerKey.update({
          where: { id: usedKeyId },
          data: {
            consecutiveFailures: { increment: 1 },
            lastLatency: latency,
            lastCheck: new Date(),
            lastError: errorMessage.slice(0, 500),
            failCount: { increment: 1 },
          },
        });
        // invalid_api_key 连续 5 次隔离；其他错误用配置阈值
        const isolateAt =
          errorType === 'invalid_api_key'
            ? 5
            : Math.max(1, this.settings.getNumber('health_fail_threshold', 5));
        if (key.consecutiveFailures >= isolateAt) {
          await this.prisma.providerKey.update({
            where: { id: usedKeyId },
            data: { isolated: true },
          });
          await this.notify(
            'warning',
            `Key 隔离：${model.provider.name}`,
            `渠道 ${model.provider.name} 的 Key「${key.name}」连续失败（${errorType || 'error'}），已隔离`,
            `providerKey:${usedKeyId}`,
          );
        }
      }
    }

    const prev = await this.prisma.modelStatus.findUnique({
      where: { modelId: model.id },
    });
    const successCount = (prev?.successCount || 0) + (success ? 1 : 0);
    const failCount = (prev?.failCount || 0) + (success ? 0 : 1);
    const timeoutCount =
      (prev?.timeoutCount || 0) +
      (!success &&
      (errorType === 'timeout' ||
        /timeout|ECONNABORTED|ETIMEDOUT/i.test(errorMessage))
        ? 1
        : 0);
    const consecutiveFailures = success
      ? 0
      : (prev?.consecutiveFailures || 0) + 1;
    const total = successCount + failCount;
    // HTTP/探测历史可用性（兼容）
    const availability =
      total > 0 ? Math.round((successCount / total) * 1000) / 10 : 0;
    // AI 有效成功率 = responseValid
    const effectiveSuccessRate = availability;
    const averageLatency = success
      ? Math.round((prev?.averageLatency || latency) * 0.7 + latency * 0.3)
      : prev?.averageLatency || 0;

    // 评分优先；兼顾连续失败（阈值来自系统设置）
    const failThreshold = Math.max(
      1,
      this.settings.getNumber('health_fail_threshold', 5),
    );
    const scoreOffline = Math.max(
      1,
      this.settings.getNumber('health_score_switch', 60),
    );
    const recoverNeed = Math.max(
      1,
      this.settings.getNumber('health_recover_success', 5),
    );
    // 从异常态恢复：需连续 N 次真实生成成功（默认 5）
    let consecutiveSuccesses = 0;
    if (success) {
      const recent = await this.prisma.modelHealthLog.findMany({
        where: { modelId: model.id },
        orderBy: { checkedAt: 'desc' },
        take: recoverNeed - 1,
        select: { success: true },
      });
      consecutiveSuccesses = 1;
      for (const row of recent) {
        if (!row.success) break;
        consecutiveSuccesses += 1;
      }
    }

    const scoreStatus = healthStatusFromScore(
      healthScore,
      consecutiveFailures,
      failThreshold,
      scoreOffline,
    );
    let currentStatus: HealthStatus =
      scoreStatus === 'OFFLINE'
        ? HealthStatus.OFFLINE
        : scoreStatus === 'DEGRADED'
          ? HealthStatus.DEGRADED
          : HealthStatus.HEALTHY;
    if (!layer1Ok && model.provider.status === Status.ACTIVE) {
      currentStatus = HealthStatus.OFFLINE;
    }
    // 尚未达到恢复阈值：保持 DEGRADED（避免一次探测成功就误报全绿）
    if (
      success &&
      currentStatus === HealthStatus.HEALTHY &&
      prev &&
      (prev.currentStatus === HealthStatus.OFFLINE ||
        prev.currentStatus === HealthStatus.DEGRADED) &&
      consecutiveSuccesses < recoverNeed
    ) {
      currentStatus = HealthStatus.DEGRADED;
    }

    await this.prisma.modelStatus.upsert({
      where: { modelId: model.id },
      create: {
        modelId: model.id,
        currentStatus,
        lastCheck: new Date(),
        averageLatency,
        availability,
        effectiveSuccessRate,
        responseValidRate: effectiveSuccessRate,
        healthScore,
        consecutiveFailures,
        successCount,
        failCount,
        timeoutCount,
        lastError: errorMessage.slice(0, 500),
        lastErrorType: errorType,
        lastStatusCode: statusCode,
        layer1Ok,
        layer2Ok,
        layer3Ok,
        layer4Score,
      },
      update: {
        currentStatus,
        lastCheck: new Date(),
        averageLatency,
        availability,
        effectiveSuccessRate,
        responseValidRate: effectiveSuccessRate,
        healthScore,
        consecutiveFailures,
        successCount,
        failCount,
        timeoutCount,
        lastError: errorMessage.slice(0, 500),
        lastErrorType: errorType,
        lastStatusCode: statusCode,
        layer1Ok,
        layer2Ok,
        layer3Ok,
        layer4Score,
      },
    });

    await this.prisma.modelHealthLog.create({
      data: {
        modelId: model.id,
        status: currentStatus,
        responseTime: latency,
        successRate: effectiveSuccessRate,
        errorCount: success ? 0 : 1,
        success,
        statusCode,
        errorMessage: errorMessage.slice(0, 500),
        detail: JSON.stringify({
          provider: model.provider.name,
          usedKeyId: usedKeyId || null,
          healthScore,
          errorType,
          layer1Ok,
          layer2Ok,
          layer3Ok,
          layer4Score,
          consecutiveSuccesses,
          recoverNeed,
          providerStatus: model.provider.status,
        }),
      },
    });

    const providerRow = await this.prisma.provider.findUnique({
      where: { id: model.provider.id },
      select: { status: true, lastHealthError: true },
    });
    const lastErr = providerRow?.lastHealthError || '';
    const manualDisabled =
      providerRow?.status === Status.DISABLED && lastErr.startsWith('MANUAL:');
    // 非管理员手动禁用的 DISABLED（含旧数据）均视为可自动恢复
    const autoPaused =
      providerRow?.status === Status.DISABLED && !manualDisabled;

    await this.prisma.provider.update({
      where: { id: model.provider.id },
      data: {
        healthStatus: currentStatus,
        lastHealthCheck: new Date(),
        // 保留暂停语义前缀，避免后续探测覆盖后无法识别
        lastHealthError: manualDisabled
          ? `MANUAL:${errorMessage || lastErr.replace(/^MANUAL:/, '')}`.slice(
              0,
              500,
            )
          : autoPaused
            ? `AUTO_PAUSED:${errorMessage || currentStatus}`.slice(0, 500)
            : errorMessage.slice(0, 500),
        consecutiveFailures: success ? 0 : { increment: 1 },
      },
    });

    // 自动暂停的渠道：连续真实成功达到阈值后自动恢复流量
    if (success && consecutiveSuccesses >= recoverNeed && autoPaused) {
      await this.resumeAutoPausedProvider(
        model.provider.id,
        model.provider.name,
        model.displayName,
        consecutiveSuccesses,
      );
      model.provider.status = Status.ACTIVE;
    }

    const switchThreshold = Math.max(
      1,
      this.settings.getNumber('health_switch_threshold', 5),
    );
    if (
      consecutiveFailures >= switchThreshold ||
      healthScore < scoreOffline ||
      (total >= switchThreshold && availability < 80)
    ) {
      await this.handleFailover(model, consecutiveFailures, availability);
    }

    if (
      prev &&
      prev.currentStatus !== currentStatus &&
      (currentStatus === HealthStatus.OFFLINE ||
        currentStatus === HealthStatus.DEGRADED)
    ) {
      await this.notify(
        currentStatus === HealthStatus.OFFLINE ? 'error' : 'warning',
        `模型 ${model.displayName} ${this.statusLabel(currentStatus)}`,
        errorMessage ||
          `状态由 ${prev.currentStatus} 变为 ${currentStatus}`,
        `model:${model.id}`,
      );
    }

    // 公开 Status 页：自动开/关异常事件
    let hasBackup = false;
    if (model.failoverGroup) {
      const backup = await this.prisma.model.findFirst({
        where: {
          failoverGroup: model.failoverGroup,
          id: { not: model.id },
          enabled: true,
          provider: { status: Status.ACTIVE },
        },
      });
      hasBackup = Boolean(backup);
    }

    await this.incidents.syncFromHealth({
      modelId: model.id,
      modelName: model.name,
      displayName: model.displayName,
      previous: prev?.currentStatus,
      current: currentStatus,
      consecutiveFailures,
      consecutiveSuccesses,
      recoverNeed,
      errorMessage,
      hasBackup,
    });

    return {
      modelId: model.id,
      modelName: model.name,
      displayName: model.displayName,
      providerName: model.provider.name,
      currentStatus,
      averageLatency,
      availability,
      effectiveSuccessRate,
      healthScore,
      consecutiveFailures,
      lastCheck: new Date(),
      lastError: errorMessage,
      lastErrorType: errorType,
      layer1Ok,
      layer2Ok,
      layer3Ok,
    };
  }

  /**
   * 四层探测：
   * L1 网络可达 → L2 协议/JSON → L3 真实生成 → L4 质量评分
   * 成功标准：responseValid（真实可用），不是单纯 HTTP 2xx
   */
  private async probeUpstream(baseUrl: string, apiKey: string, modelName: string) {
    const base = baseUrl.replace(/\/$/, '');
    let layer1Ok = false;
    let layer2Ok = false;
    let layer3Ok = false;
    let statusCode = 0;
    let latencyMs = 0;
    let errorMessage = '';
    let errorType = '';
    let contentLength = 0;
    let data: unknown = null;

    // L1：轻量连通（/models 或 TCP 级失败）
    try {
      const t0 = Date.now();
      const res = await axios.get(`${base}/models`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        timeout: 12000,
        validateStatus: () => true,
      });
      latencyMs = Date.now() - t0;
      statusCode = res.status;
      // 能拿到 HTTP 响应即网络可达（含 401/404）
      layer1Ok = true;
      if (res.status >= 200 && res.status < 500) {
        layer2Ok = true;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      latencyMs = 0;
      layer1Ok = false;
      errorType = /timeout|ECONNABORTED|ETIMEDOUT/i.test(msg)
        ? 'timeout'
        : 'network_error';
      errorMessage = msg;
      const scored = scoreFromProbe({
        layer1Ok: false,
        layer2Ok: false,
        layer3Ok: false,
        latencyMs,
        contentLength: 0,
        errorType,
      });
      return {
        ...scored,
        statusCode: 0,
        errorMessage,
        errorType,
        latencyMs,
      };
    }

    // L3：真实 chat 探测（短 prompt，不计用户额度）
    try {
      const t1 = Date.now();
      const res = await axios.post(
        `${base}/chat/completions`,
        {
          model: modelName,
          messages: [{ role: 'user', content: 'Hello, reply with OK' }],
          max_tokens: 8,
          temperature: 0,
          stream: false,
        },
        {
          headers: {
            Authorization: `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 25000,
          validateStatus: () => true,
        },
      );
      latencyMs = Date.now() - t1;
      statusCode = res.status;
      data = res.data;
      layer1Ok = true;

      const hit = inspectUpstreamResponse(res.status, res.data, 'chat');
      errorType = classifyErrorType(res.data, res.status);
      // 协议层：HTTP 响应 + 可解析 body
      layer2Ok =
        res.status > 0 &&
        (typeof res.data === 'object' || typeof res.data === 'string');

      if (!hit.isError && res.status < 400) {
        const text = extractChatText(res.data).trim();
        contentLength = text.length;
        // 真实生成：有 choices/content 且非空
        layer3Ok = contentLength > 0 || Boolean((res.data as any)?.choices?.length);
        if (!layer3Ok) {
          errorType = errorType || 'empty_response';
          errorMessage = '上游返回空内容或缺少 choices';
        }
      } else {
        layer3Ok = false;
        errorMessage =
          (hit.isError ? hit.message : '') ||
          `POST /chat/completions => ${res.status} ${JSON.stringify(res.data).slice(0, 200)}`;
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      latencyMs = latencyMs || 0;
      errorType = /timeout|ECONNABORTED|ETIMEDOUT/i.test(msg)
        ? 'timeout'
        : 'network_error';
      errorMessage = msg;
      layer3Ok = false;
    }

    const scored = scoreFromProbe({
      layer1Ok,
      layer2Ok,
      layer3Ok,
      latencyMs,
      contentLength,
      errorType,
    });

    return {
      ...scored,
      statusCode,
      errorMessage: errorMessage || scored.errorMessage,
      errorType,
      latencyMs,
      data,
    };
  }

  private async handleFailover(
    model: {
      id: string;
      name: string;
      displayName: string;
      failoverGroup: string;
      provider: { id: string; name: string; status?: Status };
    },
    consecutiveFailures: number,
    availability: number,
  ) {
    const provider = await this.prisma.provider.findUnique({
      where: { id: model.provider.id },
      include: { keys: true },
    });
    if (!provider) return;

    // 还有健康 Key：只隔离异常 Key，不暂停整个渠道
    const healthyKeys = provider.keys.filter(
      (k) => k.status === Status.ACTIVE && !k.isolated,
    );
    if (healthyKeys.length > 0) {
      await this.notify(
        'warning',
        `模型 ${model.displayName} 降级`,
        `连续失败 ${consecutiveFailures} / 可用性 ${availability}%，仍有 ${healthyKeys.length} 个健康 Key，优先切换 Key`,
        `model:${model.id}`,
      );
      return;
    }

    // 已自动暂停：不再重复写库/刷通知，健康探测会继续尝试恢复
    if (
      provider.status === Status.DISABLED &&
      (provider.lastHealthError || '').startsWith('AUTO_PAUSED:')
    ) {
      return;
    }

    // 无健康 Key：暂停接入流量，但保留 AUTO_PAUSED 标记供后续探测自动恢复
    // （不跳过健康探测；探测与流量开关解耦）
    let message = `渠道「${model.provider.name}」因模型 ${model.displayName} 连续失败(${consecutiveFailures})/可用性 ${availability}% 且无健康 Key，已自动暂停接入；健康检测将继续探测以便自动恢复`;

    if (model.failoverGroup) {
      const backup = await this.prisma.model.findFirst({
        where: {
          failoverGroup: model.failoverGroup,
          id: { not: model.id },
          enabled: true,
          provider: { status: Status.ACTIVE },
        },
        include: { provider: true },
      });
      message += backup
        ? `；可用备用：${backup.displayName}（${backup.provider.name}）`
        : '；未找到同组备用渠道';
    }

    await this.prisma.provider.update({
      where: { id: model.provider.id },
      data: {
        status: Status.DISABLED,
        healthStatus: HealthStatus.OFFLINE,
        lastHealthError: `AUTO_PAUSED:${message}`.slice(0, 500),
      },
    });

    await this.notify('error', '自动故障转移', message, `provider:${model.provider.id}`);
    this.logger.warn(message);

    const webhook = this.config.get<string>('HEALTH_WEBHOOK_URL');
    if (webhook) {
      axios
        .post(webhook, { title: '自动故障转移', message }, { timeout: 5000 })
        .catch(() => undefined);
    }
  }

  /** 连续探测成功后恢复「自动暂停」的渠道（不覆盖管理员手动禁用） */
  private async resumeAutoPausedProvider(
    providerId: string,
    providerName: string,
    modelDisplayName: string,
    consecutiveSuccesses: number,
  ) {
    await this.prisma.provider.update({
      where: { id: providerId },
      data: {
        status: Status.ACTIVE,
        consecutiveFailures: 0,
        healthStatus: HealthStatus.HEALTHY,
        lastHealthError: '',
        lastHealthCheck: new Date(),
      },
    });
    // 解除仍隔离的 Key，避免恢复后池子仍为空
    await this.prisma.providerKey.updateMany({
      where: { providerId, status: Status.ACTIVE, isolated: true },
      data: { isolated: false, consecutiveFailures: 0, lastError: '' },
    });

    const message = `渠道「${providerName}」健康探测连续成功 ${consecutiveSuccesses} 次（模型 ${modelDisplayName}），已自动恢复接入`;
    await this.notify('info', '渠道自动恢复', message, `provider:${providerId}`);
    this.logger.log(message);
  }

  private async notify(level: string, title: string, message: string, resource = '') {
    await this.prisma.systemNotification.create({
      data: { level, title, message, resource },
    });
  }

  statusLabel(s?: HealthStatus | null) {
    switch (s) {
      case HealthStatus.HEALTHY:
        return '节点稳定';
      case HealthStatus.DEGRADED:
        return '节点波动';
      case HealthStatus.OFFLINE:
        return '连接中断';
      default:
        return '未知';
    }
  }
}