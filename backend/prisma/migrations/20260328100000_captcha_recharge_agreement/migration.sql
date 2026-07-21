-- AlterTable user_consents
ALTER TABLE "user_consents" ADD COLUMN "ip" TEXT NOT NULL DEFAULT '';
ALTER TABLE "user_consents" ADD COLUMN "userAgent" TEXT NOT NULL DEFAULT '';

-- CreateTable captcha_logs
CREATE TABLE "captcha_logs" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT,
    "ip" TEXT NOT NULL DEFAULT '',
    "provider" TEXT NOT NULL DEFAULT 'cloudflare_turnstile',
    "action" TEXT NOT NULL DEFAULT '',
    "success" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "captcha_logs_ip_createdAt_idx" ON "captcha_logs"("ip", "createdAt");
CREATE INDEX "captcha_logs_userId_idx" ON "captcha_logs"("userId");
CREATE INDEX "captcha_logs_createdAt_idx" ON "captcha_logs"("createdAt");

-- CreateTable agreements
CREATE TABLE "agreements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "createdBy" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE INDEX "agreements_type_status_idx" ON "agreements"("type", "status");
CREATE INDEX "agreements_type_version_idx" ON "agreements"("type", "version");

CREATE INDEX "user_consents_agreementType_version_idx" ON "user_consents"("agreementType", "version");