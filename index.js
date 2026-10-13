// Hostinger / Phusion Passenger Entry Point (index.js)
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serverCjsPath = path.join(__dirname, 'dist', 'server.cjs');
const distIndexPath = path.join(__dirname, 'dist', 'index.html');

if (!fs.existsSync(serverCjsPath) || !fs.existsSync(distIndexPath)) {
  console.log('[Hostinger Boot] Production files in dist/ missing. Building now...');
  try {
    execSync('npm run build', { stdio: 'inherit', cwd: __dirname });
  } catch (err) {
    console.error('[Hostinger Boot] Build error:', err?.message || err);
  }
}

import('./dist/server.cjs').catch(err => {
  console.error('[Hostinger Boot] Failed to launch dist/server.cjs:', err);
});
