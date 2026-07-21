/**
 * 第三方上游错误识别
 *
 * 很多网关/中转会 HTTP 200，但 body 内：
 * { "error": { "message": "...", "type": "server_error", "code": "internal_server_error" } }
 *
 * 仅靠 status>=400 会误判为成功 → 错误扣费 / 错误缓存 / 前端显示「无内容」。
 */

export interface UpstreamErrorHit {
  isError: true;
  /** 建议对客户端返回的 HTTP 状态 */
  statusCode: number;
  message: string;
  type?: string;
  code?: string | number;
  raw: unknown;
}

export interface UpstreamOk {
  isError: false;
}

export type UpstreamInspect = UpstreamErrorHit | UpstreamOk;

export function extractErrorMessage(data: unknown): string {
  if (data == null) return '';
  if (typeof data === 'string') return data.slice(0, 500);
  if (typeof data !== 'object') return String(data);

  const obj = data as Record<string, any>;

  // OpenAI / 多数兼容: { error: { message } }
  if (obj.error && typeof obj.error === 'object') {
    if (typeof obj.error.message === 'string' && obj.error.message) {
      return obj.error.message;
    }
    if (typeof obj.error.msg === 'string' && obj.error.msg) return obj.error.msg;
  }
  if (typeof obj.error === 'string' && obj.error) return obj.error;

  // Anthropic: { type:"error", error:{ message } } already covered
  // Gemini: { error:{ message, status, code } }
  if (typeof obj.message === 'string' && obj.message) {
    // 仅当看起来像错误时使用 message（避免把正常字段当错误）
    if (
      obj.success === false ||
      obj.ok === false ||
      obj.status === 'error' ||
      obj.type === 'error' ||
      !hasSuccessShape(obj)
    ) {
      return obj.message;
    }
  }
  if (typeof obj.msg === 'string' && obj.msg && obj.success === false) {
    return obj.msg;
  }
  if (typeof obj.detail === 'string' && obj.detail) return obj.detail;

  try {
    return JSON.stringify(data).slice(0, 500);
  } catch {
    return 'upstream error';
  }
}

function hasSuccessShape(obj: Record<string, any>): boolean {
  return Boolean(
    obj.choices ||
      obj.data ||
      obj.content ||
      obj.candidates ||
      obj.usage ||
      obj.id ||
      obj.object === 'chat.completion' ||
      obj.object === 'list',
  );
}

/** 从 error type/code 映射合理 HTTP 状态 */
export function mapErrorToHttpStatus(
  httpStatus: number,
  data: unknown,
): number {
  if (httpStatus >= 400) return httpStatus;

  const obj =
    data && typeof data === 'object' ? (data as Record<string, any>) : {};
  const err = obj.error && typeof obj.error === 'object' ? obj.error : obj;
  const type = String(err?.type || obj.type || '').toLowerCase();
  const code = String(err?.code || obj.code || '').toLowerCase();
  const msg = String(err?.message || obj.message || '').toLowerCase();
  const blob = `${type} ${code} ${msg}`;

  if (
    /invalid_api_key|unauthorized|authentication|auth|api[_ -]?key/.test(blob)
  ) {
    return 401;
  }
  if (/permission|forbidden|access[_ -]?denied/.test(blob)) return 403;
  if (
    /not[_ -]?found|unknown (provider|model)|model[_ -]?not|does not exist/.test(
      blob,
    )
  ) {
    return 404;
  }
  if (/rate[_ -]?limit|too many|quota|insufficient/.test(blob)) return 429;
  if (/invalid|bad[_ -]?request|validation|param/.test(blob)) return 400;
  if (/server_error|internal|upstream|unavailable|timeout|overloaded/.test(blob)) {
    return 502;
  }
  // body 明确是错误但无法细分 → 502 网关错误（不要 200）
  return 502;
}

/**
 * 判断上游响应是否为业务错误
 * @param expect 期望形态，chat 会额外检查 choices
 */
