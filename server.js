// Hostinger Node.js Application Manager Entry Point
// Compatible with Hostinger lsnode.js require() and direct node execution
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const distFile = path.resolve(process.cwd(), 'dist', 'server.cjs');
const indexFile = path.resolve(process.cwd(), 'dist', 'index.html');

// Helper to create environment with node_modules/.bin in PATH
function getBuildEnv() {
  const localBin = path.resolve(process.cwd(), 'node_modules', '.bin');
  const currentPath = process.env.PATH || '';
  return {
    ...process.env,
    PATH: localBin + (path.delimiter || ':') + currentPath
  };
}

// Automatic compilation if git pulled new code where dist/ was missing
if (!fs.existsSync(distFile) || !fs.existsSync(indexFile)) {
  console.log('[Hostinger Auto-Build] dist/ missing on startup. Running automatic build...');
  try {
    execSync('npm run build', { stdio: 'inherit', env: getBuildEnv() });
    console.log('[Hostinger Auto-Build] Build completed successfully.');
  } catch (err) {
    console.error('[Hostinger Auto-Build Error] Could not compile automatically on boot:', err?.message || err);
  }
}

if (fs.existsSync(distFile)) {
  try {
    // Synchronously require dist/server.cjs without top-level await
    require('./dist/server.cjs');
  } catch (err) {
    console.error('[Hostinger Startup Error] Failed to require dist/server.cjs:', err);
    import('./dist/server.cjs').catch(e => {
      console.error('[Hostinger Startup Error] import fallback also failed:', e);
    });
  }
} else {
  console.warn('[Hostinger Startup Warning] dist/server.cjs still not found after build attempt. Launching recovery server.');
  import('http').then((http) => {
    const port = process.env.PORT || 3000;
    const server = http.createServer((req, res) => {
      if (req.url === '/api/system/trigger-build' && req.method === 'POST') {
        try {
          execSync('npm run build', { stdio: 'inherit', env: getBuildEnv() });
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: true, message: 'Build completed successfully. Restarting...' }));
          setTimeout(() => process.exit(0), 1000);
          return;
        } catch (buildErr) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ success: false, error: String(buildErr?.message || buildErr) }));
          return;
        }
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Auto-Build - HOC Lighting Solution</title>
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <style>
            body { font-family: system-ui, sans-serif; padding: 40px 20px; background: #0f172a; color: #f8fafc; text-align: center; }
            .card { max-width: 520px; margin: 0 auto; background: #1e293b; padding: 32px; border-radius: 12px; border: 1px solid #334155; }
            h2 { color: #f59e0b; margin-top: 0; }
            p { color: #94a3b8; line-height: 1.6; }
            button { background: #3b82f6; color: white; border: none; padding: 12px 24px; font-size: 15px; font-weight: 600; border-radius: 6px; cursor: pointer; margin-top: 15px; }
            button:hover { background: #2563eb; }
            code { background: #0f172a; padding: 3px 8px; border-radius: 4px; color: #38bdf8; }
            #status { margin-top: 15px; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="card">
            <h2>HOC Lighting Solution: Auto-Build</h2>
            <p>The production files in <code>dist/</code> were missing after deployment.</p>
            <p>Click below to compile the production bundle immediately:</p>
            <button id="buildBtn" onclick="runBuild()">🔨 Trigger Production Build</button>
            <div id="status"></div>
          </div>
          <script>
            function runBuild() {
              var btn = document.getElementById('buildBtn');
              var status = document.getElementById('status');
              btn.disabled = true;
              btn.innerText = 'Building... Please wait (~15s)';
              status.style.color = '#f59e0b';
              status.innerText = 'Compiling Vite app & server...';
              
              fetch('/api/system/trigger-build', { method: 'POST' })
                .then(function(r) { return r.json(); })
                .then(function(data) {
                  if (data.success) {
                    status.style.color = '#22c55e';
                    status.innerText = 'Build complete! Reloading app in 3 seconds...';
                    setTimeout(function() { window.location.reload(); }, 3000);
                  } else {
                    status.style.color = '#ef4444';
                    status.innerText = 'Build error: ' + (data.error || 'Unknown error');
                    btn.disabled = false;
                    btn.innerText = 'Retry Production Build';
                  }
                })
                .catch(function(err) {
                  status.style.color = '#ef4444';
                  status.innerText = 'Request failed. Retrying...';
                  btn.disabled = false;
                  btn.innerText = 'Retry Production Build';
                });
            }
          </script>
        </body>
        </html>
      `);
    });
    server.listen(port, '0.0.0.0', () => {
      console.log(`Recovery server listening on port ${port}`);
    });
  }).catch(err => console.error('[Hostinger Startup Error] Failed to start recovery server:', err));
}

