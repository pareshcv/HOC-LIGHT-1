// Hostinger Node.js Application Manager Entry Point
// This allows Hostinger to run the app whether "Application startup file" is set to server.js or dist/server.cjs
import fs from 'fs';
import path from 'path';

const distFile = path.resolve(process.cwd(), 'dist', 'server.cjs');

if (fs.existsSync(distFile)) {
  await import('./dist/server.cjs');
} else {
  console.warn('[Hostinger Startup Warning] dist/server.cjs not found. Starting recovery HTTP server.');
  const http = await import('http');
  const port = process.env.PORT || 3000;
  const server = http.createServer((req, res) => {
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(`
      <!DOCTYPE html>
      <html>
      <head><title>Build Required - HOC Lighting</title></head>
      <body style="font-family:sans-serif;padding:40px;background:#0f172a;color:#f8fafc;text-align:center;">
        <h2 style="color:#f59e0b;">HOC Lighting Solution: Build Step Required</h2>
        <p>The production files in <code>dist/</code> have not been compiled yet.</p>
        <p>Please run <code>npm run build</code> in your Hostinger Node.js terminal and click <strong>Restart</strong>.</p>
      </body>
      </html>
    `);
  });
  server.listen(port, '0.0.0.0', () => {
    console.log(`Fallback recovery server listening on port ${port}`);
  });
}
