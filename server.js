// Hostinger Node.js Application Manager Entry Point
import fs from 'fs';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';

import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const serverCjsPath = path.resolve(__dirname, 'dist', 'server.cjs');
const distIndexPath = path.resolve(__dirname, 'dist', 'index.html');

// If compiled files are missing (e.g. Hostinger ran without a build command), self-heal by building
if (!fs.existsSync(serverCjsPath) || !fs.existsSync(distIndexPath)) {
  console.warn('[Hostinger Boot] Compiled assets (dist/server.cjs or dist/index.html) not found.');
  console.log('[Hostinger Boot] Executing automated fallback build: npm run build ...');
  try {
    execSync('npm run build', {
      cwd: __dirname,
      stdio: 'inherit',
      env: {
        ...process.env,
        GOMAXPROCS: '2',
        UV_THREADPOOL_SIZE: '2',
      },
    });
    console.log('[Hostinger Boot] Automated fallback build completed successfully.');
  } catch (buildError) {
    console.error('[Hostinger Boot Error] Automated fallback build failed:', buildError);
    process.exit(1);
  }
}

if (!fs.existsSync(serverCjsPath)) {
  console.error('[Hostinger Boot Error] Compiled server entry dist/server.cjs does not exist.');
  console.error('[Hostinger Boot Error] Ensure "npm run build" runs during the deployment build stage.');
  process.exit(1);
}

if (!fs.existsSync(distIndexPath)) {
  console.warn('[Hostinger Boot Warning] Frontend bundle dist/index.html is missing. API will function, but frontend bundle may be incomplete.');
}

// Convert path to file:// URL for ESM dynamic import
const serverUrl = pathToFileURL(serverCjsPath).href;

import(serverUrl).catch(err => {
  console.error('[Hostinger Boot Error] Failed to launch compiled Express server (dist/server.cjs):', err);
  process.exit(1);
});


