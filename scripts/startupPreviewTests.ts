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
const uploadServer = read('../server.ts');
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
assert.match(previewCss, /object-fit: contain/, 'product scenes must preserve transparent cutouts without cropping');
assert.match(preview, /video\/webm/, 'startup scene uploads must allow WebM media');
assert.match(preview, /accept="\*\/\*"/, 'startup media selection must open a general file browser');
assert.match(preview, /Browse files/, 'startup scene upload control must invite file browsing');
assert.match(preview, /PREVIEW_DISPLAY_GRACE_MS = 1_000/, 'initial preview readiness may use a short grace period');
assert.match(preview, /minimumPreviewElapsed = isRefreshLoad \? pageReady : minimumElapsed && previewDisplayMinimumElapsed/, 'refresh must hand off immediately when the page is ready');
assert.match(preview, /onLoadedData=\{onPreviewReady\}/, 'video preview must signal when its first frame is ready');
assert.match(preview, /onLoad=\{onPreviewReady\}/, 'image preview must signal when its image is ready');
assert.match(preview, /if \(startupDataReady && !currentScene\?\.imageUrl\) setPreviewReady\(true\)/, 'a fallback preview must be ready once startup data has loaded');
assert.match(preview, /if \(!previewReady\) return/, 'the boot screens must remain until the preview is committed');
assert.match(preview, /getElementById\('hoc-startup-boot'\)\?\.remove\(\)/, 'normal startup boot screen must be removed when the preview is ready');
assert.match(preview, /getElementById\('hoc-startup-refresh-boot'\)\?\.remove\(\)/, 'refresh-only dual-brand page must be removed when the preview is ready');
assert.match(preview, /previewReady && !\(pageReady && minimumPreviewElapsed\)/, 'the preview must become visible as soon as media readiness is signaled');
assert.match(preview, /minimumElapsed && previewDisplayMinimumElapsed/, 'initial preview may honor its minimum display duration');
assert.match(preview, /className="hoc-startup-content" data-phase="product"/, 'the product preview canvas must use the product phase after the icon intro');
assert.match(preview, /Live startup preview/, 'Admin must include an inline live preview panel');
assert.match(preview, /compact\s*\/>/, 'Admin live preview must reuse the compact startup preview canvas');
assert.match(preview, /Circular product animation/, 'Admin must offer orbit animation settings');
assert.match(preview, /Background motion/, 'Admin must offer background animation settings');
assert.match(preview, /resolveOrbitAnimation\(configured\?\.orbitAnimation\)/, 'saved legacy orbit values must map to a supported design');
assert.match(preview, /resolveOrbitMotion\(configured\?\.orbitMotion, configured\?\.orbitAnimation\)/, 'saved and legacy motion styles must load into the Admin preview');
assert.match(preview, /Circular motion style/, 'Admin must expose a separate motion-style selector for every design family');
assert.match(preview, /configured\?\.backgroundAnimation \|\| 'ambient-glow'/, 'saved background selection must load from settings');
assert.match(preview, /draftDirtyRef\.current\) return/, 'remote settings hydration must not overwrite an edited or uploading draft');
assert.match(preview, /Wait for the selected media upload to finish before saving/, 'settings cannot save a previous scene while replacement media is uploading');
assert.match(preview, /disabled=\{saving \|\| Boolean\(uploadingSceneId\)\}/, 'save must remain disabled during scene media uploads');
assert.match(preview, /disabled=\{Boolean\(uploadingSceneId\)\}/, 'scene uploads must be serialized to prevent overlapping stale state');
assert.match(preview, /image\/gif/, 'startup scene uploads must allow animated GIF media');
assert.match(preview, /image\/bmp/, 'startup scene uploads must allow BMP images');
assert.match(preview, /isStartupVideo\(scene\.imageUrl\)/, 'WebM startup scenes must render as video');
assert.match(preview, /autoPlay[\s\S]*loop[\s\S]*muted[\s\S]*playsInline/, 'WebM startup video must autoplay muted and inline');
assert.match(preview, /15 \* 1024 \* 1024/, 'startup media upload size limit must match the server 15 MB limit');
assert.match(uploadServer, /data:video\/webm/, 'the upload endpoint must accept WebM data URLs');
assert.match(uploadServer, /isStartupSceneUpload/, 'startup scene uploads must receive server-side type validation');
assert.match(uploadServer, /supportedStartupTypes/, 'the upload endpoint must restrict startup media to supported file types');
assert.match(uploadServer, /image\/gif/, 'the upload endpoint must persist GIF media with a GIF extension');
assert.match(uploadServer, /image\/bmp/, 'the upload endpoint must persist BMP images with a BMP extension');
assert.match(uploadServer, /video\/webm/, 'the upload endpoint must persist WebM media with its video MIME type');
assert.match(preview, /Array\.from\(\{ length: 5 \}/, 'startup scenes must render five independently animated orbit layers');
assert.match(preview, /hoc-startup-refresh-boot.*remove\(\)/, 'the refresh-only dual-brand page must hand off when startup media is ready');
assert.match(previewCss, /hoc-startup-orbit-ring-5 \{ width: 114%; height: 94%/, 'the outer orbit should grow around the unchanged product frame');
assert.match(previewCss, /hoc-startup-live-preview \.hoc-startup-media-frame \{\s+width: min\(98%, 560px\);\s+height: 88%;/, 'Admin preview must use the same product media frame proportions as the live preview');
assert.match(previewCss, /hoc-startup-live-preview/, 'the shared preview canvas must have an inline Admin layout');
assert.match(previewCss, /hoc-startup-media-frame/, 'all uploaded media must sit inside a fixed product frame');
for (const orbit of ['dual-orbit', 'neon-rings', 'segmented-hud', 'radar-sweep', 'sunburst', 'fireworks', 'crackle', 'radial-ripple', 'particle-burst', 'soft-halo']) {
  assert.match(preview, new RegExp("value: '" + orbit + "'"), orbit + ' must be selectable in Admin');
  assert.match(previewCss, new RegExp('data-orbit="' + orbit + '"'), orbit + ' must have a distinct orbit treatment');
}
for (const motion of ["counter-rotating","clockwise","counter-clockwise","fast-sweep","slow-drift","breathing","ripple-wave","radial-weave"]) {
  assert.match(preview, new RegExp("value: '" + motion + "'"), motion + ' must be selectable in Admin');
  assert.match(previewCss, new RegExp('data-orbit-motion="' + motion + '"'), motion + ' must have a distinct motion treatment');
}
for (const background of ['ambient-glow', 'aurora-drift', 'circuit-grid', 'light-columns', 'diagonal-glint', 'starfield', 'pulse-halo', 'soft-waves']) {
  assert.match(preview, new RegExp("value: '" + background + "'"), background + ' must be selectable in Admin');
  if (background !== 'ambient-glow') assert.match(previewCss, new RegExp('data-background="' + background + '"'), background + ' must have a distinct background treatment');
}
assert.match(previewCss, /hoc-startup-product-float/, 'product cutouts must receive a subtle reveal animation');
for (const pattern of ['light-beam', 'studio-reveal', 'circuit-trace', 'product-crossfade', 'soft-glow']) {
  assert.match(previewCss, new RegExp('data-pattern="' + pattern + '"'), pattern + ' must have a dedicated visual treatment');
}
assert.match(previewCss, /hoc-startup-image-crossfade/, 'product crossfade must visibly transition the product media');
assert.match(previewCss, /hoc-startup-sequence/, 'HOC Product Sequence must animate distinct scenes as a montage');
assert.match(preview, /pattern === 'soft-glow' \? 1800/, 'HOC Product Sequence must cycle scenes at montage pacing');
assert.match(previewCss, /max-width: 640px/, 'the startup preview must have a mobile layout');
assert.match(pullRefresh, /HOLD_TO_REFRESH_MS = 1000/, 'pull-to-refresh must require a one-second hold');
assert.match(pullRefresh, /holdProgressIntervalRef/, 'the pull indicator must update its progress during the hold');
assert.match(pullRefresh, /strokeDashoffset=\{progressCircumference \* \(1 - \(refreshing \? 1 : holdProgress\)\)\}/, 'the circular indicator must fill as the hold progresses');
assert.match(pullRefresh, /setHoldProgress\(Math\.min\(1, \(Date\.now\(\) - startedAt\) \/ HOLD_TO_REFRESH_MS\)\)/, 'the circular progress must fill over the one-second hold');
assert.match(pullRefresh, /heldLongEnough/, 'the refresh must be gated by the hold duration');
assert.match(app, /<StartupExperience>/, 'the startup preview must wrap the application shell');
assert.match(app, /hoc-app-ready/, 'the app must publish readiness after startup data and auth resolve');
assert.match(catalogue, /setStartupDataReady\(true\)/, 'startup readiness must follow catalogue request completion or fallback');
assert.match(catalogue, /const \\[prodRes, catRes\\] = await Promise\\.allSettled\\(/, 'the initial readiness gate must wait only for catalogue requests');
assert.match(catalogue, /setStartupDataReady\\(true\\);[\\s\\S]*?window\\.setTimeout\\(\\(\\) => \\{[\\s\\S]*?fetch\\('\\/api\\/enquiries'/, 'the full enquiry read must start only after catalogue readiness');
assert.doesNotMatch(catalogue, /const \\[prodRes, catRes, enqRes\\] = await Promise\\.allSettled\\(/, 'the full enquiry read must not block first usable app state');
assert.match(settings, /StartupPreviewSettingsPanel/, 'Admin Settings must expose startup preview controls');
assert.match(preview, /pullRefreshHoldMs: 1000/, 'saved startup settings must use the one-second pull-to-refresh hold');
assert.match(types, /startupPreview\?: StartupPreviewConfig/, 'startup preview settings must be typed');
assert.match(bootstrap, /hoc-startup-boot/, 'the static HTML must show a preview while JavaScript starts');
assert.match(bootstrap, /hoc_pull_refresh_restore_v1/, 'the dual-brand shell must be reserved for pull-to-refresh');
assert.match(bootstrap, /data-hoc-pull-refresh="true"\] #hoc-startup-refresh-boot/, 'only pull-to-refresh may show the dual-brand shell');
assert.match(bootstrap, /data-hoc-pull-refresh="true"\] #hoc-startup-boot \{ display: none; \}/, 'pull-to-refresh must replace the generic boot icon with one dual-brand page');
assert.match(bootstrap, /lactoLogoUrl[\s\S]*hocLogoUrl/, 'the refresh page must place the Lacto logo before the HOC logo');
assert.match(bootstrap, /LACTO ENTERPRISE • HOC LIGHTING/, 'the refresh page must show one combined brand caption');
assert.match(bootstrap, /hoc-startup-boot-mark/, 'normal website startup must retain its existing boot icon');
assert.match(bootstrap, /15000/, 'the static loading shell must report long startup delays');
assert.match(bootstrap, /__HOC_STARTUP_IS_REFRESH__/, 'the HTML shell must distinguish initial startup from refresh');
assert.match(bootstrap, /hoc_startup_intro_seen_v1/, 'the HTML shell must persist first-start detection for the tab session');

console.log('Startup preview regression checks passed.');
