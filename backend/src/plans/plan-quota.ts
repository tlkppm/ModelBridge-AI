/** 企业级 AI Gateway 套餐额度类型（不含 TOKEN 限制） */
export type PlanLimitType =
  | 'CREDIT'
  | 'REQUEST'
  | 'REQUEST_MINUTE'
  | 'REQUEST_HOUR'
  | 'REQUEST_DAY'
  | 'REQUEST_MONTH'
  | 'CONCURRENCY'
  | 'IMAGE'
  | 'AUDIO_MINUTES'
  | 'EMBEDDING'
  | 'MODEL_CALLS';

export type PlanLimitUnit = 'USD' | 'REQUEST' | 'COUNT' | 'MINUTE';
export type PlanLimitResetType =
  | 'none'
  | 'once'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom';

export type ModelAccessMode = 'ALL' | 'SPECIFIC' | 'GROUP' | 'PREMIUM';
export type CacheBillingMode = 'NORMAL' | 'FREE_ON_HIT' | 'DISCOUNT_ON_HIT';

/** 兼容旧 API 的 quota 类型（TOKEN 仅作遗留读取，不作为限制） */
export type PlanQuotaType =
  | 'CREDIT'
  | 'TOKEN'
  | 'REQUEST_DAILY'
  | 'REQUEST_MONTHLY';

export type PlanQuotaUnit = 'USD' | 'TOKEN' | 'REQUEST';
export type PlanQuotaResetCycle = 'daily' | 'weekly' | 'monthly' | 'never';

export type PlanLimitCatalogItem = {
  type: PlanLimitType;
  label: string;
  unit: PlanLimitUnit;
  defaultResetType: PlanLimitResetType;
  defaultResetTime: string;
  sortOrder: number;
  description: string;
  enforce: boolean;
};

export type PlanLimitInput = {
  id?: string;
  limitType: string;
  value?: number;
  unit?: string;
  resetType?: string;
  resetTime?: string;
  startAt?: string | Date | null;
  endAt?: string | Date | null;
  enabled?: boolean;
  sortOrder?: number;
  meta?: string | Record<string, unknown>;
};

export type NormalizedPlanLimit = {
  id?: string;
  limitType: PlanLimitType;
  value: number;
  unit: PlanLimitUnit;
  resetType: PlanLimitResetType;
  resetTime: string;
  startAt: Date | null;
  endAt: Date | null;
  enabled: boolean;
  sortOrder: number;
  meta: string;
  label: string;
  description: string;
};

export type PlanQuotaInput = {
  quotaType: string;
  enabled?: boolean;
  limitValue?: number;
  unit?: string;
  resetCycle?: string;
  sortOrder?: number;
};

export type NormalizedPlanQuota = {
  quotaType: PlanQuotaType;
  enabled: boolean;
  limitValue: number;
  unit: PlanQuotaUnit;
  resetCycle: PlanQuotaResetCycle;
  sortOrder: number;
  label: string;
  description: string;
};

export type LegacyQuotaFields = {
  monthlyCredit: number;
  monthlyTokens: number;
  dailyRequests: number;
  monthlyRequests: number;
  dailyHours: number;
  weeklyHours: number;
  monthlyHours: number;
};

