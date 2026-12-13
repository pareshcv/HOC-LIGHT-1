import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { inspectCatalogueImageDataUrl } from '../server/catalogueImageValidation';
import { cleanOverride } from '../server/catalogueStudioRoutes';
import type { Product } from '../src/types';
import { CATALOGUE_FONT_OPTIONS, CATALOGUE_PAGE_PIXEL_HEIGHT, CATALOGUE_PAGE_PIXEL_WIDTH, CATALOGUE_PDF_PAGE_HEIGHT_PT, CATALOGUE_PDF_PAGE_WIDTH_PT, CATALOGUE_PREVIEW_ZOOM_MAX, CATALOGUE_PREVIEW_ZOOM_MIN, CATALOGUE_PREVIEW_ZOOM_STEP, DEFAULT_CATALOGUE_DESIGN, clampCataloguePreviewZoomPercent, getCatalogueCoverPhotoTransform, getCatalogueExportFormat, getCataloguePrintedPageNumber, getVisibleCataloguePageKeys, isCatalogueComponentLayoutKey, mapProductToCatalogue, normalizeCatalogueCoverPhotoFit, patchCatalogueDraft, resolveCatalogueDraft } from '../src/utils/catalogueStudio';
import { createUndoRedoHistory } from '../src/utils/undoRedoHistory';

assert.equal(CATALOGUE_PAGE_PIXEL_WIDTH, 3000);
assert.equal(CATALOGUE_PAGE_PIXEL_HEIGHT, 4000);
assert.equal(CATALOGUE_PAGE_PIXEL_WIDTH / CATALOGUE_PAGE_PIXEL_HEIGHT, 0.75);
assert.ok(CATALOGUE_FONT_OPTIONS.length >= 100);
assert.equal(new Set(CATALOGUE_FONT_OPTIONS.map(font => font.value)).size, CATALOGUE_FONT_OPTIONS.length);
assert.equal(CATALOGUE_FONT_OPTIONS.some(font => /cursive|script/i.test(font.label)), false);
assert.equal(CATALOGUE_PDF_PAGE_WIDTH_PT / CATALOGUE_PDF_PAGE_HEIGHT_PT, 0.75);
assert.equal(getCatalogueExportFormat(1), 'jpeg');
assert.equal(getCatalogueExportFormat(2), 'pdf');
assert.equal(getCatalogueExportFormat(1, true), 'pdf');
assert.equal(clampCataloguePreviewZoomPercent(CATALOGUE_PREVIEW_ZOOM_MIN - CATALOGUE_PREVIEW_ZOOM_STEP), 25);
assert.equal(clampCataloguePreviewZoomPercent(CATALOGUE_PREVIEW_ZOOM_MAX + CATALOGUE_PREVIEW_ZOOM_STEP), 500);
assert.equal(clampCataloguePreviewZoomPercent(Number.NaN), 100);
const history=createUndoRedoHistory<number>(20);
for(let step=0;step<25;step++) history.record(step);
assert.equal(history.undo(25),24);
for(let step=0;step<19;step++) history.undo(24-step);
assert.equal(history.canUndo(),false);
assert.equal(history.redo(5),6);
history.record(5);
assert.equal(history.canRedo(),false);
history.reset();
history.begin(10); history.record(10); history.record(11); history.end();
assert.equal(history.undo(12),10);
assert.deepEqual(normalizeCatalogueCoverPhotoFit({ x: 400, y: -400, zoom: 2.5 }), { x: 40, y: -40, zoom: 1 });
assert.deepEqual(normalizeCatalogueCoverPhotoFit({ x: 'bad', y: null, zoom: 0.1 }), { x: 0, y: 0, zoom: 0.5 });
assert.equal(getCatalogueCoverPhotoTransform({ x: 40, y: -40, zoom: 2 }), 'translate(2%, -2%) scale(1)');
const pageOrder = ['front-cover', 'introduction', 'product:101', 'custom:terms', 'back-cover'];
assert.equal(getCataloguePrintedPageNumber(pageOrder, 'front-cover'), null);
assert.equal(getCataloguePrintedPageNumber(pageOrder, 'introduction'), 1);
assert.equal(getCataloguePrintedPageNumber(pageOrder, 'product:101'), 2);
assert.equal(getCataloguePrintedPageNumber(pageOrder, 'custom:terms'), 3);
assert.equal(getCataloguePrintedPageNumber(pageOrder, 'back-cover'), null);
const visiblePageOrder = getVisibleCataloguePageKeys(pageOrder, ['product:101', 'custom:terms']);
assert.deepEqual(visiblePageOrder, ['front-cover', 'introduction', 'back-cover']);
assert.equal(getCataloguePrintedPageNumber(visiblePageOrder, 'introduction'), 1);
assert.equal(getCataloguePrintedPageNumber(visiblePageOrder, 'product:101'), null);
const pagesWithHiddenProduct = getVisibleCataloguePageKeys(['front-cover', 'introduction', 'product:101', 'product:102', 'custom:terms', 'back-cover'], ['product:101']);
assert.deepEqual(pagesWithHiddenProduct, ['front-cover', 'introduction', 'product:102', 'custom:terms', 'back-cover']);
assert.equal(getCataloguePrintedPageNumber(pagesWithHiddenProduct, 'product:102'), 2);
assert.equal(getCataloguePrintedPageNumber(pagesWithHiddenProduct, 'custom:terms'), 3);
assert.equal(getCataloguePrintedPageNumber(['front-cover', 'introduction', 'product:102', 'custom:terms', 'back-cover'], 'product:102'), 2);
assert.equal(isCatalogueComponentLayoutKey('global:footerWebsite'), true);
assert.equal(isCatalogueComponentLayoutKey('global:footerPageNumber'), true);
assert.equal(isCatalogueComponentLayoutKey('unsupported:footerWebsite'), false);

