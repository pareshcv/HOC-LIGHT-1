// Hostinger Node.js Application Manager Entry Point
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serverCjsPath = path.resolve(__dirname, 'dist', 'server.cjs');

if (!fs.existsSync(serverCjsPath)) {
  console.error('[Hostinger Boot Error] Compiled server entry dist/server.cjs does not exist.');
  console.error('[Hostinger Boot Error] Ensure "npm run build" runs during the deployment build stage or postinstall.');
  process.exit(1);
}

// Convert path to file:// URL for ESM dynamic import
const serverUrl = pathToFileURL(serverCjsPath).href;

import(serverUrl).catch(err => {
  console.error('[Hostinger Boot Error] Failed to launch compiled Express server (dist/server.cjs):', err);
  process.exit(1);
});

