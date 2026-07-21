# Contributing to ModelBridge AI

Thank you for your interest in contributing. This project follows practices
common to large open-source ecosystems (clear scope, small reviews, security
first, bilingual docs where practical).

## Languages

| Audience | Preferred language |
| --- | --- |
| Code, commit messages, public API identifiers | English |
| Issue / PR discussion | English or 简体中文 |
| End-user product UI strings already in Chinese | Keep Chinese unless localizing |
| Legal documents (`LICENSE`, `DISCLAIMER.md`, `docs/en/TERMS.md`) | English controlling |

## Before you start

1. Read `README.en.md` / `README.zh-CN.md` and run the project locally.
2. Read `CODE_OF_CONDUCT.md`, `SECURITY.md`, and `DISCLAIMER.md`.
3. Search existing issues and pull requests to avoid duplicates.
4. For security issues, **do not** open a public issue — follow `SECURITY.md`.

## Development setup

```powershell
# Windows (recommended scripts)
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\scripts\init-windows.ps1
.\scripts\dev-windows.ps1
```

```bash
# Cross-platform manual setup
cd backend && npm install && npx prisma generate && npx prisma migrate deploy && npm run prisma:seed
cd ../frontend && npm install && npm run dev
```

Requirements: Node.js 20+, npm. Optional: Docker Desktop.

## Branching and commits

- Branch from `main`.
- Prefer focused commits over large mixed changes.
- Suggested commit style: Conventional Commits  
  `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `test:`, `security:`
- Do not commit secrets, local databases, or `node_modules`.

## Pull requests

1. Describe the problem, solution, and test plan.
2. Link related issues.
3. Include screenshots for UI changes when useful.
4. Ensure:
   - backend builds / typechecks where practical;
   - frontend typechecks where practical;
   - no new secrets or hard-coded production credentials.
5. Keep PRs reviewable. Large features may be split.

## Coding guidelines

- Prefer clear module boundaries and minimal diffs.
- Match existing project patterns (NestJS modules, Vue SFCs, Prisma schema).
- Do not add comments unless necessary to explain non-obvious intent.
- Avoid drive-by refactors unrelated to the PR goal.
- User-facing cost / credit displays must not expose upstream vendor cost or margin.

## Documentation

- Update English and Chinese docs when behavior changes in a user-visible way.
- Keep legal documents concise and consistent; do not weaken disclaimers.

## License of contributions

By submitting a contribution, you agree that your contribution is licensed under
the same MIT License that covers this repository, and that you have the right to
submit it.

## 简体中文摘要

欢迎贡献。代码与提交信息优先英文；Issue/PR 讨论可用中文或英文。安全问题请私密披露。
提交 PR 前请本地验证、勿提交密钥与数据库文件。贡献内容默认以 MIT 协议授权。
完整法律条款见 `LICENSE`、`DISCLAIMER.md`、`docs/zh-CN/TERMS.md`。