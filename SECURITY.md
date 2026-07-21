# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| `main` branch | Yes |
| Pre-release / experimental branches | Best effort only |

Security fixes are applied to the default branch. Please upgrade promptly after
patches are published.

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Prefer responsible disclosure:

1. Email or contact the maintainers privately via the GitHub repository
   security advisory feature (if enabled):  
   https://github.com/tlkppm/ModelBridge-AI/security/advisories/new
2. Include:
   - a clear description of the issue and impact;
   - reproduction steps or a minimal proof of concept;
   - affected version / commit if known;
   - any suggested mitigation.
3. Allow a reasonable time for investigation and remediation before public
   disclosure.

We will acknowledge valid reports as soon as practicable and coordinate a fix
timeline based on severity.

## Scope examples

In scope (examples):

- authentication / authorization bypass;
- remote code execution or injection;
- secret leakage from default configuration that is not clearly documented;
- privilege escalation between user and admin roles.

Out of scope (examples):

- denial of service against third-party model providers;
- issues that require already-compromised admin credentials;
- social engineering of maintainers;
- reports based solely on missing optional hardening without a concrete exploit.

## Hardening guidance for operators

- Never commit `.env` files, provider API keys, Stripe secrets, or database dumps.
- Rotate `JWT_SECRET`, admin passwords, and encryption keys before production.
- Restrict admin endpoints and use reverse-proxy TLS termination.
- Keep Node.js, dependencies, and container base images updated.
- Back up SQLite / database files with appropriate access controls.
- Review workspace isolation, API key scopes, and quota enforcement for your
  multi-tenant threat model.

## Preferred languages

- English (preferred for technical reports)
- 简体中文 also accepted

## Chinese summary

请勿通过公开 Issue 披露安全漏洞。请优先使用 GitHub Security Advisories 私密报告。
生产环境务必更换默认密钥与管理员密码，勿将 `.env`、供应商 Key 或数据库文件提交入库。
完整法律免责见 `DISCLAIMER.md` 与 `docs/zh-CN/DISCLAIMER.md`。