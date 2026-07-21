import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import axios from 'axios';
import { ProvidersService } from '../providers/providers.service';
import {
  extractSystemFromMessages,
  hasVisionInput,
  normalizeMessages,
  toAnthropicPayload,
  toGeminiPayload,
  toOpenAiMessages,
  UnifiedMessage,
} from './message-format';
import { PromptService } from './prompt.service';
import { CapabilitiesService } from './capabilities.service';

export type ProtocolKind =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'azure'
  | 'ollama'
  | 'openai_compatible'
  | 'custom';

@Injectable()
export class ProtocolService {
  private readonly logger = new Logger(ProtocolService.name);

  constructor(
    private readonly providers: ProvidersService,
    private readonly prompts: PromptService,
    private readonly capabilities: CapabilitiesService,
  ) {}

  resolveProtocol(model: {
    protocol?: string | null;
    brand?: string | null;
    provider?: { brand?: string | null; name?: string | null };
  }): ProtocolKind {
    const p = (model.protocol || '').toLowerCase();
    if (
      p === 'openai' ||
      p === 'anthropic' ||
      p === 'gemini' ||
      p === 'azure' ||
      p === 'ollama' ||
      p === 'openai_compatible' ||
      p === 'custom'
    ) {
      return p;
    }
    const brand = (
      model.brand ||
      model.provider?.brand ||
      model.provider?.name ||
      ''
    ).toLowerCase();
    if (brand.includes('anthropic') || brand.includes('claude')) return 'anthropic';
    if (brand.includes('gemini') || brand.includes('google')) return 'gemini';
    if (brand.includes('azure')) return 'azure';
    if (brand.includes('ollama')) return 'ollama';
    if (brand.includes('openai')) return 'openai';
    return 'openai_compatible';
  }

  /** 按协议组装上游 chat 请求 */
  async buildChatUpstream(params: {
    modelName: string;
    messages: Array<{ role: string; content: unknown; [k: string]: unknown }>;
    temperature?: number;
    max_tokens?: number;
    stream?: boolean;
    tools?: unknown;
    tool_choice?: unknown;
    response_format?: unknown;
    extra?: Record<string, unknown>;
  }) {
    const picked = await this.providers.pickByModelName(params.modelName);
    const protocol = this.resolveProtocol(picked as any);
    const caps = await this.capabilities.getOrDefault(picked.id);

    const unified = normalizeMessages(params.messages);
    if (hasVisionInput(unified) && !caps.vision) {
      throw new BadRequestException({
        error: {
          message: `模型「${picked.displayName}」不支持视觉输入，请切换 Vision 模型`,
          code: 'capability_mismatch',
          type: 'invalid_request_error',
        },
      });
    }

    const injected = await this.prompts.injectSystemMessages(picked.id, unified);
    const base = picked.provider.baseUrl.replace(/\/$/, '');
    const apiKey = picked.provider.apiKey;

    if (protocol === 'anthropic') {
      const { system, rest } = extractSystemFromMessages(injected.messages);
      const body = toAnthropicPayload({
        model: picked.name,
        messages: rest,
        system,
        max_tokens: params.max_tokens || picked.maxTokens || 4096,
        temperature: params.temperature,
        stream: params.stream,
        tools: params.tools,
      });
      const headers: Record<string, string> = {
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      };
      return {
        model: picked,
        protocol,
        url: `${base}/messages`,
        headers,
        body,
        promptMeta: injected.meta,
        openaiCompatible: false,
      };
    }

    if (protocol === 'gemini') {
      const { system, rest } = extractSystemFromMessages(injected.messages);
      const body = toGeminiPayload({
        messages: rest,
        system,
        temperature: params.temperature,
        max_tokens: params.max_tokens || picked.maxTokens,
        tools: params.tools,
      });
      const url = `${base}/models/${encodeURIComponent(picked.name)}:generateContent`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
        'x-goog-api-key': apiKey,
      };
      return {
        model: picked,
        protocol,
        url: params.stream
          ? url.replace('generateContent', 'streamGenerateContent')
          : url,
        headers,
        body,
        promptMeta: injected.meta,
        openaiCompatible: false,
      };
    }

