BEGIN;
-- CreateEnum
CREATE TYPE "ExpoRole" AS ENUM ('MANAGER', 'ASSISTANT_MANAGER', 'LEADER', 'MEMBER');

-- CreateEnum
CREATE TYPE "ExpoTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'REVIEW', 'DONE');

-- CreateTable
CREATE TABLE "expo_members" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "ExpoRole" NOT NULL DEFAULT 'MEMBER',
    "workstream" TEXT,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "agreedAt" TIMESTAMP(3),
    "agreementVersion" TEXT,
    "agreementText" TEXT,
    "workingDays" JSONB,
    "workStart" TEXT,
    "workEnd" TEXT,
    "timeZone" TEXT,
    "signatureData" TEXT,
    "overdueCount" INTEGER NOT NULL DEFAULT 0,
    "removedAt" TIMESTAMP(3),
    "removedReason" TEXT,

    CONSTRAINT "expo_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_tasks" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "workstream" TEXT NOT NULL,
    "assigneeId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "status" "ExpoTaskStatus" NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'NORMAL',
    "dueDate" TIMESTAMP(3),
    "overdueRecordedAt" TIMESTAMP(3),
    "acceptanceStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "acceptedAt" TIMESTAMP(3),
    "changeRequest" TEXT,
    "changeRequestedAt" TIMESTAMP(3),
    "blockerReason" TEXT,
    "blockerRaisedAt" TIMESTAMP(3),
    "blockerResolvedAt" TIMESTAMP(3),
    "reminder48SentAt" TIMESTAMP(3),
    "reminder24SentAt" TIMESTAMP(3),
    "linkUrl" TEXT,
    "linkLabel" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_resources" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_resources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_expenses" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "category" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "linkUrl" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_expenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_requests" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "startAt" TIMESTAMP(3),
    "endAt" TIMESTAMP(3),
    "reason" TEXT NOT NULL,
    "proofUrl" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_decisions" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    "workstream" TEXT,
    "evidenceUrl" TEXT,
    "decidedById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_budgets" (
    "id" TEXT NOT NULL,
    "workstream" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "updatedById" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expo_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "expo_shift_needs" (
    "id" TEXT NOT NULL,
    "workstream" TEXT NOT NULL,
    "day" TEXT NOT NULL,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "minimumPeople" INTEGER NOT NULL DEFAULT 1,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expo_shift_needs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expo_members_userId_key" ON "expo_members"("userId");

-- CreateIndex
CREATE INDEX "expo_tasks_assigneeId_idx" ON "expo_tasks"("assigneeId");

-- CreateIndex
CREATE INDEX "expo_requests_userId_idx" ON "expo_requests"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "expo_budgets_workstream_key" ON "expo_budgets"("workstream");
COMMIT;
