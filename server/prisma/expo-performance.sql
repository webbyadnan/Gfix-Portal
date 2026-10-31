-- Safe, repeatable indexes for the role-filtered Expo workspace queries.
CREATE INDEX IF NOT EXISTS "expo_tasks_workstream_dueDate_idx"
  ON "expo_tasks"("workstream", "dueDate");

CREATE INDEX IF NOT EXISTS "expo_members_removedAt_workstream_idx"
  ON "expo_members"("removedAt", "workstream");

CREATE INDEX IF NOT EXISTS "expo_requests_userId_createdAt_idx"
  ON "expo_requests"("userId", "createdAt");
