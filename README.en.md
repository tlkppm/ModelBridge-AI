# ModelBridge AI

[English](./README.en.md) | [简体中文](./README.zh-CN.md)

Unified **AI model API gateway** with an OpenAI-compatible surface, operator console, plans & AI Credit metering, workspaces, caching, and health monitoring.

> **Status:** Actively developed open-source software. Evaluate thoroughly before production use.  
> **Legal:** [MIT License](./LICENSE) · [Disclaimer](./DISCLAIMER.md) · [Terms](./docs/en/TERMS.md)

---

## Table of contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Requirements](#requirements)
- [Quick start](#quick-start)
- [Configuration](#configuration)
- [API surface](#api-surface)
- [Security](#security)
- [Contributing](#contributing)
- [License & legal](#license--legal)
- [Support](#support)

---

## Overview

ModelBridge AI sits between your applications and upstream model providers. It provides:

1. A stable **OpenAI-compatible** HTTP API for clients and SDKs.
2. **Control-plane** features: users, API keys, plans, workspaces, payments hooks.
3. **Operations** features: usage logs, AI Credit display, cache, health probes, status page.

Typical use cases:

- Internal LLM gateway for multiple teams
- Multi-provider failover and model catalog
- Metered access with plan quotas and USD credit UX
- Self-hosted alternative to commercial AI router products

Supported provider styles include OpenAI-compatible APIs, Claude / Gemini style channels (as configured), DeepSeek, Qwen, Zhipu, Ollama, and other OpenAI-compatible endpoints.

---

## Features

| Area | Capabilities |
| --- | --- |
| Auth & identity | Register / login, JWT, roles, optional 2FA, captcha hooks |
| API keys | `mb-ai-sk-...` keys, enable/disable, usage tracking |
| Proxy | `POST /v1/chat/completions`, streaming, model list |
| Providers & models | Multi-channel, priority, enable/disable, connection test |
| Plans & credit | Monthly AI Credit (USD display), hours/request quotas, model allow-lists |
| Workspaces | Team spaces, seats, member usage cost ranking |
| Billing hooks | Balance top-up, Stripe-related settings (operator configured) |
| Cache | Memory → SQLite (optional Redis), cache-hit headers |
| Analytics | Anonymous trends (opt-out), admin dataset tools |
| Health | Probes, incidents, public `/status` page |
| Admin console | Users, providers, models, plans, settings, logs |

User-facing cost views show **consumer spend / AI Credit**. Upstream vendor cost and margin are operator/admin concerns and must not be exposed on end-user pages.

---

## Architecture

```
ModelBridge/
├── backend/          # NestJS API + Prisma + proxy
├── frontend/         # Vue 3 operator & user console
├── database/         # SQLite file location (shared mount)
├── docker/           # docker-compose.yml
├── scripts/          # Windows PowerShell helpers
└── docs/             # Terms & translations
```

| Layer | Technology |
| --- | --- |
| Frontend | Vue 3 · TypeScript · Vite · Element Plus · Pinia · Tailwind · ECharts |
| Backend | NestJS · TypeScript · Prisma · JWT · Swagger |
| Database | SQLite by default; switchable via Prisma |
| Deploy | Docker Compose; local Node for development |

---

## Requirements

- **Node.js 20+**
- **npm**
- **PowerShell 5.1+** on Windows (for helper scripts)
- Optional: **Docker Desktop** (WSL2 recommended on Windows)

> **Prisma:** This project pins **Prisma 6.x**. Always `npm install` before running Prisma commands. Do not install Prisma 7 via `npx prisma` without a local install.

---

## Quick start

### Windows (recommended)

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\init-windows.ps1
.\scripts\dev-windows.ps1
```

### Manual (cross-platform)

```bash
# Backend
cd backend
cp .env.example .env   # or copy manually on Windows
npm install
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
npm run start:dev

# Frontend (another terminal)
cd frontend
npm install
npm run dev
```

### Docker

```powershell
.\scripts\docker-up-windows.ps1
# or
docker compose -f docker/docker-compose.yml up -d --build
```

### URLs

| Mode | Frontend | Backend | Swagger |
| --- | --- | --- | --- |
| Local dev | http://localhost:5173 | http://localhost:3000 | http://localhost:3000/docs |
| Docker | http://localhost:8080 | http://localhost:3000 | http://localhost:3000/docs |

### Default seed accounts

| Role | Username | Password |
| --- | --- | --- |
| Admin | `admin` | `admin123456` |

**Change default passwords and `JWT_SECRET` before any shared or production deployment.**

### Example request

```powershell
$headers = @{
  Authorization = "Bearer mb-ai-sk-YOUR_KEY"
  "Content-Type" = "application/json"
}
$body = @{
  model = "deepseek-chat"
  messages = @(@{ role = "user"; content = "Hello" })
} | ConvertTo-Json -Depth 5

Invoke-RestMethod -Uri "http://127.0.0.1:3000/v1/chat/completions" `
  -Method POST -Headers $headers -Body $body
```

---

## Configuration

Copy `backend/.env.example` to `backend/.env`.

| Variable | Purpose | Notes |
| --- | --- | --- |
| `PORT` | API port | Default `3000` |
| `JWT_SECRET` | JWT signing secret | **Required to change in production** |
| `DATABASE_URL` | Prisma DB URL | Local: `file:../../database/database.sqlite` |
| `CORS_ORIGIN` | Allowed browser origins | Comma-separated |
| `ADMIN_*` | Seed admin | First seed only |
| `DEFAULT_BALANCE` | New user balance | Numeric |
| `THROTTLE_*` | Global rate limit | Tune per environment |
| `REDIS_URL` | Optional cache backend | Empty = memory + SQLite |
| `PUBLIC_APP_URL` / `PUBLIC_API_URL` | Public URLs | Payments / OAuth callbacks |

Docker overrides: see `docker/.env.example`.

**Do not commit** `.env`, provider API keys, payment secrets, or database files.

---

## API surface

| Auth | Path | Description |
| --- | --- | --- |
| Public | `POST /api/auth/register` | Register |
| Public | `POST /api/auth/login` | Login |
| JWT | `GET /api/users/me` | Current user |
| JWT | `/api/api-keys` | API key CRUD |
| JWT | `GET /api/models` | Model catalog |
| Admin | `/api/admin/*` | Admin APIs |
| Admin | `/api/providers/*` | Provider channels |
| Admin | `/api/admin/plans/*` | Plans & credit limits |
| API Key | `POST /v1/chat/completions` | Proxy core |
| API Key | `GET /v1/models` | OpenAI-style model list |
| Public | `GET /health` | Liveness |
| Public | Status UI | Frontend `/status` |

Interactive docs: http://localhost:3000/docs after backend start.

---

## Security

- Report vulnerabilities privately — see [SECURITY.md](./SECURITY.md).
- Rotate secrets; never reuse seed credentials in production.
- Prefer TLS termination at a reverse proxy.
- Backup `database/database.sqlite` (or your production DB) with access control.
- Review multi-tenant isolation (API keys, workspaces, admin roles) for your threat model.

---

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md).

Pull requests should be focused, tested, and free of secrets. English is preferred for code and commit messages; Chinese is welcome in discussions.

---

## License & legal

| Document | Description |
| --- | --- |
| [LICENSE](./LICENSE) | MIT License (English) |
| [NOTICE](./NOTICE) | Attribution & trademarks |
| [DISCLAIMER.md](./DISCLAIMER.md) | No warranty, liability limits, indemnity |
| [docs/en/TERMS.md](./docs/en/TERMS.md) | General terms of use |
| [docs/zh-CN/TERMS.md](./docs/zh-CN/TERMS.md) | Chinese translation of terms |
| [docs/zh-CN/DISCLAIMER.md](./docs/zh-CN/DISCLAIMER.md) | Chinese translation of disclaimer |

**Summary:** The software is provided **AS IS**. Authors and contributors are not liable for upstream AI outputs, third-party outages, production misconfiguration, or your users' content. You accept full operational responsibility when you deploy.

For legal interpretation of license, disclaimer, and terms, **English versions control** unless mandatory local law requires otherwise.

---

## Support

See [SUPPORT.md](./SUPPORT.md). Community support is best-effort via GitHub Issues:

https://github.com/tlkppm/ModelBridge-AI/issues

---

## Maintainers

Repository: https://github.com/tlkppm/ModelBridge-AI

Copyright © 2026 ModelBridge AI Contributors.