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

  const data = {
    version: Date.now().toString()
  };

  fs.writeFileSync(versionPath, JSON.stringify(data, null, 2));
  console.log(`Successfully wrote version.json: ${data.version}`);
} catch (e) {
  console.error('Failed to write version.json:', e);
  process.exit(1);
}
