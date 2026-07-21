/**
 * 种子数据：管理员 + 默认套餐 + RBAC + 用户等级 + 错误码
 * Windows: 在 backend 目录执行 npm run prisma:seed
 */
import { PrismaClient, Role, Status } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const PERMISSIONS = [
  { code: 'user.manage', name: '用户管理', description: '查看/编辑用户' },
  { code: 'model.manage', name: '模型管理', description: '模型与协议配置' },
  { code: 'plan.manage', name: '套餐管理', description: '套餐与订阅' },
  { code: 'api.manage', name: 'API 管理', description: '渠道与网关' },
  { code: 'billing.manage', name: '账单管理', description: '余额与计费' },
  { code: 'quota.manage', name: '额度管理', description: '重置/调整用户套餐额度' },
  { code: 'settings.manage', name: '系统设置', description: '平台配置' },
  { code: 'health.manage', name: '健康监控', description: '健康中心与事件' },
  { code: 'cache.manage', name: '缓存管理', description: 'AI 缓存' },
  { code: 'analytics.view', name: '数据分析', description: '匿名统计' },
];

const ROLES: Array<{
  code: string;
  name: string;
  description: string;
  perms: string[] | '*';
}> = [
  {
    code: 'SUPER_ADMIN',
    name: '超级管理员',
    description: '拥有全部权限',
    perms: '*',
  },
  {
    code: 'ADMIN',
    name: '管理员',
    description: '后台管理权限',
    perms: '*',
  },
  {
    code: 'OPERATOR',
    name: '运营',
    description: '运营配置与内容',
    perms: [
      'model.manage',
      'plan.manage',
      'settings.manage',
      'analytics.view',
      'health.manage',
    ],
  },
  {
    code: 'SUPPORT',
    name: '客服',
    description: '用户支持',
    perms: ['user.manage', 'billing.manage', 'quota.manage', 'analytics.view'],
  },
  {
    code: 'USER',
    name: '普通用户',
    description: '默认注册用户',
    perms: [],
  },
  {
    code: 'VIP_USER',
    name: '高级用户',
    description: 'VIP 用户',
    perms: [],
  },
];

const LEVELS = [
  {
    code: 'STANDARD',
    levelName: '普通用户',
    priority: 10,
    rateLimit: 60,
    dailyLimit: 1000,
    description: '默认等级',
  },
  {
    code: 'VERIFIED',
    levelName: '认证用户',
    priority: 20,
    rateLimit: 120,
    dailyLimit: 5000,
    description: '邮箱已验证',
  },
  {
    code: 'VIP',
    levelName: 'VIP 用户',
    priority: 40,
    rateLimit: 300,
    dailyLimit: 20000,
    description: '高级配额',
  },
  {
    code: 'ENTERPRISE',
    levelName: '企业用户',
    priority: 50,
    rateLimit: 600,
    dailyLimit: 0,
    description: '企业优先',
  },
  {
    code: 'DEVELOPER',
    levelName: '开发者用户',
    priority: 30,
    rateLimit: 180,
    dailyLimit: 10000,
    description: '开发者场景',
  },
];

const ERROR_CODES = [
  {
    provider: '*',
    errorCode: 'invalid_api_key',
    errorType: 'invalid_api_key',
    severity: 'CRITICAL',
    action: 'isolate_key',
    message: 'API Key 无效',
  },
  {
    provider: '*',
    errorCode: 'insufficient_quota',
    errorType: 'insufficient_quota',
    severity: 'HIGH',
    action: 'degrade',
    message: '余额/额度不足',
  },
  {
    provider: '*',
    errorCode: 'rate_limit',
    errorType: 'rate_limit',
    severity: 'MEDIUM',
    action: 'switch',
    message: '上游限流',
  },
  {
    provider: '*',
    errorCode: 'model_not_found',
    errorType: 'model_not_found',
    severity: 'HIGH',
    action: 'none',
    message: '模型不存在',
  },
  {
    provider: '*',
    errorCode: 'context_length_exceeded',
    errorType: 'context_length_exceeded',
    severity: 'LOW',
    action: 'none',
    message: '上下文超限',
  },
  {
    provider: '*',
    errorCode: 'server_error',
    errorType: 'server_error',
    severity: 'HIGH',
    action: 'switch',
    message: '上游服务器错误',
  },
];

