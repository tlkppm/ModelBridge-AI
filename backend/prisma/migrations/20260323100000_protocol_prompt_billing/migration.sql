-- ApiKey billing mode
ALTER TABLE "api_keys" ADD COLUMN "billingMode" TEXT NOT NULL DEFAULT 'BALANCE';

-- Model protocol + role display
ALTER TABLE "models" ADD COLUMN "protocol" TEXT NOT NULL DEFAULT 'openai_compatible';
ALTER TABLE "models" ADD COLUMN "roleLabel" TEXT NOT NULL DEFAULT '';
ALTER TABLE "models" ADD COLUMN "showPrompt" BOOLEAN NOT NULL DEFAULT false;

-- Model capabilities
CREATE TABLE "model_capabilities" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT NOT NULL,
    "textSupport" BOOLEAN NOT NULL DEFAULT true,
    "visionSupport" BOOLEAN NOT NULL DEFAULT false,
    "imageGeneration" BOOLEAN NOT NULL DEFAULT false,
    "audioInput" BOOLEAN NOT NULL DEFAULT false,
    "audioOutput" BOOLEAN NOT NULL DEFAULT false,
    "embedding" BOOLEAN NOT NULL DEFAULT false,
    "functionCalling" BOOLEAN NOT NULL DEFAULT true,
    "streaming" BOOLEAN NOT NULL DEFAULT true,
    "toolsSupport" BOOLEAN NOT NULL DEFAULT true,
    "jsonMode" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "model_capabilities_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "models" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "model_capabilities_modelId_key" ON "model_capabilities"("modelId");

-- Model system prompts
CREATE TABLE "model_system_prompts" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "prompt" TEXT NOT NULL DEFAULT '',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "allowOverride" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "model_system_prompts_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "models" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "model_system_prompts_modelId_key" ON "model_system_prompts"("modelId");

-- Prompt versions
CREATE TABLE "model_prompt_versions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "version" INTEGER NOT NULL,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "model_prompt_versions_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "models" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "model_prompt_versions_modelId_version_key" ON "model_prompt_versions"("modelId", "version");
CREATE INDEX "model_prompt_versions_modelId_idx" ON "model_prompt_versions"("modelId");

-- User files
CREATE TABLE "files" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL DEFAULT 'application/octet-stream',
    "size" INTEGER NOT NULL DEFAULT 0,
    "url" TEXT NOT NULL DEFAULT '',
    "extracted" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "files_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "files_userId_idx" ON "files"("userId");
CREATE INDEX "files_createdAt_idx" ON "files"("createdAt");

CREATE INDEX "models_protocol_idx" ON "models"("protocol");