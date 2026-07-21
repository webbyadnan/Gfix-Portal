// One-off data migration: OLD (Tokyo) Supabase → NEW (Singapore) Supabase.
//
// Non-destructive: reads from OLD, writes to NEW. OLD is never modified.
// Re-runnable: uses createMany({ skipDuplicates: true }), so running it twice
// won't duplicate rows. IDs and timestamps are preserved exactly.
//
// Prereqs:
//   1. Site is in maintenance mode (no writes hitting OLD during the copy).
//   2. NEW schema already created via: npx prisma db push   (against NEW DIRECT_URL)
//   3. server/.env       has the OLD DIRECT_URL
//      server/.env.new   has the NEW DIRECT_URL
//
// Run from the server/ directory:
//   node scripts/migrate-to-singapore.mjs
//
import { PrismaClient } from '@prisma/client';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const serverRoot = join(__dirname, '..');

// --- tiny .env parser: returns DIRECT_URL (falls back to DATABASE_URL) --------
function readDirectUrl(file) {
  let text;
  try {
    text = readFileSync(join(serverRoot, file), 'utf8');
  } catch {
    throw new Error(`Cannot read ${file} — make sure it exists in server/`);
  }
  const get = (key) => {
    const m = text.match(new RegExp(`^\\s*${key}\\s*=\\s*["']?([^"'\\r\\n]+)`, 'm'));
    return m ? m[1].trim() : null;
  };
  const url = get('DIRECT_URL') || get('DATABASE_URL');
  if (!url) throw new Error(`No DIRECT_URL or DATABASE_URL found in ${file}`);
  return url;
}

const OLD_URL = readDirectUrl('.env');
const NEW_URL = readDirectUrl('.env.new');

if (OLD_URL === NEW_URL) {
  console.error('❌ OLD and NEW URLs are identical. Aborting to avoid copying onto itself.');
  process.exit(1);
}

const oldDb = new PrismaClient({ datasourceUrl: OLD_URL });
const newDb = new PrismaClient({ datasourceUrl: NEW_URL });

// --- copy order: parents before children (FK-safe) ---------------------------
// selfRef: name of a column that references the SAME table (reply chains).
// Those are copied in two phases: insert with the column nulled, then patch it.
const TABLES = [
  { model: 'department' },
  { model: 'user' },
  { model: 'inviteToken' },
  { model: 'task' },
  { model: 'taskComment', selfRef: 'replyToId' },
  { model: 'taskAttachment' },
  { model: 'attendance' },
  { model: 'announcement' },
  { model: 'review' },
  { model: 'chatChannel' },
  { model: 'chatMember' },
  { model: 'chatMessage', selfRef: 'replyToId' },
  { model: 'chatReaction' },
  { model: 'conversation' },
  { model: 'message' },
  { model: 'notification' },
  { model: 'pointsLog' },
  { model: 'activityLog' },
  { model: 'leaveRequest' },
  { model: 'project' },
  { model: 'projectPhase' },
  { model: 'projectMember' },
  { model: 'projectTask' },
  { model: 'projectTaskComment', selfRef: 'replyToId' },
  { model: 'projectTaskAttachment' },
  { model: 'omNotification' },
  { model: 'omEmail' },
  { model: 'meeting' },
  { model: 'meetingInvitee' },
  { model: 'systemSetting' },
];

const CHUNK = 500;
function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

async function copyTable({ model, selfRef }) {
  const rows = await oldDb[model].findMany();
  if (rows.length === 0) {
    console.log(`  · ${model.padEnd(22)} 0 rows (skip)`);
    return { model, copied: 0, source: 0 };
  }

  // Phase 1: insert (self-ref column nulled so no row references a not-yet-inserted sibling)
  const insertRows = selfRef
    ? rows.map((r) => ({ ...r, [selfRef]: null }))
    : rows;

  let copied = 0;
  for (const part of chunk(insertRows, CHUNK)) {
    const res = await newDb[model].createMany({ data: part, skipDuplicates: true });
    copied += res.count;
  }

  // Phase 2: patch the self-ref column back on rows that had one
  if (selfRef) {
    const withRef = rows.filter((r) => r[selfRef]);
    for (const r of withRef) {
      await newDb[model].update({ where: { id: r.id }, data: { [selfRef]: r[selfRef] } });
    }
  }

  console.log(`  ✓ ${model.padEnd(22)} ${copied}/${rows.length} copied`);
  return { model, copied, source: rows.length };
}

async function main() {
  console.log('\n🔍 Verifying connections…');
  await oldDb.$queryRaw`SELECT 1`;
  await newDb.$queryRaw`SELECT 1`;
  console.log('   OLD + NEW both reachable.\n');

  console.log('📦 Copying tables (parents → children)…');
  for (const t of TABLES) {
    await copyTable(t);
  }

  console.log('\n📊 Verifying row counts (OLD vs NEW)…');
  let mismatches = 0;
  for (const { model } of TABLES) {
    const [oldCount, newCount] = await Promise.all([
      oldDb[model].count(),
      newDb[model].count(),
    ]);
    const ok = oldCount === newCount;
    if (!ok) mismatches++;
    console.log(`  ${ok ? '✓' : '✗'} ${model.padEnd(22)} OLD=${oldCount}  NEW=${newCount}`);
  }

  if (mismatches === 0) {
    console.log('\n✅ Migration complete — every table matches.');
  } else {
    console.log(`\n⚠️  ${mismatches} table(s) differ. Review above before switching Railway over.`);
  }
}

main()
  .catch((e) => {
    console.error('\n❌ Migration failed:', e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await oldDb.$disconnect();
    await newDb.$disconnect();
  });