export const PLAN_LIMIT_CATALOG: PlanLimitCatalogItem[] = [
  {
    type: 'CREDIT',
    label: 'AI Credit',
    unit: 'USD',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 10,
    description: '统一美元额度：GPT / Claude / 图片等按模型成本从 AI Credit 扣除',
    enforce: true,
  },
  {
    type: 'REQUEST_MINUTE',
    label: '每分钟请求',
    unit: 'REQUEST',
    defaultResetType: 'none',
    defaultResetTime: '',
    sortOrder: 20,
    description: '滑动窗口：近 60 秒请求上限（RPM）',
    enforce: true,
  },
  {
    type: 'REQUEST_HOUR',
    label: '每小时请求',
    unit: 'REQUEST',
    defaultResetType: 'none',
    defaultResetTime: '',
    sortOrder: 30,
    description: '滑动窗口：近 1 小时请求上限',
    enforce: true,
  },
  {
    type: 'REQUEST_DAY',
    label: '每日请求',
    unit: 'REQUEST',
    defaultResetType: 'daily',
    defaultResetTime: '00:00 UTC',
    sortOrder: 40,
    description: '每天请求次数上限',
    enforce: true,
  },
  {
    type: 'REQUEST_MONTH',
    label: '每月请求',
    unit: 'REQUEST',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 50,
    description: '每月请求次数上限',
    enforce: true,
  },
  {
    type: 'REQUEST',
    label: '请求次数',
    unit: 'REQUEST',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 55,
    description: '通用请求次数，周期可自定义',
    enforce: true,
  },
  {
    type: 'CONCURRENCY',
    label: '并发数量',
    unit: 'COUNT',
    defaultResetType: 'none',
    defaultResetTime: '',
    sortOrder: 60,
    description: '近似并发：近 3 秒内请求数上限',
    enforce: true,
  },
  {
    type: 'IMAGE',
    label: '图片生成次数',
    unit: 'COUNT',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 70,
    description: '图片生成类模型调用次数',
    enforce: true,
  },
  {
    type: 'AUDIO_MINUTES',
    label: '音频分钟数',
    unit: 'MINUTE',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 80,
    description: '音频相关调用按分钟累计（latency 估算）',
    enforce: true,
  },
  {
    type: 'EMBEDDING',
    label: 'Embedding 额度',
    unit: 'COUNT',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 90,
    description: 'Embedding 模型调用次数',
    enforce: true,
  },
  {
    type: 'MODEL_CALLS',
    label: '模型调用次数',
    unit: 'COUNT',
    defaultResetType: 'monthly',
    defaultResetTime: '1 00:00 UTC',
    sortOrder: 100,
    description: '全部模型成功调用总次数',
    enforce: true,
  },
];

export const PLAN_RESET_TYPES: Array<{ value: PlanLimitResetType; label: string }> = [
  { value: 'none', label: '不限 / 滑动窗口' },
  { value: 'once', label: '一次性' },
  { value: 'daily', label: '每日' },
  { value: 'weekly', label: '每周' },
  { value: 'monthly', label: '每月' },
  { value: 'yearly', label: '每年' },
  { value: 'custom', label: '自定义周期' },
];

export const MODEL_ACCESS_MODES: Array<{ value: ModelAccessMode; label: string }> = [
  { value: 'ALL', label: '全部模型' },
  { value: 'SPECIFIC', label: '指定模型' },
  { value: 'GROUP', label: '模型分组' },
  { value: 'PREMIUM', label: '高级模型组' },
];

export const CACHE_BILLING_MODES: Array<{ value: CacheBillingMode; label: string }> = [
  { value: 'NORMAL', label: '正常扣费' },
  { value: 'FREE_ON_HIT', label: '缓存命中免费' },
  { value: 'DISCOUNT_ON_HIT', label: '缓存命中折扣' },
];

const LIMIT_MAP = Object.fromEntries(
  PLAN_LIMIT_CATALOG.map((c) => [c.type, c]),
) as Record<PlanLimitType, PlanLimitCatalogItem>;

/** 兼容旧前端目录形状 */
export const PLAN_QUOTA_CATALOG = PLAN_LIMIT_CATALOG.filter((c) =>
  ['CREDIT', 'REQUEST_DAY', 'REQUEST_MONTH'].includes(c.type),
).map((c) => ({
  type:
    c.type === 'REQUEST_DAY'
      ? ('REQUEST_DAILY' as const)
      : c.type === 'REQUEST_MONTH'
        ? ('REQUEST_MONTHLY' as const)
        : ('CREDIT' as const),
  label: c.label,
  unit: c.unit === 'USD' ? ('USD' as const) : ('REQUEST' as const),
  resetCycle:
    c.defaultResetType === 'daily'
      ? ('daily' as const)
      : c.defaultResetType === 'weekly'
        ? ('weekly' as const)
        : c.defaultResetType === 'none'
          ? ('never' as const)
          : ('monthly' as const),
  legacyField:
    c.type === 'CREDIT'
      ? ('monthlyCredit' as const)
      : c.type === 'REQUEST_DAY'
        ? ('dailyRequests' as const)
        : ('monthlyRequests' as const),
  sortOrder: c.sortOrder,
  description: c.description,
}));

