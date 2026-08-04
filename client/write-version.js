import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const versionPath = path.join(__dirname, 'public', 'version.json');

try {
  // Ensure public folder exists
  const publicDir = path.dirname(versionPath);
  if (!fs.existsSync(publicDir)) {
    fs.mkdirSync(publicDir, { recursive: true });
  }

  // Release notes live in a file the team edits by hand; the build stamps
  // the version onto them. Keeping them separate means writing notes doesn't
  // require touching build code, and a missing/!invalid file degrades to a
  // version-only payload rather than failing the build.
  let notes = {};
  const notesPath = path.join(__dirname, 'release-notes.json');
  try {
    if (fs.existsSync(notesPath)) {
      notes = JSON.parse(fs.readFileSync(notesPath, 'utf8'));
    }
  } catch (e) {
    console.warn('release-notes.json could not be parsed; shipping version only:', e.message);
  }

  const data = {
    version: Date.now().toString(),
    ...notes,
  };

  fs.writeFileSync(versionPath, JSON.stringify(data, null, 2));
  console.log(`Successfully wrote version.json: ${data.version}`);
} catch (e) {
  console.error('Failed to write version.json:', e);
  process.exit(1);
}
