import http from './http'
import type {
  ApiKeyItem,
  DashboardStats,
  ModelItem,
  MyPlanStatus,
  PlanItem,
  ProjectItem,
  ProviderItem,
  SiteBrand,
  UsageLog,
  UserInfo,
  WorkspaceInviteItem,
  WorkspaceItem,
  WorkspaceMemberItem,
  WorkspaceUsageStats,
} from '@/types'

export const authApi = {
  login: (username: string, password: string, captchaToken?: string) =>
    http.post<{
      requires2fa?: boolean
      tempToken?: string
      message?: string
      accessToken?: string
      user?: UserInfo
    }>('/api/auth/login', {
      username,
      password,
      captchaToken,
    }),
  verifyLogin2fa: (tempToken: string, code: string) =>
    http.post<{ accessToken: string; user: UserInfo; requires2fa?: boolean }>(
      '/api/auth/2fa/verify-login',
      { tempToken, code },
    ),
  register: (data: {
    username: string
    email: string
    password: string
    inviteCode?: string
    agreeTerms?: boolean
    captchaToken?: string
  }) =>
    http.post<{ accessToken: string; user: UserInfo }>('/api/auth/register', data),
  profile: () => http.get<UserInfo>('/api/auth/profile'),
  changePassword: (oldPassword: string, newPassword: string) =>
    http.post('/api/auth/change-password', { oldPassword, newPassword }),
  loginLogs: (limit = 30) =>
    http.get('/api/auth/login-logs', { params: { limit } }),
  sessions: () => http.get('/api/auth/sessions'),
  revokeOtherSessions: () => http.post('/api/auth/sessions/revoke-others'),
  forgotPassword: (email: string, captchaToken?: string) =>
    http.post<{ success: boolean; message?: string; resetToken?: string }>(
      '/api/auth/forgot-password',
      { email, captchaToken },
    ),
  resetPassword: (
    email: string,
    token: string,
    newPassword: string,
    captchaToken?: string,
  ) =>
    http.post('/api/auth/reset-password', {
      email,
      token,
      newPassword,
      captchaToken,
    }),
  completeOnboarding: () => http.post('/api/auth/onboarding/done'),
  twoFactorStatus: () =>
    http.get<{ enabled: boolean; backupCodesRemaining?: number }>(
      '/api/auth/2fa/status',
    ),
  twoFactorSetup: () =>
    http.post<{ secret: string; otpauthUrl: string; qrUrl: string }>(
      '/api/auth/2fa/setup',
    ),
  twoFactorEnable: (code: string) =>
    http.post<{ enabled: boolean; backupCodes?: string[] }>(
      '/api/auth/2fa/enable',
      { code },
    ),
  twoFactorDisable: (code: string) =>
    http.post<{ enabled: boolean }>('/api/auth/2fa/disable', { code }),
  twoFactorRegenerateBackup: (code: string) =>
    http.post<{ backupCodes: string[] }>('/api/auth/2fa/backup-codes', {
      code,
    }),
}

export const captchaApi = {
  policy: (action = 'login') =>
    http.get<{
      enabled: boolean
      mode: string
      provider: string
      siteKey: string
      required: boolean
      configured: boolean
      showWidget: boolean
    }>('/api/public/captcha', { params: { action }, silent: true } as any),
  adminStatus: () =>
    http.get<{
      captchaEnabled: boolean
      captchaMode: string
      provider: string
      siteKey: string
      secretConfigured: boolean
      configured: boolean
      connection: string
    }>('/api/admin/captcha/status'),
  test: () =>
    http.post<{
      ok: boolean
      reachable: boolean
      message: string
    }>('/api/admin/captcha/test'),
  disable: () => http.post('/api/admin/captcha/disable'),
  logs: (limit = 50) =>
    http.get('/api/admin/captcha/logs', { params: { limit } }),
}

export const agreementApi = {
  publicRechargeStatus: () =>
    http.get<{
      rechargeEnabled: boolean
      agreementEnabled: boolean
      userVisible: boolean
      canEnable: boolean
      blockers: string[]
      agreement: {
        id: string
        title: string
        version: string
        status: string
      } | null
      payment: {
        stripeConfigured: boolean
        webhookConfigured: boolean
        accountName: string | null
      }
    }>('/api/public/recharge-status'),
  myRechargeAgreement: () =>
    http.get<{
      agreement: {
        id: string
        title: string
        content: string
        version: string
      } | null
      accepted: boolean
    }>('/api/agreements/recharge'),
  acceptRecharge: (version?: string) =>
    http.post('/api/agreements/recharge/accept', { version }),
  adminStatus: () => http.get('/api/admin/recharge/status'),
  setEnabled: (enabled: boolean) =>
    http.post('/api/admin/recharge/enabled', { enabled }),
  list: (type = 'RECHARGE', includeDraft = true) =>
    http.get('/api/admin/agreements', {
      params: { type, includeDraft: includeDraft ? '1' : undefined },
    }),
  create: (data: {
    type?: string
    title: string
    content: string
    version: string
    status?: string
  }) => http.post('/api/admin/agreements', data),
  update: (
    id: string,
    data: {
      title?: string
      content?: string
      version?: string
      status?: string
    },
  ) => http.patch(`/api/admin/agreements/${id}`, data),
  publish: (id: string) => http.post(`/api/admin/agreements/${id}/publish`),
  acceptances: (type = 'RECHARGE', page = 1, pageSize = 20) =>
    http.get('/api/admin/agreements/acceptances', {
      params: { type, page, pageSize },
    }),
}

