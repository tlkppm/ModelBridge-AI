#!/bin/sh
# Docker 启动入口：迁移 → 种子 → 启动
# Windows Docker Desktop / Linux 通用（LF 换行）
set -e

echo "[ModelBridge] Ensuring database directory..."
mkdir -p /app/database

echo "[ModelBridge] Running prisma migrate deploy..."
if ! npx prisma migrate deploy; then
  echo "[ModelBridge] migrate deploy failed, fallback to db push..."
  npx prisma db push --accept-data-loss
fi

echo "[ModelBridge] Seeding (idempotent)..."
if [ -f "prisma-seed/seed.js" ]; then
  node prisma-seed/seed.js || echo "[ModelBridge] seed skipped/failed (non-fatal)"
elif [ -f "prisma/seed.js" ]; then
  node prisma/seed.js || true
else
  echo "[ModelBridge] No compiled seed found, skip."
fi

echo "[ModelBridge] Starting server on 0.0.0.0:3000..."
exec node dist/main.js