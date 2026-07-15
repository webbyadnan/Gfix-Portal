// Feature flags — thin wrapper around SystemSetting so we can toggle expensive
// or risky features live without a deploy.
//
// Flag values are stored as strings ("true"/"false") in the existing
// system_settings table. Reads are cached for 30s to avoid hammering the DB
// on every request that checks a flag.

import { prisma } from './prisma';
import { cached, invalidate as invalidateCache } from './cache';

const CACHE_KEY = (key: string) => `flag:${key}`;
const TTL = 30_000;

// All known flags in one place. Keeping this exhaustive so the settings UI
// can enumerate them and defaults live next to the names.
export const FEATURE_FLAGS = {
  AI_ASSISTANT:      { key: 'feature.aiAssistant',    label: 'AI Assistant',       default: true,  description: 'Enable the in-app AI assistant for task summaries and drafts.' },
  GLOBAL_SEARCH:     { key: 'feature.globalSearch',   label: 'Global Search (Ctrl+K)', default: true, description: 'Enable the Ctrl+K palette. Disable to instantly cut DB load.' },
  MESSAGE_EDITING:   { key: 'feature.messageEditing', label: 'Message Editing',    default: true,  description: 'Allow users to edit sent chat messages.' },
  CHAT_MENTIONS:     { key: 'feature.chatMentions',   label: 'Chat @mentions',     default: true,  description: 'Enable @mention notifications in chat.' },
} as const;

export type FlagName = keyof typeof FEATURE_FLAGS;
export type FlagKey = typeof FEATURE_FLAGS[FlagName]['key'];

export async function getFlag(name: FlagName): Promise<boolean> {
  const meta = FEATURE_FLAGS[name];
  return cached(CACHE_KEY(meta.key), TTL, async () => {
    const row = await prisma.systemSetting.findUnique({ where: { key: meta.key } });
    if (!row) return meta.default;
    return row.value === 'true';
  });
}

export async function setFlag(name: FlagName, value: boolean): Promise<void> {
  const meta = FEATURE_FLAGS[name];
  await prisma.systemSetting.upsert({
    where: { key: meta.key },
    update: { value: value ? 'true' : 'false' },
    create: { key: meta.key, value: value ? 'true' : 'false' },
  });
  invalidateCache(CACHE_KEY(meta.key));
}

// Batch fetch — used by the client on app boot to seed a flag store.
export async function getAllFlags(): Promise<Record<string, boolean>> {
  const rows = await prisma.systemSetting.findMany({
    where: { key: { startsWith: 'feature.' } },
  });
  const byKey = new Map(rows.map((r) => [r.key, r.value === 'true']));
  const out: Record<string, boolean> = {};
  for (const meta of Object.values(FEATURE_FLAGS)) {
    out[meta.key] = byKey.has(meta.key) ? byKey.get(meta.key)! : meta.default;
  }
  return out;
}

// Lookup a flag by its raw key (used by the settings API when the CEO toggles
// one — we accept the key on the wire and translate it back to the enum).
export function findFlagNameByKey(key: string): FlagName | null {
  for (const [name, meta] of Object.entries(FEATURE_FLAGS)) {
    if (meta.key === key) return name as FlagName;
  }
  return null;
}