const savedDesign = cleanOverride({ designSettings: {
  ...DEFAULT_CATALOGUE_DESIGN,
  customElements: [{id:'copied-logo',pageKey:'front-cover',kind:'image',content:'',src:'/media/copied-logo.png',x:211,y:-12,width:45,height:32,color:'#abcdef',backgroundColor:'#123456'}],
  coverTitleColor: '#123456',
  coverTitleUseGradient: false,
  coverTitleGradientStart: '#234567',
  coverTitleGradientMiddle: '#345678',
  coverTitleGradientEnd: '#456789',
  coverTitleOutlineColor: '#56789a',
  coverTitleOutlineWidth: 2.1,
  coverTitleShadowEnabled: false,
  coverTitleShadowColor: '#6789ab',
  coverTitleShadowOpacity: 0.63,
  coverTitleShadowBlur: 8,
  coverTitleShadowOffsetX: -5,
  coverTitleShadowOffsetY: 6,
  ribbonGradientStart: '#789abc',
  ribbonGradientEnd: '#89abcd',
  componentLayouts: {
    'cover:title': { x: 4.5, y: -2.25, scale: 1.1, fontSize: 42, color: '#123456', backgroundColor: '#abcdef', textOutlineColor: '#fedcba', textOutlineWidth: 2.5, textShadowColor: '#112233', textShadowBlur: 6, textShadowOpacity: 0.4, textShadowOffsetX: -2, textShadowOffsetY: 4 },
    'introduction:hocPhoto-0': { x: -18, y: 7, scale: 0.9, fontSize: 0 },
    'introduction:hocPhoto-1': { x: -6, y: 7, scale: 0.9, fontSize: 0 },
    'introduction:hocPhoto-2': { x: 6, y: 7, scale: 0.9, fontSize: 0 },
    'introduction:hocPhoto-3': { x: 155, y: -109, scale: 0.9, fontSize: 0 },
    'introduction:lactoPhoto-0': { x: 2000, y: -2000, scale: 1, fontSize: 0 },
    'back:contactTitle': { x: 0, y: 5, scale: 1, fontSize: 22, color: '#654321', rotation: 17, opacity: 0.65 }
  }
} }).designSettings as Record<string, any>;
const sanitizedDefaultDesign = cleanOverride({ designSettings: DEFAULT_CATALOGUE_DESIGN }).designSettings as Record<string, unknown>;
assert.deepEqual(Object.keys(sanitizedDefaultDesign).sort(), Object.keys(DEFAULT_CATALOGUE_DESIGN).sort());
assert.equal(savedDesign.coverTitleColor, '#123456');
assert.equal(savedDesign.coverTitleUseGradient, false);
assert.deepEqual([
  savedDesign.coverTitleGradientStart,
  savedDesign.coverTitleGradientMiddle,
  savedDesign.coverTitleGradientEnd,
  savedDesign.coverTitleOutlineColor,
  savedDesign.coverTitleShadowColor,
  savedDesign.ribbonGradientStart,
  savedDesign.ribbonGradientEnd
], ['#234567', '#345678', '#456789', '#56789a', '#6789ab', '#789abc', '#89abcd']);
assert.equal(savedDesign.coverTitleOutlineWidth, 2.1);
assert.equal(savedDesign.coverTitleShadowEnabled, false);
assert.equal(savedDesign.coverTitleShadowOpacity, 0.63);
assert.equal(savedDesign.coverTitleShadowBlur, 8);
assert.equal(savedDesign.coverTitleShadowOffsetX, -5);
assert.equal(savedDesign.coverTitleShadowOffsetY, 6);
assert.deepEqual(savedDesign.componentLayouts['cover:title'], { x: 4.5, y: -2.25, scale: 1.1, fontSize: 42, color: '#123456', backgroundColor: '#ABCDEF', textOutlineColor: '#FEDCBA', textOutlineWidth: 2.5, textShadowColor: '#112233', textShadowBlur: 6, textShadowOpacity: 0.4, textShadowOffsetX: -2, textShadowOffsetY: 4 });
assert.deepEqual(savedDesign.customElements, [{id:'copied-logo',pageKey:'front-cover',kind:'image',content:'',src:'/media/copied-logo.png',x:211,y:-12,width:45,height:32,color:'#ABCDEF',backgroundColor:'#123456'}]);
assert.deepEqual(savedDesign.componentLayouts['introduction:hocPhoto-3'], { x: 155, y: -109, scale: 0.9, fontSize: 0 });
assert.deepEqual(savedDesign.componentLayouts['introduction:lactoPhoto-0'], { x: 2000, y: -2000, scale: 1, fontSize: 0 });
assert.deepEqual(savedDesign.componentLayouts['back:contactTitle'], { x: 0, y: 5, scale: 1, fontSize: 22, rotation: 17, opacity: 0.65, color: '#654321' });
const savedProductLayout = cleanOverride({ componentLayouts: {
  specificationsPanel: { x: 109, y: -155, scale: 1, fontSize: 0 },
  featuresPanel: { x: 2000, y: -2000, scale: 1, fontSize: 0, rotation: -35, opacity: 0.4 }
} }).componentLayouts as Record<string, any>;
assert.deepEqual(savedProductLayout.specificationsPanel, { x: 109, y: -155, scale: 1, fontSize: 0 });
assert.deepEqual(savedProductLayout.featuresPanel, { x: 2000, y: -2000, scale: 1, fontSize: 0, rotation: -35, opacity: 0.4 });

