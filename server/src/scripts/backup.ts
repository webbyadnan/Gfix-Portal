import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function runBackup() {
  console.log('Starting Neon DB database backup...');
  const backupData: Record<string, any[]> = {};

  // List of all Prisma models in the schema
  const models = [
    'user',
    'inviteToken',
    'department',
    'task',
    'taskComment',
    'taskAttachment',
    'attendance',
    'announcement',
    'review',
    'chatChannel',
    'chatMember',
    'chatMessage',
    'chatReaction',
    'conversation',
    'message',
    'notification',
    'pointsLog',
    'leaveRequest',
    'project',
    'projectMember',
    'projectTask',
    'projectTaskComment',
    'projectTaskAttachment',
    'omNotification',
    'omEmail',
    'meeting',
    'meetingInvitee',
    'systemSetting'
  ];

  for (const modelName of models) {
    try {
      const dbModel = (prisma as any)[modelName];
      if (dbModel && typeof dbModel.findMany === 'function') {
        console.log(`Backing up table: ${modelName}...`);
        const records = await dbModel.findMany();
        backupData[modelName] = records;
        console.log(`Successfully backed up ${records.length} records for ${modelName}`);
      } else {
        console.warn(`Prisma model '${modelName}' not found or findMany is not a function.`);
      }
    } catch (error) {
      console.error(`Error backing up table '${modelName}':`, error);
    }
  }

  const backupFilePath = path.join(__dirname, '../../neon_backup_data.json');
  fs.writeFileSync(backupFilePath, JSON.stringify(backupData, null, 2), 'utf-8');
  console.log(`Backup completed successfully! Saved to: ${backupFilePath}`);
}

runBackup()
  .catch((err) => {
    console.error('Fatal backup error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
