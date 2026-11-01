-- Creates the Content Creation department and moves only the approved roster.
-- User IDs, tasks, project memberships, Expo agreements, and signatures remain intact.

INSERT INTO "departments" ("id", "name", "description", "color", "createdAt")
SELECT 'content-creation-department', 'Content Creation', 'Content Creation team', '#FF8A3D', CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM "departments" WHERE "name" = 'Content Creation');

UPDATE "users"
SET "departmentId" = (SELECT "id" FROM "departments" WHERE "name" = 'Content Creation' LIMIT 1)
WHERE "email" IN (
  'rafiullahtoha@gmail.com',
  'abdullahofgenius@gmail.com',
  'muhammadazan522047@gmail.com'
);

UPDATE "users"
SET "role" = 'LEADER'
WHERE "email" = 'rafiullahtoha@gmail.com';

UPDATE "expo_members"
SET "workstream" = 'Content Creation'
WHERE "userId" IN (
  SELECT "id" FROM "users" WHERE "email" IN (
    'rafiullahtoha@gmail.com',
    'abdullahofgenius@gmail.com',
    'muhammadazan522047@gmail.com'
  )
) AND "workstream" = 'Creative Department';
