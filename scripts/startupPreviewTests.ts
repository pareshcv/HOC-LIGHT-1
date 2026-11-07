import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const preview = read('../src/components/StartupExperience.tsx');
const previewCss = read('../src/components/StartupExperience.css');
const pullRefresh = read('../src/components/PullToRefresh.tsx');
const app = read('../src/App.tsx');
const catalogue = read('../src/context/CatalogueContext.tsx');
const settings = read('../src/pages/admin/AdminSettingsPage.tsx');
const types = read('../src/types.ts');
const bootstrap = read('../index.html');

assert.match(preview, /STARTUP_MIN_DISPLAY_MS = 10_000/, 'the preview must be visible for at least ten seconds');
assert.match(preview, /NETWORK_NOTICE_AFTER_MS = 15_000/, 'a slow connection notice must appear after fifteen seconds');
assert.match(preview, /isRefreshLoad \|\| Date.now\(\) - startedAtRef\.current >= STARTUP_MIN_DISPLAY_MS/, 'only the initial website load must enforce the ten-second minimum');
assert.match(preview, /if \(isRefreshLoad\)/, 'refresh loads must close as soon as the page is ready');
assert.match(preview, /loopWhileLoading: true/, 'the saved startup configuration must loop while the page is loading');
assert.match(preview, /setInterval/, 'product scenes must keep cycling while the preview remains visible');
assert.match(preview, /hocAppReady/, 'the preview must wait for the application-ready signal');
assert.match(preview, /DynamicBrandLogo type="hoc"/, 'the existing HOC logo renderer must be reused');
assert.match(preview, /\/api\/upload/, 'startup scene uploads must use persistent image storage');
assert.doesNotMatch(preview, /Skip Preview/i, 'the startup preview must not expose a skip control');
assert.match(previewCss, /prefers-reduced-motion/, 'reduced-motion preferences must be respected');
assert.match(previewCss, /max-width: 640px/, 'the startup preview must have a mobile layout');
assert.match(pullRefresh, /HOLD_TO_REFRESH_MS = 2500/, 'pull-to-refresh must require a two-and-a-half-second hold');
assert.match(pullRefresh, /heldLongEnough/, 'the refresh must be gated by the hold duration');
assert.match(app, /<StartupExperience>/, 'the startup preview must wrap the application shell');
assert.match(app, /hoc-app-ready/, 'the app must publish readiness after startup data and auth resolve');
assert.match(catalogue, /setStartupDataReady\(true\)/, 'startup readiness must follow catalogue request completion or fallback');
assert.match(settings, /StartupPreviewSettingsPanel/, 'Admin Settings must expose startup preview controls');
assert.match(types, /startupPreview\?: StartupPreviewConfig/, 'startup preview settings must be typed');
assert.match(bootstrap, /hoc-startup-boot/, 'the static HTML must show a preview while JavaScript starts');
assert.match(bootstrap, /15000/, 'the static loading shell must report long startup delays');
assert.match(bootstrap, /__HOC_STARTUP_IS_REFRESH__/, 'the HTML shell must distinguish initial startup from refresh');
assert.match(bootstrap, /hoc_startup_intro_seen_v1/, 'the HTML shell must persist first-start detection for the tab session');

console.log('Startup preview regression checks passed.');
