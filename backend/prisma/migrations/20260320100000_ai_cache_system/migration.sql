-- AlterTable
ALTER TABLE "plans" ADD COLUMN "cacheHitFree" BOOLEAN NOT NULL DEFAULT true;

-- CreateTable
CREATE TABLE "ai_cache" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "cacheKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "apiKeyId" TEXT NOT NULL DEFAULT '',
    "modelId" TEXT NOT NULL DEFAULT '',
    "modelName" TEXT NOT NULL DEFAULT '',
    "requestHash" TEXT NOT NULL,
    "requestBody" TEXT NOT NULL DEFAULT '',
    "responseBody" TEXT NOT NULL DEFAULT '',
    "promptTokens" INTEGER NOT NULL DEFAULT 0,
    "completionTokens" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "unitCost" REAL NOT NULL DEFAULT 0,
    "hitCount" INTEGER NOT NULL DEFAULT 0,
    "cacheType" TEXT NOT NULL DEFAULT 'FULL',
    "conversationId" TEXT NOT NULL DEFAULT '',
    "expireTime" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "lastHitAt" DATETIME
);

-- CreateTable
CREATE TABLE "ai_cache_stats" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "day" TEXT NOT NULL,
    "lookups" INTEGER NOT NULL DEFAULT 0,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "misses" INTEGER NOT NULL DEFAULT 0,
    "savedTokens" INTEGER NOT NULL DEFAULT 0,
    "savedCost" REAL NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL DEFAULT '',
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_cache_cacheKey_key" ON "ai_cache"("cacheKey");
CREATE INDEX "ai_cache_userId_idx" ON "ai_cache"("userId");
CREATE INDEX "ai_cache_modelName_idx" ON "ai_cache"("modelName");
CREATE INDEX "ai_cache_cacheType_idx" ON "ai_cache"("cacheType");
CREATE INDEX "ai_cache_expireTime_idx" ON "ai_cache"("expireTime");
CREATE INDEX "ai_cache_createdAt_idx" ON "ai_cache"("createdAt");
CREATE UNIQUE INDEX "ai_cache_stats_day_key" ON "ai_cache_stats"("day");