async function seedRbac() {
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { code: p.code },
      create: p,
      update: { name: p.name, description: p.description },
    });
  }

  const allPerms = await prisma.permission.findMany();
  for (const r of ROLES) {
    const role = await prisma.appRole.upsert({
      where: { code: r.code },
      create: {
        code: r.code,
        name: r.name,
        description: r.description,
        status: Status.ACTIVE,
      },
      update: {
        name: r.name,
        description: r.description,
        status: Status.ACTIVE,
      },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    const codes = r.perms === '*' ? allPerms.map((x) => x.code) : r.perms;
    for (const code of codes) {
      const perm = allPerms.find((x) => x.code === code);
      if (!perm) continue;
      await prisma.rolePermission.create({
        data: { roleId: role.id, permissionId: perm.id },
      });
    }
  }

  for (const lv of LEVELS) {
    await prisma.userLevel.upsert({
      where: { code: lv.code },
      create: lv,
      update: {
        levelName: lv.levelName,
        priority: lv.priority,
        rateLimit: lv.rateLimit,
        dailyLimit: lv.dailyLimit,
        description: lv.description,
      },
    });
  }

  for (const e of ERROR_CODES) {
    await prisma.providerErrorCode.upsert({
      where: {
        provider_errorCode: { provider: e.provider, errorCode: e.errorCode },
      },
      create: e,
      update: {
        errorType: e.errorType,
        severity: e.severity,
        action: e.action,
        message: e.message,
      },
    });
  }
}

async function main() {
  const adminUsername = process.env.ADMIN_USERNAME || 'admin';
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@modelbridge.local';
  const adminPassword = process.env.ADMIN_PASSWORD || 'admin123456';

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  const admin = await prisma.user.upsert({
    where: { username: adminUsername },
    update: {
      role: Role.ADMIN,
      roleCode: 'SUPER_ADMIN',
      levelCode: 'ENTERPRISE',
      emailVerified: true,
    },
    create: {
      username: adminUsername,
      email: adminEmail,
      password: passwordHash,
      role: Role.ADMIN,
      roleCode: 'SUPER_ADMIN',
      levelCode: 'ENTERPRISE',
      balance: 1000,
      status: Status.ACTIVE,
      emailVerified: true,
      onboardingDone: true,
    },
  });

  // ---------- 清理演示渠道 / 模型 / 演示账号 ----------
  await prisma.planModel.deleteMany({});
  await prisma.planUsageLog.deleteMany({});
  await prisma.modelHealthLog.deleteMany({});
  await prisma.modelStatus.deleteMany({});
  await prisma.model.deleteMany({});
  await prisma.providerKey.deleteMany({});
  await prisma.provider.deleteMany({});
  await prisma.userPlan.deleteMany({
    where: { user: { username: 'demo' } },
  });
  await prisma.apiKey.deleteMany({ where: { user: { username: 'demo' } } });
  await prisma.usageLog.deleteMany({ where: { user: { username: 'demo' } } });
  await prisma.user.deleteMany({ where: { username: 'demo' } });

  await seedRbac();

  async function upsertPlan(
    name: string,
    data: {
      description: string;
      monthlyPrice: number;
      yearlyPrice: number;
      displayOrder: number;
      dailyHours: number;
      weeklyHours: number;
      monthlyHours: number;
      monthlyTokens: number;
      monthlyCredit?: number;
      dailyRequests: number;
      monthlyRequests: number;
      allowAllModels: boolean;
      cacheHitFree?: boolean;
      highlight: boolean;
      badge: string;
      planType?: string;
      seatPrice?: number;
      includedSeats?: number;
    },
  ) {
    const cacheHitFree = data.cacheHitFree !== false;
    const planType = data.planType === 'WORKSPACE' ? 'WORKSPACE' : 'PERSONAL';
    const monthlyCredit = data.monthlyCredit ?? 0;
    const modelAccessMode = data.allowAllModels ? 'ALL' : 'SPECIFIC';
    const cacheBilling = cacheHitFree ? 'FREE_ON_HIT' : 'NORMAL';
    const plan = await prisma.plan.upsert({
      where: { name },
      update: {
        description: data.description,
        monthlyPrice: data.monthlyPrice,
        yearlyPrice: data.yearlyPrice,
        displayOrder: data.displayOrder,
        dailyHours: 0,
        weeklyHours: 0,
        monthlyHours: 0,
        monthlyTokens: 0,
        monthlyCredit,
        dailyRequests: data.dailyRequests,
        monthlyRequests: data.monthlyRequests,
        allowAllModels: data.allowAllModels,
        modelAccessMode,
        modelGroupKeys: '[]',
        cacheHitFree,
        cacheBilling,
        cacheDiscount: 0.5,
        highlight: data.highlight,
        badge: data.badge,
        planType,
        seatPrice: data.seatPrice ?? 0,
        includedSeats: data.includedSeats ?? 1,
        status: Status.ACTIVE,
      },
      create: {
        name,
        description: data.description,
        monthlyPrice: data.monthlyPrice,
        yearlyPrice: data.yearlyPrice,
        displayOrder: data.displayOrder,
        dailyHours: 0,
        weeklyHours: 0,
        monthlyHours: 0,
        monthlyTokens: 0,
        monthlyCredit,
        dailyRequests: data.dailyRequests,
        monthlyRequests: data.monthlyRequests,
        allowAllModels: data.allowAllModels,
        modelAccessMode,
        modelGroupKeys: '[]',
        cacheHitFree,
        cacheBilling,
        cacheDiscount: 0.5,
        highlight: data.highlight,
        badge: data.badge,
        planType,
        seatPrice: data.seatPrice ?? 0,
        includedSeats: data.includedSeats ?? 1,
        status: Status.ACTIVE,
      },
    });

    await prisma.planLimit.deleteMany({ where: { planId: plan.id } });
    await prisma.planQuotaItem.deleteMany({ where: { planId: plan.id } });

    const limits: Array<{
      limitType: string;
      value: number;
      unit: string;
      resetType: string;
      resetTime: string;
      enabled: boolean;
      sortOrder: number;
    }> = [];

    if (monthlyCredit > 0 || name === 'Ultra') {
      limits.push({
        limitType: 'CREDIT',
        value: monthlyCredit,
        unit: 'USD',
        resetType: 'monthly',
        resetTime: '1 00:00 UTC',
        enabled: true,
        sortOrder: 10,
      });
    }
    if (data.dailyRequests > 0) {
      limits.push({
        limitType: 'REQUEST_DAY',
        value: data.dailyRequests,
        unit: 'REQUEST',
        resetType: 'daily',
        resetTime: '00:00 UTC',
        enabled: true,
        sortOrder: 40,
      });
    }
    if (data.monthlyRequests > 0) {
      limits.push({
        limitType: 'REQUEST_MONTH',
        value: data.monthlyRequests,
        unit: 'REQUEST',
        resetType: 'monthly',
        resetTime: '1 00:00 UTC',
        enabled: true,
        sortOrder: 50,
      });
    }

    if (limits.length) {
      await prisma.planLimit.createMany({
        data: limits.map((l) => ({
          planId: plan.id,
          limitType: l.limitType,
          value: l.value,
          unit: l.unit,
          resetType: l.resetType,
          resetTime: l.resetTime,
          enabled: l.enabled,
          sortOrder: l.sortOrder,
          meta: '{}',
        })),
      });
      await prisma.planQuotaItem.createMany({
        data: limits
          .filter((l) =>
            ['CREDIT', 'REQUEST_DAY', 'REQUEST_MONTH'].includes(l.limitType),
          )
          .map((l) => ({
            planId: plan.id,
            quotaType:
              l.limitType === 'REQUEST_DAY'
                ? 'REQUEST_DAILY'
                : l.limitType === 'REQUEST_MONTH'
                  ? 'REQUEST_MONTHLY'
                  : 'CREDIT',
            enabled: l.enabled,
            limitValue: l.value,
            unit: l.unit,
            resetCycle: l.resetType === 'daily' ? 'daily' : 'monthly',
            sortOrder: l.sortOrder,
          })),
      });
    }

    return plan;
  }

  await upsertPlan('Free', {
    description: '免费试用，按 AI Credit 计费。管理员配置模型后即可使用。',
    monthlyPrice: 0,
    yearlyPrice: 0,
    displayOrder: 10,
    dailyHours: 0,
    weeklyHours: 0,
    monthlyHours: 0,
    monthlyTokens: 0,
    monthlyCredit: 5,
    dailyRequests: 50,
    monthlyRequests: 1000,
    allowAllModels: true,
    highlight: false,
    badge: '',
  });

  await upsertPlan('Pro', {
    description: '个人开发者套餐。统一 AI Credit 美元计费，不足回落账户余额。',
    monthlyPrice: 19,
    yearlyPrice: 190,
    displayOrder: 20,
    dailyHours: 0,
    weeklyHours: 0,
    monthlyHours: 0,
    monthlyTokens: 0,
    monthlyCredit: 50,
    dailyRequests: 500,
    monthlyRequests: 15_000,
    allowAllModels: true,
    highlight: true,
    badge: '最受欢迎',
  });

  await upsertPlan('Ultra', {
    description: '高额度套餐。适合团队与重度使用，默认 AI Credit 为主限制。',
    monthlyPrice: 49,
    yearlyPrice: 490,
    displayOrder: 30,
    dailyHours: 0,
    weeklyHours: 0,
    monthlyHours: 0,
    monthlyTokens: 0,
    monthlyCredit: 200,
    dailyRequests: 0,
    monthlyRequests: 0,
    allowAllModels: true,
    highlight: false,
    badge: '高额度',
  });

  await upsertPlan('Team', {
    description: 'AI 工作空间团队套餐。共享席位、模型权限与团队 AI Credit。',
    monthlyPrice: 99,
    yearlyPrice: 990,
    displayOrder: 40,
    dailyHours: 0,
    weeklyHours: 0,
    monthlyHours: 0,
    monthlyTokens: 0,
    monthlyCredit: 500,
    dailyRequests: 0,
    monthlyRequests: 100_000,
    allowAllModels: true,
    highlight: true,
    badge: 'Workspace',
    planType: 'WORKSPACE',
    seatPrice: 20,
    includedSeats: 1,
  });

  console.log('Seed completed.');
  console.log(`Admin: ${admin.username} / ${adminPassword} (roleCode=SUPER_ADMIN)`);
  console.log('RBAC roles + user levels + provider error codes ready.');
  console.log('Plans: Free / Pro / Ultra / Team(WORKSPACE) · plan_limits');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });