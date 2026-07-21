DELETE FROM "plan_quota_items"
WHERE "quotaType" IN ('HOUR_DAILY', 'HOUR_WEEKLY', 'HOUR_MONTHLY');

UPDATE "plans"
SET
  "dailyHours" = 0,
  "weeklyHours" = 0,
  "monthlyHours" = 0;

ALTER TABLE "models" ADD COLUMN "imagePrice" REAL NOT NULL DEFAULT 0;
ALTER TABLE "models" ADD COLUMN "audioPrice" REAL NOT NULL DEFAULT 0;