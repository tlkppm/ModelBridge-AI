import {
  Injectable,
  BadRequestException,
  Logger,
  HttpException,
  HttpStatus,
  Inject,
  forwardRef,
} from '@nestjs/common';
import axios, { AxiosError } from 'axios';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';
import { ProvidersService } from '../providers/providers.service';
import { ApiKeysService } from '../api-keys/api-keys.service';
import { PlansService } from '../plans/plans.service';
import { AiCacheService } from '../ai-cache/ai-cache.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { ApiKeyUser } from '../common/guards/api-key.guard';
import { ProtocolService } from '../protocol/protocol.service';
import {
  extractErrorMessage,
  inspectSseChunkForError,
  inspectUpstreamResponse,
} from './upstream-error';
import { classifyErrorType } from '../health-monitor/response-analyzer';

export interface ChatMessage {
  role: string;
  content: string | unknown;
}

export interface ChatCompletionDto {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
  stream?: boolean;
  tools?: unknown;
  tool_choice?: unknown;
  response_format?: unknown;
  [key: string]: unknown;
}

@Injectable()
export class ProxyService {
  private readonly logger = new Logger(ProxyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly providers: ProvidersService,
    private readonly apiKeys: ApiKeysService,
    private readonly plans: PlansService,
    private readonly aiCache: AiCacheService,
    private readonly analytics: AnalyticsService,
    @Inject(forwardRef(() => ProtocolService))
    private readonly protocol: ProtocolService,
  ) {}

  billingModeOf(user: ApiKeyUser): 'PLAN' | 'BALANCE' {
    return user.billingMode === 'PLAN' ? 'PLAN' : 'BALANCE';
  }