export const PLAN_LIMIT_TEMPLATES: Record<
  string,
  {
    id: string;
    name: string;
    description: string;
    monthlyPrice: number;
    yearlyPrice: number;
    badge?: string;
    highlight?: boolean;
    modelAccessMode?: ModelAccessMode;
    cacheBilling?: CacheBillingMode;
    limits: Array<{
      limitType: PlanLimitType;
      enabled: boolean;
      value: number;
      resetType?: PlanLimitResetType;
      resetTime?: string;
    }>;
  }
> = {
  free: {
    id: 'free',
    name: '免费版',
    description: '入门体验：少量 Credit + 日请求',
    monthlyPrice: 0,
    yearlyPrice: 0,
    modelAccessMode: 'SPECIFIC',
    cacheBilling: 'FREE_ON_HIT',
    limits: [
      { limitType: 'CREDIT', enabled: true, value: 1, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_DAY', enabled: true, value: 50, resetType: 'daily', resetTime: '00:00 UTC' },
    ],
  },
  developer: {
    id: 'developer',
    name: '开发者版',
    description: '个人开发：Credit + 月请求',
    monthlyPrice: 9,
    yearlyPrice: 90,
    badge: '开发首选',
    modelAccessMode: 'SPECIFIC',
    cacheBilling: 'FREE_ON_HIT',
    limits: [
      { limitType: 'CREDIT', enabled: true, value: 5, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MONTH', enabled: true, value: 5000, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MINUTE', enabled: true, value: 60 },
    ],
  },
  pro: {
    id: 'pro',
    name: '专业版',
    description: '生产负载：Credit + 请求与并发',
    monthlyPrice: 29,
    yearlyPrice: 290,
    badge: '最受欢迎',
    highlight: true,
    modelAccessMode: 'SPECIFIC',
    cacheBilling: 'FREE_ON_HIT',
    limits: [
      { limitType: 'CREDIT', enabled: true, value: 20, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MONTH', enabled: true, value: 10000, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MINUTE', enabled: true, value: 120 },
      { limitType: 'CONCURRENCY', enabled: true, value: 10 },
    ],
  },
  team: {
    id: 'team',
    name: '团队版',
    description: '团队协作：更高 Credit 与网关限流',
    monthlyPrice: 99,
    yearlyPrice: 990,
    modelAccessMode: 'GROUP',
    cacheBilling: 'DISCOUNT_ON_HIT',
    limits: [
      { limitType: 'CREDIT', enabled: true, value: 100, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MONTH', enabled: true, value: 50000, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MINUTE', enabled: true, value: 300 },
      { limitType: 'CONCURRENCY', enabled: true, value: 50 },
      { limitType: 'IMAGE', enabled: true, value: 2000, resetType: 'monthly', resetTime: '1 00:00 UTC' },
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: '企业版',
    description: '企业自定义：默认不限量（可再收紧）',
    monthlyPrice: 299,
    yearlyPrice: 2990,
    badge: '企业',
    modelAccessMode: 'ALL',
    cacheBilling: 'FREE_ON_HIT',
    limits: [
      { limitType: 'CREDIT', enabled: true, value: 0, resetType: 'monthly', resetTime: '1 00:00 UTC' },
      { limitType: 'REQUEST_MONTH', enabled: true, value: 0, resetType: 'monthly', resetTime: '1 00:00 UTC' },
    ],
  },
};

/** 兼容旧模板字段名 */
export const PLAN_QUOTA_TEMPLATES = Object.fromEntries(
  Object.entries(PLAN_LIMIT_TEMPLATES).map(([k, t]) => [
    k,
    {
      ...t,
      quotas: Object.fromEntries(
        t.limits.map((l) => [
          l.limitType === 'REQUEST_DAY'
            ? 'REQUEST_DAILY'
            : l.limitType === 'REQUEST_MONTH'
              ? 'REQUEST_MONTHLY'
              : l.limitType,
          { enabled: l.enabled, limitValue: l.value },
        ]),
      ),
    },
  ]),
);

export function isPlanLimitType(v: string): v is PlanLimitType {
  return Boolean(LIMIT_MAP[v as PlanLimitType]);
}

export function isPlanQuotaType(v: string): v is PlanQuotaType {
  return ['CREDIT', 'TOKEN', 'REQUEST_DAILY', 'REQUEST_MONTHLY'].includes(v);
}

function parseDate(v?: string | Date | null): Date | null {
  if (v == null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

function parseMeta(meta?: string | Record<string, unknown>): string {
  if (meta == null) return '{}';
  if (typeof meta === 'string') {
    try {
      JSON.parse(meta);
      return meta;
    } catch {
      return '{}';
    }
  }
  try {
    return JSON.stringify(meta);
  } catch {
    return '{}';
  }
}

export function normalizeLimitType(raw: string): PlanLimitType | null {
  const key = String(raw || '').toUpperCase().trim();
  if (key === 'TOKEN' || key.startsWith('HOUR_')) return null;
  if (key === 'REQUEST_DAILY' || key === 'DAILY_REQUESTS') return 'REQUEST_DAY';
  if (key === 'REQUEST_MONTHLY' || key === 'MONTHLY_REQUESTS') return 'REQUEST_MONTH';
  if (key === 'RPM') return 'REQUEST_MINUTE';
  if (key === 'RPH') return 'REQUEST_HOUR';
  if (key === 'AUDIO' || key === 'AUDIO_MINUTE') return 'AUDIO_MINUTES';
  if (isPlanLimitType(key)) return key;
  return null;
}

export function normalizeResetType(raw?: string, fallback: PlanLimitResetType = 'monthly'): PlanLimitResetType {
  const v = String(raw || '').toLowerCase().trim();
  if (v === 'never' || v === 'unlimited') return 'none';
  if (['none', 'once', 'daily', 'weekly', 'monthly', 'yearly', 'custom'].includes(v)) {
    return v as PlanLimitResetType;
  }
  return fallback;
}

export function emptyLimitState(): NormalizedPlanLimit[] {
  return [];
}

export function limitsFromLegacy(fields: Partial<LegacyQuotaFields>): NormalizedPlanLimit[] {
  const out: NormalizedPlanLimit[] = [];
  const credit = Math.max(0, Number(fields.monthlyCredit || 0));
  if (credit > 0) {
    out.push(makeLimit('CREDIT', credit, true, 'monthly', '1 00:00 UTC', 10));
  }
  const day = Math.max(0, Number(fields.dailyRequests || 0));
  if (day > 0) {
    out.push(makeLimit('REQUEST_DAY', day, true, 'daily', '00:00 UTC', 40));
  }
  const month = Math.max(0, Number(fields.monthlyRequests || 0));
  if (month > 0) {
    out.push(makeLimit('REQUEST_MONTH', month, true, 'monthly', '1 00:00 UTC', 50));
  }
  return out;
}

function makeLimit(
  type: PlanLimitType,
  value: number,
  enabled: boolean,
  resetType?: PlanLimitResetType,
  resetTime?: string,
  sortOrder?: number,
): NormalizedPlanLimit {
  const cat = LIMIT_MAP[type];
  return {
    limitType: type,
    value: Math.max(0, Number(value) || 0),
    unit: cat.unit,
    resetType: resetType || cat.defaultResetType,
    resetTime: resetTime ?? cat.defaultResetTime,
    startAt: null,
    endAt: null,
    enabled,
    sortOrder: sortOrder ?? cat.sortOrder,
    meta: '{}',
    label: cat.label,
    description: cat.description,
  };
}

export function normalizeLimitInputs(
  inputs?: PlanLimitInput[] | null,
  legacyFallback?: Partial<LegacyQuotaFields>,
  quotaFallback?: PlanQuotaInput[] | null,
): NormalizedPlanLimit[] {
  if (inputs?.length) {
    const out: NormalizedPlanLimit[] = [];
    let i = 0;
    for (const item of inputs) {
      const type = normalizeLimitType(item.limitType);
      if (!type) continue;
      const cat = LIMIT_MAP[type];
      const value = Math.max(0, Number(item.value ?? 0) || 0);
      const enabled = item.enabled == null ? true : Boolean(item.enabled);
      out.push({
        id: item.id,
        limitType: type,
        value: enabled ? value : Math.max(0, value),
        unit: (item.unit as PlanLimitUnit) || cat.unit,
        resetType: normalizeResetType(item.resetType, cat.defaultResetType),
        resetTime: item.resetTime != null ? String(item.resetTime) : cat.defaultResetTime,
        startAt: parseDate(item.startAt),
        endAt: parseDate(item.endAt),
        enabled,
        sortOrder: Number(item.sortOrder ?? cat.sortOrder + i) || cat.sortOrder + i,
        meta: parseMeta(item.meta),
        label: cat.label,
        description: cat.description,
      });
      i += 1;
    }
    return out.sort((a, b) => a.sortOrder - b.sortOrder);
  }

  if (quotaFallback?.length) {
    return normalizeLimitInputs(
      quotaFallback
        .map((q) => {
          const type = normalizeLimitType(q.quotaType);
          if (!type) return null;
          return {
            limitType: type,
            value: q.limitValue,
            unit: q.unit,
            resetType: q.resetCycle,
            enabled: q.enabled,
            sortOrder: q.sortOrder,
          } as PlanLimitInput;
        })
        .filter(Boolean) as PlanLimitInput[],
      legacyFallback,
    );
  }

  return limitsFromLegacy(legacyFallback || {});
}

export function limitsToLegacyColumns(items: NormalizedPlanLimit[]): LegacyQuotaFields {
  const enabled = items.filter((i) => i.enabled);
  const credit = enabled.find((i) => i.limitType === 'CREDIT');
  const day = enabled.find((i) => i.limitType === 'REQUEST_DAY' || (i.limitType === 'REQUEST' && i.resetType === 'daily'));
  const month = enabled.find(
    (i) => i.limitType === 'REQUEST_MONTH' || (i.limitType === 'REQUEST' && i.resetType === 'monthly'),
  );
  return {
    monthlyCredit: credit ? Number(credit.value || 0) : 0,
    monthlyTokens: 0,
    dailyRequests: day ? Math.floor(Number(day.value || 0)) : 0,
    monthlyRequests: month ? Math.floor(Number(month.value || 0)) : 0,
    dailyHours: 0,
    weeklyHours: 0,
    monthlyHours: 0,
  };
}

export function limitsToCompatQuotaItems(items: NormalizedPlanLimit[]): NormalizedPlanQuota[] {
  const out: NormalizedPlanQuota[] = [];
  for (const item of items) {
    if (item.limitType === 'CREDIT') {
      out.push({
        quotaType: 'CREDIT',
        enabled: item.enabled,
        limitValue: item.value,
        unit: 'USD',
        resetCycle: item.resetType === 'daily' ? 'daily' : item.resetType === 'weekly' ? 'weekly' : item.resetType === 'none' ? 'never' : 'monthly',
        sortOrder: item.sortOrder,
        label: item.label,
        description: item.description,
      });
    } else if (item.limitType === 'REQUEST_DAY' || (item.limitType === 'REQUEST' && item.resetType === 'daily')) {
      out.push({
        quotaType: 'REQUEST_DAILY',
        enabled: item.enabled,
        limitValue: item.value,
        unit: 'REQUEST',
        resetCycle: 'daily',
        sortOrder: item.sortOrder,
        label: item.label,
        description: item.description,
      });
    } else if (item.limitType === 'REQUEST_MONTH' || (item.limitType === 'REQUEST' && item.resetType === 'monthly')) {
      out.push({
        quotaType: 'REQUEST_MONTHLY',
        enabled: item.enabled,
        limitValue: item.value,
        unit: 'REQUEST',
        resetCycle: 'monthly',
        sortOrder: item.sortOrder,
        label: item.label,
        description: item.description,
      });
    }
  }
  const byType = new Map<string, NormalizedPlanQuota>();
  for (const q of out) byType.set(q.quotaType, q);
  return [...byType.values()];
}

export function resolveLimitFromRows(
  items: Array<{ limitType: string; enabled: boolean; value: number }> | null | undefined,
  type: PlanLimitType,
  legacyValue?: number,
): { enabled: boolean; limit: number } {
  if (items?.length) {
    const row = items.find((i) => i.limitType === type && i.enabled);
    if (!row) return { enabled: false, limit: 0 };
    return { enabled: true, limit: Math.max(0, Number(row.value || 0)) };
  }
  const legacy = Math.max(0, Number(legacyValue || 0));
  return { enabled: legacy > 0, limit: legacy };
}

/** @deprecated 兼容旧 resolveQuotaLimit */
export function resolveQuotaLimit(
  items: Array<{ quotaType: string; enabled: boolean; limitValue: number }> | null | undefined,
  type: PlanQuotaType,
  legacyValue?: number,
): { enabled: boolean; limit: number } {
  if (type === 'TOKEN') return { enabled: false, limit: 0 };
  const mapped: PlanLimitType | null =
    type === 'CREDIT'
      ? 'CREDIT'
      : type === 'REQUEST_DAILY'
        ? 'REQUEST_DAY'
        : type === 'REQUEST_MONTHLY'
          ? 'REQUEST_MONTH'
          : null;
  if (!mapped) return { enabled: false, limit: 0 };
  if (items?.length) {
    const want =
      type === 'CREDIT'
        ? 'CREDIT'
        : type === 'REQUEST_DAILY'
          ? 'REQUEST_DAILY'
          : 'REQUEST_MONTHLY';
    const row = items.find((i) => i.quotaType === want);
    if (!row || !row.enabled) return { enabled: false, limit: 0 };
    return { enabled: true, limit: Math.max(0, Number(row.limitValue || 0)) };
  }
  const legacy = Math.max(0, Number(legacyValue || 0));
  return { enabled: legacy > 0, limit: legacy };
}

export function normalizeQuotaInputs(
  inputs?: PlanQuotaInput[] | null,
  legacyFallback?: Partial<LegacyQuotaFields>,
): NormalizedPlanQuota[] {
  const limits = normalizeLimitInputs(null, legacyFallback, inputs);
  return limitsToCompatQuotaItems(limits);
}

export function quotasToLegacyColumns(items: NormalizedPlanQuota[]): LegacyQuotaFields {
  return limitsToLegacyColumns(
    normalizeLimitInputs(
      null,
      undefined,
      items.map((i) => ({
        quotaType: i.quotaType,
        enabled: i.enabled,
        limitValue: i.limitValue,
        unit: i.unit,
        resetCycle: i.resetCycle,
        sortOrder: i.sortOrder,
      })),
    ),
  );
}

export function emptyQuotaState(): NormalizedPlanQuota[] {
  return [];
}

export function quotasFromLegacy(fields: Partial<LegacyQuotaFields>): NormalizedPlanQuota[] {
  return limitsToCompatQuotaItems(limitsFromLegacy(fields));
}

export function formatLimitFeature(item: {
  limitType: string;
  enabled: boolean;
  value: number;
  unit?: string;
  resetType?: string;
  label?: string;
}): string | null {
  if (!item.enabled) return null;
  const cat = LIMIT_MAP[item.limitType as PlanLimitType];
  const label = item.label || cat?.label || item.limitType;
  const limit = Number(item.value || 0);
  const cycle = item.resetType || cat?.defaultResetType || 'monthly';
  const cycleLabel =
    cycle === 'daily'
      ? ' / 日'
      : cycle === 'weekly'
        ? ' / 周'
        : cycle === 'monthly'
          ? ' / 月'
          : cycle === 'yearly'
            ? ' / 年'
            : cycle === 'once'
              ? '（一次性）'
              : cycle === 'custom'
                ? '（自定义）'
                : '';

  if (limit <= 0) {
    return `${label} 不限`;
  }
  if (item.limitType === 'CREDIT' || item.unit === 'USD') {
    return `${label} $${limit.toFixed(2)}${cycleLabel || ' / 月'}`;
  }
  if (item.limitType === 'AUDIO_MINUTES' || item.unit === 'MINUTE') {
    return `${label} ${limit} 分钟${cycleLabel}`;
  }
  if (item.limitType === 'CONCURRENCY') {
    return `${label} ${Math.floor(limit)}`;
  }
  if (item.limitType === 'REQUEST_MINUTE') {
    return `${label} ${Math.floor(limit)} 次/分`;
  }
  if (item.limitType === 'REQUEST_HOUR') {
    return `${label} ${Math.floor(limit)} 次/时`;
  }
  return `${label} ${Math.floor(limit)} 次${cycleLabel}`;
}

export function formatQuotaFeature(item: {
  quotaType: string;
  enabled: boolean;
  limitValue: number;
  unit?: string;
  resetCycle?: string;
  label?: string;
}): string | null {
  const type = normalizeLimitType(item.quotaType);
  if (!type) return null;
  return formatLimitFeature({
    limitType: type,
    enabled: item.enabled,
    value: item.limitValue,
    unit: item.unit,
    resetType: item.resetCycle,
    label: item.label,
  });
}

export function buildLimitFeatures(
  items: Array<{
    limitType: string;
    enabled: boolean;
    value: number;
    unit?: string;
    resetType?: string;
  }>,
): string[] {
  return items
    .slice()
    .sort((a, b) => {
      const sa = LIMIT_MAP[a.limitType as PlanLimitType]?.sortOrder ?? 999;
      const sb = LIMIT_MAP[b.limitType as PlanLimitType]?.sortOrder ?? 999;
      return sa - sb;
    })
    .map((i) => formatLimitFeature(i))
    .filter((x): x is string => Boolean(x));
}

export function buildQuotaFeatures(
  items: Array<{
    quotaType: string;
    enabled: boolean;
    limitValue: number;
    unit?: string;
    resetCycle?: string;
  }>,
): string[] {
  return items
    .map((i) => formatQuotaFeature(i))
    .filter((x): x is string => Boolean(x));
}

export function nextResetAt(
  resetType: PlanLimitResetType,
  resetTime: string,
  now = new Date(),
): Date | null {
  if (resetType === 'none' || resetType === 'once' || resetType === 'custom') return null;
  const { day, hour, minute } = parseResetTime(resetTime, resetType);

  if (resetType === 'daily') {
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute, 0, 0));
    if (next <= now) next.setUTCDate(next.getUTCDate() + 1);
    return next;
  }
  if (resetType === 'weekly') {
    const dow = day >= 1 && day <= 7 ? day % 7 : 1;
    const next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute, 0, 0));
    const cur = next.getUTCDay();
    let add = (dow - cur + 7) % 7;
    if (add === 0 && next <= now) add = 7;
    next.setUTCDate(next.getUTCDate() + add);
    if (next <= now) next.setUTCDate(next.getUTCDate() + 7);
    return next;
  }
  if (resetType === 'monthly') {
    const d = Math.min(Math.max(day || 1, 1), 28);
    let next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), d, hour, minute, 0, 0));
    if (next <= now) {
      next = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, d, hour, minute, 0, 0));
    }
    return next;
  }
  if (resetType === 'yearly') {
    const d = Math.min(Math.max(day || 1, 1), 28);
    let next = new Date(Date.UTC(now.getUTCFullYear(), 0, d, hour, minute, 0, 0));
    if (next <= now) {
      next = new Date(Date.UTC(now.getUTCFullYear() + 1, 0, d, hour, minute, 0, 0));
    }
    return next;
  }
  return null;
}

