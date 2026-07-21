export interface UserInfo {
  id: string
  username: string
  email: string
  role: 'USER' | 'ADMIN'
  roleCode?: string
  balance: number
  status: string
  ipWhitelist?: string
  phone?: string
  avatar?: string
  nickname?: string
  levelCode?: string
  timezone?: string
  language?: string
  emailVerified?: boolean
  riskScore?: number
  riskLevel?: string
  lastLoginAt?: string | null
  lastLoginIp?: string
  onboardingDone?: boolean
  forcePasswordChange?: boolean
  currentPlan?: string | null
  tokenUsed?: number
  tokenTotal?: number
  apiKeyCount?: number
  banReason?: string
  bannedUntil?: string | null
  createdAt?: string
}

export interface ApiKeyItem {
  id: string
  key: string
  name: string
  status: 'ACTIVE' | 'DISABLED'
  /** PLAN=套餐额度  BALANCE=账户余额 */
  billingMode?: 'PLAN' | 'BALANCE'
  permissions?: string
  ipWhitelist?: string
  expiresAt?: string | null
  projectId?: string | null
  project?: { id: string; name: string } | null
  usageCount: number
  lastUsedAt?: string | null
  createdAt: string
}

export interface ProjectItem {
  id: string
  name: string
  description?: string
  status?: string
  createdAt?: string
  updatedAt?: string
  _count?: { apiKeys: number }
}

export interface OauthProvider {
  id: string
  label: string
  logoUrl: string
  configured?: boolean
}

export interface SiteBrand {
  siteName: string
  siteLogo?: string
  siteDescription?: string
  homeTitle?: string
  loginTagline?: string
  loginAnnouncement?: string
  copyright?: string
  supportContact?: string
  registerMode?: string
  /** 是否要求邀请码（INVITE_ONLY 或 invite_code_required） */
  inviteRequired?: boolean
  maintenanceMode?: boolean
  maintenanceMessage?: string
  maintenanceEta?: string
  /** 仅后台启用且填写 Client ID 后返回 */
  oauthProviders?: OauthProvider[]
}

export interface ModelCapabilities {
  textSupport?: boolean
  visionSupport?: boolean
  imageGeneration?: boolean
  audioInput?: boolean
  audioOutput?: boolean
  embedding?: boolean
  functionCalling?: boolean
  streaming?: boolean
  toolsSupport?: boolean
  jsonMode?: boolean
}

export interface ModelItem {
  id: string
  name: string
  displayName: string
  brand?: string
  logoUrl?: string
  brandLabel?: string
  protocol?: string
  roleLabel?: string
  role?: string
  showPrompt?: boolean
  capabilityLabels?: string[]
  capabilities?: ModelCapabilities | null
  systemPromptPreview?: string
  inputPrice: number
  outputPrice: number
  imagePrice?: number
  audioPrice?: number
  price: number
  maxTokens: number
  description?: string
  enabled?: boolean
  providerId?: string
  failoverGroup?: string
  provider?: {
    id?: string
    name: string
    status?: string
    brand?: string
    logoUrl?: string
    brandLabel?: string
  }
}

export interface ProviderKeyItem {
  id: string
  name: string
  status: 'ACTIVE' | 'DISABLED'
  isolated: boolean
  consecutiveFailures: number
  lastLatency: number
  lastCheck?: string | null
  successCount: number
  failCount: number
}

export interface ProviderItem {
  id: string
  name: string
  baseUrl: string
  apiKey: string
  brand?: string
  logoUrl?: string
  brandLabel?: string
  status: 'ACTIVE' | 'DISABLED'
  priority: number
  weight: number
  remark: string
  _count?: { models: number; keys?: number }
  keys?: ProviderKeyItem[]
}

export interface UsageLog {
  id: string
  model: string
  providerName: string
  promptTokens: number
  completionTokens: number
  totalTokens: number
  cost: number
  latencyMs: number
  success: boolean
  stream: boolean
  createdAt: string
  user?: { username: string }
}

export interface DashboardStats {
  userCount: number
  modelCount: number
  providerCount: number
  requestCount: number
  totalTokens: number
  totalCost: number
  modelCost?: number
  creditConsumption?: number
  totalRevenue?: number
  profit?: number
  profitMargin?: number
  modelCostRanking?: Array<{
    model: string
    cost: number
    tokens: number
    requests: number
  }>
  daily: Array<{ date: string; requests: number; tokens: number; cost: number }>
  cache?: CacheStats
}

export interface CacheStats {
  settings?: {
    enabled: boolean
    ttlSeconds: number
    shortRequestChars: number
    longContextChars: number
    backend: string
  }
  activeEntries: number
  memoryEntries: number
  redisEnabled: boolean
  today: {
    lookups: number
    hits: number
    misses: number
    hitRate: number
    savedTokens: number
    savedCost: number
  }
  total: {
    lookups: number
    hits: number
    misses: number
    hitRate: number
    savedTokens: number
    savedCost: number
  }
}

export interface PlanModelRef {
  id: string
  name: string
  displayName: string
  brand?: string
  enabled?: boolean
}

export interface PlanQuotaItem {
  id?: string
  planId?: string
  quotaType: string
  enabled: boolean
  limitValue: number
  unit?: string
  resetCycle?: string
  sortOrder?: number
  label?: string
  description?: string
}

export interface PlanLimitItem {
  id?: string
  planId?: string
  limitType: string
  value: number
  unit?: string
  resetType?: string
  resetTime?: string
  startAt?: string | null
  endAt?: string | null
  enabled?: boolean
  sortOrder?: number
  meta?: string
  label?: string
  description?: string
}

