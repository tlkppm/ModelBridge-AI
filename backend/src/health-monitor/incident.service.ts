import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HealthStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type IncidentSeverity = 'CRITICAL' | 'MAJOR' | 'MINOR' | 'LOW';
export type IncidentStatus =
  | 'investigating'
  | 'identified'
  | 'monitoring'
  | 'resolved';

export type ImpactScope = 'all' | 'partial' | 'few';

export interface OpenIncidentInput {
  modelId?: string | null;
  serviceId?: string | null;
  fingerprint?: string;
  modelName?: string;
  displayName?: string;
  title?: string;
  description?: string;
  severity?: IncidentSeverity | string;
  status?: Exclude<IncidentStatus, 'resolved'>;
  affectedFeature?: string;
  impactScope?: ImpactScope | string;
  userMessage?: string;
  rootCause?: string;
  investigationNotes?: string;
  resolutionNotes?: string;
  source?: 'auto' | 'manual';
}

const ACTIVE_STATUSES = ['investigating', 'identified', 'monitoring'] as const;

const STATUS_RANK: Record<string, number> = {
  investigating: 1,
  identified: 2,
  monitoring: 3,
  resolved: 4,
};

@Injectable()
export class IncidentService {
  private readonly logger = new Logger(IncidentService.name);
  private readonly sseClients = new Set<(payload: string) => void>();
  private notifyHook:
    | ((payload: {
        title: string;
        message: string;
        incidentId?: string;
        severity?: string;
      }) => Promise<void>)
    | null = null;

  constructor(private readonly prisma: PrismaService) {}

  setNotifyHook(
    fn: (payload: {
      title: string;
      message: string;
      incidentId?: string;
      severity?: string;
    }) => Promise<void>,
  ) {
    this.notifyHook = fn;
  }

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

  normalizeSeverity(s?: string | null): IncidentSeverity {
    const v = (s || '').toUpperCase();
    if (v === 'CRITICAL') return 'CRITICAL';
    if (v === 'MAJOR' || v === 'HIGH') return 'MAJOR';
    if (v === 'MINOR' || v === 'MEDIUM') return 'MINOR';
    if (v === 'LOW') return 'LOW';
    return 'MINOR';
  }

  normalizeImpactScope(s?: string | null): ImpactScope {
    const v = (s || '').toLowerCase();
    if (v === 'all' || v === '全部用户') return 'all';
    if (v === 'few' || v === '少量用户' || v === 'small') return 'few';
    if (v === 'partial' || v === '部分用户') return 'partial';
    return 'partial';
  }

  normalizeStatus(s?: string | null): IncidentStatus {
    const v = (s || '').toLowerCase();
    if (v === 'resolved') return 'resolved';
    if (v === 'monitoring') return 'monitoring';
    if (v === 'identified') return 'identified';
    return 'investigating';
  }

  severityLabel(s: string) {
    switch (this.normalizeSeverity(s)) {
      case 'CRITICAL':
        return 'Critical';
      case 'MAJOR':
        return 'Major';
      case 'MINOR':
        return 'Minor';
      case 'LOW':
        return 'Low';
      default:
        return s;
    }
  }

  impactScopeLabel(s?: string | null) {
    switch (this.normalizeImpactScope(s)) {
      case 'all':
        return '全部用户';
      case 'few':
        return '少量用户';
      case 'partial':
      default:
        return '部分用户';
    }
  }

  statusLabel(s: string) {
    switch (this.normalizeStatus(s)) {
      case 'investigating':
        return 'Investigating';
      case 'identified':
        return 'Identified';
      case 'monitoring':
        return 'Monitoring';
      case 'resolved':
        return 'Resolved';
      default:
        return s;
    }
  }

  statusLabelZh(s: string) {
    switch (this.normalizeStatus(s)) {
      case 'investigating':
        return '调查中';
      case 'identified':
        return '已定位';
      case 'monitoring':
        return '恢复观察';
      case 'resolved':
        return '已恢复';
      default:
        return s;
    }
  }