export const brandApi = {
  get: () => http.get<SiteBrand>('/api/public/brand'),
}

export const invitesApi = {
  list: (page = 1, pageSize = 20) =>
    http.get<{ total: number; items: any[] }>('/api/admin/invites', {
      params: { page, pageSize },
    }),
  create: (data: {
    code?: string
    note?: string
    maxUses?: number
    expiresAt?: string
  }) => http.post('/api/admin/invites', data),
  setStatus: (id: string, status: 'ACTIVE' | 'DISABLED') =>
    http.patch(`/api/admin/invites/${id}/status`, { status }),
  remove: (id: string) => http.delete(`/api/admin/invites/${id}`),
}

export const usersApi = {
  updateMe: (data: {
    email?: string
    ipWhitelist?: string
    nickname?: string
    phone?: string
    timezone?: string
    language?: string
  }) => http.patch<UserInfo>('/api/users/me', data),
  balance: () => http.get<{ balance: number }>('/api/users/me/balance'),
  exportMe: () => http.get('/api/users/me/export'),
  deleteMe: () => http.delete('/api/users/me'),
}

export const checkinApi = {
  status: () => http.get('/api/checkin/status'),
  checkin: () => http.post('/api/checkin'),
  history: (page = 1, pageSize = 30) =>
    http.get('/api/checkin/history', { params: { page, pageSize } }),
}

export const checkinAdminApi = {
  settings: () => http.get('/api/admin/checkin/settings'),
  updateSettings: (data: Record<string, unknown>) =>
    http.put('/api/admin/checkin/settings', data),
  records: (params?: {
    page?: number
    pageSize?: number
    userId?: string
    username?: string
  }) => http.get('/api/admin/checkin/records', { params }),
  grant: (data: { userId: string; amount: number; reason?: string }) =>
    http.post('/api/admin/checkin/grant', data),
}

export const apiKeysApi = {
  list: () => http.get<ApiKeyItem[]>('/api/api-keys'),
  create: (
    data?:
      | {
          name?: string
          billingMode?: 'PLAN' | 'BALANCE'
          permissions?: string
          ipWhitelist?: string
          expiresAt?: string
          projectId?: string
          captchaToken?: string
        }
      | string,
  ) => {
    if (typeof data === 'string') {
      return http.post<ApiKeyItem>('/api/api-keys', { name: data })
    }
    return http.post<ApiKeyItem>('/api/api-keys', data || {})
  },
  update: (id: string, data: Record<string, unknown>) =>
    http.patch<ApiKeyItem>(`/api/api-keys/${id}`, data),
  remove: (id: string) => http.delete(`/api/api-keys/${id}`),
  setStatus: (id: string, status: 'ACTIVE' | 'DISABLED') =>
    http.patch(`/api/api-keys/${id}/status`, { status }),
}

export const projectsApi = {
  list: () => http.get<ProjectItem[]>('/api/projects'),
  create: (data: { name?: string; description?: string }) =>
    http.post<ProjectItem>('/api/projects', data),
  update: (id: string, data: Record<string, unknown>) =>
    http.patch<ProjectItem>(`/api/projects/${id}`, data),
  remove: (id: string) => http.delete(`/api/projects/${id}`),
  bindKey: (id: string, apiKeyId: string) =>
    http.post(`/api/projects/${id}/keys`, { apiKeyId }),
}

export const notificationsApi = {
  list: (limit = 30) => http.get('/api/notifications', { params: { limit } }),
  unreadCount: () => http.get<{ count: number }>('/api/notifications/unread-count'),
  markRead: (id: string) => http.post(`/api/notifications/${id}/read`),
  markAllRead: () => http.post('/api/notifications/read-all'),
}

export const settingsApi = {
  list: (group?: string) =>
    http.get<{
      groups: Array<{ key: string; label: string }>
      items: Array<{
        key: string
        value: string
        type: string
        description: string
        group: string
        updatedAt?: string
      }>
    }>('/api/admin/settings', { params: group ? { group } : {} }),
  save: (items: Array<{ key: string; value: string }>) =>
    http.post('/api/admin/settings', { items }),
  logs: (limit = 50) =>
    http.get('/api/admin/settings/logs', { params: { limit } }),
}

