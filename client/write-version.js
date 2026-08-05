import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const versionPath = path.join(__dirname, 'public', 'version.json');

/**
 * Release notes are derived from the commits in this build.
 *
 * The previous version.json records the commit it shipped from, so every build
 * lists exactly what landed since. The earlier approach was a hand-maintained
 * notes file, which showed identical text on every deploy because nothing
 * forced anyone to update it.
 */

// Conventional-commit prefix → the section a user sees it under.
// chore/docs/test/style/build/ci are deliberately absent: they change nothing
// observable, and listing them buries the entries that matter.
const SECTION_BY_TYPE = {
  feat:    'added',
  feature: 'added',
  add:     'added',
  fix:     'fixed',
  bugfix:  'fixed',
  perf:    'fixed',
  revert:  'removed',
  remove:  'removed',
};

const MAX_PER_SECTION = 8;

function git(cmd) {
  return execSync(`git ${cmd}`, {
    cwd: __dirname,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

/** "feat(chat): fix the thing" → "Fix the thing" */
function humanise(subject) {
  const text = subject.replace(/^[a-z]+(\([^)]*\))?!?:\s*/i, '').trim();
  if (!text) return '';
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildNotesFromGit(previousCommit) {
  // No previous marker (first run, fresh clone) — use a short recent window
  // rather than dumping the whole project history into the popup.
  const range = previousCommit ? `${previousCommit}..HEAD` : '-25';

  let raw;
  try {
    raw = git(`log ${range} --no-merges --pretty=format:%s`);
  } catch {
    // The recorded commit may not exist in a shallow CI clone.
    raw = git('log -25 --no-merges --pretty=format:%s');
  }
  if (!raw) return null;

  const sections = { added: [], fixed: [], removed: [] };
  const seen = new Set();

  for (const subject of raw.split('\n')) {
    const match = subject.match(/^([a-z]+)(\([^)]*\))?!?:/i);
    if (!match) continue;

    const section = SECTION_BY_TYPE[match[1].toLowerCase()];
    if (!section) continue;

    const line = humanise(subject);
    // Several commits often carry the same summary while iterating on one
    // feature; the reader only needs telling once.
    const key = line.toLowerCase();
    if (!line || seen.has(key)) continue;
    seen.add(key);

    sections[section].push(line);
  }

  const total = sections.added.length + sections.fixed.length + sections.removed.length;
  if (total === 0) return null;

  return {
    added:   sections.added.slice(0, MAX_PER_SECTION),
    fixed:   sections.fixed.slice(0, MAX_PER_SECTION),
    removed: sections.removed.slice(0, MAX_PER_SECTION),
  };
}

try {
  const publicDir = path.dirname(versionPath);
  if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });

  // The commit the last build shipped from — the start of this build's range.
  let previousCommit = null;
  try {
    if (fs.existsSync(versionPath)) {
      previousCommit = JSON.parse(fs.readFileSync(versionPath, 'utf8')).commit ?? null;
    }
  } catch { /* unreadable previous file — treat as a first run */ }

  let currentCommit = null;
  try { currentCommit = git('rev-parse HEAD'); } catch { /* not a git checkout */ }

  let notes = null;
  if (currentCommit) {
    try { notes = buildNotesFromGit(previousCommit); }
    catch (e) { console.warn('Could not derive release notes from git:', e.message); }
  }

  // A hand-written file still wins when a release deserves product language
  // instead of commit subjects — but only if it opts in explicitly, so a
  // forgotten file can't silently freeze the notes again.
  const overridePath = path.join(__dirname, 'release-notes.json');
  try {
    if (fs.existsSync(overridePath)) {
      const override = JSON.parse(fs.readFileSync(overridePath, 'utf8'));
      if (override.manual === true) {
        notes = {
          added:   override.added   ?? [],
          fixed:   override.fixed   ?? [],
          removed: override.removed ?? [],
        };
        console.log('Using manual release notes (manual: true).');
      }
    }
  } catch (e) {
    console.warn('release-notes.json could not be parsed; ignoring it:', e.message);
  }

  const counts = notes
    ? [notes.added.length, notes.fixed.length, notes.removed.length]
    : [0, 0, 0];
  const changeCount = counts.reduce((a, b) => a + b, 0);

  const data = {
    version: Date.now().toString(),
    // Recorded so the NEXT build knows where this one ended.
    commit: currentCommit,
    title: 'What’s new',
    summary: changeCount > 0
      ? `${changeCount} change${changeCount === 1 ? '' : 's'} in this release.`
      : 'Performance and stability improvements.',
    ...(notes ?? {}),
  };

  fs.writeFileSync(versionPath, JSON.stringify(data, null, 2));
  console.log(
    `Wrote version.json: ${data.version} (${counts[0]} added, ${counts[1]} fixed, ${counts[2]} removed)`,
  );
} catch (e) {
  console.error('Failed to write version.json:', e);
  process.exit(1);
}
