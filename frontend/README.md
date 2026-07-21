# Frontend (Vue 3 + TypeScript + Vite)

This directory contains the ModelBridge AI web console.

## Docs

- Project overview (EN): [../README.en.md](../README.en.md)
- Project overview (ZH): [../README.zh-CN.md](../README.zh-CN.md)
- License: [../LICENSE](../LICENSE)
- Disclaimer: [../DISCLAIMER.md](../DISCLAIMER.md)

## Develop

```bash
npm install
npm run dev
```

Build:

```bash
npm run build
```

Default dev server: http://localhost:5173  
API proxy target is configured in Vite for the NestJS backend (default port 3000).

## Notes

- Do not commit `.env` or secrets.
- User-facing billing UI shows consumer cost / AI Credit only.