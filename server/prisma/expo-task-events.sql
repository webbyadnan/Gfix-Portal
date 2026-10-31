CREATE TABLE IF NOT EXISTS "expo_task_events" (
  "id" TEXT NOT NULL,
  "taskId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "detail" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "expo_task_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "expo_task_events_taskId_createdAt_idx" ON "expo_task_events"("taskId", "createdAt");

DO $$ BEGIN
  ALTER TABLE "expo_task_events" ADD CONSTRAINT "expo_task_events_taskId_fkey"
    FOREIGN KEY ("taskId") REFERENCES "expo_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
