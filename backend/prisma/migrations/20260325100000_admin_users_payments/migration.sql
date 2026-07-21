-- Admin user lifecycle + payment gateway tables/fields
-- SQLite additive migration (safe re-run via IF NOT EXISTS patterns where possible)

-- User lifecycle columns
-- Note: SQLite ignores ADD COLUMN if already present only when wrapped carefully;
-- use prisma db push for source of truth. This migration documents intended DDL.

ALTER TABLE "users" ADD COLUMN "forcePasswordChange" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD COLUMN "banReason" TEXT NOT NULL DEFAULT '';
ALTER TABLE "users" ADD COLUMN "banNote" TEXT NOT NULL DEFAULT '';
ALTER TABLE "users" ADD COLUMN "bannedAt" DATETIME;
ALTER TABLE "users" ADD COLUMN "bannedUntil" DATETIME;
ALTER TABLE "users" ADD COLUMN "deletedAt" DATETIME;
ALTER TABLE "users" ADD COLUMN "apiPermissions" TEXT NOT NULL DEFAULT '*';
ALTER TABLE "users" ADD COLUMN "maxConcurrency" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN "rateLimitPerMin" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "users_deletedAt_idx" ON "users"("deletedAt");
CREATE INDEX IF NOT EXISTS "users_status_idx" ON "users"("status");
CREATE INDEX IF NOT EXISTS "users_riskLevel_idx" ON "users"("riskLevel");
CREATE INDEX IF NOT EXISTS "users_roleCode_idx" ON "users"("roleCode");
CREATE INDEX IF NOT EXISTS "users_levelCode_idx" ON "users"("levelCode");

CREATE TABLE IF NOT EXISTS "admin_action_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "adminId" TEXT,
    "targetUserId" TEXT,
    "action" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "ip" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "admin_action_logs_adminId_idx" ON "admin_action_logs"("adminId");
CREATE INDEX IF NOT EXISTS "admin_action_logs_targetUserId_idx" ON "admin_action_logs"("targetUserId");
CREATE INDEX IF NOT EXISTS "admin_action_logs_createdAt_idx" ON "admin_action_logs"("createdAt");

CREATE TABLE IF NOT EXISTS "payment_accounts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "provider" TEXT NOT NULL DEFAULT 'stripe',
    "name" TEXT NOT NULL,
    "accountId" TEXT NOT NULL DEFAULT '',
    "secretKeyEncrypted" TEXT NOT NULL DEFAULT '',
    "publishableKey" TEXT NOT NULL DEFAULT '',
    "webhookSecretEnc" TEXT NOT NULL DEFAULT '',
    "accessTokenEnc" TEXT NOT NULL DEFAULT '',
    "refreshTokenEnc" TEXT NOT NULL DEFAULT '',
    "mode" TEXT NOT NULL DEFAULT 'test',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "region" TEXT NOT NULL DEFAULT '',
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
CREATE INDEX IF NOT EXISTS "payment_accounts_provider_idx" ON "payment_accounts"("provider");
CREATE INDEX IF NOT EXISTS "payment_accounts_status_idx" ON "payment_accounts"("status");

CREATE TABLE IF NOT EXISTS "payment_orders" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paymentProvider" TEXT NOT NULL DEFAULT 'stripe',
    "paymentAccountId" TEXT,
    "orderType" TEXT NOT NULL DEFAULT 'recharge',
    "planId" TEXT,
    "orderStatus" TEXT NOT NULL DEFAULT 'pending',
    "transactionId" TEXT NOT NULL DEFAULT '',
    "checkoutSessionId" TEXT NOT NULL DEFAULT '',
    "metadata" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "payment_orders_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_orders_paymentAccountId_fkey" FOREIGN KEY ("paymentAccountId") REFERENCES "payment_accounts" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "payment_orders_userId_idx" ON "payment_orders"("userId");
CREATE INDEX IF NOT EXISTS "payment_orders_orderStatus_idx" ON "payment_orders"("orderStatus");
CREATE INDEX IF NOT EXISTS "payment_orders_createdAt_idx" ON "payment_orders"("createdAt");

CREATE TABLE IF NOT EXISTS "balance_transactions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "beforeBalance" REAL NOT NULL,
    "afterBalance" REAL NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "orderId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "balance_transactions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "balance_transactions_userId_idx" ON "balance_transactions"("userId");
CREATE INDEX IF NOT EXISTS "balance_transactions_createdAt_idx" ON "balance_transactions"("createdAt");

CREATE TABLE IF NOT EXISTS "payment_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "orderId" TEXT,
    "event" TEXT NOT NULL DEFAULT '',
    "request" TEXT NOT NULL DEFAULT '',
    "response" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT '',
    "error" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS "payment_logs_orderId_idx" ON "payment_logs"("orderId");
CREATE INDEX IF NOT EXISTS "payment_logs_createdAt_idx" ON "payment_logs"("createdAt");