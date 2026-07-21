-- CreateTable
CREATE TABLE "incident_events" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "modelId" TEXT,
    "modelName" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "severity" TEXT NOT NULL DEFAULT 'MEDIUM',
    "status" TEXT NOT NULL DEFAULT 'investigating',
    "affectedFeature" TEXT NOT NULL DEFAULT 'chat',
    "impactScope" TEXT NOT NULL DEFAULT 'partial',
    "userMessage" TEXT NOT NULL DEFAULT '',
    "source" TEXT NOT NULL DEFAULT 'auto',
    "startedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "incident_events_modelId_fkey" FOREIGN KEY ("modelId") REFERENCES "models" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "incident_events_modelId_idx" ON "incident_events"("modelId");
CREATE INDEX "incident_events_status_idx" ON "incident_events"("status");
CREATE INDEX "incident_events_startedAt_idx" ON "incident_events"("startedAt");
CREATE INDEX "incident_events_severity_idx" ON "incident_events"("severity");