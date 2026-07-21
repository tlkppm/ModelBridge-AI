-- CreateTable
CREATE TABLE "user_privacy_settings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "analyticsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "trainingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "user_privacy_settings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ai_keywords" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "keyword" TEXT NOT NULL,
    "language" TEXT NOT NULL DEFAULT 'unknown',
    "category" TEXT NOT NULL DEFAULT 'general',
    "tokenCount" INTEGER NOT NULL DEFAULT 0,
    "requestCount" INTEGER NOT NULL DEFAULT 0,
    "day" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ai_usage_dataset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "anonymousId" TEXT NOT NULL DEFAULT '',
    "modelId" TEXT NOT NULL DEFAULT '',
    "modelName" TEXT NOT NULL DEFAULT '',
    "taskType" TEXT NOT NULL DEFAULT 'general',
    "requestType" TEXT NOT NULL DEFAULT 'chat',
    "language" TEXT NOT NULL DEFAULT 'unknown',
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "keywords" TEXT NOT NULL DEFAULT '',
    "rating" INTEGER,
    "reviewStatus" TEXT NOT NULL DEFAULT 'approved',
    "forTraining" BOOLEAN NOT NULL DEFAULT false,
    "day" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "user_privacy_settings_userId_key" ON "user_privacy_settings"("userId");
CREATE UNIQUE INDEX "ai_keywords_keyword_language_day_key" ON "ai_keywords"("keyword", "language", "day");
CREATE INDEX "ai_keywords_day_idx" ON "ai_keywords"("day");
CREATE INDEX "ai_keywords_category_idx" ON "ai_keywords"("category");
CREATE INDEX "ai_keywords_tokenCount_idx" ON "ai_keywords"("tokenCount");
CREATE INDEX "ai_usage_dataset_modelName_idx" ON "ai_usage_dataset"("modelName");
CREATE INDEX "ai_usage_dataset_taskType_idx" ON "ai_usage_dataset"("taskType");
CREATE INDEX "ai_usage_dataset_day_idx" ON "ai_usage_dataset"("day");
CREATE INDEX "ai_usage_dataset_createdAt_idx" ON "ai_usage_dataset"("createdAt");
CREATE INDEX "ai_usage_dataset_reviewStatus_idx" ON "ai_usage_dataset"("reviewStatus");
CREATE INDEX "ai_usage_dataset_forTraining_idx" ON "ai_usage_dataset"("forTraining");