export const modelsApi = {
  listPublic: () => http.get<ModelItem[]>('/api/models/public'),
  listAdmin: () => http.get<ModelItem[]>('/api/models'),
  create: (data: Record<string, unknown>) => http.post<ModelItem>('/api/models', data),
  update: (id: string, data: Record<string, unknown>) =>
    http.patch<ModelItem>(`/api/models/${id}`, data),
  remove: (id: string) => http.delete(`/api/models/${id}`),
  /** 读取上游渠道模型列表 */
  fetchUpstream: (providerId: string) =>
    http.get<
      Array<{
        name: string
        displayName: string
        brand: string
        logoUrl: string
        brandLabel: string
        owned: string
        alreadyAdded: boolean
      }>
    >(`/api/models/upstream/${providerId}`),
  /** 批量导入到本地模型市场 */
  importModels: (providerId: string, models: Array<Record<string, unknown>>) =>
    http.post<{ created: number; updated: number; total: number }>(
      '/api/models/import',
      { providerId, models },
    ),
  getCapabilities: (id: string) => http.get(`/api/admin/models/${id}/capabilities`),
  setCapabilities: (id: string, data: Record<string, boolean>) =>
    http.patch(`/api/admin/models/${id}/capabilities`, data),
  getPrompt: (id: string) => http.get(`/api/admin/models/${id}/prompt`),
  savePrompt: (
    id: string,
    data: {
      prompt: string
      title?: string
      enabled?: boolean
      priority?: number
      allowOverride?: boolean
      note?: string
      showPrompt?: boolean
    },
  ) => http.post(`/api/admin/models/${id}/prompt`, data),
  restorePrompt: (id: string, version: number) =>
    http.post(`/api/admin/models/${id}/prompt/restore`, { version }),
  previewPrompt: (id: string, messages?: Array<{ role: string; content: string }>) =>
    http.post(`/api/admin/models/${id}/prompt/preview`, { messages }),
}

export const providersApi = {
  list: () => http.get<ProviderItem[]>('/api/providers'),
  create: (data: Record<string, unknown>) => http.post<ProviderItem>('/api/providers', data),
  update: (id: string, data: Record<string, unknown>) =>
    http.patch<ProviderItem>(`/api/providers/${id}`, data),
  remove: (id: string) => http.delete(`/api/providers/${id}`),
  test: (id: string) =>
    http.post<{ success: boolean; statusCode: number; latencyMs: number; message: string }>(
      `/api/providers/${id}/test`,
    ),
  addKey: (id: string, data: { name?: string; apiKey: string }) =>
    http.post(`/api/providers/${id}/keys`, data),
  updateKey: (id: string, keyId: string, data: Record<string, unknown>) =>
    http.patch(`/api/providers/${id}/keys/${keyId}`, data),
  removeKey: (id: string, keyId: string) => http.delete(`/api/providers/${id}/keys/${keyId}`),
}

export const usageApi = {
  logs: (page = 1, pageSize = 20) =>
    http.get<{ total: number; items: UsageLog[] }>('/api/usage/logs', {
      params: { page, pageSize },
    }),
  stats: () =>
    http.get<{
      requests: number
      totalTokens: number
      promptTokens: number
      completionTokens: number
      totalCost: number
      daily?: Array<{ date: string; requests: number; tokens: number; cost: number }>
    }>('/api/usage/stats'),
}

