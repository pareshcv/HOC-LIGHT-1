// Hostinger Node.js Application Manager Entry Point
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serverCjsPath = path.join(__dirname, 'dist', 'server.cjs');
const distIndexPath = path.join(__dirname, 'dist', 'index.html');

// If dist/server.cjs or dist/index.html is missing after git pull, build automatically
if (!fs.existsSync(serverCjsPath) || !fs.existsSync(distIndexPath)) {
  console.log('[Hostinger Boot] Production files in dist/ are missing. Triggering automatic production build...');
  try {
    execSync('npm run build', { stdio: 'inherit', cwd: __dirname });
    console.log('[Hostinger Boot] Automatic production build completed successfully!');
  } catch (err) {
    console.error('[Hostinger Boot] Automatic build failed:', err?.message || err);
  }
}

// Dynamically import the compiled server bundle
import('./dist/server.cjs').catch(err => {
  console.error('[Hostinger Boot] Failed to launch dist/server.cjs:', err);
});
