CREATE TABLE "ecosystem_models" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "modelKey" TEXT NOT NULL DEFAULT '',
    "vendor" TEXT NOT NULL DEFAULT '',
    "version" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "releaseDate" DATETIME,
    "contextLength" INTEGER NOT NULL DEFAULT 0,
    "protocol" TEXT NOT NULL DEFAULT 'openai_compatible',
    "inputPrice" REAL NOT NULL DEFAULT 0,
    "outputPrice" REAL NOT NULL DEFAULT 0,
    "imagePrice" REAL NOT NULL DEFAULT 0,
    "audioPrice" REAL NOT NULL DEFAULT 0,
    "tags" TEXT NOT NULL DEFAULT '[]',
    "capabilities" TEXT NOT NULL DEFAULT '{}',
    "scenarios" TEXT NOT NULL DEFAULT '[]',
    "logoUrl" TEXT NOT NULL DEFAULT '',
    "websiteUrl" TEXT NOT NULL DEFAULT '',
    "apiModelName" TEXT NOT NULL DEFAULT '',
    "published" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "ecosystem_models_slug_key" ON "ecosystem_models"("slug");
CREATE INDEX "ecosystem_models_vendor_idx" ON "ecosystem_models"("vendor");
CREATE INDEX "ecosystem_models_published_sortOrder_idx" ON "ecosystem_models"("published", "sortOrder");

CREATE TABLE "benchmarks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "standard" TEXT NOT NULL DEFAULT '',
    "category" TEXT NOT NULL DEFAULT 'overall',
    "websiteUrl" TEXT NOT NULL DEFAULT '',
    "enabled" INTEGER NOT NULL DEFAULT 1,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE UNIQUE INDEX "benchmarks_code_key" ON "benchmarks"("code");
CREATE INDEX "benchmarks_category_enabled_idx" ON "benchmarks"("category", "enabled");

CREATE TABLE "model_scores" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT NOT NULL,
    "benchmarkId" TEXT NOT NULL,
    "score" REAL NOT NULL DEFAULT 0,
    "rank" INTEGER,
    "metrics" TEXT NOT NULL DEFAULT '{}',
    "sourceName" TEXT NOT NULL DEFAULT '',
    "standard" TEXT NOT NULL DEFAULT '',
    "observedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "model_scores_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "ecosystem_models" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "model_scores_benchmarkId_fkey" FOREIGN KEY ("benchmarkId") REFERENCES "benchmarks" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "model_scores_modelId_benchmarkId_key" ON "model_scores"("modelId", "benchmarkId");
CREATE INDEX "model_scores_benchmarkId_rank_idx" ON "model_scores"("benchmarkId", "rank");
CREATE INDEX "model_scores_score_idx" ON "model_scores"("score");

CREATE TABLE "model_score_history" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT NOT NULL,
    "benchmarkId" TEXT NOT NULL DEFAULT '',
    "score" REAL,
    "rank" INTEGER,
    "inputPrice" REAL,
    "outputPrice" REAL,
    "sourceName" TEXT NOT NULL DEFAULT '',
    "recordedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "model_score_history_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "ecosystem_models" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "model_score_history_modelId_recordedAt_idx" ON "model_score_history"("modelId", "recordedAt");
CREATE INDEX "model_score_history_benchmarkId_recordedAt_idx" ON "model_score_history"("benchmarkId", "recordedAt");

CREATE TABLE "model_timeline" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT,
    "provider" TEXT NOT NULL DEFAULT '',
    "modelName" TEXT NOT NULL DEFAULT '',
    "version" TEXT NOT NULL DEFAULT '',
    "eventType" TEXT NOT NULL DEFAULT 'RELEASE',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "eventDate" DATETIME NOT NULL,
    "sourceUrl" TEXT NOT NULL DEFAULT '',
    "imageUrl" TEXT NOT NULL DEFAULT '',
    "paramDelta" TEXT NOT NULL DEFAULT '{}',
    "published" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "model_timeline_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "ecosystem_models" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX "model_timeline_eventDate_idx" ON "model_timeline"("eventDate");
CREATE INDEX "model_timeline_eventType_published_idx" ON "model_timeline"("eventType", "published");

CREATE TABLE "sync_tasks" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL DEFAULT 'MANUAL',
    "status" TEXT NOT NULL DEFAULT 'IDLE',
    "config" TEXT NOT NULL DEFAULT '{}',
    "lastSyncTime" DATETIME,
    "lastMessage" TEXT NOT NULL DEFAULT '',
    "enabled" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE INDEX "sync_tasks_status_enabled_idx" ON "sync_tasks"("status", "enabled");