export const developersApi = {
  meta: () =>
    http.get<{
      product: string
      baseUrl: string
      auth: { type: string; header: string; example: string }
      openaiCompatible: boolean
      migrationNote: string
      endpoints: Array<{ method: string; path: string; name: string }>
      errors: Array<{ status: number; code: string; message: string }>
      rateLimits: Array<{ plan: string; rpm: number | string }>
      errorFormat: unknown
      quickstart: Array<{ step: number; title: string; href: string }>
    }>('/api/developers/meta'),
  docs: () =>
    http.get<
      Array<{
        id: string
        slug: string
        title: string
        category: string
        sort: number
        status: string
        updatedAt: string
      }>
    >('/api/developers/docs'),
  doc: (slug: string) =>
    http.get<{
      id: string
      slug: string
      title: string
      content: string
      category: string
      sort: number
      status: string
    }>(`/api/developers/docs/${slug}`),
  models: () =>
    http.get<{
      total: number
      groups: Array<{
        key: string
        label: string
        items: Array<Record<string, unknown>>
      }>
      items: Array<Record<string, unknown>>
    }>('/api/developers/models'),
  errors: () =>
    http.get<{
      format: unknown
      items: Array<{ status: number; code: string; message: string }>
    }>('/api/developers/errors'),
  myAccess: () =>
    http.get<{
      hasPlan: boolean
      planName: string | null
      planCode: string | null
      allowed: Array<{ id: string; name: string; displayName: string }>
      denied: Array<{ id: string; name: string; displayName: string }>
      note?: string
    }>('/api/developers/me/access'),
  myStats: () =>
    http.get<{
      requests: number
      successCount: number
      errorCount: number
      totalTokens: number
      promptTokens: number
      completionTokens: number
      totalCost: number
      modelRank: Array<{
        model: string
        requests: number
        tokens: number
        cost: number
        errors: number
      }>
    }>('/api/developers/me/stats'),
  adminList: () =>
    http.get<
      Array<{
        id: string
        slug: string
        title: string
        content: string
        category: string
        sort: number
        status: string
        updatedAt: string
      }>
    >('/api/admin/api-docs'),
  adminCreate: (data: Record<string, unknown>) =>
    http.post('/api/admin/api-docs', data),
  adminUpdate: (id: string, data: Record<string, unknown>) =>
    http.patch(`/api/admin/api-docs/${id}`, data),
  adminRemove: (id: string) => http.delete(`/api/admin/api-docs/${id}`),
  adminSeed: () => http.post<{ added: number }>('/api/admin/api-docs/seed'),
  adminGetModelDoc: (modelId: string) =>
    http.get(`/api/admin/api-docs/models/${modelId}`),
  adminSaveModelDoc: (
    modelId: string,
    data: { description?: string; parameters?: string; examples?: string },
  ) => http.post(`/api/admin/api-docs/models/${modelId}`, data),
}

export const adminApi = {
  dashboard: () => http.get<DashboardStats>('/api/admin/dashboard'),
  users: (
    page = 1,
    pageSize = 20,
    params: {
      keyword?: string
      status?: string
      levelCode?: string
      riskLevel?: string
      sortBy?: string
      sortOrder?: 'asc' | 'desc'
    } = {},
  ) =>
    http.get<{
      total: number
      items: UserInfo[]
    }>('/api/admin/users', {
      params: {
        page,
        pageSize,
        keyword: params.keyword || undefined,
        status: params.status || undefined,
        levelCode: params.levelCode || undefined,
        riskLevel: params.riskLevel || undefined,
        sortBy: params.sortBy || undefined,
        sortOrder: params.sortOrder || undefined,
      },
    }),
  userDetail: (id: string) => http.get(`/api/admin/users/${id}`),
  updateUser: (id: string, data: Record<string, unknown>) =>
    http.patch(`/api/admin/users/${id}`, data),
  setBalance: (id: string, balance: number) =>
    http.patch(`/api/admin/users/${id}/balance`, { balance }),
  adjustQuota: (
    id: string,
    data: { quotaType?: string; delta?: number; total?: number; frozen?: boolean },
  ) => http.post(`/api/admin/users/${id}/quota`, data),
  quotaManage: (id: string) => http.get(`/api/admin/users/${id}/quota-manage`),
  resetPlanQuota: (
    id: string,
    data: { all?: boolean; types?: string[]; reason?: string },
  ) => http.post(`/api/admin/users/${id}/quota-reset`, data),
  adjustPlanQuota: (
    id: string,
    data: {
      adjustments: Array<{ quotaType: string; delta: number }>
      reason?: string
      expireTime?: string
    },
  ) => http.post(`/api/admin/users/${id}/quota-adjust`, data),
  quotaLogs: (id: string, page = 1, pageSize = 50) =>
    http.get(`/api/admin/users/${id}/quota-logs`, {
      params: { page, pageSize },
    }),
  setStatus: (id: string, status: string) =>
    http.patch(`/api/admin/users/${id}/status`, { status }),
  banUser: (id: string, data: { reason?: string; note?: string; hours?: number }) =>
    http.post(`/api/admin/users/${id}/ban`, data),
  unbanUser: (id: string) => http.post(`/api/admin/users/${id}/unban`),
  resetPassword: (
    id: string,
    data?: { temporaryPassword?: string; forceChange?: boolean },
  ) => http.post(`/api/admin/users/${id}/reset-password`, data || {}),
  forcePasswordChange: (id: string, force = true) =>
    http.post(`/api/admin/users/${id}/force-password-change`, { force }),
  forceLogout: (id: string) => http.post(`/api/admin/users/${id}/force-logout`),
  riskControl: (
    id: string,
    data: {
      action: 'set_risk' | 'limit' | 'freeze_api' | 'unfreeze_api' | 'ban'
      riskScore?: number
      riskLevel?: string
      rateLimitPerMin?: number
      maxConcurrency?: number
      reason?: string
    },
  ) => http.post(`/api/admin/users/${id}/risk`, data),
  assignPlan: (
    id: string,
    data: { planId: string; days?: number; expireNow?: boolean },
  ) => http.post(`/api/admin/users/${id}/plan`, data),
  notifyUser: (id: string, data: { title: string; content?: string; type?: string }) =>
    http.post(`/api/admin/users/${id}/notify`, data),
  resetAllApiKeys: (id: string) =>
    http.post(`/api/admin/users/${id}/api-keys/reset-all`),
  setApiKeyStatus: (id: string, keyId: string, status: 'ACTIVE' | 'DISABLED') =>
    http.patch(`/api/admin/users/${id}/api-keys/${keyId}/status`, { status }),
  deleteApiKey: (id: string, keyId: string) =>
    http.delete(`/api/admin/users/${id}/api-keys/${keyId}`),
  softDeleteUser: (id: string) => http.delete(`/api/admin/users/${id}`),
  hardDeleteUser: (id: string) =>
    http.delete(`/api/admin/users/${id}/permanent`, { data: { confirm: 'DELETE' } }),
  batchUsers: (data: {
    ids: string[]
    action: 'disable' | 'enable' | 'notify' | 'adjust_quota'
    title?: string
    content?: string
    quotaType?: string
    delta?: number
  }) => http.post('/api/admin/users/batch', data),
  actionLogs: (page = 1, pageSize = 50, targetUserId?: string) =>
    http.get('/api/admin/users/action-logs', {
      params: { page, pageSize, targetUserId },
    }),
  usageLogs: (page = 1, pageSize = 50) =>
    http.get<{ total: number; items: UsageLog[] }>('/api/admin/usage-logs', {
      params: { page, pageSize },
    }),
}

