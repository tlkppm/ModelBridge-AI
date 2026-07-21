# ModelBridge AI

[English](./README.en.md) | [简体中文](./README.zh-CN.md)

**Unified AI model API gateway** — OpenAI-compatible proxy with billing, plans, workspaces, caching, and operations console.

Similar in role to platforms such as OpenRouter / One API / New API style gateways.

| | |
| --- | --- |
| **Repository** | https://github.com/tlkppm/ModelBridge-AI |
| **License** | [MIT](./LICENSE) |
| **Disclaimer** | [DISCLAIMER.md](./DISCLAIMER.md) · [中文译本](./docs/zh-CN/DISCLAIMER.md) |
| **Terms** | [English](./docs/en/TERMS.md) · [简体中文](./docs/zh-CN/TERMS.md) |
| **Security** | [SECURITY.md](./SECURITY.md) |
| **Contributing** | [CONTRIBUTING.md](./CONTRIBUTING.md) |
| **Code of Conduct** | [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) |
| **Support** | [SUPPORT.md](./SUPPORT.md) |

---

## Choose your language

### 简体中文

完整安装、功能与运维说明请阅读：

**[README.zh-CN.md](./README.zh-CN.md)**

### English

For full installation, features, and operations documentation, see:

**[README.en.md](./README.en.md)**

---

## At a glance

| Layer | Stack |
| --- | --- |
| Frontend | Vue 3 · TypeScript · Vite · Element Plus · Pinia · Tailwind CSS · ECharts |
| Backend | NestJS · TypeScript · Prisma · JWT · Swagger |
| Database | SQLite (`database/database.sqlite`), PostgreSQL-ready via Prisma |
| Deploy | Docker Compose · Windows-first scripts · Linux / macOS compatible |

### Core capabilities

- OpenAI-compatible `POST /v1/chat/completions` (streaming supported)
- Multi-provider routing (OpenAI-compatible, Claude/Gemini-style channels, Ollama, etc.)
- API keys, plans, AI Credit (USD display), usage analytics
- Workspaces / team seats, payments hooks, captcha, 2FA
- AI response cache, health monitoring, public status page
- Admin console for users, models, providers, plans, settings

### Quick start (Windows)

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\init-windows.ps1
.\scripts\dev-windows.ps1
```

| Service | URL |
| --- | --- |
| Frontend | http://localhost:5173 |
| Backend | http://localhost:3000 |
| Swagger | http://localhost:3000/docs |

Default seed admin: `admin` / `admin123456` — **change immediately in production**.

---

## Legal notice (summary)

This software is provided **AS IS** under the MIT License, without warranty.
You are solely responsible for production hardening, upstream provider compliance,
user data, and billing accuracy. See `DISCLAIMER.md` and `docs/en/TERMS.md`.

本软件按 MIT 协议以“现状”提供，不作任何保证。生产加固、上游合规、用户数据与计费准确性由您自行负责。详见免责与条款文档。

---

## Documentation map

```
.
├── README.md                 # Language switch + overview
├── README.en.md              # Full English guide
├── README.zh-CN.md           # Full Simplified Chinese guide
├── LICENSE                   # MIT (English)
├── NOTICE                    # Attribution & trademarks
├── DISCLAIMER.md             # Legal disclaimer (English controlling)
├── SECURITY.md               # Vulnerability reporting
├── CONTRIBUTING.md           # Contribution guide
├── CODE_OF_CONDUCT.md        # Community standards
├── SUPPORT.md                # How to get help
└── docs/
    ├── en/TERMS.md           # General terms (English controlling)
    └── zh-CN/
        ├── TERMS.md          # Terms (Chinese translation)
        └── DISCLAIMER.md     # Disclaimer (Chinese translation)
```

## Maintainers

Open-source project hosted at [tlkppm/ModelBridge-AI](https://github.com/tlkppm/ModelBridge-AI).

Copyright © 2026 ModelBridge AI Contributors.