import { createRouter, createWebHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    // 公开官网首页（未登录可访问）
    {
      path: '/',
      name: 'home',
      component: () => import('@/views/HomeView.vue'),
      meta: { public: true },
    },
    {
      path: '/status',
      name: 'status',
      component: () => import('@/views/StatusView.vue'),
      meta: { public: true },
    },
    {
      path: '/model-status/:slug',
      name: 'model-status',
      component: () => import('@/views/status/ModelStatusDetailView.vue'),
      meta: { public: true },
    },
    {
      path: '/incidents',
      name: 'incidents',
      component: () => import('@/views/status/IncidentsView.vue'),
      meta: { public: true },
    },
    {
      path: '/incidents/:id',
      name: 'incident-detail',
      component: () => import('@/views/status/IncidentDetailView.vue'),
      meta: { public: true },
    },
    {
      path: '/analytics',
      name: 'analytics',
      component: () => import('@/views/AnalyticsView.vue'),
      meta: { public: true },
    },
    {
      path: '/login',
      name: 'login',
      component: () => import('@/views/auth/LoginView.vue'),
      meta: { guest: true },
    },
    {
      path: '/register',
      name: 'register',
      component: () => import('@/views/auth/RegisterView.vue'),
      meta: { guest: true },
    },
    {
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/auth/ForgotPasswordView.vue'),
      meta: { guest: true },
    },
    {
      path: '/terms',
      name: 'terms',
      component: () => import('@/views/legal/TermsView.vue'),
      meta: { public: true },
    },
    {
      path: '/privacy',
      name: 'privacy',
      component: () => import('@/views/legal/PrivacyView.vue'),
      meta: { public: true },
    },
    // 控制台：path 必填；子路由 /dashboard 等需登录
    {
      path: '/',
      component: () => import('@/layouts/MainLayout.vue'),
      children: [
        {
          path: 'dashboard',
          name: 'dashboard',
          component: () => import('@/views/dashboard/DashboardView.vue'),
          meta: { title: '概览', auth: true },
        },
        {
          path: 'api-keys',
          name: 'api-keys',
          component: () => import('@/views/keys/ApiKeysView.vue'),
          meta: { title: 'API Key', auth: true },
        },
        {
          path: 'projects',
          name: 'projects',
          component: () => import('@/views/projects/ProjectsView.vue'),
          meta: { title: '项目', auth: true },
        },
        {
          path: 'models',
          name: 'models',
          component: () => import('@/views/models/ModelsView.vue'),
          meta: { title: '模型市场', auth: true },
        },
        {
          path: 'playground',
          name: 'playground',
          component: () => import('@/views/playground/PlaygroundView.vue'),
          meta: { title: '在线测试', auth: true },
        },
        {
          path: 'usage',
          name: 'usage',
          component: () => import('@/views/usage/UsageView.vue'),
          meta: { title: '使用记录', auth: true },
        },
        {
          path: 'billing',
          name: 'billing',
          component: () => import('@/views/billing/BillingView.vue'),
          meta: { title: '充值账单', auth: true },
        },
        {
          path: 'workspace',
          name: 'workspace',
          component: () => import('@/views/workspace/WorkspaceHome.vue'),
          meta: { title: '工作空间', auth: true },
        },
        {
          path: 'workspace/members',
          name: 'workspace-members',
          component: () => import('@/views/workspace/WorkspaceMembers.vue'),
          meta: { title: '工作空间成员', auth: true },
        },
        {
          path: 'workspace/settings',
          name: 'workspace-settings',
          component: () => import('@/views/workspace/WorkspaceSettings.vue'),
          meta: { title: '工作空间设置', auth: true },
        },
        {
          path: 'workspace/join',
          name: 'workspace-join',
          component: () => import('@/views/workspace/WorkspaceJoin.vue'),
          meta: { title: '加入工作空间', auth: true },
        },
        {
          path: 'security',
          name: 'security',
          component: () => import('@/views/security/SecurityView.vue'),
          meta: { title: '安全中心', auth: true },
        },
        {
          path: 'notifications',
          name: 'notifications',
          component: () => import('@/views/user/NotificationsView.vue'),
          meta: { title: '通知中心', auth: true },
        },
        {
          path: 'profile',
          name: 'profile',
          component: () => import('@/views/profile/ProfileView.vue'),
          meta: { title: '个人中心', auth: true },
        },
        {
          path: 'admin',
          name: 'admin-dashboard',
          component: () => import('@/views/admin/AdminDashboard.vue'),
          meta: { title: '管理后台', auth: true, admin: true },
        },
        {
          path: 'admin/users',
          name: 'admin-users',
          component: () => import('@/views/admin/AdminUsers.vue'),
          meta: { title: '用户管理', auth: true, admin: true },
        },
        {
          path: 'admin/payments',
          name: 'admin-payments',
          component: () => import('@/views/admin/AdminPayments.vue'),
          meta: { title: '支付管理', auth: true, admin: true },
        },
        {
          path: 'admin/agreements',
          name: 'admin-agreements',
          component: () => import('@/views/admin/AdminAgreements.vue'),
          meta: { title: '充值协议', auth: true, admin: true },
        },
        {
          path: 'admin/providers',
          name: 'admin-providers',
          component: () => import('@/views/admin/AdminProviders.vue'),
          meta: { title: '渠道管理', auth: true, admin: true },
        },
        {
          path: 'admin/models',
          name: 'admin-models',
          component: () => import('@/views/admin/AdminModels.vue'),
          meta: { title: '模型管理', auth: true, admin: true },
        },
        {
          path: 'admin/plans',
          name: 'admin-plans',
          component: () => import('@/views/admin/AdminPlans.vue'),
          meta: { title: '套餐管理', auth: true, admin: true },
        },
        {
          path: 'admin/workspaces',
          name: 'admin-workspaces',
          component: () => import('@/views/admin/AdminWorkspaces.vue'),
          meta: { title: '工作空间管理', auth: true, admin: true },
        },
        {
          path: 'admin/cache',
          name: 'admin-cache',
          component: () => import('@/views/admin/AdminCache.vue'),
          meta: { title: 'AI 缓存', auth: true, admin: true },
        },
        {
          path: 'admin/dataset',
          name: 'admin-dataset',
          component: () => import('@/views/admin/AdminDataset.vue'),
          meta: { title: '数据集中心', auth: true, admin: true },
        },
        {
          path: 'admin/health',
          name: 'admin-health',
          component: () => import('@/views/admin/AdminHealth.vue'),
          meta: { title: '模型健康中心', auth: true, admin: true },
        },
        {
          path: 'admin/settings',
          name: 'admin-settings',
          component: () => import('@/views/admin/AdminSettings.vue'),
          meta: { title: '系统设置', auth: true, admin: true },
        },
        {
          path: 'admin/invites',
          name: 'admin-invites',
          component: () => import('@/views/admin/AdminInvites.vue'),
          meta: { title: '邀请码管理', auth: true, admin: true },
        },
        {
          path: 'admin/logs',
          name: 'admin-logs',
          component: () => import('@/views/admin/AdminLogs.vue'),
          meta: { title: '全局日志', auth: true, admin: true },
        },
      ],
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
})

router.beforeEach((to) => {
  const auth = useAuthStore()
  const needAuth = to.matched.some((r) => r.meta.auth === true)
  const isGuest = to.meta.guest === true
  const isAdmin = to.matched.some((r) => r.meta.admin === true)

  if (needAuth && !auth.isLoggedIn) {
    return { path: '/login', query: { redirect: to.fullPath } }
  }
  if (isGuest && auth.isLoggedIn) {
    return { path: '/dashboard' }
  }
  if (isAdmin && !auth.isAdmin) {
    return { path: '/dashboard' }
  }
  // 强制改密：除安全中心外禁止进入其它控制台页
  if (
    auth.isLoggedIn &&
    auth.user?.forcePasswordChange &&
    needAuth &&
    to.path !== '/security'
  ) {
    return { path: '/security', query: { force: '1' } }
  }
  return true
})

export default router