CREATE TABLE IF NOT EXISTS "expo_audit_logs" (
  "id" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entityType" TEXT NOT NULL,
  "entityId" TEXT,
  "workstream" TEXT,
  "detail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expo_audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "expo_audit_logs_createdAt_idx" ON "expo_audit_logs"("createdAt");
CREATE INDEX IF NOT EXISTS "expo_audit_logs_workstream_createdAt_idx" ON "expo_audit_logs"("workstream", "createdAt");
