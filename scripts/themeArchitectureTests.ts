import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { contrastRatio, getThemeSemanticTokens, hasThemeAaContrast, resolveThemeScope, THEME_PRESETS } from '../src/theme/themeConfig';
import { getMobileCircleDaysBadge, getOrderTimelineLabel, getOrderUrgencyInfo } from '../src/utils/urgencyUtils';
import type { OrderRecord } from '../src/types';

const expectedPresetIds = [
  'white-grey-master',
  'white-blue-master',
  'black-gold-master',
  'vista-black-gold',
  'vista-black-purple',
  'vista-black-green',
  'vista-white-grey-glass',
  'vista-light-grey-glass',
  'vista-dark-grey-glass',
  'vista-slate-grey-glass',
  'vista-liquid-champagne-glass',
  'vista-liquid-slate-glass',
  'vista-liquid-pearl-glass',
  'vista-liquid-silver-glass',
  'vista-liquid-crystal-glass'
];
const expectedPresetNames = [
  'Steel Grey Master',
  'White & Royal Blue Master',
  'Black Gold Master',
  'Black Sapphire Liquid Glass',
  'Amethyst Liquid Glass',
  'Emerald Liquid Glass',
  'Silver Crystal Glass',
  'Silver Mist Glass',
  'Gunmetal Blue Glass',
  'Smoked Slate Edge Glass',
  'Champagne Liquid Glass',
  'Slate Liquid Glass',
  'Pearl Liquid Glass',
  'Silver Liquid Glass',
  'Crystal Liquid Glass'
];
const ids = THEME_PRESETS.map(theme => theme.presetId);
assert.deepEqual(ids, expectedPresetIds, 'only the 15 screenshot-approved presets must be registered');
assert.deepEqual(THEME_PRESETS.map(theme => theme.name), expectedPresetNames, 'the approved themes must use their final Glass names');
assert.ok(THEME_PRESETS.slice(0, 3).every(theme => !/glass/i.test(theme.name)), 'executive master themes must not use Glass names');
assert.ok(THEME_PRESETS.slice(3).every(theme => /glass/i.test(theme.name)), 'glass presets must use Glass names');
assert.ok(THEME_PRESETS.every(theme => !/vista/i.test(theme.name)), 'Vista must not appear in retained theme names');
const royalBlue = THEME_PRESETS.find(theme => theme.presetId === 'white-blue-master')!;
assert.deepEqual([royalBlue.canvas.color, royalBlue.canvas.gradientTo, royalBlue.colors.button, royalBlue.canvas.ambienceColor],
  ['#D4E3F4', '#C1D6EE', '#1D4ED8', '#2563EB'], 'White & Royal Blue must match the approved screenshot palette');
const blackSapphire = THEME_PRESETS.find(theme => theme.presetId === 'vista-black-gold')!;
assert.deepEqual([blackSapphire.canvas.color, blackSapphire.canvas.gradientTo, blackSapphire.colors.button, blackSapphire.colors.buttonText, blackSapphire.canvas.ambienceColor],
  ['#14202B', '#090F16', '#C6A45A', '#17140C', '#4A9BD0'], 'Black Sapphire must keep its dark glass canvas and gold accent from the approved screenshot');

const themeCss = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
const providerSource = readFileSync(new URL('../src/theme/ThemeProvider.tsx', import.meta.url), 'utf8');
const pipelineSource = readFileSync(new URL('../src/components/dashboard/PipelineDistributionCards.tsx', import.meta.url), 'utf8');
const accountingSource = readFileSync(new URL('../src/pages/AccountingDashboardPage.tsx', import.meta.url), 'utf8');
const crmServerSource = readFileSync(new URL('../server/crmServer.ts', import.meta.url), 'utf8');
const itemMatrixSource = readFileSync(new URL('../src/components/dashboard/OrderItemMatrixTable.tsx', import.meta.url), 'utf8');
const productEditorSource = readFileSync(new URL('../src/pages/admin/AdminProductsPage.tsx', import.meta.url), 'utf8');
const adminSettingsSource = readFileSync(new URL('../src/pages/admin/AdminSettingsPage.tsx', import.meta.url), 'utf8');
const historyCleanerSource = readFileSync(new URL('../src/components/admin/AdminHistoryCleanerTab.tsx', import.meta.url), 'utf8');
assert.match(itemMatrixSource, /<tr data-theme-order-total-row[^>]*>[\s\S]*?<td data-theme-order-total-label[^>]*>[\s\S]*?Total Quantities Summary:/,
  'the shared Item Matrix total label must use the theme-aware order-total surface');
assert.match(themeCss, /\[data-theme-order-total-row\] \{[^}]*--theme-surface-3/,
  'the Item Matrix total label surface must follow the selected theme');
for (const metric of ['order', 'pricing', 'physical', 'produced', 'billed']) {
  assert.match(itemMatrixSource, new RegExp('data-theme-metric="' + metric + '"'),
    'fixed Item Matrix metric column ' + metric + ' must retain its semantic metric token');
}
assert.match(themeCss, /\.theme-toggle-card\[data-theme-toggle-selected="true"\] \{[^}]*--theme-button-menu/,
  'selected product visibility toggles must use the selected theme accent tokens');