export function inspectUpstreamResponse(
  status: number,
  data: unknown,
  expect: 'chat' | 'embeddings' | 'images' | 'generic' = 'generic',
): UpstreamInspect {
  if (status >= 400) {
    return {
      isError: true,
      statusCode: status,
      message: extractErrorMessage(data) || `HTTP ${status}`,
      type: pickType(data),
      code: pickCode(data),
      raw: data,
    };
  }

  if (data == null) {
    // 空 body 对 chat 视为失败
    if (expect === 'chat') {
      return {
        isError: true,
        statusCode: 502,
        message: '上游返回空响应',
        type: 'upstream_error',
        raw: data,
      };
    }
    return { isError: false };
  }

  // 字符串 body：若像 JSON error 再解析
  if (typeof data === 'string') {
    const t = data.trim();
    if (t.startsWith('{') || t.startsWith('[')) {
      try {
        return inspectUpstreamResponse(status, JSON.parse(t), expect);
      } catch {
        // ignore
      }
    }
    // 非 JSON 且看起来像错误文案
    if (/error|failed|invalid|unknown provider|not found/i.test(t)) {
      return {
        isError: true,
        statusCode: 502,
        message: t.slice(0, 500),
        type: 'upstream_error',
        raw: data,
      };
    }
    return { isError: false };
  }

  if (typeof data !== 'object') return { isError: false };
  const obj = data as Record<string, any>;

  // —— 明确错误结构 ——
  // OpenAI / 第三方兼容
  if (obj.error != null) {
    // error: null 不算
    if (obj.error !== null) {
      return {
        isError: true,
        statusCode: mapErrorToHttpStatus(status, data),
        message: extractErrorMessage(data) || '上游服务错误',
        type: pickType(data) || 'upstream_error',
        code: pickCode(data),
        raw: data,
      };
    }
  }

  // Anthropic: { type: "error", error: {...} }
  if (obj.type === 'error') {
    return {
      isError: true,
      statusCode: mapErrorToHttpStatus(status, data),
      message: extractErrorMessage(data) || '上游服务错误',
      type: 'error',
      code: pickCode(data),
      raw: data,
    };
  }

  // 业务 success/ok 标志
  if (obj.success === false || obj.ok === false) {
    return {
      isError: true,
      statusCode: mapErrorToHttpStatus(status, data),
      message: extractErrorMessage(data) || '上游返回失败',
      type: 'upstream_error',
      raw: data,
    };
  }

  // chat：没有 choices 且没有正常内容
  if (expect === 'chat') {
    const hasChoices = Array.isArray(obj.choices) && obj.choices.length > 0;
    const hasAnthropicContent =
      Array.isArray(obj.content) || typeof obj.content === 'string';
    const hasGemini =
      Array.isArray(obj.candidates) && obj.candidates.length > 0;
    if (!hasChoices && !hasAnthropicContent && !hasGemini) {
      // 可能是仅有 id 的空成功？更常见是错误被包在其他字段
      if (
        typeof obj.message === 'string' &&
        /error|unknown|fail|invalid|not support/i.test(obj.message)
      ) {
        return {
          isError: true,
          statusCode: mapErrorToHttpStatus(status, data),
          message: obj.message,
          type: 'upstream_error',
          raw: data,
        };
      }
    }
  }

  // embeddings
  if (expect === 'embeddings') {
    const ok =
      Array.isArray(obj.data) ||
      Array.isArray(obj.embeddings) ||
      Array.isArray(obj.embedding);
    if (!ok && (obj.message || obj.detail)) {
      return {
        isError: true,
        statusCode: mapErrorToHttpStatus(status, data),
        message: extractErrorMessage(data),
        type: 'upstream_error',
        raw: data,
      };
    }
  }

  // images
  if (expect === 'images') {
    const ok = Array.isArray(obj.data) || Array.isArray(obj.images);
    if (!ok && (obj.message || obj.detail)) {
      return {
        isError: true,
        statusCode: mapErrorToHttpStatus(status, data),
        message: extractErrorMessage(data),
        type: 'upstream_error',
        raw: data,
      };
    }
  }

  return { isError: false };
}

function pickType(data: unknown): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const obj = data as any;
  if (typeof obj.error?.type === 'string') return obj.error.type;
  if (typeof obj.type === 'string') return obj.type;
  return undefined;
}

function pickCode(data: unknown): string | number | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const obj = data as any;
  return obj.error?.code ?? obj.code;
}

/** 从 SSE 文本块中识别 error 事件 */
export function inspectSseChunkForError(
  text: string,
): UpstreamErrorHit | null {
  const lines = text.split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('data:')) continue;
    const data = trimmed.slice(5).trim();
    if (!data || data === '[DONE]') continue;
    try {
      const json = JSON.parse(data);
      const hit = inspectUpstreamResponse(200, json, 'generic');
      if (hit.isError) return hit;
    } catch {
      // ignore
    }
  }
  return null;
}