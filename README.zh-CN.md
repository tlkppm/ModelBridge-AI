# ModelBridge AI（模型桥接云）

[English](./README.en.md) | [简体中文](./README.zh-CN.md)

统一的 **AI 模型 API 网关**：OpenAI 兼容接口、运营控制台、套餐与 AI Credit（美元额度）计量、工作空间、缓存与健康监控。

> **状态：** 活跃开发中的开源软件，投产前请充分评估。  
> **法律：** [MIT 协议](./LICENSE) · [免责声明](./DISCLAIMER.md) · [使用条款](./docs/zh-CN/TERMS.md)

---

## 目录

- [概述](#概述)
- [功能](#功能)
- [架构](#架构)
- [环境要求](#环境要求)
- [快速开始](#快速开始)
- [配置](#配置)
- [API 概览](#api-概览)
- [安全](#安全)
- [贡献](#贡献)
- [许可与法律](#许可与法律)
- [支持](#支持)

---

## 概述

ModelBridge AI 位于业务应用与上游模型供应商之间，提供：

1. 对客户端稳定的 **OpenAI 兼容** HTTP API  
2. **控制面**：用户、API Key、套餐、工作空间、支付对接  
3. **运维能力**：用量日志、AI Credit 展示、缓存、健康探测、公开状态页  

典型场景：

- 企业内部多团队 LLM 网关  
- 多供应商路由与模型目录  
- 带套餐额度 / 美元 Credit 体验的计量访问  
- 可自托管的 AI 路由平台  

支持 OpenAI 兼容接口，以及可配置的 Claude / Gemini 风格渠道、DeepSeek、通义、智谱、Ollama 等。

---

## 功能

| 领域 | 能力 |
| --- | --- |
| 认证身份 | 注册 / 登录、JWT、角色、可选 2FA、人机验证 |
| API Key | `mb-ai-sk-...`、启停、调用统计 |
| 代理 | `POST /v1/chat/completions`、流式、模型列表 |
| 渠道模型 | 多渠道、优先级、启停、连通测试 |
| 套餐额度 | 月度 AI Credit（美元展示）、时长/次数、模型权限 |
| 工作空间 | 团队空间、席位、成员消费排名 |
| 支付对接 | 余额充值、Stripe 相关配置（运营方配置） |
| 缓存 | 内存 → SQLite（可选 Redis） |
| 分析 | 匿名趋势（可退出）、管理端数据集 |
| 健康 | 探测、事件、公开 `/status` |
| 管理后台 | 用户、渠道、模型、套餐、设置、日志 |

用户侧费用展示为 **消费金额 / AI Credit**；上游供应商成本与利润属于运营/管理视角，不得在最终用户页面暴露。

---

## 架构

```
ModelBridge/
├── backend/          # NestJS API + Prisma + 代理
├── frontend/         # Vue 3 控制台
├── database/         # SQLite 数据文件
├── docker/           # docker-compose.yml
├── scripts/          # Windows PowerShell 脚本
└── docs/             # 条款与译本
```

| 层 | 技术 |
| --- | --- |
| 前端 | Vue 3 · TypeScript · Vite · Element Plus · Pinia · Tailwind · ECharts |
| 后端 | NestJS · TypeScript · Prisma · JWT · Swagger |
| 数据库 | 默认 SQLite，可通过 Prisma 切换 |
| 部署 | Docker Compose；本地 Node 开发 |

---

## 环境要求

- **Node.js 20+**
- **npm**
- Windows 上建议 **PowerShell 5.1+**（一键脚本）
- 可选：**Docker Desktop**（Windows 推荐 WSL2）

> **Prisma：** 本项目固定 **Prisma 6.x**。请先 `npm install` 再执行 Prisma 命令，避免 `npx` 误拉 Prisma 7。

---

## 快速开始

### Windows（推荐）

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\init-windows.ps1
.\scripts\dev-windows.ps1
```

### 手动（跨平台）

```bash
# 后端
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev

# 前端（另一终端）
cd frontend
npm install
npm run dev
```

### Docker

```powershell
.\scripts\docker-up-windows.ps1
# 或
docker compose -f docker/docker-compose.yml up -d --build
```

### 访问地址

| 模式 | 前端 | 后端 | Swagger |
| --- | --- | --- | --- |
| 本地开发 | http://localhost:5173 | http://localhost:3000 | http://localhost:3000/docs |
| Docker | http://localhost:8080 | http://localhost:3000 | http://localhost:3000/docs |

### 默认种子账号

| 角色 | 用户名 | 密码 |
| --- | --- | --- |
| 管理员 | `admin` | `admin123456` |

**任何共享或生产环境部署前，务必修改默认密码与 `JWT_SECRET`。**

### 调用示例（PowerShell）

```powershell
$headers = @{
  Authorization = "Bearer mb-ai-sk-你的密钥"
  "Content-Type" = "application/json"
}
$body = @{
  model = "deepseek-chat"
  messages = @(@{ role = "user"; content = "你好" })
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://127.0.0.1:3000/v1/chat/completions" `
  -Method POST -Headers $headers -Body $body
```

### Windows 注意

1. 本地 `DATABASE_URL=file:../../database/database.sqlite`（相对 `backend` 目录）  
2. 脚本执行策略：`Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass`  
3. `docker-entrypoint.sh` 需 LF 换行（仓库已配 `.gitattributes`）  
4. 不要同时用 Docker 与本地进程写同一个 SQLite 文件  

---

## 配置

从 `backend/.env.example` 复制为 `backend/.env`。

| 变量 | 说明 | 备注 |
| --- | --- | --- |
| `PORT` | 后端端口 | 默认 `3000` |
| `JWT_SECRET` | JWT 密钥 | **生产必改** |
| `DATABASE_URL` | 数据库 | 本地见示例 |
| `CORS_ORIGIN` | 前端源 | 逗号分隔 |
| `ADMIN_*` | 种子管理员 | 仅首次 seed |
| `DEFAULT_BALANCE` | 新用户余额 | 数值 |
| `THROTTLE_*` | 全局限流 | 按环境调整 |
| `REDIS_URL` | 可选 Redis | 空=内存+SQLite |
| `PUBLIC_APP_URL` / `PUBLIC_API_URL` | 公网地址 | 支付/OAuth 回调 |

Docker 见 `docker/.env.example`。

**切勿提交** `.env`、供应商 Key、支付密钥或数据库文件。

---

## API 概览

| 鉴权 | 路径 | 说明 |
| --- | --- | --- |
| 公开 | `POST /api/auth/register` | 注册 |
| 公开 | `POST /api/auth/login` | 登录 |
| JWT | `GET /api/users/me` | 当前用户 |
| JWT | `/api/api-keys` | API Key |
| JWT | `GET /api/models` | 模型列表 |
| Admin | `/api/admin/*` | 管理接口 |
| Admin | `/api/providers/*` | 渠道 |
| Admin | `/api/admin/plans/*` | 套餐与 Credit |
| API Key | `POST /v1/chat/completions` | 中转核心 |
| API Key | `GET /v1/models` | OpenAI 风格模型列表 |
| 公开 | `GET /health` | 健康检查 |
| 公开 | 状态页 | 前端 `/status` |

完整文档：后端启动后打开 http://localhost:3000/docs

---

## 安全

- 漏洞请私密报告，见 [SECURITY.md](./SECURITY.md)  
- 轮换密钥；生产禁用默认账号口令  
- 建议在反向代理终止 TLS  
- 备份数据库并控制访问权限  
- 按威胁模型审查多租户隔离（Key、工作空间、管理员角色）  

---

## 贡献

请阅读 [CONTRIBUTING.md](./CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md)。

PR 应聚焦、可验证、无密钥。代码与提交信息优先英文；讨论可用中文。

---

## 许可与法律

| 文档 | 说明 |
| --- | --- |
| [LICENSE](./LICENSE) | MIT 协议（英文） |
| [NOTICE](./NOTICE) | 署名与商标 |
| [DISCLAIMER.md](./DISCLAIMER.md) | 免责声明（英文控制版） |
| [docs/zh-CN/DISCLAIMER.md](./docs/zh-CN/DISCLAIMER.md) | 免责声明中文译本 |
| [docs/en/TERMS.md](./docs/en/TERMS.md) | 通用使用条款（英文控制版） |
| [docs/zh-CN/TERMS.md](./docs/zh-CN/TERMS.md) | 使用条款中文译本 |

**摘要：** 本软件按 **“现状”** 提供。作者与贡献者不对上游 AI 输出、第三方中断、生产误配置或您用户的内容承担责任。部署即表示您自行承担运营责任。

许可、免责与条款的法律解释 **以英文版为准**（强制适用的当地法律另有规定除外）。

---

## 支持

见 [SUPPORT.md](./SUPPORT.md)。社区支持为尽力而为，Issue：

https://github.com/tlkppm/ModelBridge-AI/issues

---

## 维护

仓库：https://github.com/tlkppm/ModelBridge-AI

Copyright © 2026 ModelBridge AI Contributors.