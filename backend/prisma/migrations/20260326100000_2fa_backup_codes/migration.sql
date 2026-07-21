-- 2FA 备份码哈希
ALTER TABLE "user_2fa" ADD COLUMN "backupCodes" TEXT NOT NULL DEFAULT '[]';