export interface PlanItem {
  id: string
  name: string
  description: string
  monthlyPrice: number
  yearlyPrice: number
  status: 'ACTIVE' | 'DISABLED'
  displayOrder: number
  planType?: 'PERSONAL' | 'WORKSPACE'
  dailyHours?: number
  weeklyHours?: number
  monthlyHours?: number
  monthlyTokens?: number
  monthlyCredit?: number
  dailyRequests?: number
  monthlyRequests?: number
  allowAllModels: boolean
  modelAccessMode?: 'ALL' | 'SPECIFIC' | 'GROUP' | 'PREMIUM' | string
  modelGroupKeys?: string[] | string
  cacheHitFree?: boolean
  cacheBilling?: 'NORMAL' | 'FREE_ON_HIT' | 'DISCOUNT_ON_HIT' | string
  cacheDiscount?: number
  highlight: boolean
  badge: string
  models?: Array<{ model: PlanModelRef } | PlanModelRef>
  limits?: PlanLimitItem[]
  enabledLimits?: PlanLimitItem[]
  quotaItems?: PlanQuotaItem[]
  quotaFeatures?: string[]
  limitFeatures?: string[]
  _count?: { userPlans: number }
}

export interface PlanQuotaBar {
  key: string
  title: string
  kind: 'hours' | 'tokens' | 'requests' | 'credit' | 'minutes'
  used: number
  limit: number | null
  remaining: number | null
  percent: number
  usedLabel: string
  limitLabel: string
  remainingLabel: string
  resetAt: string
  resetHint: string
  usedUsd?: number | null
  remainingUsd?: number | null
  limitUsd?: number | null
  usedUsdLabel?: string | null
  remainingUsdLabel?: string | null
  limitUsdLabel?: string | null
  usdPerMillion?: number
  status?: 'healthy' | 'normal' | 'low' | 'critical'
  statusLabel?: string
}

export interface CreditBalanceView {
  currency: string
  unlimited: boolean
  source: 'monthly_credit' | 'token_estimate' | 'topup_only'
  total: number | null
  used: number
  remaining: number | null
  remainingPercent: number
  usedPercent: number
  topUpBalance: number
  effectiveRemaining: number
  status: 'healthy' | 'normal' | 'low' | 'critical'
  statusLabel: string
  resetAt: string
  estimatedRequestsLeft: number | null
  labels: {
    total: string
    used: string
    remaining: string
    topUp: string
    pair: string
  }
  note: string
}

export interface MyPlanStatus {
  hasPlan: boolean
  subscription?: {
    id: string
    status: string
    billingCycle: string
    startTime: string
    endTime?: string | null
  } | null
  plan?: {
    id: string
    name: string
    description: string
    monthlyPrice: number
    yearlyPrice: number
    dailyHours?: number
    weeklyHours?: number
    monthlyHours?: number
    monthlyTokens?: number
    monthlyCredit?: number
    dailyRequests?: number
    monthlyRequests?: number
    allowAllModels: boolean
    badge: string
    models: PlanModelRef[]
    quotaItems?: PlanQuotaItem[]
    quotaFeatures?: string[]
  } | null
  usage?: {
    week: { tokens: number; durationMs: number; requests: number; hours: number; cost?: number }
    month: {
      tokens: number
      durationMs: number
      requests: number
      hours: number
      cost?: number
    }
    day: { tokens: number; durationMs: number; requests: number; hours?: number; cost?: number }
  } | null
  remaining?: {
    dailyHours?: number | null
    weeklyHours?: number | null
    monthlyHours?: number | null
    monthlyTokens?: number | null
    monthlyCredit?: number | null
    dailyRequests?: number | null
    monthlyRequests?: number | null
    dailyHoursLabel?: string
    weeklyHoursLabel?: string
    monthlyHoursLabel?: string
    monthlyTokensLabel?: string
    monthlyTokensUsdLabel?: string
    monthlyCreditLabel?: string
  } | null
  quotas?: PlanQuotaBar[]
  credit?: CreditBalanceView | null
  resets?: {
    dailyAt: string
    weeklyAt: string
    monthlyAt: string
    dailyHint: string
    weeklyHint: string
    monthlyHint: string
    note: string
  } | null
  estimate?: {
    usdPerMillion: number
    note: string
  } | null
}

/** AI 工作空间 */
export interface WorkspaceItem {
  id: string
  name: string
  avatar?: string
  description?: string
  ownerId?: string
  planId?: string | null
  status?: string
  seatCount?: number
  memberCount?: number
  timezone?: string
  defaultModelId?: string
  myRole?: string
  plan?: { id: string; name: string } | null
  createdAt?: string
  updatedAt?: string
  _count?: { members?: number; apiKeys?: number }
}

export interface WorkspaceMemberItem {
  id: string
  workspaceId: string
  userId: string
  role: string
  status: string
  joinedAt?: string
  user?: {
    id: string
    username?: string
    email?: string
    avatar?: string
    nickname?: string
  }
}

export interface WorkspaceInviteItem {
  id: string
  workspaceId: string
  token: string
  email?: string
  maxUses: number
  usedCount: number
  expiresAt?: string | null
  createdAt?: string
  inviteUrl?: string
}

export interface WorkspaceUsageStats {
  totalTokens?: number
  totalRequests?: number
  totalCost?: number
  monthlyCredit?: number | null
  planName?: string | null
  memberCount?: number
  seatCount?: number
  usedSeats?: number
  ranking?: Array<{
    userId: string | null
    displayName?: string
    tokens: number
    requests: number
    cost?: number
  }>
  byModel?: Array<{ modelName: string; tokens: number; requests: number }>
  byMember?: Array<{ userId: string; username?: string; tokens: number; requests: number }>
}