export const paymentApi = {
  // 用户侧
  packages: () => http.get('/api/payments/packages'),
  billingSummary: () => http.get('/api/payments/billing-summary'),
  createPortal: () => http.post<{ url: string }>('/api/payments/portal'),
  myOrders: (page = 1, pageSize = 20) =>
    http.get('/api/payments/orders', { params: { page, pageSize } }),
  myTransactions: (page = 1, pageSize = 20) =>
    http.get('/api/payments/transactions', { params: { page, pageSize } }),
  createCheckout: (data: {
    amount: number
    currency?: string
    orderType?: 'recharge' | 'plan'
    planId?: string
    captchaToken?: string
    agreeRecharge?: boolean
    agreementVersion?: string
  }) => http.post('/api/payments/checkout', data),
  mockComplete: (orderId: string) =>
    http.post(`/api/payments/mock-complete/${orderId}`),
  // 管理侧
  adminAccounts: () => http.get('/api/admin/payments/accounts'),
  adminCreateAccount: (data: Record<string, unknown>) =>
    http.post('/api/admin/payments/accounts', data),
  adminUpdateAccount: (id: string, data: Record<string, unknown>) =>
    http.patch(`/api/admin/payments/accounts/${id}`, data),
  adminDeleteAccount: (id: string) =>
    http.delete(`/api/admin/payments/accounts/${id}`),
  adminTestAccount: (id: string) =>
    http.post(`/api/admin/payments/accounts/${id}/test`),
  adminDisconnectOAuth: (id: string) =>
    http.post(`/api/admin/payments/accounts/${id}/disconnect-oauth`),
  adminStripeOAuthUrl: (params?: {
    name?: string
    mode?: string
    isDefault?: boolean
  }) =>
    http.get<{ url: string; redirectUri: string }>(
      '/api/admin/payments/stripe/oauth/url',
      {
        params: {
          name: params?.name,
          mode: params?.mode,
          isDefault: params?.isDefault ? '1' : undefined,
        },
      },
    ),
  adminOrders: (page = 1, pageSize = 20, status?: string) =>
    http.get('/api/admin/payments/orders', { params: { page, pageSize, status } }),
  adminRefund: (orderId: string, data?: { amount?: number; reason?: string }) =>
    http.post(`/api/admin/payments/orders/${orderId}/refund`, data || {}),
  adminLogs: (page = 1, pageSize = 50) =>
    http.get('/api/admin/payments/logs', { params: { page, pageSize } }),
}

