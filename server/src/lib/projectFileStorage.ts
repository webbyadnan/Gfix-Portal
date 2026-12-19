import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/**
 * Private storage for project FILES uploads.
 *
 * Files live on server-local storage outside the web root / static folders and
 * are only ever sent through the authenticated download controller. Stored
 * names are random so a user-supplied filename can never influence the path.
 */

const DEFAULT_PROJECT_FILES_DIR = path.resolve(__dirname, '../../private_uploads/project-files');
const STORED_NAME_RE = /^[a-f0-9]{48}(\.[a-z0-9]{1,10})?$/;
const SAFE_STORAGE_EXT_RE = /^\.[a-z0-9]{1,10}$/i;

function forbiddenStorageRoots(): string[] {
  return [
    path.resolve(__dirname, '../../public'),
    path.resolve(__dirname, '../../static'),
    path.resolve(__dirname, '../../../client/public'),
    path.resolve(__dirname, '../../../client/static'),
  ];
}

export function getProjectFilesDir(): string {
  const configured = process.env.PROJECT_FILES_DIR?.trim();
  const dir = path.resolve(configured || DEFAULT_PROJECT_FILES_DIR);
  for (const forbidden of forbiddenStorageRoots()) {
    if (dir === forbidden || dir.startsWith(forbidden + path.sep)) {
      throw new Error('PROJECT_FILES_DIR must not be inside public or static directories.');
    }
  }
  return dir;
}

export function generateStoredName(originalName: string): string {
  const ext = path.extname(originalName || '').toLowerCase();
  const safeExt = SAFE_STORAGE_EXT_RE.test(ext) ? ext : '';
  return `${crypto.randomBytes(24).toString('hex')}${safeExt}`;
}

export function resolveStoredProjectFilePath(storedName: string): string {
  if (typeof storedName !== 'string' || !STORED_NAME_RE.test(storedName)) {
    throw new Error('Invalid stored file name');
  }
  const baseDir = getProjectFilesDir();
  const fullPath = path.resolve(baseDir, storedName);
  if (path.dirname(fullPath) !== baseDir || !fullPath.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid storage path');
  }
  return fullPath;
}

export async function storeProjectFile(storedName: string, buffer: Buffer): Promise<void> {
  const baseDir = getProjectFilesDir();
  const fullPath = resolveStoredProjectFilePath(storedName);
  await fs.promises.mkdir(baseDir, { recursive: true });
  // `wx` prevents silently overwriting an existing stored file.
  await fs.promises.writeFile(fullPath, buffer, { flag: 'wx', mode: 0o600 });
}

/** Best-effort removal used by delete endpoints and project cleanup. */
export async function deleteStoredProjectFile(storedName: string): Promise<void> {
  try {
    const fullPath = resolveStoredProjectFilePath(storedName);
    await fs.promises.unlink(fullPath);
  } catch (err: any) {
    if (err?.code === 'ENOENT') return;
    console.error('[projectFiles] failed to delete stored file:', err);
  }
}

export async function deleteStoredProjectFiles(storedNames: string[]): Promise<void> {
  await Promise.all(storedNames.map((name) => deleteStoredProjectFile(name)));
}
