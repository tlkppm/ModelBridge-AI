-- AlterTable
ALTER TABLE "incident_events" ADD COLUMN "rootCause" TEXT NOT NULL DEFAULT '';
ALTER TABLE "incident_events" ADD COLUMN "investigationNotes" TEXT NOT NULL DEFAULT '';
ALTER TABLE "incident_events" ADD COLUMN "resolutionNotes" TEXT NOT NULL DEFAULT '';