export function periodWindow(
  resetType: PlanLimitResetType,
  resetTime: string,
  startAt: Date | null,
  endAt: Date | null,
  now = new Date(),
): { from: Date | null; to: Date | null; active: boolean } {
  if (resetType === 'custom' || resetType === 'once') {
    const from = startAt;
    const to = endAt;
    const active =
      (!from || now >= from) && (!to || now <= to);
    return { from, to, active };
  }
  if (resetType === 'none') {
    return { from: null, to: null, active: true };
  }

  const { day, hour, minute } = parseResetTime(resetTime, resetType);

  if (resetType === 'daily') {
    let from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute, 0, 0));
    if (now < from) from.setUTCDate(from.getUTCDate() - 1);
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + 1);
    return { from, to, active: true };
  }
  if (resetType === 'weekly') {
    const dow = day >= 1 && day <= 7 ? day % 7 : 1;
    let from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), hour, minute, 0, 0));
    const cur = from.getUTCDay();
    const back = (cur - dow + 7) % 7;
    from.setUTCDate(from.getUTCDate() - back);
    if (now < from) from.setUTCDate(from.getUTCDate() - 7);
    const to = new Date(from);
    to.setUTCDate(to.getUTCDate() + 7);
    return { from, to, active: true };
  }
  if (resetType === 'monthly') {
    const d = Math.min(Math.max(day || 1, 1), 28);
    let from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), d, hour, minute, 0, 0));
    if (now < from) {
      from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, d, hour, minute, 0, 0));
    }
    const to = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + 1, d, hour, minute, 0, 0));
    return { from, to, active: true };
  }
  if (resetType === 'yearly') {
    const d = Math.min(Math.max(day || 1, 1), 28);
    let from = new Date(Date.UTC(now.getUTCFullYear(), 0, d, hour, minute, 0, 0));
    if (now < from) {
      from = new Date(Date.UTC(now.getUTCFullYear() - 1, 0, d, hour, minute, 0, 0));
    }
    const to = new Date(Date.UTC(from.getUTCFullYear() + 1, 0, d, hour, minute, 0, 0));
    return { from, to, active: true };
  }
  return { from: null, to: null, active: true };
}