    const messages = toOpenAiMessages(injected.messages);
    const body = {
      model: picked.name,
      messages,
      temperature: params.temperature,
      max_tokens: params.max_tokens,
      stream: params.stream,
      tools: params.tools,
      tool_choice: params.tool_choice,
      response_format: params.response_format,
      ...(params.extra || {}),
    };

    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    if (protocol === 'azure') headers['api-key'] = apiKey;

    return {
      model: picked,
      protocol,
      url: `${base}/chat/completions`,
      headers,
      body,
      promptMeta: injected.meta,
      openaiCompatible: true,
    };
  }

  async forwardJson(url: string, headers: Record<string, string>, body: unknown) {
    const res = await axios.post(url, body, {
      headers,
      timeout: 120000,
      validateStatus: () => true,
    });
    return { status: res.status, data: res.data };
  }

  async embeddings(modelName: string, input: string | string[]) {
    const picked = await this.providers.pickByModelName(modelName);
    const caps = await this.capabilities.getOrDefault(picked.id);
    if (!caps.embedding && !/embed/i.test(picked.name)) {
      this.logger.warn(`Model ${picked.name} may not support embedding`);
    }
    const base = picked.provider.baseUrl.replace(/\/$/, '');
    return this.forwardJson(
      `${base}/embeddings`,
      {
        Authorization: `Bearer ${picked.provider.apiKey}`,
        'Content-Type': 'application/json',
      },
      { model: picked.name, input },
    ).then((r) => ({ ...r, model: picked }));
  }

  async imagesGenerations(params: {
    model: string;
    prompt: string;
    size?: string;
    quality?: string;
    style?: string;
    n?: number;
    response_format?: string;
  }) {
    const picked = await this.providers.pickByModelName(params.model);
    const caps = await this.capabilities.getOrDefault(picked.id);
    if (!caps.imageGeneration && !/dall|image|flux|sd/i.test(picked.name)) {
      this.logger.warn(`Model ${picked.name} may not support image generation`);
    }
    const base = picked.provider.baseUrl.replace(/\/$/, '');
    return this.forwardJson(
      `${base}/images/generations`,
      {
        Authorization: `Bearer ${picked.provider.apiKey}`,
        'Content-Type': 'application/json',
      },
      {
        model: picked.name,
        prompt: params.prompt,
        size: params.size || '1024x1024',
        quality: params.quality,
        style: params.style,
        n: params.n || 1,
        response_format: params.response_format || 'url',
      },
    ).then((r) => ({ ...r, model: picked }));
  }

  async audioTranscription(params: {
    model: string;
    file: Buffer;
    filename: string;
    mimeType?: string;
  }) {
    const picked = await this.providers.pickByModelName(params.model);
    const base = picked.provider.baseUrl.replace(/\/$/, '');
    const form = new FormData();
    form.append(
      'file',
      // Node Buffer → Blob：用 Uint8Array 规避 TS DOM 类型冲突
      new Blob([new Uint8Array(params.file)], {
        type: params.mimeType || 'application/octet-stream',
      }),
      params.filename,
    );
    form.append('model', picked.name);
    const res = await axios.post(`${base}/audio/transcriptions`, form, {
      headers: {
        Authorization: `Bearer ${picked.provider.apiKey}`,
      },
      timeout: 180000,
      validateStatus: () => true,
    });
    return { status: res.status, data: res.data, model: picked };
  }

  async audioSpeech(params: {
    model: string;
    input: string;
    voice?: string;
    response_format?: string;
  }) {
    const picked = await this.providers.pickByModelName(params.model);
    const base = picked.provider.baseUrl.replace(/\/$/, '');
    const res = await axios.post(
      `${base}/audio/speech`,
      {
        model: picked.name,
        input: params.input,
        voice: params.voice || 'alloy',
        response_format: params.response_format || 'mp3',
      },
      {
        headers: {
          Authorization: `Bearer ${picked.provider.apiKey}`,
          'Content-Type': 'application/json',
        },
        responseType: 'arraybuffer',
        timeout: 120000,
        validateStatus: () => true,
      },
    );
    return {
      status: res.status,
      data: res.data,
      headers: res.headers as Record<string, string>,
      model: picked,
    };
  }

  async responses(body: Record<string, unknown>) {
    const modelName = String(body.model || '');
    if (!modelName) throw new BadRequestException('model 必填');
    const picked = await this.providers.pickByModelName(modelName);
    const base = picked.provider.baseUrl.replace(/\/$/, '');

    const res = await axios.post(
      `${base}/responses`,
      { ...body, model: picked.name },
      {
        headers: {
          Authorization: `Bearer ${picked.provider.apiKey}`,
          'Content-Type': 'application/json',
        },
        timeout: 120000,
        validateStatus: () => true,
      },
    );
    if (res.status !== 404) {
      return { status: res.status, data: res.data, model: picked };
    }

    const input = body.input;
    let messages: UnifiedMessage[] = [];
    if (typeof input === 'string') {
      messages = [{ role: 'user', content: input }];
    } else if (Array.isArray(body.messages)) {
      messages = normalizeMessages(body.messages as any);
    } else {
      messages = [{ role: 'user', content: JSON.stringify(input ?? '') }];
    }
    const built = await this.buildChatUpstream({
      modelName: picked.name,
      messages: messages as any,
      temperature: body.temperature as number | undefined,
      max_tokens: body.max_output_tokens as number | undefined,
      stream: Boolean(body.stream),
    });
    const chat = await this.forwardJson(built.url, built.headers, built.body);
    return { status: chat.status, data: chat.data, model: picked, degraded: true };
  }

  async anthropicMessages(body: Record<string, unknown>) {
    const modelName = String(body.model || '');
    if (!modelName) throw new BadRequestException('model 必填');

    const system =
      typeof body.system === 'string'
        ? body.system
        : Array.isArray(body.system)
          ? (body.system as any[])
              .map((s) => (typeof s === 'string' ? s : s?.text || ''))
              .join('\n')
          : '';

    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const messages = [
      ...(system ? [{ role: 'system', content: system }] : []),
      ...rawMessages,
    ];

    const built = await this.buildChatUpstream({
      modelName,
      messages: messages as any,
      temperature: body.temperature as number | undefined,
      max_tokens: (body.max_tokens as number) || 4096,
      stream: Boolean(body.stream),
      tools: body.tools,
    });

    const result = await this.forwardJson(built.url, built.headers, built.body);
    if (built.protocol === 'anthropic') {
      return { ...result, model: built.model };
    }

    if (result.status < 400 && result.data?.choices) {
      const text =
        result.data.choices?.[0]?.message?.content ||
        result.data.choices?.[0]?.text ||
        '';
      return {
        status: 200,
        data: {
          id: result.data.id || `msg_${Date.now()}`,
          type: 'message',
          role: 'assistant',
          model: modelName,
          content: [{ type: 'text', text }],
          stop_reason: 'end_turn',
          usage: result.data.usage || {},
        },
        model: built.model,
      };
    }
    return { ...result, model: built.model };
  }

  unifyError(status: number, data: unknown, code = 'upstream_error') {
    const message =
      typeof data === 'object' &&
      data &&
      'error' in (data as object) &&
      typeof (data as any).error?.message === 'string'
        ? (data as any).error.message
        : typeof data === 'string'
          ? data
          : JSON.stringify(data).slice(0, 300);

    throw new HttpException(
      {
        error: {
          message,
          type: code,
          code: status === 503 ? 'model_unavailable' : code,
          status_page: '/status',
        },
      },
      status >= 400 ? status : HttpStatus.BAD_GATEWAY,
    );
  }
}