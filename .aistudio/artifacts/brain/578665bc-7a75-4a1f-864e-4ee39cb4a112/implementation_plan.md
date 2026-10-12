# Implementation Plan: Patch esbuild Vulnerability (GHSA-gv7w-rqvm-qjhr)

Upgrade `esbuild` to version `^0.28.1` in `package.json` devDependencies and enforce npm overrides to ensure all transitive sub-dependencies use the patched binary version.

## Proposed Changes

### 1. Update `package.json`
- Modify `"devDependencies"`:
  - Change `"esbuild": "^0.25.0"` to `"esbuild": "^0.28.1"`
- Modify `"overrides"`:
  - Set `"esbuild": "^0.28.1"`
- If applicable, set `"resolutions"`:
  - Set `"esbuild": "^0.28.1"`

### 2. Install Package & Verify Build
- Run `install_applet_package` or `compile_applet` to populate dependencies.
- Execute `compile_applet` to verify that `vite build` and `esbuild server.ts` bundle cleanly without breaking changes.

## Verification Plan
- Run `compile_applet` to confirm successful build output in `dist/server.cjs` and `dist/index.html`.
