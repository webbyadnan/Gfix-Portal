import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function run() {
  console.log('Fetching table list from database...');
  
  const tablesResult = await prisma.$queryRaw<Array<{ table_name: string }>>`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE';
  `;

  console.log('Tables found in database:', tablesResult.map(t => t.table_name));

  const tablesToEnable = [
    'chat_messages',
    'chat_channels',
    'chat_reactions',
    'chat_members',
    'notifications',
    'conversation',
    'messages'
  ];

  for (const tableRow of tablesResult) {
    const tableName = tableRow.table_name;
    const lowerName = tableName.toLowerCase();

    if (tablesToEnable.includes(lowerName)) {
      try {
        console.log(`Adding table "${tableName}" to supabase_realtime publication...`);
        await prisma.$executeRawUnsafe(
          `alter publication supabase_realtime add table "${tableName}";`
        );
        console.log(`Successfully enabled Realtime for "${tableName}"`);
      } catch (err: any) {
        if (err.message && (err.message.includes('already exists') || err.message.includes('duplicate'))) {
          console.log(`Table "${tableName}" is already registered for Realtime.`);
        } else {
          console.error(`Error enabling Realtime for "${tableName}":`, err.message || err);
        }
      }
    }
  }

  console.log('Realtime setup finished!');
}

run()
  .catch((err) => {
    console.error('Fatal error setting up realtime:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
