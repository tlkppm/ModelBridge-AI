-- AlterTable plans
ALTER TABLE "plans" ADD COLUMN "monthlyCredit" REAL NOT NULL DEFAULT 0;

-- AlterTable plan_usage_logs
ALTER TABLE "plan_usage_logs" ADD COLUMN "cost" REAL NOT NULL DEFAULT 0;

-- AlterTable workspace_usages
ALTER TABLE "workspace_usages" ADD COLUMN "cost" REAL NOT NULL DEFAULT 0;