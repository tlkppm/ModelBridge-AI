<template>
  <div class="min-h-screen bg-slate-50">
    <header class="border-b border-slate-200 bg-white">
      <div class="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
        <router-link to="/" class="text-sm font-semibold text-slate-900">
          ModelBridge AI
        </router-link>
        <div class="flex gap-4 text-sm text-slate-500">
          <router-link class="hover:text-indigo-600" to="/privacy">隐私政策</router-link>
          <router-link class="hover:text-indigo-600" to="/login">登录</router-link>
        </div>
      </div>
    </header>

    <main class="mx-auto max-w-3xl px-6 py-10">
      <article class="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <h1 class="text-3xl font-semibold text-slate-900">用户协议</h1>
        <p class="mt-2 text-sm text-slate-500">最后更新：2026-03-14 · 版本 1.0</p>

        <div class="prose-legal mt-8 space-y-6 text-sm leading-7 text-slate-700">
          <section>
            <h2>一、协议范围</h2>
            <p>
              欢迎使用 ModelBridge AI（下称「本平台」）。本协议是您与本平台运营方之间关于注册、访问与使用
              ModelBridge AI 网站、控制台、API 及相关服务的法律协议。点击同意、注册账号或以其他方式使用本服务，即视为您已阅读并接受本协议全部条款。
            </p>
          </section>

          <section>
            <h2>二、账号与安全</h2>
            <ul>
              <li>您应提供真实、准确的注册信息，并及时更新。</li>
              <li>您应对账号、密码、API Key、邀请码等凭证的保管与使用行为负责。</li>
              <li>发现账号被盗用或异常调用时，应立即修改密码并联系客服。</li>
              <li>不得将账号出借、转让、共享给第三方用于绕过平台限制。</li>
            </ul>
          </section>

          <section>
            <h2>三、服务说明</h2>
            <p>
              本平台提供 AI 模型桥接、API 代理、路由、额度与计费、健康监控等能力。上游模型由第三方提供，
              输出内容可能存在错误、延迟或中断。我们会尽合理努力保障可用性，但不对上游服务的连续性与结果正确性作绝对保证。
            </p>
          </section>

          <section>
            <h2>四、合法使用</h2>
            <p>您承诺不会将本服务用于以下用途（包括但不限于）：</p>
            <ul>
              <li>违反适用法律法规或侵害他人合法权益；</li>
              <li>生成、传播违法、欺诈、仇恨、暴力或明显有害内容；</li>
              <li>攻击、探测、绕过平台或上游的安全与限流机制；</li>
              <li>恶意刷量、滥用免费额度、共享或倒卖 API Key；</li>
              <li>未经授权的数据爬取、模型蒸馏或违反上游服务条款的使用。</li>
            </ul>
          </section>

          <section>
            <h2>五、费用与额度</h2>
            <ul>
              <li>套餐、Token、请求次数、并发等额度以控制台展示及订单记录为准。</li>
              <li>余额、订阅与赠送额度可能因活动、管理员调整或违规处置而变化。</li>
              <li>因您自身原因导致的超额消费、密钥泄露造成的损失，原则上由您自行承担。</li>
            </ul>
          </section>

          <section>
            <h2>六、知识产权</h2>
            <p>
              本平台的软件、界面、文档、商标及相关知识产权归运营方或权利人所有。
              您通过服务生成的内容，在合法前提下由您或可适用法律确定的权利主体享有；您授予我们为提供服务所必需的有限处理许可。
            </p>
          </section>

          <section>
            <h2>七、中止与终止</h2>
            <p>
              若您违反本协议、存在高风险行为或影响平台稳定，我们有权限制、冻结或终止服务，并保留追究责任的权利。
              您可随时停止使用服务；账号删除后，相关数据将按隐私政策处理。
            </p>
          </section>

          <section>
            <h2>八、免责与责任限制</h2>
            <p>
              在法律允许的最大范围内，本平台不对间接损失、利润损失、数据丢失承担赔偿责任。
              因不可抗力、网络故障、上游供应商变更导致的服务中断，我们将尽力恢复，但不构成违约责任的必然承担。
            </p>
          </section>

          <section>
            <h2>九、协议变更</h2>
            <p>
              我们可能更新本协议。重大变更将通过站点公告或其他合理方式提示。变更后继续使用服务，视为接受更新后的协议。
            </p>
          </section>

          <section>
            <h2>十、联系我们</h2>
            <p>
              如对本协议有疑问，请通过控制台「客服联系方式」或站点公示邮箱与我们联系。
            </p>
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
  margin-top: 0.35rem;
}
</style>