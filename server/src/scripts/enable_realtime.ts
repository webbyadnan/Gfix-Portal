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
    'messages',
    // Support & Ticket system — the widget and the OM dashboard both read the
    // queue and the live chat straight off postgres_changes.
    'support_tickets',
    'support_messages'
    //
    // DO NOT add 'support_notes'. Agent-only notes are kept out of the
    // publication on purpose: realtime pushes the whole row to every subscriber
    // on that ticket, including the person who raised it, so publishing the
    // table would ship private notes to the user's browser even though the UI
    // never renders them. The absence of that one line is the entire privacy
    // guarantee. See the SupportNote model in schema.prisma.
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
        // This script is meant to be re-run — re-adding a table is the normal
        // case, not a failure. Postgres reports it as SQLSTATE 42710
        // "is already member of publication", which the older text match on
        // 'already exists' / 'duplicate' missed, so every previously-registered
        // table was logged as an error.
        const msg: string = err?.message ?? '';
        const alreadyRegistered =
          err?.code === '42710' ||
          err?.meta?.code === '42710' ||
          msg.includes('already member of publication') ||
          msg.includes('already exists') ||
          msg.includes('duplicate');

        if (alreadyRegistered) {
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