  private inferRootCause(errorMessage?: string, displayName?: string) {
    const msg = (errorMessage || '').trim();
    if (!msg) {
      return displayName
        ? `${displayName} 上游服务异常，具体原因排查中`
        : '上游服务异常，具体原因排查中';
    }
    if (/timeout|超时|ECONNABORTED|ETIMEDOUT/i.test(msg)) {
      return '上游模型响应延迟增加或请求超时';
    }
    if (/rate.?limit|429|限流/i.test(msg)) {
      return '上游触发限流，请求被拒绝';
    }
    if (/401|403|invalid.?api.?key|unauthorized/i.test(msg)) {
      return '上游鉴权失败或 API Key 无效';
    }
    if (/5\d\d|server.?error|bad gateway|service unavailable/i.test(msg)) {
      return '上游服务返回 5xx 错误';
    }
    if (/ECONNREFUSED|ENOTFOUND|network/i.test(msg)) {
      return '上游网络不可达或 DNS 解析失败';
    }
    if (/已恢复正常|自动恢复|恢复观察/.test(msg)) {
      return displayName
        ? `${displayName} 上游服务曾出现异常波动`
        : '上游服务曾出现异常波动';
    }
    return msg.length > 120 ? `${msg.slice(0, 120)}…` : msg;
  }

  private isRecoverObservationText(text?: string | null) {
    const t = (text || '').trim();
    if (!t) return true;
    return /连续成功\s*\d+\s*\/\s*\d+|恢复观察中|自动恢复：|已恢复正常|进入恢复观察|修复进行中/.test(
      t,
    );
  }

