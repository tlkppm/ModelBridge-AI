/** 系统设置默认项：分组 + 类型 + 描述 */
export type SettingDef = {
  key: string;
  value: string;
  type: 'string' | 'number' | 'boolean' | 'json';
  group: string;
  description: string;
};

export const SETTING_DEFAULTS: SettingDef[] = [
  // general
  { key: 'site_name', value: 'ModelBridge AI', type: 'string', group: 'general', description: '网站名称' },
  { key: 'site_logo', value: '', type: 'string', group: 'general', description: '网站 Logo URL' },
  { key: 'site_favicon', value: '', type: 'string', group: 'general', description: '网站图标' },
  { key: 'site_description', value: '模型桥接云 · 统一 AI API 入口', type: 'string', group: 'general', description: '网站描述' },
  { key: 'home_title', value: '一处接入，掌控全球 AI 算力', type: 'string', group: 'general', description: '首页标题' },
  { key: 'seo_keywords', value: 'AI,API,LLM,OpenAI', type: 'string', group: 'general', description: 'SEO 关键词' },
  { key: 'icp_beian', value: '', type: 'string', group: 'general', description: 'ICP 备案号' },
  { key: 'copyright', value: '© ModelBridge AI', type: 'string', group: 'general', description: '版权信息' },
  { key: 'support_contact', value: 'support@modelbridge.local', type: 'string', group: 'general', description: '客服联系方式' },
  { key: 'login_tagline', value: '统一协议 · 智能路由 · 企业级安全边界', type: 'string', group: 'general', description: '登录页宣传语' },
  { key: 'login_announcement', value: '', type: 'string', group: 'general', description: '登录页公告' },
  { key: 'maintenance_mode', value: 'false', type: 'boolean', group: 'general', description: '维护模式' },
  { key: 'maintenance_message', value: '系统维护中，请稍后再试', type: 'string', group: 'general', description: '维护公告' },
  { key: 'maintenance_eta', value: '', type: 'string', group: 'general', description: '预计恢复时间' },

  // user / register
  { key: 'register_mode', value: 'OPEN', type: 'string', group: 'user', description: 'OPEN | INVITE_ONLY | CLOSE | REVIEW（邀请码在「邀请码管理」中创建，非全局固定码）' },
  { key: 'default_user_level', value: 'STANDARD', type: 'string', group: 'user', description: '默认用户等级' },
  { key: 'default_plan_name', value: 'Free', type: 'string', group: 'user', description: '默认套餐名' },
  { key: 'register_gift_balance', value: '10', type: 'number', group: 'user', description: '注册赠送余额(USD)' },
  { key: 'register_gift_tokens', value: '100000', type: 'number', group: 'user', description: '注册赠送 Token' },
  { key: 'require_email_verify', value: 'false', type: 'boolean', group: 'user', description: '注册需邮箱验证' },
  { key: 'max_api_keys_per_user', value: '20', type: 'number', group: 'user', description: '每用户最大 API Key 数' },
  { key: 'invite_code_required', value: 'false', type: 'boolean', group: 'user', description: '开放注册时仍要求邀请码（true 时注册页显示邀请码框）' },

  // api gateway
  { key: 'api_base_url', value: '', type: 'string', group: 'api', description: '对外 API Base URL' },
  { key: 'api_default_version', value: 'v1', type: 'string', group: 'api', description: '默认 API 版本' },
  { key: 'api_timeout_ms', value: '120000', type: 'number', group: 'api', description: '请求超时(ms)' },
  { key: 'api_max_body_mb', value: '20', type: 'number', group: 'api', description: '最大请求体 MB' },
  { key: 'api_max_tokens', value: '128000', type: 'number', group: 'api', description: '默认最大 Token' },
  { key: 'api_default_model', value: '', type: 'string', group: 'api', description: '默认模型' },
  { key: 'api_default_temperature', value: '0.7', type: 'number', group: 'api', description: '默认温度' },

  // model
  { key: 'models_public_list', value: 'true', type: 'boolean', group: 'model', description: '公开模型列表' },
  { key: 'models_show_price', value: 'true', type: 'boolean', group: 'model', description: '显示模型价格' },
  { key: 'models_public_status', value: 'true', type: 'boolean', group: 'model', description: '公开模型状态' },
  { key: 'models_user_select', value: 'true', type: 'boolean', group: 'model', description: '允许用户选模型' },
  { key: 'route_mode', value: 'stable', type: 'string', group: 'model', description: 'speed|price|stable|random' },
  { key: 'route_retry_count', value: '2', type: 'number', group: 'model', description: '失败重试次数' },
  { key: 'route_max_latency_ms', value: '8000', type: 'number', group: 'model', description: '最大延迟阈值' },
  { key: 'route_auto_switch', value: 'true', type: 'boolean', group: 'model', description: '自动切换备用' },

  // cache
  { key: 'cache_enabled', value: 'true', type: 'boolean', group: 'cache', description: '缓存开关' },
  { key: 'cache_ttl_hours', value: '24', type: 'number', group: 'cache', description: '默认缓存 TTL 小时' },
  { key: 'cache_max_entries', value: '10000', type: 'number', group: 'cache', description: '最大缓存条数' },
  { key: 'cache_hit_charge', value: 'false', type: 'boolean', group: 'cache', description: '命中是否扣额度' },
  { key: 'cache_cleanup_hours', value: '6', type: 'number', group: 'cache', description: '自动清理周期小时' },

  // health
  { key: 'health_interval_sec', value: '60', type: 'number', group: 'health', description: '检测间隔秒' },
  { key: 'health_fail_threshold', value: '5', type: 'number', group: 'health', description: '失败次数阈值' },
  { key: 'health_switch_threshold', value: '5', type: 'number', group: 'health', description: '自动切换阈值' },
  { key: 'health_recover_success', value: '5', type: 'number', group: 'health', description: '恢复所需连续成功' },
  { key: 'health_score_switch', value: '60', type: 'number', group: 'health', description: '评分低于此切换' },

  // plan / billing
  { key: 'plan_enabled', value: 'true', type: 'boolean', group: 'plan', description: '启用套餐' },
  { key: 'plan_allow_free', value: 'true', type: 'boolean', group: 'plan', description: '允许免费套餐' },
  { key: 'plan_auto_renew', value: 'false', type: 'boolean', group: 'plan', description: '自动续费' },
  { key: 'plan_expire_action', value: 'downgrade_free', type: 'string', group: 'plan', description: '过期处理' },
  { key: 'billing_mode', value: 'token', type: 'string', group: 'billing', description: 'token|time|request' },
  { key: 'billing_input_multiplier', value: '1', type: 'number', group: 'billing', description: '输入 Token 倍率' },
  { key: 'billing_output_multiplier', value: '1', type: 'number', group: 'billing', description: '输出 Token 倍率' },
  { key: 'billing_cache_multiplier', value: '0', type: 'number', group: 'billing', description: '缓存命中倍率' },
  { key: 'billing_min_charge', value: '0', type: 'number', group: 'billing', description: '最低消费' },
  { key: 'credit_allow_overdraft', value: 'false', type: 'boolean', group: 'billing', description: 'AI Credit 用尽后是否仍允许请求（默认拒绝）' },

  // checkin（展示用；权威配置在 checkin_settings 表）
  { key: 'checkin_enabled', value: 'false', type: 'boolean', group: 'checkin', description: '签到功能开关（与签到管理页同步）' },
  { key: 'checkin_daily_reward', value: '0.05', type: 'number', group: 'checkin', description: '每日签到奖励 USD' },
  { key: 'checkin_max_balance', value: '10', type: 'number', group: 'checkin', description: '签到最大余额上限 USD（0=不限）' },
  { key: 'checkin_min_balance', value: '0', type: 'number', group: 'checkin', description: '仅余额低于此值可签到（0=不启用）' },
  { key: 'recharge_packages', value: '5,10,50,100', type: 'string', group: 'billing', description: '用户充值档位（美元，逗号分隔）' },
  { key: 'recharge_enabled', value: 'false', type: 'boolean', group: 'billing', description: '充值功能总开关（默认关闭）' },
  { key: 'recharge_agreement_enabled', value: 'false', type: 'boolean', group: 'billing', description: '是否已启用充值协议' },
  { key: 'recharge_agreement_version', value: '', type: 'string', group: 'billing', description: '当前充值协议版本号（发布时自动更新）' },
  { key: 'default_currency', value: 'USD', type: 'string', group: 'billing', description: '默认货币 USD|EUR|CNY' },
  // Stripe Connect OAuth（平台侧 ca_ / sk_）
  { key: 'stripe_connect_client_id', value: '', type: 'string', group: 'billing', description: 'Stripe Connect Client ID (ca_...)' },
  { key: 'stripe_connect_secret', value: '', type: 'string', group: 'billing', description: 'Stripe 平台 Secret Key (sk_...)，用于 OAuth 换 token' },
  { key: 'stripe_connect_redirect_uri', value: '', type: 'string', group: 'billing', description: 'OAuth 回调 URL，空则用 API 根 + /api/payments/stripe/oauth/callback' },
  { key: 'stripe_portal_return_path', value: '/billing', type: 'string', group: 'billing', description: 'Customer Portal 返回路径' },

  // workspace / team
  { key: 'workspace_enabled', value: 'true', type: 'boolean', group: 'workspace', description: '启用 AI 工作空间' },
  { key: 'workspace_first_seat_free_months', value: '48', type: 'number', group: 'workspace', description: '首席位免费月数' },
  { key: 'workspace_max_members', value: '100', type: 'number', group: 'workspace', description: '单工作空间最大成员' },
  { key: 'workspace_invite_max_uses', value: '50', type: 'number', group: 'workspace', description: '默认邀请链接最大使用次数' },
  { key: 'workspace_default_plan_name', value: 'Team', type: 'string', group: 'workspace', description: '默认 Workspace 套餐名' },

  // security
  { key: 'jwt_expires_in', value: '7d', type: 'string', group: 'security', description: 'JWT 过期' },
  { key: 'refresh_expires_in', value: '30d', type: 'string', group: 'security', description: 'Refresh 过期' },
  { key: 'password_min_length', value: '8', type: 'number', group: 'security', description: '密码最小长度' },
  { key: 'login_fail_limit', value: '5', type: 'number', group: 'security', description: '登录失败锁定次数' },
  { key: 'login_lock_minutes', value: '15', type: 'number', group: 'security', description: '锁定分钟' },
  { key: 'api_key_bytes', value: '24', type: 'number', group: 'security', description: 'API Key 随机字节' },
  { key: 'rate_limit_per_minute', value: '60', type: 'number', group: 'security', description: '每分钟请求上限' },

  // Captcha / Turnstile
  { key: 'captcha_enabled', value: 'false', type: 'boolean', group: 'security', description: '是否启用人机验证' },
  { key: 'captcha_mode', value: 'RISK_BASED', type: 'string', group: 'security', description: 'OFF | ALWAYS | RISK_BASED（默认风险触发）' },
  { key: 'captcha_provider', value: 'cloudflare_turnstile', type: 'string', group: 'security', description: 'cloudflare_turnstile | google_recaptcha（预留）' },
  { key: 'captcha_site_key', value: '', type: 'string', group: 'security', description: 'Turnstile Site Key' },
  { key: 'captcha_secret_key', value: '', type: 'string', group: 'security', description: 'Turnstile Secret Key（加密存储）' },
  { key: 'captcha_risk_login_fails', value: '3', type: 'number', group: 'security', description: '同 IP 登录失败 N 次后要求验证码' },
  { key: 'captcha_risk_register_count', value: '5', type: 'number', group: 'security', description: '同 IP 1 小时注册 N 次后要求验证码' },
  { key: 'captcha_risk_request_count', value: '30', type: 'number', group: 'security', description: '同 IP 5 分钟敏感请求 N 次后要求验证码' },

  // OAuth（需启用 + 填写 Client ID 后，登录页才展示对应按钮）
  { key: 'oauth_google_enabled', value: 'false', type: 'boolean', group: 'security', description: '启用 Google 登录' },
  { key: 'oauth_google_client_id', value: '', type: 'string', group: 'security', description: 'Google OAuth Client ID' },
  { key: 'oauth_github_enabled', value: 'false', type: 'boolean', group: 'security', description: '启用 GitHub 登录' },
  { key: 'oauth_github_client_id', value: '', type: 'string', group: 'security', description: 'GitHub OAuth Client ID' },
  { key: 'oauth_microsoft_enabled', value: 'false', type: 'boolean', group: 'security', description: '启用 Microsoft 登录' },
  { key: 'oauth_microsoft_client_id', value: '', type: 'string', group: 'security', description: 'Microsoft OAuth Client ID' },

  // mail / notify
  { key: 'smtp_host', value: '', type: 'string', group: 'mail', description: 'SMTP 主机' },
  { key: 'smtp_port', value: '587', type: 'number', group: 'mail', description: 'SMTP 端口' },
  { key: 'smtp_user', value: '', type: 'string', group: 'mail', description: 'SMTP 用户' },
  { key: 'smtp_pass', value: '', type: 'string', group: 'mail', description: 'SMTP 密码' },
  { key: 'smtp_from', value: '', type: 'string', group: 'mail', description: '发件人' },
  { key: 'notify_site_banner', value: 'true', type: 'boolean', group: 'notify', description: '网站公告' },
  { key: 'notify_model_alert', value: 'true', type: 'boolean', group: 'notify', description: '模型异常通知' },
  { key: 'notify_email', value: 'false', type: 'boolean', group: 'notify', description: '邮件通知' },
  { key: 'notify_webhook', value: 'false', type: 'boolean', group: 'notify', description: 'Webhook 通知' },

  // file / analytics / log / backup
  { key: 'upload_max_mb', value: '10', type: 'number', group: 'file', description: '最大上传 MB' },
  { key: 'upload_allow_types', value: 'image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt', type: 'string', group: 'file', description: '允许类型' },
  { key: 'analytics_enabled', value: 'true', type: 'boolean', group: 'analytics', description: '匿名统计' },
  { key: 'analytics_keywords', value: 'true', type: 'boolean', group: 'analytics', description: '关键词分析' },
  { key: 'analytics_public_rank', value: 'true', type: 'boolean', group: 'analytics', description: '公开排行' },
  { key: 'analytics_retention_days', value: '90', type: 'number', group: 'analytics', description: '数据保留天' },
  { key: 'log_level', value: 'INFO', type: 'string', group: 'log', description: 'ERROR|WARN|INFO|DEBUG' },
  { key: 'log_retention_days', value: '30', type: 'number', group: 'log', description: '日志保留天' },
  { key: 'backup_enabled', value: 'false', type: 'boolean', group: 'backup', description: '自动备份' },
  { key: 'backup_cron_hours', value: '24', type: 'number', group: 'backup', description: '备份周期小时' },
  { key: 'backup_path', value: '../database/backups', type: 'string', group: 'backup', description: '备份路径' },
];

export const SETTING_GROUPS = [
  { id: 'general', label: '基础设置' },
  { id: 'user', label: '用户与注册' },
  { id: 'api', label: 'API 网关' },
  { id: 'model', label: '模型与路由' },
  { id: 'cache', label: '缓存' },
  { id: 'health', label: '健康监控' },
  { id: 'plan', label: '套餐' },
  { id: 'billing', label: '计费' },
  { id: 'checkin', label: '签到系统' },
  { id: 'security', label: '安全' },
  { id: 'mail', label: '邮件' },
  { id: 'notify', label: '通知' },
  { id: 'file', label: '文件上传' },
  { id: 'analytics', label: '数据分析' },
  { id: 'log', label: '日志' },
  { id: 'backup', label: '备份' },
  { id: 'advanced', label: '高级变量' },
] as const;