/** 模型健康监控 + 公开事件 + Status Page Pro */
export const healthApi = {
  publicStatus: () => http.get('/api/status'),
  uptime: (days = 90) => http.get('/api/status/uptime', { params: { days } }),
  calendar: (days = 90) => http.get('/api/status/calendar', { params: { days } }),
  calendarDay: (date: string) => http.get(`/api/status/calendar/${date}`),
  components: () => http.get('/api/status/components'),
  componentDetail: (slug: string) =>
    http.get(`/api/status/components/${encodeURIComponent(slug)}`),
  alerts: () => http.get('/api/status/alerts'),
  activeIncidents: () => http.get('/api/status/incidents'),
  incidentHistory: (limit = 30) =>
    http.get('/api/status/incidents/history', { params: { limit } }),
  incidentDetail: (id: string) => http.get(`/api/status/incidents/${id}`),
  subscribe: (data: { channel: 'email' | 'webhook' | 'inapp'; target: string }) =>
    http.post('/api/status/subscribe', data),
  adminList: () => http.get('/api/admin/health'),
  runCheck: () => http.post('/api/admin/health/check'),
  notifications: (unreadOnly = false) =>
    http.get('/api/admin/health/notifications', { params: { unreadOnly } }),
  markRead: (id: string) => http.patch(`/api/admin/health/notifications/${id}/read`),
  adminIncidents: (params?: { page?: number; pageSize?: number; status?: string }) =>
    http.get('/api/admin/health/incidents', { params }),
  createIncident: (data: Record<string, unknown>) =>
    http.post('/api/admin/health/incidents', data),
  updateIncident: (id: string, data: { status: string; note?: string }) =>
    http.patch(`/api/admin/health/incidents/${id}`, data),
  addIncidentUpdate: (id: string, data: { message: string; status?: string }) =>
    http.post(`/api/admin/health/incidents/${id}/updates`, data),
  resolveIncident: (id: string, note?: string) =>
    http.post(`/api/admin/health/incidents/${id}/resolve`, { note }),
  adminSubscriptions: () => http.get('/api/admin/health/subscriptions'),
  setSubscriptionActive: (id: string, active: boolean) =>
    http.patch(`/api/admin/health/subscriptions/${id}`, { active }),
}

/** 套餐订阅 */
export const plansApi = {
  listPublic: () => http.get<PlanItem[]>('/api/plans'),
  get: (id: string) => http.get<PlanItem>(`/api/plans/${id}`),
  myCurrent: () => http.get<MyPlanStatus>('/api/plans/me/current'),
  subscribe: (id: string, billingCycle: 'WEEKLY' | 'MONTHLY' | 'YEARLY' = 'MONTHLY') =>
    http.post<{
      payment: { provider: string; status: string; amount: number; message?: string }
      balance?: number
      subscription: unknown
    }>(`/api/plans/${id}/subscribe`, { billingCycle }),
  checkout: (
    id: string,
    data: {
      billingCycle?: 'WEEKLY' | 'MONTHLY' | 'YEARLY'
      provider?: 'stripe' | 'paypal' | 'alipay' | 'wechat' | 'mock'
    } = {},
  ) => http.post(`/api/plans/${id}/checkout`, data),
  adminList: () => http.get<PlanItem[]>('/api/admin/plans'),
  adminQuotaCatalog: () =>
    http.get<{
      catalog: Array<{
        type: string
        label: string
        unit: string
        defaultResetType?: string
        defaultResetTime?: string
        resetCycle?: string
        description: string
        sortOrder: number
      }>
      resetTypes?: Array<{ value: string; label: string }>
      modelAccessModes?: Array<{ value: string; label: string }>
      cacheBillingModes?: Array<{ value: string; label: string }>
      templates: Array<{
        id: string
        name: string
        description: string
        monthlyPrice: number
        yearlyPrice: number
        badge?: string
        highlight?: boolean
        modelAccessMode?: string
        cacheBilling?: string
        limits?: Array<{
          limitType: string
          enabled: boolean
          value: number
          resetType?: string
          resetTime?: string
        }>
        quotas?: Record<string, { enabled: boolean; limitValue: number }>
      }>
    }>('/api/admin/plans/quota-catalog'),
  adminCreate: (data: Record<string, unknown>) => http.post<PlanItem>('/api/admin/plans', data),
  adminUpdate: (id: string, data: Record<string, unknown>) =>
    http.patch<PlanItem>(`/api/admin/plans/${id}`, data),
  adminRemove: (id: string) => http.delete(`/api/admin/plans/${id}`),
  adminBindModels: (id: string, modelIds: string[]) =>
    http.put<PlanItem>(`/api/admin/plans/${id}/models`, { modelIds }),
  adminSubscribers: (id: string) => http.get(`/api/admin/plans/${id}/subscribers`),
  adminAssign: (data: {
    userId: string
    planId: string
    billingCycle?: 'WEEKLY' | 'MONTHLY' | 'YEARLY'
  }) => http.post('/api/admin/plans/assign', data),
}

/** AI 缓存管理 */
export const cacheApi = {
  stats: () => http.get('/api/admin/cache/stats'),
  settings: () => http.get('/api/admin/cache/settings'),
  updateSettings: (data: Record<string, unknown>) =>
    http.patch('/api/admin/cache/settings', data),
  list: (params: {
    page?: number
    pageSize?: number
    keyword?: string
    userId?: string
    modelName?: string
  }) => http.get('/api/admin/cache', { params }),
  remove: (id: string) => http.delete(`/api/admin/cache/${id}`),
  clearExpired: () => http.delete('/api/admin/cache/expired'),
  clearAll: () => http.delete('/api/admin/cache/all'),
}

