# ModelBridge AI Backend Dockerfile
# 支持 Windows Docker Desktop / Linux / macOS

FROM node:20-alpine AS builder
WORKDIR /app

COPY package*.json ./
COPY prisma ./prisma/
RUN npm install

COPY . .
RUN npx prisma generate
RUN npm run build
# 编译 seed 为 JS，容器内无需 ts-node；确保目录始终存在（避免 COPY 失败）
RUN mkdir -p prisma-seed \
  && npx tsc prisma/seed.ts \
    --outDir prisma-seed \
    --esModuleInterop \
    --module commonjs \
    --target ES2021 \
    --skipLibCheck \
    --resolveJsonModule \
  || echo "seed compile skipped"

FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV DATABASE_URL=file:/app/database/database.sqlite

# wget：健康检查；dos2unix：防止 Windows 挂载/构建时 entrypoint 带 CRLF
RUN apk add --no-cache wget dos2unix

COPY package*.json ./
COPY prisma ./prisma/
RUN npm install --omit=dev && npx prisma generate

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/prisma-seed ./prisma-seed
COPY docker-entrypoint.sh ./
# 强制 LF + 可执行，兼容 Windows Docker Desktop 构建上下文
RUN dos2unix docker-entrypoint.sh \
  && chmod +x docker-entrypoint.sh \
  && mkdir -p /app/database

EXPOSE 3000
# 使用 sh 显式执行，不依赖 shebang（Windows 构建更稳）
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]