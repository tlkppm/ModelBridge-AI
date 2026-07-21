-- CreateTable
CREATE TABLE "user_quota_overrides" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "quotaType" TEXT NOT NULL,
    "amount" REAL NOT NULL DEFAULT 0,
    "expireTime" DATETIME,
    "createdBy" TEXT,
    "reason" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'adjust',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_quota_overrides_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "user_quota_overrides_createdBy_fkey" FOREIGN KEY ("createdBy") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "quota_adjustment_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "adminId" TEXT,
    "type" TEXT NOT NULL,
    "quotaType" TEXT NOT NULL DEFAULT '',
    "beforeValue" TEXT NOT NULL DEFAULT '',
    "afterValue" TEXT NOT NULL DEFAULT '',
    "delta" REAL NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL DEFAULT '',
    "ip" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "quota_adjustment_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "quota_adjustment_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "user_quota_overrides_userId_quotaType_idx" ON "user_quota_overrides"("userId", "quotaType");

-- CreateIndex
CREATE INDEX "user_quota_overrides_expireTime_idx" ON "user_quota_overrides"("expireTime");

-- CreateIndex
CREATE INDEX "user_quota_overrides_createdAt_idx" ON "user_quota_overrides"("createdAt");

-- CreateIndex
CREATE INDEX "quota_adjustment_logs_userId_createdAt_idx" ON "quota_adjustment_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "quota_adjustment_logs_adminId_idx" ON "quota_adjustment_logs"("adminId");

-- CreateIndex
CREATE INDEX "quota_adjustment_logs_type_idx" ON "quota_adjustment_logs"("type");

-- CreateIndex
CREATE INDEX "quota_adjustment_logs_createdAt_idx" ON "quota_adjustment_logs"("createdAt");