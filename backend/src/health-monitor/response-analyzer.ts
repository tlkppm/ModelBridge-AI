/**
 * AI 响应健康分析：多层探测评分
 */
import {
  extractErrorMessage,
  inspectUpstreamResponse,
  mapErrorToHttpStatus,
} from '../proxy/upstream-error';

export type HealthLayers = {
  layer1Ok: boolean; // 网络/可达
  layer2Ok: boolean; // 协议/JSON
  layer3Ok: boolean; // 真实生成
  layer4Score: number; // 质量 0-10
  healthScore: number; // 0-100
  errorType: string;
  errorMessage: string;
  statusCode: number;
  latencyMs: number;
  responseValid: boolean;
  contentLength: number;
};

export function classifyErrorType(data: unknown, httpStatus: number): string {
  const hit = inspectUpstreamResponse(httpStatus, data, 'chat');
  if (!hit.isError && httpStatus < 400) return '';
  const msg = (hit.isError ? hit.message : extractErrorMessage(data) || '').toLowerCase();
  const type = (hit.isError ? String(hit.type || '') : '').toLowerCase();
  const code = (hit.isError ? String(hit.code || '') : '').toLowerCase();
  const blob = `${type} ${code} ${msg}`;

  if (/invalid_api_key|unauthorized|authentication|api[_ -]?key/.test(blob)) {
    return 'invalid_api_key';
  }
  if (/insufficient_quota|billing|balance|payment|欠费|余额不足/.test(blob)) {
    return 'insufficient_quota';
  }
  if (/rate[_ -]?limit|too many|限流/.test(blob)) return 'rate_limit';
  if (/model[_ -]?not|not[_ -]?found|unknown model/.test(blob)) {
    return 'model_not_found';
  }
  if (/context[_ -]?length|maximum context|token limit/.test(blob)) {
    return 'context_length_exceeded';
  }
  if (/timeout|timed out|ECONNABORTED|ETIMEDOUT/.test(blob)) return 'timeout';
  if (/ECONNREFUSED|ENOTFOUND|ECONNRESET|network/.test(blob)) return 'network_error';
  if (httpStatus >= 500 || /server_error|internal|overloaded/.test(blob)) {
    return 'server_error';
  }
  if (hit.isError || httpStatus >= 400) return 'upstream_error';
  return '';
}

export function scoreFromProbe(params: {
  layer1Ok: boolean;
  layer2Ok: boolean;
  layer3Ok: boolean;
  latencyMs: number;
  contentLength: number;
  errorType?: string;
}): HealthLayers {
  const connect = params.layer1Ok ? 20 : 0;
  const protocol = params.layer2Ok ? 20 : 0;
  const success = params.layer3Ok ? 30 : 0;

  let latencyScore = 0;
  if (params.layer3Ok || params.layer2Ok) {
    if (params.latencyMs <= 800) latencyScore = 20;
    else if (params.latencyMs <= 2000) latencyScore = 15;
    else if (params.latencyMs <= 4000) latencyScore = 10;
    else if (params.latencyMs <= 8000) latencyScore = 5;
    else latencyScore = 2;
  }

  let quality = 0;
  if (params.layer3Ok) {
    if (params.contentLength >= 2) quality = 10;
    else if (params.contentLength === 1) quality = 6;
    else quality = 3;
  } else if (params.errorType === 'rate_limit') {
    quality = 2;
  }

  const healthScore = Math.max(
    0,
    Math.min(100, connect + protocol + success + latencyScore + quality),
  );

  return {
    layer1Ok: params.layer1Ok,
    layer2Ok: params.layer2Ok,
    layer3Ok: params.layer3Ok,
    layer4Score: quality,
    healthScore,
    errorType: params.errorType || '',
    errorMessage: '',
    statusCode: 0,
    latencyMs: params.latencyMs,
    responseValid: params.layer3Ok,
    contentLength: params.contentLength,
  };
}

export function extractChatText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const obj = data as Record<string, any>;
  const c0 = obj.choices?.[0];
  if (c0?.message?.content != null) {
    return typeof c0.message.content === 'string'
      ? c0.message.content
      : JSON.stringify(c0.message.content);
  }
  if (typeof c0?.text === 'string') return c0.text;
  if (typeof obj.output_text === 'string') return obj.output_text;
  if (typeof obj.content === 'string') return obj.content;
  return '';
}

export function healthStatusFromScore(
  score: number,
  consecutiveFailures: number,
  failThreshold = 5,
  /** 低于此分触发降级/切换（默认 60）；更低分标记离线 */
  scoreSwitch = 60,
): 'HEALTHY' | 'DEGRADED' | 'OFFLINE' {
  const offlineScore = Math.min(40, Math.floor(scoreSwitch * 0.66));
  if (consecutiveFailures >= failThreshold || score < offlineScore) {
    return 'OFFLINE';
  }
  if (score < scoreSwitch || score < 75) return 'DEGRADED';
  return 'HEALTHY';
}

export { mapErrorToHttpStatus, inspectUpstreamResponse };