/** 公开 AI 数据分析 */
export const analyticsApi = {
  overview: (days = 30) => http.get('/api/analytics/overview', { params: { days } }),
  keywords: (params?: { limit?: number; days?: number }) =>
    http.get('/api/analytics/keywords', { params }),
  heatmap: (params?: { days?: number; top?: number }) =>
    http.get('/api/analytics/heatmap', { params }),
  trends: () => http.get('/api/analytics/trends'),
}

/** 用户数据贡献 */
export const privacyApi = {
  get: () =>
    http.get<{ analyticsEnabled: boolean; trainingEnabled: boolean }>('/api/users/me/privacy'),
  update: (data: { analyticsEnabled?: boolean; trainingEnabled?: boolean }) =>
    http.patch('/api/users/me/privacy', data),
}

/** 管理端数据集 */
export const datasetApi = {
  stats: () => http.get('/api/admin/dataset/stats'),
  list: (params: {
    page?: number
    pageSize?: number
    taskType?: string
    modelName?: string
    reviewStatus?: string
    forTraining?: boolean
  }) => http.get('/api/admin/dataset', { params }),
  review: (id: string, reviewStatus: string) =>
    http.patch(`/api/admin/dataset/${id}/review`, { reviewStatus }),
  remove: (id: string) => http.delete(`/api/admin/dataset/${id}`),
  purge: (data: { olderThanDays?: number; reviewStatus?: string }) =>
    http.post('/api/admin/dataset/purge', data),
  export: (data: { format?: 'jsonl' | 'csv'; forTrainingOnly?: boolean; limit?: number }) =>
    http.post('/api/admin/dataset/export', data, { responseType: 'blob' }),
}

/** AI 工作空间 */
export const workspaceApi = {
  me: (config?: { silent?: boolean }) =>
    http.get<WorkspaceItem[] | { items: WorkspaceItem[] }>('/api/workspaces/me', config),
  create: (data: {
    name: string
    description?: string
    avatar?: string
    timezone?: string
  }) => http.post<WorkspaceItem>('/api/workspaces', data),
  get: (id: string) => http.get<WorkspaceItem>(`/api/workspaces/${id}`),
  update: (
    id: string,
    data: {
      name?: string
      description?: string
      avatar?: string
      timezone?: string
      defaultModelId?: string
    },
  ) => http.patch<WorkspaceItem>(`/api/workspaces/${id}`, data),
  members: (id: string, config?: { silent?: boolean }) =>
    http.get<WorkspaceMemberItem[] | { items: WorkspaceMemberItem[] }>(
      `/api/workspaces/${id}/members`,
      config,
    ),
  createInvite: (
    id: string,
    data?: { email?: string; maxUses?: number; expiresAt?: string },
  ) => http.post<WorkspaceInviteItem>(`/api/workspaces/${id}/invites`, data || {}),
  listInvites: (id: string, config?: { silent?: boolean }) =>
    http.get<WorkspaceInviteItem[] | { items: WorkspaceInviteItem[] }>(
      `/api/workspaces/${id}/invites`,
      config,
    ),
  acceptInvite: (token: string) =>
    http.post<WorkspaceItem | { workspace: WorkspaceItem }>(
      `/api/workspaces/invites/${encodeURIComponent(token)}/accept`,
    ),
  seatCheckout: (
    id: string,
    data?: { addSeats?: number; seats?: number; quantity?: number; provider?: string },
  ) =>
    http.post(`/api/workspaces/${id}/seats/checkout`, {
      addSeats: data?.addSeats ?? data?.seats ?? data?.quantity ?? 1,
    }),
  usageStats: (id: string, config?: { silent?: boolean }) =>
    http.get<WorkspaceUsageStats>(`/api/workspaces/${id}/usage/stats`, config),
  exportData: (id: string) =>
    http.post(`/api/workspaces/${id}/export`, {}, { responseType: 'blob' }),
  softDelete: (id: string) => http.delete(`/api/workspaces/${id}`),
  adminList: (params?: { page?: number; pageSize?: number; includeDeleted?: boolean }) =>
    http.get('/api/admin/workspaces', {
      params: {
        page: params?.page ?? 1,
        pageSize: params?.pageSize ?? 50,
        // 管理端默认含软删，便于恢复
        includeDeleted: params?.includeDeleted === false ? '0' : '1',
      },
    }),
  adminRestore: (id: string) => http.post(`/api/admin/workspaces/${id}/restore`),
}

