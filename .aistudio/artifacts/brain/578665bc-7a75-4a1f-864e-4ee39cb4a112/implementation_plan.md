# Implementation Plan: Fix Hostinger 503 Service Unavailable Error & Production Server Resilience

## 1. Problem Analysis & Goal Overview

### Identified Root Causes of Hostinger 503 Service Unavailable Error
1. **Port 8080 Rejection in Port Binding**:
   - In `server.ts`, line 38 contained: `const PORT = process.env.PORT && process.env.PORT !== '8080' ? parseInt(process.env.PORT, 10) : 3000;`.
   - Hostinger's Node.js Application Manager, Passenger, NGINX reverse proxy, and Docker container environments frequently assign `process.env.PORT = 8080` (or dynamic proxy ports).
   - Because `server.ts` explicitly rejected `8080`, the Express server bound to port `3000` while Hostinger's proxy attempted to route web traffic to port `8080`. The proxy failed to connect, resulting in **`503 Service Unavailable`** on Chrome (`hoclight.in`).

2. **Unguarded Vite Import & Boot Crash in Production**:
   - In `server.ts`, the boot logic checked `if (process.env.NODE_ENV !== 'production')` to mount `createViteServer`.
   - On Hostinger deployments where `NODE_ENV` is unset or blank, `process.env.NODE_ENV !== 'production'` evaluated to `true`.
   - The server attempted `import('vite')` / `createViteServer`. Since Vite is a `devDependency` (omitted in production `node_modules`), `createViteServer` threw `Error: Cannot find module 'vite'`.
   - Because this call was unhandled inside `start()`, the Node.js process crashed on boot, causing NGINX/Passenger to return **`503 Service Unavailable`**.

3. **Missing Production Dist Auto-Detection**:
   - When the project is built via `npm run build`, `dist/index.html` and static assets are created in the `dist/` directory.
   - The server should check if `dist/index.html` exists on disk and automatically serve the built static production files regardless of environment variables.

4. **Missing Process Crash Protection**:
   - Unhandled promise rejections or uncaught exceptions caused the Node.js process to crash completely rather than logging the error and remaining active to serve traffic.

---

## 2. Architecture & Detailed Technical Blueprint

```
+-----------------------------------------------------------------------------------------+
|                                Hostinger NGINX / Passenger Proxy                        |
|                                (Routes traffic to process.env.PORT)                      |
+--------------------------------------------+--------------------------------------------+
                                             |
                                             v
+-----------------------------------------------------------------------------------------+
|                                    server.ts (Node/Express)                             |
|                                                                                         |
|  1. Universal Port Binding:                                                             |
|     - Accepts process.env.PORT without rejecting 8080 or any valid proxy port           |
|     - Listens on 0.0.0.0:${PORT}                                                        |
|                                                                                         |
|  2. Dist Auto-Detection & Safe Static Serving:                                          |
|     - IF dist/index.html exists -> Serve static dist/ files & SPA fallback              |
|     - ELSE IF in dev mode -> Safely attempt Vite with try/catch fallback                |
|                                                                                         |
|  3. Process Crash Guard (Firewall):                                                     |
|     - process.on('uncaughtException') & process.on('unhandledRejection')                 |
|     - Prevents Hostinger 503 crashes on minor background errors                         |
+-----------------------------------------------------------------------------------------+
```

### Technical Solution Details

1. **Universal Port Resolution (`server.ts`)**:
   ```typescript
   const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
   ```
   Accepts port 8080, 3000, or any port assigned by Hostinger, Cloud Run, or Docker without overriding it.

2. **Dist-First Auto-Detection & Safe Vite Fallback**:
   ```typescript
   const distPath = path.join(process.cwd(), 'dist');
   const hasDist = fs.existsSync(path.join(distPath, 'index.html'));

   if (hasDist || process.env.NODE_ENV === 'production') {
     console.log('[Server] Serving production build from dist/');
     app.use(express.static(distPath));
     app.get('*', (req: Request, res: Response, next: NextFunction) => {
       if (req.originalUrl.startsWith('/api/')) return next();
       res.sendFile(path.join(distPath, 'index.html'));
     });
   } else {
     try {
       const { createServer: createViteServer } = await import('vite');
       const vite = await createViteServer({ server: { middlewareMode: true }, appType: 'spa' });
       app.use(vite.middlewares);
       // ... SPA fallback
     } catch (err) {
       console.error('[Vite] Failed to start dev server, falling back to static build:', err);
       app.use(express.static(distPath));
       app.get('*', (req: Request, res: Response) => res.sendFile(path.join(distPath, 'index.html')));
     }
   }
   ```

3. **Global Process Crash Protection**:
   Add process error handlers at the top of `server.ts` to log errors gracefully and keep the HTTP server alive:
   ```typescript
   process.on('uncaughtException', (err) => {
     console.error('[Process] Uncaught Exception:', err?.message || err);
   });
   process.on('unhandledRejection', (reason) => {
     console.error('[Process] Unhandled Rejection:', reason);
   });
   ```

---

## 3. Step-by-Step Implementation Sequence

1. **Step 1: Fix Port Resolution & Process Error Guards in `server.ts`**
   - Remove `process.env.PORT !== '8080'` restriction.
   - Add `uncaughtException` and `unhandledRejection` error handlers.

2. **Step 2: Implement Dist Auto-Detection & Safe Vite Error Wrapping in `server.ts`**
   - Refactor `start()` function to check `hasDist`.
   - Wrap Vite dynamic import in `try { ... } catch` so missing devDependencies in production never crash the server.

3. **Step 3: Verify Build & Compile Applet**
   - Execute `compile_applet` to ensure TypeScript compilation and bundling (`npm run build`) pass cleanly.
   - Execute `lint_applet` to confirm no type issues.

4. **Step 4: Restart Dev Server & Verify Endpoints**
   - Restart the server with `restart_dev_server`.
   - Test endpoints with `curl` to verify server responsiveness.

---

## 4. Verification & Acceptance Criteria

- [ ] **No 503 Service Unavailable**: Hostinger proxy receives HTTP 200 responses on all assigned ports (including 8080).
- [ ] **Dist Auto-Detection**: Server automatically detects `dist/index.html` and serves built static production assets without requiring Vite.
- [ ] **Crash Protection**: Missing modules or unhandled background errors do not terminate the Node.js server.
- [ ] **Clean Compilation**: `compile_applet` and `lint_applet` finish with 0 errors.
