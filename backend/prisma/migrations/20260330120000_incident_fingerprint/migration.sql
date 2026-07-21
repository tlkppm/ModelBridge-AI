-- AlterTable
ALTER TABLE "incident_events" ADD COLUMN "serviceId" TEXT;
ALTER TABLE "incident_events" ADD COLUMN "fingerprint" TEXT NOT NULL DEFAULT '';

-- Backfill serviceId / fingerprint for existing rows
UPDATE "incident_events"
SET "serviceId" = "modelId"
WHERE "serviceId" IS NULL AND "modelId" IS NOT NULL;

UPDATE "incident_events"
SET "fingerprint" = CASE
  WHEN "source" = 'manual' THEN 'manual:' || "id"
  WHEN "modelId" IS NOT NULL THEN 'auto:health:' || "modelId"
  ELSE 'auto:health:unknown'
END
WHERE "fingerprint" = '' OR "fingerprint" IS NULL;

-- Normalize legacy severity values
UPDATE "incident_events" SET "severity" = 'MINOR' WHERE "severity" IN ('LOW', 'MEDIUM');
UPDATE "incident_events" SET "severity" = 'MAJOR' WHERE "severity" = 'HIGH';

-- CreateIndex
CREATE INDEX "incident_events_serviceId_fingerprint_status_idx"
  ON "incident_events"("serviceId", "fingerprint", "status");