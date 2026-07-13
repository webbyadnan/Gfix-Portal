import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

// Dependency order for clean deletion (child tables first)
const deleteOrder = [
  'meetingInvitee',
  'meeting',
  'omEmail',
  'omNotification',
  'leaveRequest',
  'pointsLog',
  'notification',
  'message',
  'conversation',
  'chatReaction',
  'chatMessage',
  'chatMember',
  'chatChannel',
  'review',
  'announcement',
  'attendance',
  'taskAttachment',
  'taskComment',
  'task',
  'projectTaskAttachment',
  'projectTaskComment',
  'projectTask',
  'projectMember',
  'project',
  'inviteToken',
  'user',
  'department',
  'systemSetting'
];

// Dependency order for insertion (parent tables first)
const insertOrder = [...deleteOrder].reverse();

async function runRestore() {
  const backupFilePath = path.join(__dirname, '../../neon_backup_data.json');
  if (!fs.existsSync(backupFilePath)) {
    console.error(`Backup file not found at: ${backupFilePath}`);
    process.exit(1);
  }

  const rawData = fs.readFileSync(backupFilePath, 'utf-8');
  const backupData = JSON.parse(rawData) as Record<string, any[]>;

  console.log('Starting restoration to the target database...');

  await prisma.$transaction(async (tx) => {
    // Set replication role to 'replica' to temporarily disable foreign key checks
    await tx.$executeRawUnsafe("SET session_replication_role = 'replica';");

    // 1. Clean the target database in reverse dependency order
    console.log('Clearing existing target database tables...');
    for (const modelName of deleteOrder) {
      try {
        const dbModel = (tx as any)[modelName];
        if (dbModel && typeof dbModel.deleteMany === 'function') {
          const result = await dbModel.deleteMany();
          console.log(`Cleared ${result.count} records from ${modelName}`);
        }
      } catch (error) {
        console.warn(`Could not clear table '${modelName}':`, error);
      }
    }

    // 2. Populate the target database in dependency order
    console.log('\nInserting records into target database...');
    for (const modelName of insertOrder) {
      const records = backupData[modelName] || [];
      if (records.length === 0) {
        console.log(`No records to restore for table: ${modelName}. Skipping.`);
        continue;
      }

      console.log(`Restoring ${records.length} records for ${modelName}...`);
      const dbModel = (tx as any)[modelName];

      if (dbModel && typeof dbModel.createMany === 'function') {
        // Date strings in JSON need to be parsed back to Date objects for Prisma
        const formattedRecords = records.map((record) => {
          const formatted = { ...record };
          for (const key of Object.keys(formatted)) {
            if (
              typeof formatted[key] === 'string' &&
              /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(formatted[key])
            ) {
              formatted[key] = new Date(formatted[key]);
            }
          }
          return formatted;
        });

        const result = await dbModel.createMany({
          data: formattedRecords,
          skipDuplicates: true
        });
        console.log(`Successfully restored ${result.count} records for ${modelName}`);
      } else {
        console.warn(`createMany is not available on model '${modelName}', restoring individually.`);
        let count = 0;
        for (const record of records) {
          const formatted = { ...record };
          for (const key of Object.keys(formatted)) {
            if (
              typeof formatted[key] === 'string' &&
              /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(formatted[key])
            ) {
              formatted[key] = new Date(formatted[key]);
            }
          }
          await dbModel.create({ data: formatted });
          count++;
        }
        console.log(`Successfully restored ${count} records for ${modelName} individually.`);
      }
    }

    // Reset replication role back to 'origin'
    await tx.$executeRawUnsafe("SET session_replication_role = 'origin';");
  }, {
    timeout: 120000 // Extended timeout to 2 minutes for slow remote db connection
  });

  console.log('\nRestoration process complete!');
}

runRestore()
  .catch((err) => {
    console.error('Fatal restore error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
