-- CreateTable
CREATE TABLE "plan_quota_items" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL,
    "quotaType" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "limitValue" REAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT '',
    "resetCycle" TEXT NOT NULL DEFAULT 'monthly',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "plan_quota_items_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "plan_quota_items_planId_quotaType_key" ON "plan_quota_items"("planId", "quotaType");

-- CreateIndex
CREATE INDEX "plan_quota_items_planId_idx" ON "plan_quota_items"("planId");

-- Backfill from legacy plan columns: value > 0 => enabled
INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'CREDIT', CASE WHEN monthlyCredit > 0 THEN 1 ELSE 0 END, monthlyCredit, 'USD', 'monthly', 10, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";

INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'REQUEST_DAILY', CASE WHEN dailyRequests > 0 THEN 1 ELSE 0 END, dailyRequests, 'REQUEST', 'daily', 20, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";

INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'REQUEST_MONTHLY', CASE WHEN monthlyRequests > 0 THEN 1 ELSE 0 END, monthlyRequests, 'REQUEST', 'monthly', 30, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";

INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'HOUR_DAILY', CASE WHEN dailyHours > 0 THEN 1 ELSE 0 END, dailyHours, 'HOUR', 'daily', 40, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";

INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'HOUR_WEEKLY', CASE WHEN weeklyHours > 0 THEN 1 ELSE 0 END, weeklyHours, 'HOUR', 'weekly', 50, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";

INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'HOUR_MONTHLY', CASE WHEN monthlyHours > 0 THEN 1 ELSE 0 END, monthlyHours, 'HOUR', 'monthly', 60, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";

INSERT INTO "plan_quota_items" ("id", "planId", "quotaType", "enabled", "limitValue", "unit", "resetCycle", "sortOrder", "createdAt", "updatedAt")
SELECT lower(hex(randomblob(16))), id, 'TOKEN', CASE WHEN monthlyTokens > 0 THEN 1 ELSE 0 END, monthlyTokens, 'TOKEN', 'monthly', 70, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM "plans";