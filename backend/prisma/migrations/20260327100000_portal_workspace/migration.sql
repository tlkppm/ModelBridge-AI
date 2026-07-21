-- AlterTable users
ALTER TABLE "users" ADD COLUMN "stripeCustomerId" TEXT NOT NULL DEFAULT '';

-- AlterTable api_keys
ALTER TABLE "api_keys" ADD COLUMN "workspaceId" TEXT;

-- AlterTable plans
ALTER TABLE "plans" ADD COLUMN "planType" TEXT NOT NULL DEFAULT 'PERSONAL';
ALTER TABLE "plans" ADD COLUMN "stripePriceIdMonthly" TEXT NOT NULL DEFAULT '';
ALTER TABLE "plans" ADD COLUMN "stripePriceIdYearly" TEXT NOT NULL DEFAULT '';
ALTER TABLE "plans" ADD COLUMN "seatPrice" REAL NOT NULL DEFAULT 0;
ALTER TABLE "plans" ADD COLUMN "includedSeats" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "plans" ADD COLUMN "stripeSeatPriceId" TEXT NOT NULL DEFAULT '';

-- CreateTable billing_subscriptions
CREATE TABLE "billing_subscriptions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "ownerType" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "stripeCustomerId" TEXT NOT NULL DEFAULT '',
    "stripeSubscriptionId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'incomplete',
    "priceId" TEXT NOT NULL DEFAULT '',
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "planId" TEXT,
    "currentPeriodEnd" DATETIME,
    "cancelAtPeriodEnd" BOOLEAN NOT NULL DEFAULT false,
    "metadata" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable workspaces
CREATE TABLE "workspaces" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "avatar" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "ownerId" TEXT NOT NULL,
    "planId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "seatCount" INTEGER NOT NULL DEFAULT 1,
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Shanghai',
    "defaultModelId" TEXT NOT NULL DEFAULT '',
    "stripeCustomerId" TEXT NOT NULL DEFAULT '',
    "softDeletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "workspaces_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "workspaces_planId_fkey" FOREIGN KEY ("planId") REFERENCES "plans" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable workspace_members
CREATE TABLE "workspace_members" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "joinedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_members_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "workspace_members_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable workspace_invite_tokens
CREATE TABLE "workspace_invite_tokens" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "email" TEXT NOT NULL DEFAULT '',
    "maxUses" INTEGER NOT NULL DEFAULT 1,
    "usedCount" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" DATETIME,
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_invite_tokens_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable workspace_permissions
CREATE TABLE "workspace_permissions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "roleOrMemberId" TEXT NOT NULL,
    "flags" TEXT NOT NULL DEFAULT '{}',
    CONSTRAINT "workspace_permissions_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable workspace_usages
CREATE TABLE "workspace_usages" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "userId" TEXT,
    "modelId" TEXT NOT NULL DEFAULT '',
    "modelName" TEXT NOT NULL DEFAULT '',
    "tokens" INTEGER NOT NULL DEFAULT 0,
    "requests" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "workspace_usages_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "workspaces" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "workspace_usages_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- Indexes
CREATE INDEX "users_stripeCustomerId_idx" ON "users"("stripeCustomerId");
CREATE INDEX "api_keys_workspaceId_idx" ON "api_keys"("workspaceId");
CREATE INDEX "plans_planType_idx" ON "plans"("planType");
CREATE UNIQUE INDEX "billing_subscriptions_stripeSubscriptionId_key" ON "billing_subscriptions"("stripeSubscriptionId");
CREATE INDEX "billing_subscriptions_ownerType_ownerId_idx" ON "billing_subscriptions"("ownerType", "ownerId");
CREATE INDEX "billing_subscriptions_stripeCustomerId_idx" ON "billing_subscriptions"("stripeCustomerId");
CREATE INDEX "billing_subscriptions_status_idx" ON "billing_subscriptions"("status");
CREATE INDEX "workspaces_ownerId_idx" ON "workspaces"("ownerId");
CREATE INDEX "workspaces_planId_idx" ON "workspaces"("planId");
CREATE INDEX "workspaces_status_idx" ON "workspaces"("status");
CREATE INDEX "workspaces_softDeletedAt_idx" ON "workspaces"("softDeletedAt");
CREATE UNIQUE INDEX "workspace_members_workspaceId_userId_key" ON "workspace_members"("workspaceId", "userId");
CREATE INDEX "workspace_members_userId_idx" ON "workspace_members"("userId");
CREATE INDEX "workspace_members_workspaceId_status_idx" ON "workspace_members"("workspaceId", "status");
CREATE UNIQUE INDEX "workspace_invite_tokens_token_key" ON "workspace_invite_tokens"("token");
CREATE INDEX "workspace_invite_tokens_workspaceId_idx" ON "workspace_invite_tokens"("workspaceId");
CREATE INDEX "workspace_invite_tokens_email_idx" ON "workspace_invite_tokens"("email");
CREATE UNIQUE INDEX "workspace_permissions_workspaceId_roleOrMemberId_key" ON "workspace_permissions"("workspaceId", "roleOrMemberId");
CREATE INDEX "workspace_permissions_workspaceId_idx" ON "workspace_permissions"("workspaceId");
CREATE INDEX "workspace_usages_workspaceId_createdAt_idx" ON "workspace_usages"("workspaceId", "createdAt");
CREATE INDEX "workspace_usages_userId_idx" ON "workspace_usages"("userId");