assert.equal((productEditorSource.match(/data-theme-toggle-selected=\{/g) || []).length, 13,
  'the ten visibility toggles and three manufacturing choices must expose their existing selection state to theme styling');
assert.match(adminSettingsSource, /data-theme-surface-level="3" className="theme-token-surface p-4 rounded-2xl bg-amber-50\/70/,
  'Company Operating Timings must use a theme-aware surface');
assert.match(adminSettingsSource, /data-theme-surface-level="2" className="theme-token-surface p-5 sm:p-6 rounded-3xl bg-amber-50\/60/,
  'Homepage visibility settings must use a theme-aware surface');
assert.equal((historyCleanerSource.match(/data-theme-toggle-selected={targetCategories\./g) || []).length, 4,
  'all selectable History Cleaner category cards must expose their selected state to theme styling');
assert.match(themeCss, /\.history-cleaner-category-card\[data-theme-toggle-selected="true"\] \{[^}]*--theme-button-menu/,
  'selected History Cleaner cards must use the current theme accent and readable foreground');

assert.match(themeCss, /\.pipeline-stage-count-badge \{[\s\S]*?border-radius:9999px;[\s\S]*?--theme-input-text/);
assert.match(themeCss, /\.pipeline-stage-card\[aria-pressed="true"\] \.pipeline-stage-count-badge \{[\s\S]*?--theme-input-text/,
  'selected main-stage counts must keep a contrasting input-token foreground');
assert.match(pipelineSource, /desktopBadgeLayout \? 'pipeline-stage-count-badge' : ''/,
  'the Accounting main-stage count badges must use the shared semantic badge class');
const pcbHistoryStart = accountingSource.indexOf('PCB Mounting Usage Journal History');
const pcbHistoryEnd = accountingSource.indexOf("(activeNavTab === 'jv_history'", pcbHistoryStart);
assert.ok(pcbHistoryStart >= 0 && pcbHistoryEnd > pcbHistoryStart, 'PCB journal history section must be present');
const pcbHistoryMarkup = accountingSource.slice(pcbHistoryStart, pcbHistoryEnd);
assert.match(pcbHistoryMarkup, /text-slate-900/);
assert.match(pcbHistoryMarkup, /text-slate-600/);
assert.doesNotMatch(pcbHistoryMarkup, /text-violet-|text-purple-|border-violet-/,
  'PCB journal history must not use fixed violet foregrounds or borders');
assert.match(accountingSource, /pcb-journal-theme-text/, 'PCB voucher identifiers must use theme-aware foreground tokens');
assert.match(accountingSource, /pcb-journal-theme-badge/, 'PCB journal badges must use theme-aware surface and foreground tokens');
assert.match(themeCss, /\.pcb-journal-theme-badge \{[\s\S]*?--theme-surface-3[\s\S]*?--theme-heading/, 'PCB journal badges must use active-theme surface and heading tokens');
assert.match(themeCss, /\.pcb-journal-theme-outline \{[\s\S]*?--theme-card-border-color/, 'PCB journal outlines must use the active theme border token');
assert.doesNotMatch(accountingSource, /text-violet-950[^\\n]*\\{journal\\.sourceVoucherNo\\}/,
  'PCB voucher identifiers must not retain fixed violet text');


for (const token of ['--theme-dropdown-bg', '--theme-dropdown-text', '--theme-dropdown-border', '--theme-dropdown-hover', '--theme-dropdown-selected', '--theme-dropdown-disabled']) {
  assert.ok(providerSource.includes(token), `Theme Provider must resolve ${token}`);
}
assert.match(themeCss, /select\.bg-transparent[\s\S]*?background-color: transparent !important/,
  'framed native selects should leave the one visible frame to their wrapper');
assert.match(themeCss, /select option:checked[\s\S]*?--theme-dropdown-selected/,
  'selected native options must use semantic dropdown colors');
assert.match(themeCss, /select option:hover:not\(:checked\)[\s\S]*?--theme-dropdown-hover/,
  'hovered native options must use semantic dropdown colors');
assert.match(themeCss, /textarea\) \{[\s\S]*?-webkit-text-fill-color: var\(--theme-input-text/,
  'textarea saved values must follow the input foreground token');
assert.match(themeCss, /--theme-surface-current: var\(--theme-surface-4/,
  'deep neutral nested surfaces must resolve their own surface foreground and background');
assert.match(themeCss, /text-slate-50[\s\S]*?--theme-surface-current-text/,
  'pale utility text on neutral surfaces must resolve against the nearest surface');
assert.match(themeCss, /text-slate-300[^\n]*var\(--theme-muted/,
  'muted text in deeper surfaces must use the nearest surface muted token');
assert.match(themeCss, /border-slate-200[\s\S]*?--theme-surface-current-border/,
  'neutral utility borders must use a theme surface border token');

for (const theme of THEME_PRESETS) {
  assert.ok(hasThemeAaContrast(theme), `${theme.presetId} base theme contrast`);
  const semantic = getThemeSemanticTokens(theme);
  for (const token of [...Object.values(semantic.metrics), ...Object.values(semantic.editedOrders), ...Object.values(semantic.urgency)]) {
    assert.ok(contrastRatio(token.background, token.foreground) >= 4.5, `${theme.presetId} semantic text contrast`);
    assert.ok(contrastRatio(token.background, token.border) >= 3, `${theme.presetId} semantic boundary contrast`);
  }
  const orderCardBg = theme.surfaces[4].background;
  for (const bgRef of [theme.canvas.color, theme.canvas.gradientTo, theme.surfaces[0].background, theme.surfaces[1].background, theme.surfaces[2].background]) {
    assert.notEqual(orderCardBg.toUpperCase(), bgRef.toUpperCase(), `${theme.presetId} order card surface must not equal background/container ${bgRef}`);
    assert.ok(contrastRatio(orderCardBg, bgRef) >= 1.12, `${theme.presetId} order card surface (${orderCardBg}) must be visually distinct from background/container (${bgRef})`);
  }
  assert.equal(resolveThemeScope(theme, 'factory').presetId, theme.presetId);
}

const today = new Date(2026, 10, 7, 12);
const order = (overrides: Partial<OrderRecord> = {}) => ({
  id:'test', customerId:'c', customerName:'Customer', customerShopName:'Shop', customerMobile:'',
  salesRepId:'sr', salesRepName:'Rep', referenceId:'ref', items:[], orderStatus:'pending' as const,
  date:'2026-11-07', time:'12:00', createdAt:'2026-11-07T00:00:00.000Z', ...overrides
} as OrderRecord);
assert.equal(getOrderUrgencyInfo(order({ dueDate:'2026-11-07' }), today).remainingDays, 0, 'today boundary');
assert.equal(getOrderUrgencyInfo(order({ dueDate:'2026-11-08' }), today).remainingDays, 1, 'tomorrow boundary');
assert.equal(getOrderUrgencyInfo(order({ dueDate:'2026-11-06' }), today).remainingDays, -1, 'overdue boundary');
const threeDays = order({ dueDate:'2026-11-10' });
assert.equal(getMobileCircleDaysBadge(threeDays, today).badgeColorClass, 'theme-urgency-approaching');
const emergency = order({ dueDate:'2026-11-20', emergencyProduction:true });
assert.equal(getOrderUrgencyInfo(emergency, today).isEmergency, true);
assert.equal(getMobileCircleDaysBadge(emergency, today).label, '🚨 Emergency · 13d left', 'emergency badges retain the live pending-day count');
assert.equal(getMobileCircleDaysBadge(emergency, today).badgeColorClass, 'theme-urgency-safe font-black', 'emergency urgency tone follows the remaining delivery time');
assert.equal(getMobileCircleDaysBadge(order({ dueDate:'2026-11-07', emergencyProduction:true }), today).badgeColorClass, 'theme-urgency-critical font-black', 'emergency due today uses the critical red tone');
assert.match(getOrderTimelineLabel(order({ deliveryTimeline:0, dueDate:'2026-11-07' }), today), /Timeline: 0 Days · Deliver Today/,
  'a zero-day SLA is displayed without falling back to four days');
assert.match(crmServerSource, /key\.toLowerCase\(\) !== 'deliverytimeline'/,
  'role-based history redaction must retain the configured delivery SLA');

console.log('Theme architecture and urgency semantic tests passed.');


const blockerSurfaceCss = readFileSync(new URL('../src/pending-blocker-theme.css', import.meta.url), 'utf8');
assert.equal(THEME_PRESETS.length, 15, 'pending blocker tokens inherit all approved theme presets');
assert.match(blockerSurfaceCss, /--blocker-panel-bg:[^;]*var\(--theme-surface-2/);
assert.match(blockerSurfaceCss, /--blocker-panel-text:[^;]*var\(--theme-surface-body-2/);
assert.match(blockerSurfaceCss, /--blocker-chip-bg:[^;]*var\(--theme-surface-2/);
assert.match(blockerSurfaceCss, /--blocker-chip-text:[^;]*var\(--theme-surface-body-3/);
assert.match(blockerSurfaceCss, /\[data-order-pending-blocker-panel\] :is\(h1,h2,h3,h4,h5,h6,strong,b,div,span,p,small\)/);

const pendingThemeVariables = [...blockerSurfaceCss.matchAll(/var\((--theme-[a-z0-9-]+)/g)].map(match => match[1]);
for (const token of new Set(pendingThemeVariables)) {
  const dynamicSurfaceToken = /^--theme-surface-(?:\\d+|(?:text|heading|body|muted|link|border)-\\d+)$/.test(token);
  const generatedByThemeProvider = dynamicSurfaceToken && /values\\[`--theme-surface-\\$\\{depth\\}`\\]/.test(providerSource);
  assert.ok(providerSource.includes(token) || generatedByThemeProvider, `pending blocker token ${token} must be defined directly or generated per surface depth by ThemeProvider`);
}
assert.match(blockerSurfaceCss, /padding: \.42rem \.65rem/);
assert.match(blockerSurfaceCss, /\[data-order-pending-blocker-compact-list\]/);
