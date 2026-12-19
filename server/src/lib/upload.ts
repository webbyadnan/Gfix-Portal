import multer from 'multer';
import path from 'path';

const storage = multer.memoryStorage();

/**
 * Extensions refused on every upload path.
 *
 * This is a denylist, not an allowlist, on purpose. `/api/upload` is shared by
 * chat file sharing and task attachments, where people legitimately send
 * arbitrary documents and archives; an allowlist would silently break those.
 * What we can say without guessing is that nothing in the portal has any reason
 * to accept an executable or a script.
 *
 * The check is on the extension rather than the MIME type because the client
 * supplies the MIME type and can set it to anything. The stored filename is what
 * a browser or OS acts on later.
 */
export const BLOCKED_EXTENSIONS = new Set([
  // Windows executables and installers
  '.exe', '.msi', '.msix', '.appx', '.com', '.scr', '.cpl', '.dll', '.sys', '.drv',
  // Scripts
  '.bat', '.cmd', '.ps1', '.psm1', '.vbs', '.vbe', '.js', '.jse', '.wsf', '.wsh',
  '.hta', '.sh', '.bash', '.zsh', '.py', '.pl', '.rb', '.php',
  // macOS / Linux executables and packages
  '.app', '.dmg', '.pkg', '.deb', '.rpm', '.run', '.bin', '.command',
  // Office macros and other active content
  '.docm', '.xlsm', '.pptm', '.dotm', '.xlam', '.jar', '.reg', '.lnk', '.scf',
]);

/** Uploads that end up in front of a user as an image get a strict allowlist. */
export const SUPPORT_ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
  'text/plain',
  'text/csv',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export const upload = multer({
  storage,
  limits: {
    fileSize: 20 * 1024 * 1024, // 20MB limit
  },
  fileFilter: (_req, file, cb) => {
    // A double extension ("invoice.pdf.exe") resolves to the last one, which is
    // what actually executes, so checking only the final segment is correct.
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (BLOCKED_EXTENSIONS.has(ext)) {
      cb(new Error(`Files of type ${ext} are not allowed.`));
      return;
    }
    cb(null, true);
  },
});