  /** 协议端点共用的计费/权限预检 */
  async ensureBillingAccess(user: ApiKeyUser, modelName: string) {
    const mode = this.billingModeOf(user);
    if (mode === 'BALANCE' && user.balance <= 0) {
      throw new HttpException(
        {
          error: {
            message: '余额不足，请充值',
            type: 'insufficient_quota',
            code: 402,
          },
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
    const model = await this.providers.pickByModelName(modelName);
    const access = await this.plans.assertAccess(user.id, model.id, model.name, {
      billingMode: mode,
      workspaceId: user.workspaceId,
    });
    return { model, access, billingMode: mode };
  }

  /** 非 chat 协议调用后的用量记录 */
  async recordProtocolUsage(params: {
    user: ApiKeyUser;
    model: {
      id: string;
      name: string;
      inputPrice?: number;
      outputPrice?: number;
      price?: number;
      provider?: { name?: string };
    };
    modelName: string;
    promptTokens: number;
    completionTokens: number;
    ip: string;
    protocol: string;
    costMultiplier?: number;
  }) {
    const mode = this.billingModeOf(params.user);
    const access = await this.plans.assertAccess(
      params.user.id,
      params.model.id,
      params.model.name,
      {
        billingMode: mode,
        skipQuota: true,
        workspaceId: params.user.workspaceId,
      },
    );
    const total = Math.max(0, params.promptTokens + params.completionTokens);
    const cost = this.calcCost(
      params.promptTokens,
      params.completionTokens,
      params.model.inputPrice || 0,
      params.model.outputPrice || params.model.price || 0,
    );

    await this.chargeAndLog({
      userId: params.user.id,
      apiKeyId: params.user.apiKeyId,
      modelId: params.model.id,
      modelName: params.modelName,
      providerName: `${params.model.provider?.name || 'upstream'} (${params.protocol})`,
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      totalTokens: total,
      cost: Math.round(cost * (params.costMultiplier || 1) * 1_000_000) / 1_000_000,
      latencyMs: 0,
      statusCode: 200,
      success: true,
      ip: params.ip,
      stream: false,
      planId: access.planId,
      billingMode: mode,
      workspaceId: params.user.workspaceId || access.workspaceId,
    });
  }

  /**
   * OpenAI 兼容 chat/completions 转发
   * 流程：计费模式 → 模型 → 缓存 → 套餐/余额 → 协议适配+Prompt 注入 → 上游
   */
  async chatCompletions(
    user: ApiKeyUser,
    body: ChatCompletionDto,
    ip: string,
    res: Response,
  ) {
    if (!body?.model || !Array.isArray(body.messages) || body.messages.length === 0) {
      throw new BadRequestException('model 与 messages 为必填');
    }

    const billingMode = this.billingModeOf(user);
    if (billingMode === 'BALANCE' && user.balance <= 0) {
      throw new HttpException(
        {
          error: {
            message: '余额不足，请充值',
            type: 'insufficient_quota',
            code: 402,
          },
        },
        HttpStatus.PAYMENT_REQUIRED,
      );
    }

    const model = await this.providers.pickByModelName(body.model);
    const provider = model.provider;
    const healthHint =
      (model as { healthHint?: { status?: string; message?: string } | null })
        .healthHint || null;
    const stream = Boolean(body.stream);
    const started = Date.now();

    // —— 缓存查找（按 user + apiKey + model 隔离）——
    const cacheLookup = await this.aiCache.lookup({
      userId: user.id,
      apiKeyId: user.apiKeyId,
      modelId: model.id,
      modelName: model.name,
      body,
    });

    // 缓存命中：按套餐缓存计费策略
    if (cacheLookup.hit && cacheLookup.entry) {
      const planAccess = await this.plans.assertAccess(
        user.id,
        model.id,
        model.name,
        { skipQuota: true, billingMode, workspaceId: user.workspaceId },
      );
      const cacheBilling = (planAccess as any).cacheBilling || (planAccess.cacheHitFree ? 'FREE_ON_HIT' : 'NORMAL');
      const cacheDiscount = Math.min(1, Math.max(0, Number((planAccess as any).cacheDiscount ?? 0.5)));
      const freeQuota = cacheBilling === 'FREE_ON_HIT';
      const needQuotaCheck = billingMode === 'PLAN' && cacheBilling !== 'FREE_ON_HIT';
      if (needQuotaCheck) {
        await this.plans.assertAccess(user.id, model.id, model.name, {
          billingMode,
          workspaceId: user.workspaceId,
        });
      }

      const latencyMs = Date.now() - started;
      let responseData: Record<string, unknown>;
      try {
        responseData = JSON.parse(cacheLookup.entry.responseBody) as Record<
          string,
          unknown
        >;
      } catch {
        responseData = { error: { message: 'Invalid cache payload' } };
      }

      responseData.cache_hit = true;
      responseData.saved_tokens = cacheLookup.entry.totalTokens;
      responseData.saved_cost = cacheLookup.entry.unitCost;

      const unitCost = Number(cacheLookup.entry.unitCost || 0);
      const chargeCost =
        freeQuota
          ? 0
          : cacheBilling === 'DISCOUNT_ON_HIT'
            ? unitCost * cacheDiscount
            : unitCost;

      await this.chargeAndLog({
        userId: user.id,
        apiKeyId: user.apiKeyId,
        modelId: model.id,
        modelName: body.model,
        providerName: provider.name + ' (cache)',
        promptTokens: cacheLookup.entry.promptTokens,
        completionTokens: cacheLookup.entry.completionTokens,
        totalTokens: cacheLookup.entry.totalTokens,
        cost: chargeCost,
        latencyMs,
        statusCode: 200,
        success: true,
        ip,
        stream: false,
        planId: freeQuota ? undefined : planAccess.planId,
        skipPlanUsage: freeQuota,
        billingMode,
        workspaceId: user.workspaceId || planAccess.workspaceId,
        messages: body.messages,
      });

      res.setHeader('X-Cache', 'HIT');
      res.setHeader('X-Cache-Key', cacheLookup.cacheKey.slice(0, 48));
      res.setHeader('X-Cache-Saved-Tokens', String(cacheLookup.entry.totalTokens));
      res.setHeader('X-Cache-Billing', cacheBilling);

      if (stream) {
        // 命中时用 SSE 回放完整内容
        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.flushHeaders?.();
        const content =
          (responseData as { choices?: Array<{ message?: { content?: string } }> })
            ?.choices?.[0]?.message?.content || '';
        res.write(
          `data: ${JSON.stringify({
            id: `cache-${cacheLookup.entry.id}`,
            object: 'chat.completion.chunk',
            model: body.model,
            choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }],
            cache_hit: true,
            saved_tokens: cacheLookup.entry.totalTokens,
          })}\n\n`,
        );
        res.write(
          `data: ${JSON.stringify({
            id: `cache-${cacheLookup.entry.id}`,
            object: 'chat.completion.chunk',
            model: body.model,
            choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
            cache_hit: true,
          })}\n\n`,
        );
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }

      res.status(200).json(responseData);
      return;
    }

    // 未命中：完整计费校验 + 协议适配（System Prompt 注入）
    const planAccess = await this.plans.assertAccess(
      user.id,
      model.id,
      model.name,
      { billingMode, workspaceId: user.workspaceId },
    );

    const built = await this.protocol.buildChatUpstream({
      modelName: body.model,
      messages: body.messages as any,
      temperature: body.temperature,
      max_tokens: body.max_tokens,
      stream,
      tools: body.tools,
      tool_choice: body.tool_choice,
      response_format: body.response_format,
      extra: {
        top_p: body.top_p,
      },
    });

    // 优先使用协议层选中的模型/Key（可能已故障转移）
    const resolvedModel = built.model;
    const resolvedProvider = resolvedModel.provider;
    const upstreamUrl = built.url;
    const payload = built.body as Record<string, unknown>;

    try {
      if (stream) {
        await this.handleStream(
          user,
          resolvedModel,
          resolvedProvider.name,
          upstreamUrl,
          // anthropic/gemini 可能不走 Bearer；stream 路径仍用 apiKey header 集合
          resolvedProvider.apiKey,
          payload,
          ip,
          started,
          res,
          planAccess.planId,
          {
            cacheKey: cacheLookup.cacheKey,
            requestHash: cacheLookup.requestHash,
            cacheType: cacheLookup.cacheType,
            skipStore: Boolean(cacheLookup.skipped),
          },
          billingMode,
          built.headers,
          user.workspaceId || planAccess.workspaceId,
        );
        return;
      }

      const upstream = await axios.post(upstreamUrl, payload, {
        headers: built.headers,
        timeout: 120000,
        validateStatus: () => true,
      });

      const latencyMs = Date.now() - started;

      // HTTP 状态 + body 业务错误（第三方常 200 + error）
      const inspected = inspectUpstreamResponse(
        upstream.status,
        upstream.data,
        'chat',
      );
      if (inspected.isError) {
        this.logger.warn(
          `Upstream business error [${inspected.statusCode}]: ${inspected.message}`,
        );
        const errorType = classifyErrorType(
          inspected.raw ?? upstream.data,
          inspected.statusCode,
        );
        await this.writeLog({
          userId: user.id,
          apiKeyId: user.apiKeyId,
          model: body.model,
          providerName: resolvedProvider.name,
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          cost: 0,
          latencyMs,
          statusCode: inspected.statusCode,
          success: false,
          responseValid: false,
          errorType,
          providerStatus: errorType || 'upstream_error',
          errorMessage: inspected.message.slice(0, 500),
          ip,
          stream: false,
        });
        res.status(inspected.statusCode).json(
          this.friendlyUpstreamError(
            inspected.raw ?? upstream.data,
            healthHint,
            body.model,
          ),
        );
        return;
      }

      const usage = (upstream.data?.usage || {}) as {
        prompt_tokens?: number;
        completion_tokens?: number;
        total_tokens?: number;
      };
      const promptTokens = usage.prompt_tokens || this.estimateTokens(body.messages);
      const completionTokens =
        usage.completion_tokens ||
        this.estimateTextTokens(
          upstream.data?.choices?.[0]?.message?.content || '',
        );
      const totalTokens =
        usage.total_tokens || promptTokens + completionTokens;

      const cost = this.calcCost(
        promptTokens,
        completionTokens,
        model.inputPrice,
        model.outputPrice || model.price,
      );

      // 写入完整响应缓存（非短请求跳过）
      if (!cacheLookup.skipped && upstream.data) {
        await this.aiCache.store({
          userId: user.id,
          apiKeyId: user.apiKeyId,
          modelId: model.id,
          modelName: model.name,
          cacheKey: cacheLookup.cacheKey,
          requestHash: cacheLookup.requestHash,
          cacheType: cacheLookup.cacheType,
          conversationId:
            typeof body.conversation_id === 'string'
              ? body.conversation_id
              : typeof body.conversationId === 'string'
                ? String(body.conversationId)
                : '',
          requestBody: {
            model: body.model,
            messages: body.messages,
            temperature: body.temperature,
            top_p: body.top_p,
            max_tokens: body.max_tokens,
          },
          responseBody: upstream.data,
          promptTokens,
          completionTokens,
          totalTokens,
          unitCost: cost,
        });
      }

      await this.chargeAndLog({
        userId: user.id,
        apiKeyId: user.apiKeyId,
        modelId: model.id,
        modelName: body.model,
        providerName: provider.name,
        promptTokens,
        completionTokens,
        totalTokens,
        cost: cost,
        latencyMs,
        statusCode: 200,
        success: true,
        responseValid: true,
        providerStatus: 'ok',
        errorType: '',
        ip,
        stream: false,
        planId: planAccess.planId,
        billingMode,
        workspaceId: user.workspaceId || planAccess.workspaceId,
        messages: body.messages,
      });

      res.setHeader('X-Cache', 'MISS');
      if (cacheLookup.skipped) {
        res.setHeader('X-Cache-Skip', cacheLookup.skipReason || 'skipped');
      }
      const payloadOut =
        typeof upstream.data === 'object' && upstream.data
          ? { ...upstream.data, cache_hit: false }
          : upstream.data;
      res.status(200).json(payloadOut);
    } catch (err: unknown) {
      const latencyMs = Date.now() - started;
      const message =
        err instanceof AxiosError
          ? err.message
          : err instanceof Error
            ? err.message
            : String(err);

      await this.writeLog({
        userId: user.id,
        apiKeyId: user.apiKeyId,
        model: body.model,
        providerName: provider.name,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        cost: 0,
        latencyMs,
        statusCode: 502,
        success: false,
        responseValid: false,
        errorType: /timeout|ECONNABORTED|ETIMEDOUT/i.test(message)
          ? 'timeout'
          : 'network_error',
        providerStatus: 'network_error',
        errorMessage: message.slice(0, 500),
        ip,
        stream,
      });

      this.logger.error(`Upstream error: ${message}`);
      const tip = healthHint?.message
        ? ` ${healthHint.message}`
        : ' 若持续失败请查看状态页 /status';
      throw new HttpException(
        {
          error: {
            message: `上游请求失败: ${message}。${tip}`,
            status: healthHint?.status || 'degraded',
            type: 'upstream_error',
            code: 502,
            status_page: '/status',
            model_health: healthHint?.status || null,
          },
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  /** 流式转发 SSE */
  private async handleStream(
    user: ApiKeyUser,
    model: {
      id: string;
      name: string;
      inputPrice: number;
      outputPrice: number;
      price: number;
    },
    providerName: string,
    url: string,
    apiKey: string,
    payload: Record<string, unknown>,
    ip: string,
    started: number,
    res: Response,
    planId?: string,
    cacheMeta?: {
      cacheKey: string;
      requestHash: string;
      cacheType: 'FULL' | 'PROMPT' | 'CONVERSATION';
      skipStore?: boolean;
    },
    billingMode: 'PLAN' | 'BALANCE' = 'BALANCE',
    headers?: Record<string, string>,
    workspaceId?: string | null,
  ) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.setHeader('X-Cache', 'MISS');
    res.flushHeaders?.();

    let completionText = '';
    let statusCode = 200;
    let success = true;
    let errorMessage = '';

    try {
      const upstream = await axios.post(url, payload, {
        headers: headers || {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        responseType: 'stream',
        timeout: 300000,
        validateStatus: () => true,
      });

      statusCode = upstream.status;
      const contentType = String(
        upstream.headers?.['content-type'] || '',
      ).toLowerCase();

      // 非 SSE 的 JSON 错误（含 HTTP 200 body error）
      if (
        upstream.status >= 400 ||
        (contentType.includes('application/json') &&
          !contentType.includes('event-stream') &&
          !contentType.includes('text/event-stream'))
      ) {
        let errBody = '';
        for await (const chunk of upstream.data) {
          errBody += chunk.toString();
        }
        let parsed: unknown = errBody;
        try {
          parsed = errBody ? JSON.parse(errBody) : errBody;
        } catch {
          parsed = errBody;
        }
        const hit = inspectUpstreamResponse(
          upstream.status >= 400 ? upstream.status : 200,
          parsed,
          'chat',
        );
        // 本分支即非流式/错误路径：禁止记成功、禁止扣费
        success = false;
        statusCode = hit.isError
          ? hit.statusCode
          : upstream.status >= 400
            ? upstream.status
            : 502;
        errorMessage =
          (hit.isError && hit.message) ||
          extractErrorMessage(parsed) ||
          errBody.slice(0, 500) ||
          'upstream error';
        res.write(
          `data: ${JSON.stringify({
            error: {
              message: errorMessage,
              type: (hit.isError && hit.type) || 'upstream_error',
              code: (hit.isError && hit.code) || statusCode,
            },
          })}\n\n`,
        );
        res.write('data: [DONE]\n\n');
        res.end();
      } else {
        await new Promise<void>((resolve, reject) => {
          upstream.data.on('data', (chunk: Buffer) => {
            const text = chunk.toString();
            // SSE 中也可能夹带 error 事件
            const sseErr = inspectSseChunkForError(text);
            if (sseErr) {
              success = false;
              statusCode = sseErr.statusCode;
              errorMessage = sseErr.message;
            }
            res.write(text);
            const lines = text.split('\n');
            for (const line of lines) {
              if (!line.startsWith('data:')) continue;
              const data = line.slice(5).trim();
              if (!data || data === '[DONE]') continue;
              try {
                const json = JSON.parse(data);
                const delta = json?.choices?.[0]?.delta?.content;
                if (typeof delta === 'string') completionText += delta;
              } catch {
                // ignore
              }
            }
          });
          upstream.data.on('end', () => resolve());
          upstream.data.on('error', (e: Error) => reject(e));
        });
        res.end();
      }
    } catch (e: unknown) {
      success = false;
      statusCode = 502;
      errorMessage = e instanceof Error ? e.message : String(e);
      if (!res.headersSent) {
        res.status(502);
      }
      res.write(
        `data: ${JSON.stringify({
          error: { message: errorMessage, type: 'upstream_error' },
        })}\n\n`,
      );
      res.write('data: [DONE]\n\n');
      res.end();
    }

    const latencyMs = Date.now() - started;
    const msgList = (payload.messages as ChatMessage[]) || [];
    const promptTokens = this.estimateTokens(msgList);
    const completionTokens = this.estimateTextTokens(completionText);
    const totalTokens = promptTokens + completionTokens;
    const rawCost = success
      ? this.calcCost(
          promptTokens,
          completionTokens,
          model.inputPrice,
          model.outputPrice || model.price,
        )
      : 0;
    // 用户侧始终记消费金额（AI Credit）；仅 BALANCE 模式扣账户余额
    const cost = rawCost;

    // 流式成功后也可落盘完整响应缓存（便于下次非流/流命中）
    if (success && cacheMeta && !cacheMeta.skipStore && completionText) {
      const fakeResponse = {
        id: `chatcmpl-stream-cache`,
        object: 'chat.completion',
        model: model.name,
        choices: [
          {
            index: 0,
            message: { role: 'assistant', content: completionText },
            finish_reason: 'stop',
          },
        ],
        usage: {
          prompt_tokens: promptTokens,
          completion_tokens: completionTokens,
          total_tokens: totalTokens,
        },
      };
      await this.aiCache.store({
        userId: user.id,
        apiKeyId: user.apiKeyId,
        modelId: model.id,
        modelName: model.name,
        cacheKey: cacheMeta.cacheKey,
        requestHash: cacheMeta.requestHash,
        cacheType: cacheMeta.cacheType,
        requestBody: {
          model: payload.model,
          messages: payload.messages,
          temperature: payload.temperature,
          top_p: payload.top_p,
          max_tokens: payload.max_tokens,
        },
        responseBody: fakeResponse,
        promptTokens,
        completionTokens,
        totalTokens,
        unitCost: cost,
      });
    }

    const streamErrorType = success
      ? ''
      : classifyErrorType({ error: { message: errorMessage } }, statusCode) ||
        'upstream_error';
    await this.chargeAndLog({
      userId: user.id,
      apiKeyId: user.apiKeyId,
      modelId: model.id,
      modelName: model.name,
      providerName,
      promptTokens,
      completionTokens,
      totalTokens,
      cost,
      latencyMs,
      statusCode,
      success,
      responseValid: success && completionText.length >= 0 ? success : false,
      providerStatus: success ? 'ok' : streamErrorType,
      errorType: streamErrorType,
      errorMessage,
      ip,
      stream: true,
      planId,
      billingMode,
      workspaceId: workspaceId || user.workspaceId,
      messages: msgList,
    });
  }

  /**
   * 上游错误包装：附健康提示与状态页入口
   * 保留原始 message / type / code，便于第三方联调
   */
  private friendlyUpstreamError(
    upstreamData: unknown,
    healthHint: { status?: string; message?: string } | null,
    modelName: string,
  ) {
    const tip = healthHint?.message || '';
    const inspected = inspectUpstreamResponse(200, upstreamData, 'generic');
    const baseMsg = inspected.isError
      ? inspected.message
      : extractErrorMessage(upstreamData) ||
        `模型「${modelName}」上游请求失败`;

    if (
      typeof upstreamData === 'object' &&
      upstreamData !== null &&
      'error' in upstreamData
    ) {
      const err = (upstreamData as { error: Record<string, unknown> }).error;
      return {
        error: {
          ...(typeof err === 'object' && err ? err : { raw: err }),
          message: tip ? `${baseMsg}。${tip}` : baseMsg,
          status: healthHint?.status || 'error',
          status_page: '/status',
          model_health: healthHint?.status || null,
          model: modelName,
        },
      };
    }

    return {
      error: {
        message: tip ? `${baseMsg}。${tip}` : baseMsg,
        status: healthHint?.status || 'error',
        type:
          (inspected.isError && inspected.type) || 'upstream_error',
        code: (inspected.isError && inspected.code) || 'upstream_error',
        status_page: '/status',
        model_health: healthHint?.status || null,
        model: modelName,
        upstream: upstreamData,
      },
    };
  }

  /** 价格单位：$/1M tokens */
  calcCost(
    promptTokens: number,
    completionTokens: number,
    inputPrice: number,
    outputPrice: number,
  ): number {
    const cost =
      (promptTokens / 1_000_000) * inputPrice +
      (completionTokens / 1_000_000) * outputPrice;
    return Math.round(cost * 1_000_000) / 1_000_000;
  }

  private estimateTokens(messages: ChatMessage[]): number {
    const text = messages
      .map((m) =>
        typeof m.content === 'string' ? m.content : JSON.stringify(m.content),
      )
      .join('\n');
    return this.estimateTextTokens(text);
  }

  /** 粗略估算：中文约 1.5 字/token，英文约 4 字符/token */
  private estimateTextTokens(text: string): number {
    if (!text) return 0;
    const cn = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    const rest = text.length - cn;
    return Math.max(1, Math.ceil(cn / 1.5 + rest / 4));
  }

  private async chargeAndLog(params: {
    userId: string;
    apiKeyId: string;
    modelId?: string;
    modelName: string;
    providerName: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cost: number;
    latencyMs: number;
    statusCode: number;
    success: boolean;
    responseValid?: boolean;
    providerStatus?: string;
    errorType?: string;
    errorMessage?: string;
    ip: string;
    stream: boolean;
    planId?: string;
    skipPlanUsage?: boolean;
    billingMode?: 'PLAN' | 'BALANCE';
    workspaceId?: string | null;
    /** 仅用于匿名分析，不落库原文 */
    messages?: ChatMessage[];
  }) {
    let balanceAfter: number | null = null;
    let chargedFromBalance = 0;
    let chargedFromCredit = 0;

    if (params.success && params.cost > 0) {
      const mode = params.billingMode || 'BALANCE';
      if (mode === 'BALANCE') {
        const result = await this.debitBalance({
          userId: params.userId,
          amount: params.cost,
          modelName: params.modelName,
          promptTokens: params.promptTokens,
          completionTokens: params.completionTokens,
        });
        chargedFromBalance = params.cost;
        balanceAfter = result.afterBalance;
      } else {
        const split = await this.splitPlanCreditAndBalance({
          userId: params.userId,
          planId: params.planId,
          cost: params.cost,
        });
        chargedFromCredit = split.creditPart;
        chargedFromBalance = split.balancePart;
        if (split.balancePart > 0) {
          const result = await this.debitBalance({
            userId: params.userId,
            amount: split.balancePart,
            modelName: params.modelName,
            promptTokens: params.promptTokens,
            completionTokens: params.completionTokens,
            note: `plan_credit_overflow credit=${split.creditPart.toFixed(6)}`,
          });
          balanceAfter = result.afterBalance;
        } else {
          const user = await this.prisma.user.findUnique({
            where: { id: params.userId },
            select: { balance: true },
          });
          balanceAfter = Number(user?.balance || 0);
        }
      }
    }

    if (params.apiKeyId) {
      await this.apiKeys.touch(params.apiKeyId);
    }
    await this.writeLog({
      userId: params.userId,
      apiKeyId: params.apiKeyId,
      model: params.modelName,
      providerName: params.providerName,
      promptTokens: params.promptTokens,
      completionTokens: params.completionTokens,
      totalTokens: params.totalTokens,
      cost: params.cost,
      latencyMs: params.latencyMs,
      statusCode: params.statusCode,
      success: params.success,
      responseValid: params.responseValid ?? params.success,
      providerStatus: params.providerStatus,
      errorType: params.errorType,
      errorMessage: params.errorMessage || '',
      ip: params.ip,
      stream: params.stream,
    });

    if (params.success && params.planId && !params.skipPlanUsage) {
      await this.plans.recordUsage({
        userId: params.userId,
        planId: params.planId,
        modelId: params.modelId,
        modelName: params.modelName,
        tokens: params.totalTokens,
        durationMs: params.latencyMs,
        cost: params.cost,
        workspaceId: params.workspaceId,
      });
    }

    if (params.success && params.messages?.length) {
      void this.analytics.collectAnonymous({
        userId: params.userId,
        modelId: params.modelId,
        modelName: params.modelName,
        messages: params.messages,
        tokens: params.totalTokens,
        latencyMs: params.latencyMs,
        stream: params.stream,
      });
    }

    return {
      balanceAfter,
      chargedFromBalance,
      chargedFromCredit,
    };
  }

  private async splitPlanCreditAndBalance(params: {
    userId: string;
    planId?: string;
    cost: number;
  }) {
    const cost = Math.max(0, Number(params.cost || 0));
    if (cost <= 0) return { creditPart: 0, balancePart: 0 };

    let creditLimit = 0;
    let creditEnabled = false;
    let periodFrom = new Date();
    periodFrom.setUTCDate(1);
    periodFrom.setUTCHours(0, 0, 0, 0);

    if (params.planId) {
      const plan = await this.prisma.plan.findUnique({
        where: { id: params.planId },
        include: { quotaItems: true, limits: true },
      });
      if (plan) {
        const limitRow = (plan.limits || []).find(
          (q) => q.limitType === 'CREDIT' && q.enabled,
        );
        if (limitRow) {
          creditEnabled = true;
          creditLimit = Math.max(0, Number(limitRow.value || 0));
          if (limitRow.resetType === 'monthly' || !limitRow.resetType) {
            const d = Number(String(limitRow.resetTime || '1').match(/\d+/)?.[0] || 1);
            const now = new Date();
            periodFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(d, 28), 0, 0, 0, 0));
            if (now < periodFrom) {
              periodFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, Math.min(d, 28), 0, 0, 0, 0));
            }
          } else if (limitRow.startAt) {
            periodFrom = new Date(limitRow.startAt);
          }
        } else {
          const row = (plan.quotaItems || []).find((q) => q.quotaType === 'CREDIT');
          if (row?.enabled) {
            creditEnabled = true;
            creditLimit = Math.max(0, Number(row.limitValue || 0));
          } else if (!plan.quotaItems?.length && Number(plan.monthlyCredit || 0) > 0) {
            creditEnabled = true;
            creditLimit = Number(plan.monthlyCredit || 0);
          }
        }
      }
    }

    if (!creditEnabled) {
      return { creditPart: 0, balancePart: cost };
    }
    if (creditLimit <= 0) {
      return { creditPart: cost, balancePart: 0 };
    }

    const spent = await this.prisma.usageLog.aggregate({
      where: {
        userId: params.userId,
        success: true,
        createdAt: { gte: periodFrom },
      },
      _sum: { cost: true },
    });
    const used = Number(spent._sum.cost || 0);
    const remainingCredit = Math.max(0, creditLimit - used);
    const creditPart = Math.min(cost, remainingCredit);
    const balancePart = Math.max(0, cost - creditPart);
    return { creditPart, balancePart };
  }

  private async debitBalance(params: {
    userId: string;
    amount: number;
    modelName: string;
    promptTokens: number;
    completionTokens: number;
    note?: string;
  }) {
    const amount = Math.max(0, Number(params.amount || 0));
    if (amount <= 0) {
      const u = await this.prisma.user.findUnique({
        where: { id: params.userId },
        select: { balance: true },
      });
      return { afterBalance: Number(u?.balance || 0) };
    }

    return this.prisma.$transaction(async (tx) => {
      const locked = await tx.user.findUnique({
        where: { id: params.userId },
        select: { balance: true },
      });
      if (!locked) {
        throw new HttpException(
          {
            error: {
              message: '用户不存在',
              type: 'invalid_request_error',
              code: 404,
            },
          },
          HttpStatus.NOT_FOUND,
        );
      }
      const before = Number(locked.balance || 0);
      if (before + 1e-12 < amount) {
        throw new HttpException(
          {
            error: {
              message: '余额不足，请充值',
              type: 'insufficient_quota',
              code: 402,
            },
          },
          HttpStatus.PAYMENT_REQUIRED,
        );
      }
      const after = Math.round((before - amount) * 1_000_000) / 1_000_000;
      await tx.user.update({
        where: { id: params.userId },
        data: { balance: after },
      });
      await tx.balanceTransaction.create({
        data: {
          userId: params.userId,
          type: 'consume',
          amount: -amount,
          beforeBalance: before,
          afterBalance: after,
          description: [
            `模型 ${params.modelName}`,
            `输入 ${params.promptTokens} Token`,
            `输出 ${params.completionTokens} Token`,
            `成本 $${amount.toFixed(6)}`,
            `余额 $${after.toFixed(6)}`,
            params.note || '',
          ]
            .filter(Boolean)
            .join(' · '),
        },
      });
      return { afterBalance: after };
    });
  }

  private writeLog(data: {
    userId: string;
    apiKeyId: string | null;
    model: string;
    providerName: string;
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
    cost: number;
    latencyMs: number;
    statusCode: number;
    success: boolean;
    errorMessage: string;
    ip: string;
    stream: boolean;
    responseValid?: boolean;
    providerStatus?: string;
    errorType?: string;
    healthScore?: number;
  }) {
    const responseValid = data.responseValid ?? data.success;
    const errorType =
      data.errorType ||
      (data.success
        ? ''
        : /timeout|ECONNABORTED|ETIMEDOUT/i.test(data.errorMessage)
          ? 'timeout'
          : data.statusCode >= 500
            ? 'server_error'
            : 'upstream_error');
    // 单次请求健康分：有效成功优先，失败按错误类型降分
    const healthScore =
      data.healthScore ??
      (responseValid
        ? data.latencyMs <= 800
          ? 95
          : data.latencyMs <= 2000
            ? 88
            : data.latencyMs <= 5000
              ? 75
              : 60
        : errorType === 'rate_limit'
          ? 45
          : errorType === 'invalid_api_key' || errorType === 'insufficient_quota'
            ? 15
            : 25);

    return this.prisma.usageLog.create({
      data: {
        userId: data.userId,
        apiKeyId: data.apiKeyId,
        model: data.model,
        providerName: data.providerName,
        promptTokens: data.promptTokens,
        completionTokens: data.completionTokens,
        totalTokens: data.totalTokens,
        cost: data.cost,
        latencyMs: data.latencyMs,
        statusCode: data.statusCode,
        success: data.success,
        errorMessage: data.errorMessage,
        ip: data.ip,
        stream: data.stream,
        responseValid,
        providerStatus:
          data.providerStatus || (responseValid ? 'ok' : errorType || 'error'),
        errorType,
        healthScore,
      },
    });
  }
}