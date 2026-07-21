<template>
  <div class="min-h-screen bg-slate-50">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
        <router-link to="/" class="text-sm font-semibold text-slate-900">
          ModelBridge AI
        </router-link>
        <div class="flex gap-4 text-sm text-slate-500">
          <router-link class="hover:text-indigo-600" to="/terms">用户协议</router-link>
          <router-link class="font-medium text-indigo-600" to="/privacy">隐私政策</router-link>
          <router-link class="hover:text-indigo-600" to="/register">返回注册</router-link>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-6 py-10">
      <article class="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 class="text-3xl font-semibold text-slate-900">隐私政策</h1>
        <p class="mt-2 text-sm text-slate-500">生效日期：2026-03-01 · 版本 1.0</p>

        <div class="prose-legal mt-8 space-y-6 text-sm leading-7 text-slate-700">
          <section>
            <h2>1. 我们收集的信息</h2>
            <ul>
              <li>账号信息：用户名、邮箱、手机号（如提供）、密码哈希、昵称与头像；</li>
              <li>使用信息：API 调用元数据（模型名、Token 量、延迟、状态码）、登录日志（IP、设备、浏览器）；</li>
              <li>计费信息：余额变动、套餐订阅、额度使用记录；</li>
              <li>内容数据：您主动提交的提示词与模型返回内容，仅用于提供服务，除非您另行授权数据分析。</li>
            </ul>
          </section>

          <section>
            <h2>2. 信息如何使用</h2>
            <ul>
              <li>提供、维护与改进平台服务；</li>
              <li>身份认证、安全风控、异常登录与滥用检测；</li>
              <li>计费、额度控制与客服支持；</li>
              <li>在获得您同意后，进行匿名化统计分析。</li>
            </ul>
          </section>

          <section>
            <h2>3. 数据共享</h2>
            <p>
              为完成模型调用，请求可能被转发至您配置或平台接入的上游模型供应商。我们不会出售您的个人信息。仅在法律要求、保护平台与用户权益、或经您授权时共享必要信息。
            </p>
          </section>

          <section>
            <h2>4. 数据安全与保留</h2>
            <p>
              我们采用加密传输、访问控制、审计日志等措施保护数据。日志与账单数据按业务与合规需要保留；您可申请导出或删除账户及相关数据（管理员账号除外）。
            </p>
          </section>

          <section>
            <h2>5. Cookie 与本地存储</h2>
            <p>
              平台使用浏览器本地存储保存登录令牌与偏好设置，用于维持会话与改善体验。您可随时清除浏览器数据以退出登录。
            </p>
          </section>

          <section>
            <h2>6. 您的权利</h2>
            <ul>
              <li>访问、更正个人资料；</li>
              <li>导出个人数据；</li>
              <li>删除账户；</li>
              <li>管理数据贡献与分析开关；</li>
              <li>撤回同意（可能影响部分功能）。</li>
            </ul>
          </section>

          <section>
            <h2>7. 未成年人</h2>
            <p>本服务面向具备完全民事行为能力的用户。若您为未成年人，请在监护人同意与指导下使用。</p>
          </section>

          <section>
            <h2>8. 政策更新</h2>
            <p>我们可能适时更新本政策。重大变更将通过站内通知或登录页公告提示。继续使用即表示您知悉更新内容。</p>
          </section>

          <section>
            <h2>9. 联系我们</h2>
            <p>如有隐私相关问题，请通过平台客服联系方式与我们取得联系。</p>
          </section>
        </div>
      </article>
    </main>
  </div>
</template>

<style scoped>
.prose-legal h2 {
  margin-bottom: 0.5rem;
  font-size: 1rem;
  font-weight: 600;
  color: #0f172a;
}
.prose-legal ul {
  list-style: disc;
  padding-left: 1.25rem;
}
.prose-legal li + li {
  margin-top: 0.25rem;
}
</style>