  private deriveInvestigationFields(row: {
    modelName?: string | null;
    title?: string | null;
    description?: string | null;
    userMessage?: string | null;
    status?: string | null;
    rootCause?: string | null;
    investigationNotes?: string | null;
    resolutionNotes?: string | null;
    resolvedAt?: Date | null;
  }, updates?: Array<{ status?: string | null; message?: string | null }>) {
    let rootCause = (row.rootCause || '').trim();
    let investigationNotes = (row.investigationNotes || '').trim();
    let resolutionNotes = (row.resolutionNotes || '').trim();
    if (this.isRecoverObservationText(rootCause)) rootCause = '';
    if (this.isRecoverObservationText(investigationNotes)) investigationNotes = '';
    const updateMsgs = (updates || [])
      .map((u) => (u.message || '').trim())
      .filter(Boolean);
    const corpus = [
      row.description || '',
      row.userMessage || '',
      row.title || '',
      ...updateMsgs,
    ].join('\n');

    if (!rootCause) {
      const hit = corpus.match(/问题定位[：:]\s*(.+)/);
      if (hit?.[1] && !this.isRecoverObservationText(hit[1])) {
        rootCause = hit[1].trim().split(/\r?\n/)[0];
      }
    }
    if (!rootCause && investigationNotes) {
      const fromInv = investigationNotes
        .replace(/^已定位性能下降[：:]\s*/, '')
        .replace(/^连续失败\s*\d+\s*次后完成问题定位[：:]\s*/, '')
        .replace(/^发现异常并开始调查[。.].*?[：:]\s*/, '')
        .trim();
      if (fromInv && !this.isRecoverObservationText(fromInv)) {
        rootCause = this.inferRootCause(fromInv, row.modelName || undefined);
      }
    }
    if (!rootCause) {
      const rawDesc = (row.description || '')
        .split(/\n\n\[恢复\]/)[0]
        .trim();
      if (
        rawDesc &&
        !/已恢复正常/.test(rawDesc) &&
        !this.isRecoverObservationText(rawDesc)
      ) {
        rootCause = this.inferRootCause(rawDesc, row.modelName || undefined);
      }
    }
    if (!rootCause) {
      const technical = updateMsgs.find(
        (m) =>
          !this.isRecoverObservationText(m) &&
          !/已恢复|关闭：|恢复观察|进入恢复/.test(m) &&
          m.length > 2,
      );
      if (technical) {
        rootCause = this.inferRootCause(technical, row.modelName || undefined);
      }
    }
    if (!rootCause) {
      rootCause = this.inferRootCause('', row.modelName || row.title || undefined);
    }

    if (!investigationNotes) {
      const invMsg = updateMsgs.find(
        (m) =>
          !this.isRecoverObservationText(m) &&
          /调查|定位|失败|异常|延迟|超时|错误|性能下降/.test(m),
      );
      investigationNotes =
        invMsg ||
        `发现异常并开始调查。当前判断：${rootCause}`;
    }

    if (!resolutionNotes) {
      const closeMsg = updateMsgs.find((m) =>
        /关闭：|自动恢复|已恢复|恢复观察|修复/.test(m),
      );
      if (closeMsg) {
        resolutionNotes = closeMsg.replace(/^关闭：/, '').trim();
      } else if (
        this.normalizeStatus(row.status) === 'resolved' ||
        row.resolvedAt
      ) {
        resolutionNotes = `${row.modelName || '服务'} 已恢复正常，事件关闭`;
      } else if (this.normalizeStatus(row.status) === 'monitoring') {
        resolutionNotes = '修复措施已执行，进入恢复观察';
      }
    }

    return { rootCause, investigationNotes, resolutionNotes };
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

  healthFingerprint(modelId: string) {
    return `auto:health:${modelId}`;
  }

  formatDuration(startedAt: Date, resolvedAt?: Date | null) {
    const end = resolvedAt || new Date();
    const ms = Math.max(0, end.getTime() - startedAt.getTime());
    const totalMin = Math.max(1, Math.round(ms / 60000));
    const days = Math.floor(totalMin / (60 * 24));
    const hours = Math.floor((totalMin % (60 * 24)) / 60);
    const mins = totalMin % 60;
    const parts: string[] = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
    return {
      durationMinutes: totalMin,
      durationLabel: parts.join(' '),
    };
  }

  async syncFromHealth(params: {
    modelId: string;
    modelName: string;
    displayName: string;
    previous?: HealthStatus | string | null;
    current: HealthStatus | string;
    consecutiveFailures: number;
    consecutiveSuccesses?: number;
    recoverNeed?: number;
    errorMessage?: string;
    hasBackup?: boolean;
  }) {
    const {
      current,
      consecutiveFailures,
      consecutiveSuccesses = 0,
      recoverNeed = 5,
    } = params;
    const serviceId = params.modelId;
    const fingerprint = this.healthFingerprint(params.modelId);

    if (current === HealthStatus.HEALTHY || current === 'HEALTHY') {
      if (consecutiveSuccesses >= recoverNeed) {
        await this.resolveActiveByFingerprint(
          serviceId,
          fingerprint,
          `自动恢复：连续探测成功 ${consecutiveSuccesses} 次`,
        );
      } else if (consecutiveSuccesses > 0) {
        await this.markMonitoringIfActive(
          serviceId,
          fingerprint,
          `恢复观察中：连续成功 ${consecutiveSuccesses}/${recoverNeed}`,
          '探测已恢复成功趋势，进入恢复观察阶段',
        );
      }
      return;
    }

    if (current === HealthStatus.DEGRADED || current === 'DEGRADED') {
      const recovering =
        consecutiveSuccesses > 0 && consecutiveSuccesses < recoverNeed;
      const rootCause = this.inferRootCause(
        params.errorMessage,
        params.displayName,
      );
      await this.openOrUpdate({
        modelId: params.modelId,
        serviceId,
        fingerprint,
        modelName: params.modelName,
        displayName: params.displayName,
        severity: recovering ? 'LOW' : 'MINOR',
        status: recovering ? 'monitoring' : 'identified',
        title: recovering
          ? `${params.displayName} 恢复观察中`
          : `${params.displayName} 性能下降`,
        description:
          params.errorMessage ||
          (recovering
            ? `连续成功 ${consecutiveSuccesses}/${recoverNeed}，观察中`
            : '延迟升高或可用性下降，部分请求可能变慢'),
        userMessage: recovering
          ? `连接正在恢复。${params.displayName} 智能节点重新回归轨道观察中。`
          : params.hasBackup
            ? `检测到智能节点波动。${params.displayName} 正在重新稳定连接，系统自动切换备用渠道。`
            : `检测到智能节点波动。${params.displayName} 响应可能变慢，我们正在重新稳定连接。`,
        impactScope: recovering ? 'few' : 'partial',
        rootCause,
        investigationNotes: recovering
          ? `恢复观察阶段：持续验证修复效果（${consecutiveSuccesses}/${recoverNeed}）`
          : `已定位性能下降：${rootCause}`,
        resolutionNotes: recovering
          ? `修复进行中，连续成功 ${consecutiveSuccesses}/${recoverNeed}`
          : `已识别问题，准备执行修复 / 故障转移`,
        source: 'auto',
      });
      return;
    }

    if (
      current === HealthStatus.OFFLINE ||
      current === 'OFFLINE' ||
      consecutiveFailures >= 5
    ) {
      const rootCause = this.inferRootCause(
        params.errorMessage,
        params.displayName,
      );
      const identified = consecutiveFailures >= 2;
      await this.openOrUpdate({
        modelId: params.modelId,
        serviceId,
        fingerprint,
        modelName: params.modelName,
        displayName: params.displayName,
        severity: consecutiveFailures >= 5 ? 'CRITICAL' : 'MAJOR',
        status: identified ? 'identified' : 'investigating',
        title: `${params.displayName} 服务异常`,
        description:
          params.errorMessage ||
          `连续失败 ${consecutiveFailures} 次，API 连接异常`,
        userMessage: params.hasBackup
          ? `检测到智能节点波动。系统已自动切换备用渠道，我们正在重新稳定连接。`
          : `检测到智能节点波动。暂时无法调用，我们正在重新稳定连接。`,
        impactScope: consecutiveFailures >= 5 ? 'all' : 'partial',
        rootCause,
        investigationNotes: identified
          ? `连续失败 ${consecutiveFailures} 次后完成问题定位：${rootCause}`
          : `发现异常，开始调查（连续失败 ${consecutiveFailures} 次）。初步判断：${rootCause}`,
        resolutionNotes: identified
          ? '根因已确认，系统执行故障转移 / 重试策略'
          : '调查中，暂未进入修复阶段',
        source: 'auto',
      });
    }
  }

  private async findActive(serviceId: string | null, fingerprint: string) {
    if (!serviceId && !fingerprint) return null;
    return this.prisma.incidentEvent.findFirst({
      where: {
        status: { in: [...ACTIVE_STATUSES] },
        ...(serviceId
          ? {
              OR: [
                { serviceId, fingerprint },
                { modelId: serviceId, fingerprint },
                ...(fingerprint
                  ? []
                  : [{ serviceId }, { modelId: serviceId }]),
              ],
            }
          : { fingerprint }),
      },
      orderBy: { startedAt: 'desc' },
    });
  }

  async openOrUpdate(input: OpenIncidentInput) {
    const modelId = input.modelId || null;
    const serviceId = input.serviceId || modelId || null;
    const fingerprint =
      input.fingerprint ||
      (serviceId
        ? input.source === 'manual'
          ? `manual:${serviceId}:${Date.now()}`
          : this.healthFingerprint(serviceId)
        : `manual:${Date.now()}`);

    const open = await this.findActive(serviceId, fingerprint);

    const title =
      input.title ||
      `${input.displayName || input.modelName || '模型'} 服务异常`;
    const userMessage =
      input.userMessage ||
      '当前模型服务异常，系统正在处理。可查看 /status 获取最新状态。';
    const severity = this.normalizeSeverity(input.severity);
    const impactScope = this.normalizeImpactScope(input.impactScope);

    if (open) {
      const requestedStatus = input.status
        ? this.normalizeStatus(input.status)
        : this.normalizeStatus(open.status);
      const prevStatus = this.normalizeStatus(open.status);
      let nextStatus = prevStatus;
      if (input.status) {
        if (requestedStatus === 'resolved' || requestedStatus === 'monitoring') {
          nextStatus = requestedStatus;
        } else if (
          prevStatus === 'monitoring' &&
          (requestedStatus === 'investigating' ||
            requestedStatus === 'identified')
        ) {
          nextStatus = requestedStatus;
        } else if (
          (STATUS_RANK[requestedStatus] || 0) >= (STATUS_RANK[prevStatus] || 0)
        ) {
          nextStatus = requestedStatus;
        }
      }
      const nextDescription = input.description || open.description;
      const severityRank = {
        LOW: 1,
        MINOR: 2,
        MAJOR: 3,
        CRITICAL: 4,
      } as const;
      const prevSev = this.normalizeSeverity(open.severity);
      const keepSeverity =
        severityRank[severity] >= severityRank[prevSev] ? severity : prevSev;
      const nextImpact =
        input.impactScope != null
          ? impactScope
          : this.normalizeImpactScope(open.impactScope);
      const inputRoot = (input.rootCause || '').trim();
      const openRoot = (open.rootCause || '').trim();
      const nextRootCause =
        (!this.isRecoverObservationText(inputRoot) ? inputRoot : '') ||
        (!this.isRecoverObservationText(openRoot) ? openRoot : '') ||
        this.inferRootCause(
          this.isRecoverObservationText(input.description || open.description)
            ? ''
            : input.description || open.description,
          open.modelName,
        );
      const nextInvestigation =
        (input.investigationNotes || '').trim() ||
        (open.investigationNotes || '').trim() ||
        `发现异常，开始调查。初步判断：${nextRootCause}`;
      const nextResolution =
        (input.resolutionNotes || '').trim() ||
        (open.resolutionNotes || '').trim() ||
        (nextStatus === 'monitoring'
          ? '修复措施已执行，进入恢复观察'
          : nextStatus === 'resolved'
            ? '连接已恢复。智能重新回归轨道。'
            : nextStatus === 'identified'
              ? '根因已确认，准备修复'
              : '调查中，暂未进入修复阶段');

      const changed =
        open.title !== title ||
        open.description !== nextDescription ||
        this.normalizeSeverity(open.severity) !== keepSeverity ||
        this.normalizeStatus(open.status) !== nextStatus ||
        open.userMessage !== userMessage ||
        this.normalizeImpactScope(open.impactScope) !== nextImpact ||
        (open.rootCause || '') !== nextRootCause ||
        (open.investigationNotes || '') !== nextInvestigation ||
        (open.resolutionNotes || '') !== nextResolution;

      if (!changed) {
        return open;
      }

      const updated = await this.prisma.incidentEvent.update({
        where: { id: open.id },
        data: {
          title,
          description: nextDescription,
          severity: keepSeverity,
          status: nextStatus,
          userMessage,
          impactScope: nextImpact,
          rootCause: nextRootCause,
          investigationNotes: nextInvestigation,
          resolutionNotes: nextResolution,
          affectedFeature: input.affectedFeature || open.affectedFeature,
          serviceId: open.serviceId || serviceId,
          fingerprint: open.fingerprint || fingerprint,
          modelId: open.modelId || modelId,
        },
      });

      const shouldTimeline =
        this.normalizeStatus(open.status) !== nextStatus ||
        (Boolean(input.description) && input.description !== open.description) ||
        Boolean(input.rootCause && input.rootCause !== open.rootCause);

      if (shouldTimeline) {
        const phaseMsg =
          nextStatus === 'identified' && nextRootCause
            ? `问题定位：${nextRootCause}`
            : nextStatus === 'monitoring'
              ? nextResolution || '进入恢复观察'
              : input.description ||
                `状态更新为 ${this.statusLabel(updated.status)}（${this.statusLabelZh(updated.status)}）`;
        await this.prisma.incidentUpdate.create({
          data: {
            incidentId: open.id,
            status: updated.status,
            message: phaseMsg,
            source: input.source || 'auto',
          },
        });
      }

      this.broadcast('incident', {
        action: 'update',
        incident: this.map(updated),
      });
      return updated;
    }

    const rootCause =
      (input.rootCause || '').trim() ||
      this.inferRootCause(input.description, input.displayName || input.modelName);
    const investigationNotes =
      (input.investigationNotes || '').trim() ||
      `发现异常，开始调查。初步判断：${rootCause}`;
    const resolutionNotes =
      (input.resolutionNotes || '').trim() ||
      (this.normalizeStatus(input.status || 'investigating') === 'monitoring'
        ? '修复措施已执行，进入恢复观察'
        : this.normalizeStatus(input.status || 'investigating') === 'identified'
          ? '根因已确认，准备修复'
          : '调查中，暂未进入修复阶段');

    const created = await this.prisma.incidentEvent.create({
      data: {
        modelId,
        serviceId,
        fingerprint,
        modelName: input.modelName || '',
        title,
        description: input.description || '',
        severity,
        status: this.normalizeStatus(input.status || 'investigating'),
        affectedFeature: input.affectedFeature || 'chat',
        impactScope,
        userMessage,
        rootCause,
        investigationNotes,
        resolutionNotes,
        source: input.source || 'auto',
      },
    });

    await this.prisma.incidentUpdate.create({
      data: {
        incidentId: created.id,
        status: created.status,
        message:
          created.status === 'identified' && rootCause
            ? `问题定位：${rootCause}`
            : created.description ||
              created.userMessage ||
              '发现异常，开始调查',
        source: created.source === 'manual' ? 'manual' : 'auto',
      },
    });

    await this.prisma.systemNotification.create({
      data: {
        level: severity === 'CRITICAL' || severity === 'MAJOR' ? 'error' : 'warning',
        title: created.title,
        message: created.userMessage || created.description,
        resource: `incident:${created.id}`,
      },
    });

    if (this.notifyHook) {
      await this.notifyHook({
        title: created.title,
        message: created.userMessage || created.description,
        incidentId: created.id,
        severity: created.severity,
      }).catch(() => undefined);
    }

    this.broadcast('incident', { action: 'open', incident: this.map(created) });
    this.logger.warn(`Incident opened: ${created.title}`);
    return created;
  }

  private async markMonitoringIfActive(
    serviceId: string,
    fingerprint: string,
    message: string,
    resolutionNotes?: string,
  ) {
    const open = await this.findActive(serviceId, fingerprint);
    if (!open) return null;
    const derived = this.deriveInvestigationFields(open);
    const nextResolution =
      resolutionNotes ||
      open.resolutionNotes ||
      derived.resolutionNotes ||
      '已进入恢复观察阶段';
    if (
      open.status === 'monitoring' &&
      open.userMessage === message &&
      (open.resolutionNotes || '') === nextResolution &&
      (open.rootCause || '') &&
      (open.investigationNotes || '')
    ) {
      return open;
    }
    const updated = await this.prisma.incidentEvent.update({
      where: { id: open.id },
      data: {
        status: 'monitoring',
        userMessage: message,
        rootCause: open.rootCause || derived.rootCause,
        investigationNotes:
          open.investigationNotes || derived.investigationNotes,
        resolutionNotes: nextResolution,
      },
    });
    if (open.status !== 'monitoring') {
      await this.prisma.incidentUpdate.create({
        data: {
          incidentId: open.id,
          status: 'monitoring',
          message: nextResolution
            ? `修复 / 恢复观察：${nextResolution}`
            : message,
          source: 'auto',
        },
      });
    }
    this.broadcast('incident', {
      action: 'update',
      incident: this.map(updated),
    });
    return updated;
  }

  async resolveActiveByFingerprint(
    serviceId: string,
    fingerprint: string,
    note = '已恢复',
  ) {
    const opens = await this.prisma.incidentEvent.findMany({
      where: {
        status: { in: [...ACTIVE_STATUSES] },
        OR: [
          { serviceId, fingerprint },
          { modelId: serviceId, fingerprint },
          { modelId: serviceId, source: 'auto', fingerprint: '' },
          { serviceId, source: 'auto', fingerprint: '' },
        ],
      },
    });
    for (const row of opens) {
      await this.closeIncident(row, note, 'auto');
    }
    return { resolved: opens.length };
  }

  async resolveOpenForModel(modelId: string, note = '已恢复') {
    return this.resolveActiveByFingerprint(
      modelId,
      this.healthFingerprint(modelId),
      note,
    );
  }

  private async closeIncident(
    row: {
      id: string;
      description: string;
      modelName: string;
      status: string;
      rootCause?: string;
      investigationNotes?: string;
      resolutionNotes?: string;
      title?: string;
      userMessage?: string;
      resolvedAt?: Date | null;
    },
    note: string,
    source: 'auto' | 'manual',
  ) {
    const full =
      (await this.prisma.incidentEvent.findUnique({
        where: { id: row.id },
        include: { updates: { orderBy: { createdAt: 'asc' }, take: 50 } },
      })) || row;
    const derived = this.deriveInvestigationFields(full, (full as any).updates);
    const resolutionNotes = derived.resolutionNotes
      ? `${derived.resolutionNotes}\n${note}`
      : note;
    const updated = await this.prisma.incidentEvent.update({
      where: { id: row.id },
      data: {
        status: 'resolved',
        resolvedAt: new Date(),
        description: full.description
          ? `${full.description}\n\n[恢复] ${note}`
          : note,
        userMessage: `连接已恢复。智能重新回归轨道。`,
        rootCause: derived.rootCause,
        investigationNotes: derived.investigationNotes,
        resolutionNotes,
      },
    });
    await this.prisma.incidentUpdate.create({
      data: {
        incidentId: row.id,
        status: 'resolved',
        message: `关闭：${note}`,
        source,
      },
    });
    this.broadcast('incident', {
      action: 'resolve',
      incident: this.map(updated),
    });
    return updated;
  }

  buildLifecycle(row: {
    status: string;
    startedAt: Date;
    resolvedAt: Date | null;
    rootCause?: string | null;
    investigationNotes?: string | null;
    resolutionNotes?: string | null;
    description?: string | null;
    userMessage?: string | null;
    updates?: Array<{
      status: string;
      message: string;
      createdAt: Date;
    }>;
  }) {
    const status = this.normalizeStatus(row.status);
    const updates = row.updates || [];
    const findUpdate = (s: string) =>
      updates.find((u) => this.normalizeStatus(u.status) === s);
    const inv = findUpdate('investigating');
    const idf = findUpdate('identified');
    const mon = findUpdate('monitoring');
    const res = findUpdate('resolved');

    const rank = STATUS_RANK[status] || 1;
    const phases = [
      {
        key: 'discovered',
        title: '发现异常',
        status: 'investigating',
        done: true,
        current: false,
        at: row.startedAt,
        message: row.userMessage || row.description || '检测到服务异常',
      },
      {
        key: 'investigating',
        title: '开始调查',
        status: 'investigating',
        done: rank >= 1,
        current: status === 'investigating',
        at: inv?.createdAt || row.startedAt,
        message:
          row.investigationNotes ||
          inv?.message ||
          '已启动调查流程',
      },
      {
        key: 'identified',
        title: '问题定位',
        status: 'identified',
        done: rank >= 2,
        current: status === 'identified',
        at: idf?.createdAt || (rank >= 2 ? row.startedAt : null),
        message:
          row.rootCause
            ? `问题定位：${row.rootCause}`
            : idf?.message || (rank >= 2 ? '问题已定位' : '待定位'),
      },
      {
        key: 'fix',
        title: '修复',
        status: 'monitoring',
        done: rank >= 3,
        current: false,
        at: mon?.createdAt || null,
        message:
          row.resolutionNotes ||
          mon?.message ||
          (rank >= 3 ? '修复措施已执行' : '待修复'),
      },
      {
        key: 'monitoring',
        title: '恢复观察',
        status: 'monitoring',
        done: rank >= 3,
        current: status === 'monitoring',
        at: mon?.createdAt || null,
        message:
          status === 'monitoring' || rank >= 3
            ? mon?.message || '持续观察恢复情况'
            : '待进入恢复观察',
      },
      {
        key: 'resolved',
        title: '关闭',
        status: 'resolved',
        done: status === 'resolved',
        current: status === 'resolved',
        at: res?.createdAt || row.resolvedAt,
        message:
          status === 'resolved'
            ? res?.message || row.resolutionNotes || '事件已关闭'
            : '待关闭',
      },
    ];
    return phases;
  }

  async getById(id: string) {
    const row = await this.prisma.incidentEvent.findUnique({
      where: { id },
      include: {
        updates: { orderBy: { createdAt: 'asc' } },
        model: {
          select: { id: true, name: true, displayName: true },
        },
      },
    });
    if (!row) throw new NotFoundException('事件不存在');

    const derived = this.deriveInvestigationFields(row, row.updates);
    const needsBackfill =
      !(row.rootCause || '').trim() ||
      this.isRecoverObservationText(row.rootCause) ||
      !(row.investigationNotes || '').trim() ||
      this.isRecoverObservationText(row.investigationNotes) ||
      !(row.resolutionNotes || '').trim();
    let current = row;
    if (
      needsBackfill &&
      (derived.rootCause !== (row.rootCause || '').trim() ||
        derived.investigationNotes !== (row.investigationNotes || '').trim() ||
        derived.resolutionNotes !== (row.resolutionNotes || '').trim())
    ) {
      current = await this.prisma.incidentEvent.update({
        where: { id: row.id },
        data: {
          rootCause: derived.rootCause,
          investigationNotes: derived.investigationNotes,
          resolutionNotes: derived.resolutionNotes,
        },
        include: {
          updates: { orderBy: { createdAt: 'asc' } },
          model: {
            select: { id: true, name: true, displayName: true },
          },
        },
      });
    }

    const mapped = this.map(current);
    return {
      ...mapped,
      rootCause: derived.rootCause || mapped.rootCause,
      investigationNotes:
        derived.investigationNotes || mapped.investigationNotes,
      resolutionNotes: derived.resolutionNotes || mapped.resolutionNotes,
      rootCauseSummary: derived.rootCause
        ? `问题定位：${derived.rootCause}`
        : mapped.rootCauseSummary,
      displayName: current.model?.displayName || current.modelName,
      lifecycle: this.buildLifecycle({
        ...current,
        rootCause: derived.rootCause,
        investigationNotes: derived.investigationNotes,
        resolutionNotes: derived.resolutionNotes,
      }),
      updates: current.updates.map((u) => ({
        id: u.id,
        status: this.normalizeStatus(u.status || current.status),
        statusLabel: u.status ? this.statusLabel(u.status) : '',
        statusLabelZh: u.status ? this.statusLabelZh(u.status) : '',
        message: u.message,
        source: u.source,
        createdAt: u.createdAt,
      })),
    };
  }

  async addUpdate(
    id: string,
    input: { message: string; status?: IncidentStatus; source?: string },
  ) {
    const row = await this.prisma.incidentEvent.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('事件不存在');
    const message = (input.message || '').trim();
    if (!message) throw new BadRequestException('更新内容不能为空');

    const nextStatus = input.status
      ? this.normalizeStatus(input.status)
      : undefined;
    const data: Record<string, unknown> = {};
    if (nextStatus) {
      data.status = nextStatus;
      if (nextStatus === 'resolved') data.resolvedAt = new Date();
    }

    const [updated, updateRow] = await this.prisma.$transaction([
      this.prisma.incidentEvent.update({
        where: { id },
        data: Object.keys(data).length ? data : { updatedAt: new Date() },
      }),
      this.prisma.incidentUpdate.create({
        data: {
          incidentId: id,
          status: nextStatus || this.normalizeStatus(row.status),
          message,
          source: input.source || 'manual',
        },
      }),
    ]);

    this.broadcast('incident', {
      action: 'update',
      incident: this.map(updated),
      update: updateRow,
    });
    return this.getById(id);
  }

  async resolve(id: string, note?: string) {
    const row = await this.prisma.incidentEvent.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('事件不存在');
    return this.map(
      await this.closeIncident(row, note || '事件已关闭', 'manual'),
    );
  }

  async updateStatus(id: string, status: IncidentStatus | string, note?: string) {
    const row = await this.prisma.incidentEvent.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('事件不存在');
    const nextStatus = this.normalizeStatus(status);
    const data: Record<string, unknown> = { status: nextStatus };
    if (nextStatus === 'resolved') {
      data.resolvedAt = new Date();
    }
    if (note) {
      data.description = `${row.description}\n\n[${nextStatus}] ${note}`;
    }
    const updated = await this.prisma.incidentEvent.update({
      where: { id },
      data,
    });
    if (note || nextStatus !== this.normalizeStatus(row.status)) {
      await this.prisma.incidentUpdate.create({
        data: {
          incidentId: id,
          status: nextStatus,
          message: note || `状态变更为 ${this.statusLabel(nextStatus)}`,
          source: 'manual',
        },
      });
    }
    this.broadcast('incident', {
      action: 'update',
      incident: this.map(updated),
    });
    return this.map(updated);
  }

  async createManual(input: OpenIncidentInput) {
    const serviceId = input.serviceId || input.modelId || null;
    const fingerprint =
      input.fingerprint ||
      (serviceId
        ? `manual:${serviceId}:${Date.now()}`
        : `manual:${Date.now()}`);
    return this.openOrUpdate({
      ...input,
      serviceId,
      fingerprint,
      source: 'manual',
      severity: this.normalizeSeverity(input.severity),
    });
  }

  map(row: {
    id: string;
    modelId: string | null;
    serviceId?: string | null;
    fingerprint?: string | null;
    modelName: string;
    title: string;
    description: string;
    severity: string;
    status: string;
    affectedFeature: string;
    impactScope: string;
    userMessage: string;
    rootCause?: string | null;
    investigationNotes?: string | null;
    resolutionNotes?: string | null;
    source: string;
    startedAt: Date;
    resolvedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const severity = this.normalizeSeverity(row.severity);
    const impactScope = this.normalizeImpactScope(row.impactScope);
    const status = this.normalizeStatus(row.status);
    const derived = this.deriveInvestigationFields(row);
    const rootCause = (row.rootCause || '').trim() || derived.rootCause;
    const investigationNotes =
      (row.investigationNotes || '').trim() || derived.investigationNotes;
    const resolutionNotes =
      (row.resolutionNotes || '').trim() || derived.resolutionNotes;
    const { durationMinutes, durationLabel } = this.formatDuration(
      row.startedAt,
      row.resolvedAt,
    );
    return {
      id: row.id,
      modelId: row.modelId,
      serviceId: row.serviceId || row.modelId,
      fingerprint: row.fingerprint || '',
      modelName: row.modelName,
      title: row.title,
      description: row.description,
      severity,
      severityLabel: this.severityLabel(severity),
      impactLevel: severity,
      impactLevelLabel: this.severityLabel(severity),
      status,
      statusLabel: this.statusLabel(status),
      statusLabelZh: this.statusLabelZh(status),
      recoveryStatus: this.statusLabelZh(status),
      affectedFeature: row.affectedFeature,
      affectedFeatureLabel:
        row.affectedFeature === 'chat'
          ? '聊天生成'
          : row.affectedFeature === 'all'
            ? '全部功能'
            : row.affectedFeature,
      impactScope,
      impactScopeLabel: this.impactScopeLabel(impactScope),
      userMessage: row.userMessage,
      rootCause,
      rootCauseSummary: rootCause ? `问题定位：${rootCause}` : '',
      investigationNotes,
      resolutionNotes,
      source: row.source,
      startedAt: row.startedAt,
      resolvedAt: row.resolvedAt,
      endedAt: row.resolvedAt,
      durationMinutes,
      durationLabel,
      updatedAt: row.updatedAt,
      createdAt: row.createdAt,
    };
  }

  async listActive() {
    const rows = await this.prisma.incidentEvent.findMany({
      where: { status: { in: [...ACTIVE_STATUSES] } },
      orderBy: { startedAt: 'desc' },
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

  async publicAlerts() {
    const active = await this.listActive();
    return {
      hasAlert: active.length > 0,
      count: active.length,
      items: active.map((a) => ({
        id: a.id,
        title: a.title,
        message: a.userMessage || `${a.title}（${a.severityLabel}）`,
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