function parseResetTime(
  resetTime: string,
  resetType: PlanLimitResetType,
): { day: number; hour: number; minute: number } {
  const raw = String(resetTime || '').replace(/UTC/i, '').trim();
  if (resetType === 'daily') {
    const m = raw.match(/(\d{1,2}):(\d{2})/);
    if (m) return { day: 1, hour: Number(m[1]) % 24, minute: Number(m[2]) % 60 };
    return { day: 1, hour: 0, minute: 0 };
  }
  const m = raw.match(/(?:(\d{1,2})\s+)?(\d{1,2}):(\d{2})/);
  if (m) {
    return {
      day: m[1] ? Number(m[1]) : 1,
      hour: Number(m[2]) % 24,
      minute: Number(m[3]) % 60,
    };
  }
  if (resetType === 'weekly') return { day: 1, hour: 0, minute: 0 };
  return { day: 1, hour: 0, minute: 0 };
}

export function normalizeModelAccessMode(
  mode?: string | null,
  allowAllModels?: boolean,
): ModelAccessMode {
  const m = String(mode || '').toUpperCase();
  if (m === 'ALL' || m === 'SPECIFIC' || m === 'GROUP' || m === 'PREMIUM') return m;
  return allowAllModels ? 'ALL' : 'SPECIFIC';
}

export function normalizeCacheBilling(
  billing?: string | null,
  cacheHitFree?: boolean,
): CacheBillingMode {
  const b = String(billing || '').toUpperCase();
  if (b === 'NORMAL' || b === 'FREE_ON_HIT' || b === 'DISCOUNT_ON_HIT') return b;
  return cacheHitFree === false ? 'NORMAL' : 'FREE_ON_HIT';
}

export function parseGroupKeys(raw?: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((x) => String(x).trim().toLowerCase()).filter(Boolean);
    }
  } catch {
    /* csv */
  }
  return String(raw)
    .split(/[,，\s]+/)
    .map((x) => x.trim().toLowerCase())
    .filter(Boolean);
}