-- CreateTable
CREATE TABLE "checkin_settings" (
    "id" TEXT NOT NULL PRIMARY KEY DEFAULT 'default',
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "dailyRewardAmount" REAL NOT NULL DEFAULT 0.05,
    "maxBalance" REAL NOT NULL DEFAULT 10,
    "minBalance" REAL NOT NULL DEFAULT 0,
    "continuousEnabled" BOOLEAN NOT NULL DEFAULT false,
    "continuousRewards" TEXT NOT NULL DEFAULT '[{"day":1,"amount":0.05},{"day":3,"amount":0.1},{"day":7,"amount":0.5},{"day":30,"amount":2}]',
    "updatedAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "user_checkins" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "checkDate" TEXT NOT NULL,
    "rewardAmount" REAL NOT NULL DEFAULT 0,
    "streakDay" INTEGER NOT NULL DEFAULT 1,
    "source" TEXT NOT NULL DEFAULT 'checkin',
    "reason" TEXT NOT NULL DEFAULT '',
    "adminId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_checkins_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "user_checkins_userId_checkDate_key" ON "user_checkins"("userId", "checkDate");

-- CreateIndex
CREATE INDEX "user_checkins_userId_checkDate_idx" ON "user_checkins"("userId", "checkDate");

-- CreateIndex
CREATE INDEX "user_checkins_createdAt_idx" ON "user_checkins"("createdAt");

-- Seed default settings row
INSERT INTO "checkin_settings" ("id", "enabled", "dailyRewardAmount", "maxBalance", "minBalance", "continuousEnabled", "continuousRewards", "updatedAt", "createdAt")
VALUES (
  'default',
  false,
  0.05,
  10,
  0,
  false,
  '[{"day":1,"amount":0.05},{"day":3,"amount":0.1},{"day":7,"amount":0.5},{"day":30,"amount":2}]',
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
);