const source = {
  id: 'catalogue-test',
  name: 'COB Downlight',
  modelNumber: 'DLC-12',
  categoryName: 'Downlights',
  mainImage: '/media/main.jpg',
  images: ['/media/detail-a.jpg', '/media/detail-b.jpg'],
  wattage: '12W',
  cct: '3000K / 4000K',
  availableCcts: ['3000K', '4000K'],
  specifications: [{ name: 'CRI', value: '≥ 90' }, { name: 'MRP', value: '₹999' }],
  features: ['High efficiency', 'Discount available: ₹100'],
  variantColumns: [{ key: 'watt', label: 'Wattage' }, { key: 'price', label: 'MRP' }],
  variants: [{ watt: '12W', price: '₹999', purchaseCost: '₹400' }],
  price: 999,
  mrp: 1200,
  cost: 400
} as unknown as Product;

const persistedOverrides = { '101': { features: ['Persisted feature'], subtitle: 'Persisted description' } };
const openDrafts = patchCatalogueDraft('101', { features: ['Edited feature one', 'Edited feature two'] }, {}, persistedOverrides);
const afterSwitch = patchCatalogueDraft('102', { subtitle: 'Model 102 catalogue description' }, openDrafts, persistedOverrides);
assert.deepEqual(resolveCatalogueDraft('101', afterSwitch, persistedOverrides), {
  features: ['Edited feature one', 'Edited feature two'],
  subtitle: 'Persisted description'
});
assert.deepEqual(resolveCatalogueDraft('102', afterSwitch, persistedOverrides), { subtitle: 'Model 102 catalogue description' });
assert.deepEqual(resolveCatalogueDraft('101', {}, persistedOverrides), persistedOverrides['101']);

