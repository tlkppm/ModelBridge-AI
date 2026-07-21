-- Status Page Pro: incident timeline updates + subscriptions
CREATE TABLE "incident_updates" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "incidentId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT '',
    "message" TEXT NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "incident_updates_incidentId_fkey" FOREIGN KEY ("incidentId") REFERENCES "incident_events" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "incident_updates_incidentId_idx" ON "incident_updates"("incidentId");
CREATE INDEX "incident_updates_createdAt_idx" ON "incident_updates"("createdAt");

CREATE TABLE "status_subscriptions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "channel" TEXT NOT NULL,
    "target" TEXT NOT NULL,
    "userId" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "status_subscriptions_channel_active_idx" ON "status_subscriptions"("channel", "active");
CREATE INDEX "status_subscriptions_target_idx" ON "status_subscriptions"("target");