export type EcosystemModelItem = {
  id: string
  slug: string
  name: string
  modelKey: string
  vendor: string
  version: string
  description: string
  releaseDate?: string | null
  contextLength: number
  protocol: string
  inputPrice: number
  outputPrice: number
  imagePrice?: number
  audioPrice?: number
  tags: string[]
  capabilities: Record<string, boolean>
  scenarios: string[]
  logoUrl?: string
  websiteUrl?: string
  apiModelName?: string
  published?: boolean
  sortOrder?: number
  globalRank?: number
  benchmarkScore?: number
  sourceName?: string
  standard?: string
  observedAt?: string
  scores?: Array<{
    id: string
    score: number
    rank: number | null
    sourceName: string
    standard: string
    observedAt: string
    benchmark: {
      id: string
      code: string
      name: string
      source: string
      category: string
      standard: string
    }
  }>
  history?: Array<{
    id: string
    benchmarkId: string
    score: number | null
    rank: number | null
    inputPrice: number | null
    outputPrice: number | null
    sourceName: string
    recordedAt: string
  }>
  timeline?: Array<EcosystemTimelineEvent>
}

export type EcosystemTimelineEvent = {
  id: string
  modelId?: string | null
  provider: string
  modelName: string
  version: string
  eventType: string
  title: string
  description: string
  eventDate: string
  sourceUrl: string
  imageUrl: string
  paramDelta?: Record<string, unknown>
  published?: boolean
}

export const modelIntelApi = {
  overview: () => http.get('/api/model-intel/overview'),
  benchmarks: () => http.get('/api/model-intel/benchmarks'),
  models: (params?: { q?: string; vendor?: string }) =>
    http.get<EcosystemModelItem[]>('/api/model-intel/models', { params }),
  model: (slug: string) =>
    http.get<EcosystemModelItem>(`/api/model-intel/models/${slug}`),
  ranking: (params?: { category?: string; limit?: number }) =>
    http.get<{
      category: string
      label: string
      benchmark: Record<string, unknown> | null
      items: EcosystemModelItem[]
    }>('/api/model-intel/ranking', { params }),
  timeline: (params?: { eventType?: string; provider?: string; limit?: number }) =>
    http.get<{ items: EcosystemTimelineEvent[] }>('/api/model-intel/timeline', {
      params,
    }),
  compare: (slugs: string[]) =>
    http.get<{ items: EcosystemModelItem[] }>('/api/model-intel/compare', {
      params: { slugs: slugs.join(',') },
    }),
  admin: {
    seed: () => http.post('/api/admin/model-intel/seed'),
    syncOpenRouter: (data?: { replace?: boolean; maxModels?: number }) =>
      http.post('/api/admin/model-intel/sync/openrouter', data || { replace: true }),
    models: () => http.get<EcosystemModelItem[]>('/api/admin/model-intel/models'),
    createModel: (data: Record<string, unknown>) =>
      http.post('/api/admin/model-intel/models', data),
    updateModel: (id: string, data: Record<string, unknown>) =>
      http.patch(`/api/admin/model-intel/models/${id}`, data),
    removeModel: (id: string) => http.delete(`/api/admin/model-intel/models/${id}`),
    benchmarks: () => http.get('/api/admin/model-intel/benchmarks'),
    createBenchmark: (data: Record<string, unknown>) =>
      http.post('/api/admin/model-intel/benchmarks', data),
    updateBenchmark: (id: string, data: Record<string, unknown>) =>
      http.patch(`/api/admin/model-intel/benchmarks/${id}`, data),
    removeBenchmark: (id: string) =>
      http.delete(`/api/admin/model-intel/benchmarks/${id}`),
    scores: () => http.get('/api/admin/model-intel/scores'),
    createScore: (data: Record<string, unknown>) =>
      http.post('/api/admin/model-intel/scores', data),
    updateScore: (id: string, data: Record<string, unknown>) =>
      http.patch(`/api/admin/model-intel/scores/${id}`, data),
    removeScore: (id: string) => http.delete(`/api/admin/model-intel/scores/${id}`),
    timeline: () => http.get('/api/admin/model-intel/timeline'),
    createTimeline: (data: Record<string, unknown>) =>
      http.post('/api/admin/model-intel/timeline', data),
    updateTimeline: (id: string, data: Record<string, unknown>) =>
      http.patch(`/api/admin/model-intel/timeline/${id}`, data),
    removeTimeline: (id: string) =>
      http.delete(`/api/admin/model-intel/timeline/${id}`),
    syncTasks: () => http.get('/api/admin/model-intel/sync-tasks'),
    createSyncTask: (data: Record<string, unknown>) =>
      http.post('/api/admin/model-intel/sync-tasks', data),
    updateSyncTask: (id: string, data: Record<string, unknown>) =>
      http.patch(`/api/admin/model-intel/sync-tasks/${id}`, data),
    removeSyncTask: (id: string) =>
      http.delete(`/api/admin/model-intel/sync-tasks/${id}`),
    runSyncTask: (id: string, data?: { csvText?: string; json?: unknown }) =>
      http.post(`/api/admin/model-intel/sync-tasks/${id}/run`, data || {}),
  },
}