const result = mapProductToCatalogue(source);
const serialized = JSON.stringify(result);
const shorthandCct = mapProductToCatalogue({ ...source, cct: '3K, 4K, 6K, 3in1', availableCcts: [] } as unknown as Product);
assert.deepEqual(shorthandCct.cctOptions, ['3000K', '4000K', '6000K']);
const mixedCct = mapProductToCatalogue({ ...source, availableCcts: ['3000K', 'D&T Eco', '6500K'] } as unknown as Product);
assert.deepEqual(mixedCct.cctOptions, ['3000K', '6500K']);
assert.deepEqual(result.specifications.map(row => row.name), ['CRI', 'Wattage', 'CCT (Light Colour)']);
assert.deepEqual(result.variantColumns.map(column => column.key), ['watt']);
assert.deepEqual(result.variants, [{ watt: '12W' }]);
assert.equal(result.additionalImages.length, 2);
assert.equal(serialized.includes('₹999'), false);
assert.equal(serialized.includes('₹400'), false);
assert.equal(serialized.toLowerCase().includes('"price"'), false);
assert.equal(serialized.toLowerCase().includes('"mrp"'), false);

const transparentFixture = await sharp({
  create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } }
}).png().toBuffer();
const inspected = await inspectCatalogueImageDataUrl('data:image/png;base64,' + transparentFixture.toString('base64'));
assert.equal(inspected.hasTransparency, true);
assert.equal(inspected.width, 8);
assert.equal(inspected.format, 'png');
await assert.rejects(
  () => inspectCatalogueImageDataUrl('data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs='),
  /CATALOGUE_IMAGE_FORMAT_UNSUPPORTED/
);

