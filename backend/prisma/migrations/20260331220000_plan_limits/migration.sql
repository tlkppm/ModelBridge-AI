-- AlterTable plans: enterprise gateway fields
ALTER TABLE "plans" ADD COLUMN "modelAccessMode" TEXT NOT NULL DEFAULT 'SPECIFIC';
ALTER TABLE "plans" ADD COLUMN "modelGroupKeys" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "plans" ADD COLUMN "cacheBilling" TEXT NOT NULL DEFAULT 'FREE_ON_HIT';
ALTER TABLE "plans" ADD COLUMN "cacheDiscount" REAL NOT NULL DEFAULT 0.5;

UPDATE "plans" SET "modelAccessMode" = CASE WHEN "allowAllModels" = 1 THEN 'ALL' ELSE 'SPECIFIC' END;
UPDATE "plans" SET "cacheBilling" = CASE WHEN "cacheHitFree" = 0 THEN 'NORMAL' ELSE 'FREE_ON_HIT' END;

-- CreateTable plan_limits
CREATE TABLE "plan_limits" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "planId" TEXT NOT NULL,
    "limitType" TEXT NOT NULL,
    "value" REAL NOT NULL DEFAULT 0,
    "unit" TEXT NOT NULL DEFAULT '',
    "resetType" TEXT NOT NULL DEFAULT 'monthly',
    "resetTime" TEXT NOT NULL DEFAULT '',
    "startAt" DATETIME,
    "endAt" DATETIME,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "meta" TEXT NOT NULL DEFAULT '{}',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "plan_limits_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "plan_limits_planId_enabled_idx" ON "plan_limits"("planId", "enabled");
CREATE INDEX "plan_limits_planId_limitType_idx" ON "plan_limits"("planId", "limitType");

-- Backfill from plan_quota_items (skip TOKEN / HOUR_*)
INSERT INTO "plan_limits" (
  "id", "planId", "limitType", "value", "unit", "resetType", "resetTime",
  "startAt", "endAt", "enabled", "sortOrder", "meta", "createdAt", "updatedAt"
)
SELECT
  lower(hex(randomblob(16))),
  "planId",
  CASE "quotaType"
    WHEN 'REQUEST_DAILY' THEN 'REQUEST_DAY'
    WHEN 'REQUEST_MONTHLY' THEN 'REQUEST_MONTH'
    ELSE "quotaType"
  END,
  "limitValue",
  CASE
    WHEN "unit" = 'TOKEN' THEN 'REQUEST'
    WHEN "unit" = '' AND "quotaType" = 'CREDIT' THEN 'USD'
    WHEN "unit" = '' THEN 'REQUEST'
    ELSE "unit"
  END,
  CASE
    WHEN "resetCycle" = 'never' THEN 'none'
    WHEN "resetCycle" IN ('daily', 'weekly', 'monthly', 'yearly') THEN "resetCycle"
    ELSE 'monthly'
  END,
  CASE
    WHEN "resetCycle" = 'daily' THEN '00:00 UTC'
    WHEN "resetCycle" = 'weekly' THEN '1 00:00 UTC'
    WHEN "resetCycle" = 'monthly' THEN '1 00:00 UTC'
    ELSE ''
  END,
  NULL,
  NULL,
  "enabled",
  "sortOrder",
  '{}',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "plan_quota_items"
WHERE "quotaType" NOT IN ('TOKEN', 'HOUR_DAILY', 'HOUR_WEEKLY', 'HOUR_MONTHLY')
  AND "quotaType" NOT LIKE 'HOUR_%';

-- Plans without quota items: seed CREDIT from monthlyCredit column when > 0
INSERT INTO "plan_limits" (
  "id", "planId", "limitType", "value", "unit", "resetType", "resetTime",
  "startAt", "endAt", "enabled", "sortOrder", "meta", "createdAt", "updatedAt"
)
SELECT
  lower(hex(randomblob(16))),
  p."id",
  'CREDIT',
  p."monthlyCredit",
  'USD',
  'monthly',
  '1 00:00 UTC',
  NULL,
  NULL,
  1,
  10,
  '{}',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "plans" p
WHERE p."monthlyCredit" > 0
  AND NOT EXISTS (
    SELECT 1 FROM "plan_limits" pl WHERE pl."planId" = p."id" AND pl."limitType" = 'CREDIT'
  );