const printCss = await readFile(new URL('../src/components/admin/CatalogueStudio.css', import.meta.url), 'utf8');
const studioSource = await readFile(new URL('../src/components/admin/CatalogueStudio.tsx', import.meta.url), 'utf8');
const previewSource = await readFile(new URL('../src/components/admin/CataloguePreview.tsx', import.meta.url), 'utf8');
const pageSource = await readFile(new URL('../src/components/admin/CatalogueStudioPages.tsx', import.meta.url), 'utf8');
const routeSource = await readFile(new URL('../server/catalogueStudioRoutes.ts', import.meta.url), 'utf8');
assert.match(printCss, /@page\s*\{\s*size:\s*210mm 280mm/);
assert.match(printCss, /\.cs-export-preview-root/);
assert.match(printCss, /\.cs-page:before/);
assert.match(printCss, /\.cs-cutout/);
assert.match(studioSource, /import ['"]\.\/CatalogueStudio\.css['"]/);
assert.match(studioSource, /cs-export-preview-root/);
assert.match(studioSource, /cs-preview-scaled-page/);
assert.match(studioSource, /component === 'canvas'.*\? 'global'/);
assert.match(studioSource, /data-catalogue-edit="canvas" className="cs-canvas-layer"/);
assert.match(studioSource, /Replace master canvas artwork/);
assert.match(studioSource, /aria-label="Save current page"/);
assert.match(studioSource, /aria-label="Download current page as JPG"/);
assert.match(studioSource, /aria-label="Undo last change"[\s\S]*Undo2/);
assert.match(studioSource, /aria-label="Redo last undone change"[\s\S]*Redo2/);
assert.match(studioSource, /className="cs-command-pages"[\s\S]*cs-command-add-page[\s\S]*Add another page/);
assert.match(studioSource, /aria-label="Open catalogue settings"[\s\S]*setSettingsOpen\(value=>!value\)/);
assert.match(studioSource, /aria-label="Delete selected copied element"[\s\S]*deleteSelectedUserElement/);
assert.match(studioSource, /aria-label="Selected element rotation and opacity"/);
assert.match(studioSource, /aria-label="Choose font style"/);
assert.match(studioSource, /aria-label="Text weight and style"/);
assert.match(studioSource, /aria-label="Text alignment"/);
assert.match(studioSource, /aria-label="Text shadow and outline"/);
assert.match(studioSource, /aria-label="Ribbon colour"/);
assert.match(studioSource, /Current ribbon[\s\S]*All ribbons/);
assert.match(studioSource, /key === 'back-cover'|'back-cover'\s*\?/);
assert.match(studioSource, /const undoLastChange = \(\) => applyHistorySnapshot\(historyRef\.current\.undo/);
assert.match(studioSource, /const redoLastChange = \(\) => applyHistorySnapshot\(historyRef\.current\.redo/);
assert.match(studioSource, /createUndoRedoHistory<CatalogueEditorSnapshot>\(20\)/);
assert.match(previewSource, /pages\.length > 1 &&/);
assert.match(previewSource, /const heightScale = \(height - 20\) \/ PAGE_HEIGHT_PX/);
assert.match(previewSource, /Math\.min\(widthScale, heightScale, 1\)/);
assert.match(previewSource, /onOffCanvasElementsChange\?: \(elements: OffCanvasCatalogueElement\[\]\) => void/);
assert.match(previewSource, /bounds\.bottom > pageBounds\.bottom/);
assert.match(studioSource, /Off-page elements/);
assert.match(studioSource, /Bring into page/);
assert.match(studioSource, /x:0,y:0,scale:1/);
assert.match(printCss, /\.cs-preview-stage\.cs-preview-stage-design \{[^}]*overflow:auto/);
assert.match(printCss, /\.cs-design-mode \[data-catalogue-page\] \{ overflow:visible; \}/);
assert.match(printCss, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(printCss, /cs-preview-stage-design[\s\S]*overflow-y:auto/);
assert.match(printCss, /\.cs-command-menu \{ position:relative; z-index:40; \}/);
assert.match(printCss, /\.cs-preview \{ position:relative; z-index:1; isolation:isolate/);
assert.match(printCss, /\.cs-editor-settings:not\(\.is-open\) \{ display:none; \}/);
assert.match(studioSource, /cs-editor-settings[\s\S]*role="dialog" aria-label="Catalogue settings"/);
assert.match(previewSource, /beginPreviewPan[\s\S]*setPointerCapture/);
assert.match(previewSource, /translate\(\$\{panOffset\.x\}px, \$\{panOffset\.y\}px\)/);
assert.match(printCss, /\.cs-preview-stage-design \{ align-items:center!important; justify-content:center!important; overflow:hidden!important/);
assert.match(printCss, /\.cs-mobile-edit-tools \{ min-width:0; flex-wrap:nowrap; overflow-x:auto/);
assert.match(printCss, /\.cs-head-actions \{ display:flex/);
assert.match(printCss, /\.cs-editor-settings\.is-open \{ position:absolute; inset:auto 0 auto auto/);
assert.match(printCss, /\.cs-editor\.is-idle \{ grid-column:1 \/ -1; height:0/);
assert.match(studioSource, /className=\{'cs-workspace'\+\(designMode\?' is-designing':' is-viewing'\)\}/);
assert.match(studioSource, /className="cs-direction-pad-hub"/);
assert.match(printCss, /\.cs-direction-pad \{ box-sizing:border-box; width:100px; height:100px/);
assert.match(previewSource, /if \(editable\) return;/);
assert.match(printCss, /\.cs-design-mode \.cs-ribbon\[data-catalogue-selected="true"\]/);
assert.match(printCss, /\.cs-font-options \{ display:grid; gap:3px; max-height:48dvh/);
assert.match(studioSource, /Font style[\s\S]*selectedTextSample/);
assert.match(studioSource, /className="cs-custom-editor cs-ribbon-style-controls" aria-label="Catalogue ribbon colours"/);
assert.doesNotMatch(studioSource, /<details className="cs-custom-editor cs-ribbon-style-controls"/);
assert.match(printCss, /\.cs-canvas-layer\s*\{[^}]*background-image:var\(--cs-background\)/);
assert.match(pageSource, /cover-hero-mask-/);
assert.match(pageSource, /data-catalogue-edit="coverRule" className="cs-cover-rule"/);
assert.match(printCss, /\.cs-cover \.cs-cover-content > \.cs-cover-hero \{ position:relative!important; z-index:0!important; \}/);
assert.match(printCss, /\.cs-cover \.cs-cover-content > :not\(\.cs-cover-hero\) \{ position:relative!important; z-index:1!important; \}/);
assert.match(printCss, /\.cs-cover \.cs-cover-content \{ position:relative!important; isolation:isolate!important; z-index:2!important; \}/);
assert.match(pageSource, /className="cs-cover-hero"[^>]*viewBox="0 0 180 104" preserveAspectRatio="xMidYMid meet"/);
assert.match(pageSource, /<image href=\{design\.coverHeroImageUrl[^>]*preserveAspectRatio="xMidYMid meet"/);
assert.doesNotMatch(pageSource, /cs-cover-hero[^>]*preserveAspectRatio="none"|preserveAspectRatio="xMidYMid slice"/);
assert.match(pageSource, /<mask id=\{`\$\{maskId\}-mx`/);
assert.match(pageSource, /<mask id=\{`\$\{maskId\}-my`/);
assert.match(pageSource, /coverProductImage-\$\{index\}/);
assert.match(studioSource, /updateCoverPhotoCrop/);
assert.match(studioSource, /aria-label="Photo zoom out" type="range" min="0\.5" max="1"/);
assert.match(pageSource, /getCatalogueCoverPhotoTransform\(crop\)/);
assert.match(pageSource, /className="cs-cover-product-background"[\s\S]*fill="#000" fillOpacity="0\.2"/);
assert.ok(pageSource.indexOf('className="cs-cover-product-background"') < pageSource.indexOf('data-catalogue-edit={`coverProductImage-'));
assert.match(printCss, /\.cs-cover-product-background\s*\{[\s\S]*position:absolute!important;[\s\S]*z-index:0!important;/);
assert.match(printCss, /\.cs-page \.cs-cover-products \.cs-cover-product-slot img \{ position:relative!important; z-index:1!important; \}/);
assert.match(printCss, /\.cs-cover-hero \{ height:104mm!important; object-fit:contain!important; object-position:center!important; margin:0 0 2mm!important; border-radius:0!important; transform:none!important;/);
assert.match(printCss, /\.cs-page \.cs-cover-products \.cs-cover-product-slot img\s*\{[\s\S]*object-fit:contain!important;[\s\S]*clip-path:none!important;/);
assert.match(routeSource, /coverProductImageCrops: Array\.from\(\{ length: 5 \}, \(_, index\) => normalizeCatalogueCoverPhotoFit/);
assert.doesNotMatch(studioSource, /querySelector\(['"]\.cs-print-root['"]\)/);
assert.doesNotMatch(studioSource, /<style>\{printStyles\}<\/style>/);

console.log('Catalogue Studio mapping and image tests passed.');
