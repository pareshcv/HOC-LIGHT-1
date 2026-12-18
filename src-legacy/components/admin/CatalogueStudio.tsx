import React, { useEffect, useMemo, useRef, useState } from 'react';
import { toCanvas } from 'html-to-image';
import html2canvas from 'html2canvas';
import { PDFDocument } from 'pdf-lib';
import { Activity, AlignCenter, AlignLeft, AlignRight, Bold, CircleHelp, CircleOff, ClipboardPaste, Copy, Download, Eye, EyeOff, Grid2X2, Image, Italic, Layers, Palette, Redo2, RotateCw, Save, Search, Settings2, ShieldCheck, SlidersHorizontal, Star, Thermometer, Triangle, Type, Underline, Undo2, Waves, Wrench, Zap, ZoomIn, ZoomOut, MoreHorizontal, Trash2, X } from 'lucide-react';
import { useCatalogue } from '../../context/CatalogueContext';
import { createPortal } from 'react-dom';
import { compressImageForUpload } from '../../utils/imageCompression';
import { CataloguePreview, type OffCanvasCatalogueElement } from './CataloguePreview';
import { CATALOGUE_FONT_OPTIONS, CATALOGUE_PAGE_PIXEL_HEIGHT, CATALOGUE_PAGE_PIXEL_WIDTH, CATALOGUE_PDF_PAGE_HEIGHT_PT, CATALOGUE_PDF_PAGE_WIDTH_PT, CATALOGUE_PREVIEW_ZOOM_MAX, CATALOGUE_PREVIEW_ZOOM_MIN, CATALOGUE_PREVIEW_ZOOM_STEP, CATALOGUE_PRODUCT_LOCAL_COMPONENTS, DEFAULT_CATALOGUE_DESIGN, clampCataloguePreviewZoomPercent, getCatalogueExportFormat, getCataloguePrintedPageNumber, getCatalogueProductImageTransform, getVisibleCataloguePageKeys, loadCatalogueFont, mapProductToCatalogue, normalizeCatalogueCoverPhotoFit, normalizeCatalogueWebsite, patchCatalogueDraft, resolveCatalogueDraft, type CatalogueComponentLayout, type CatalogueDesignSettings, type CatalogueOverride, type CatalogueProductData, type CatalogueUserElement } from '../../utils/catalogueStudio';
import { createUndoRedoHistory } from '../../utils/undoRedoHistory';
import { CatalogueBackCover, CatalogueBrandHeader, CatalogueCover, CatalogueCustomPage, CatalogueIntroduction, CatalogueLayoutStyles, CatalogueUserLayers, CatalogueWatermark, cataloguePageStyle } from './CatalogueStudioPages';
import './CatalogueStudio.css';
import { ThemeColorControl } from '../../pages/admin/ThemeController';

async function hasTransparentPixels(file: File): Promise<boolean> {
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return false;
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    for (let alphaIndex = 3; alphaIndex < pixels.length; alphaIndex += 4) {
      if (pixels[alphaIndex] < 255) return true;
    }
    return false;
  } finally {
    bitmap.close();
  }
}

type SavedOverrides = Record<string, CatalogueOverride>;
type CatalogueEditorSnapshot = { designDraft: CatalogueDesignSettings; productDrafts: SavedOverrides };

function hasCatalogueArtwork(canvas: HTMLCanvasElement): boolean {
  const sample = document.createElement('canvas');
  sample.width = 80;
  sample.height = 107;
  const context = sample.getContext('2d', { willReadFrequently: true });
  if (!context || !canvas.width || !canvas.height) return false;
  context.drawImage(canvas, 0, 0, sample.width, sample.height);
  const pixels = context.getImageData(0, 0, sample.width, sample.height).data;
  let contentPixels = 0;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    const [red, green, blue, alpha] = pixels.slice(offset, offset + 4);
    if (alpha > 8 && (Math.min(red, green, blue) < 244 || Math.max(red, green, blue) - Math.min(red, green, blue) > 12)) contentPixels++;
  }
  return contentPixels >= 8;
}

function normalizeCatalogueCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const ratio = source.width / source.height;
  if (!source.width || !source.height || Math.abs(ratio - 0.75) > 0.002) {
    throw new Error(`The renderer returned ${source.width} × ${source.height}, which is not a 3:4 page.`);
  }
  if (source.width === CATALOGUE_PAGE_PIXEL_WIDTH && source.height === CATALOGUE_PAGE_PIXEL_HEIGHT) return source;
  const output = document.createElement('canvas');
  output.width = CATALOGUE_PAGE_PIXEL_WIDTH;
  output.height = CATALOGUE_PAGE_PIXEL_HEIGHT;
  const context = output.getContext('2d');
  if (!context) throw new Error('Could not prepare the 3000 × 4000 export canvas.');
  context.drawImage(source, 0, 0, output.width, output.height);
  source.width = 1;
  source.height = 1;
  return output;
}

function catalogueLayoutScope(pageType: string, component: string): string {
  return component === 'canvas' || component === 'footerWebsite' || component === 'footerPageNumber' ? 'global' : pageType;
}

function isProductLocalLayout(pageType: string, component: string): boolean {
  return pageType === 'product' && CATALOGUE_PRODUCT_LOCAL_COMPONENTS.has(component);
}

const SectionRibbon: React.FC<{ children: React.ReactNode; editKey: string }> = ({ children, editKey }) => <div className="cs-ribbon" data-catalogue-edit={editKey} data-catalogue-text="true">{children}</div>;

function displayCatalogueWebsite(value: string): string {
  return normalizeCatalogueWebsite(value);
}
function SpecificationIcon({ label }: { label: string }) {
  const key = label.toLowerCase();
  const Icon = /watt|power/.test(key) ? Zap
    : /cct|colour|color/.test(key) ? Thermometer
      : /beam/.test(key) ? Triangle
        : /material/.test(key) ? Layers
          : /body|reflector/.test(key) ? Palette
            : /cutout|diameter|size/.test(key) ? CircleOff
              : /application/.test(key) ? Grid2X2
                : /cri|brightness|efficien/.test(key) ? Activity
                  : CircleHelp;
  return <Icon size={14} strokeWidth={1.8}/>;
}

const FeatureIcons = [Star, Thermometer, Triangle, Waves, Wrench, ShieldCheck];

function cctTone(value: string): string { const temperature = Number(value.match(/\d{3,4}/)?.[0] || 0); return temperature < 3500 ? 'warm' : temperature < 4500 ? 'neutral' : temperature < 5800 ? 'daylight' : 'cool'; }
function cctLabel(value: string): string { const temperature = Number(value.match(/\d{3,4}/)?.[0] || 0); return temperature < 3500 ? 'Warm White' : temperature < 4500 ? 'Neutral White' : temperature < 5800 ? 'Daylight White' : 'Cool White'; }

function CataloguePage({ data, pageNumber, design }: { data: CatalogueProductData; pageNumber: number | null; design: CatalogueDesignSettings }) {
  const visibleSpecs = data.visibleSections.specifications ? data.specifications.filter(row => row.name && row.value) : [];
  const columns = data.variantColumns;
  return <article className="cs-page" data-catalogue-page="product" data-catalogue-product-id={data.id} style={{...cataloguePageStyle(design), '--cs-photo-shadow-opacity': design.photoShadowOpacity} as React.CSSProperties}><CatalogueLayoutStyles pageType="product" design={design} productId={data.id} productLayouts={data.componentLayouts}/><div data-catalogue-edit="canvas" className="cs-canvas-layer" aria-label="Master catalogue canvas"/><CatalogueUserLayers pageKey={`product:${data.id}`} design={design}/><CatalogueWatermark selection={data.watermarkSelection} opacity={data.watermarkOpacity} position={design.watermarkPosition} design={design}/>
    <div className="cs-top-wave" style={{opacity:design.backgroundWaveOpacity}} />
    <CatalogueBrandHeader label={data.categoryName || 'LED LIGHTING SERIES'} selection={data.logoSelection} opacity={data.logoOpacity} position={design.productLogoPosition} design={design}/>
    <h1 data-catalogue-edit="title" data-catalogue-text="true" className="cs-title">{data.title || 'Product Name'}</h1>
    <div data-catalogue-edit="model" data-catalogue-text="true" className="cs-model">Model : {data.modelNumber}</div>
    <main className="cs-grid">
      <section data-catalogue-edit="mainPhoto" className="cs-main-photo">
        <div className="cs-product-image-frame">{data.mainImage ? <img data-catalogue-edit="mainImage" draggable={false} className={data.mainImageHasTransparency ? 'cs-cutout' : undefined} src={data.mainImage} alt={data.title} style={{transform:getCatalogueProductImageTransform(data.imageTransforms.main)}} /> : <div className="cs-empty">Main product photo not available</div>}</div>
      </section>
      <section data-catalogue-edit="specificationsPanel" className="cs-specs">
        {visibleSpecs.length > 0 && <>
          <SectionRibbon editKey="specificationsTitle">{data.sectionLabels.specifications}</SectionRibbon>
          <div className="cs-spec-list" data-catalogue-edit="specificationsTable">{visibleSpecs.map((row, index) => <div className="cs-spec" key={index}><span className="cs-spec-icon"><SpecificationIcon label={row.name}/></span><b>{row.name}</b><span>:</span><span>{row.value}</span></div>)}</div>
        </>}
      </section>
      <section className="cs-photo-pair">{[0, 1].map(index => <div className="cs-extra-photo" data-catalogue-edit={`extraPhoto-${index+1}`} key={index}>{data.additionalImages[index] ? <img data-catalogue-edit={`additionalImage-${index+1}`} draggable={false} className={data.additionalImageTransparency[index] ? 'cs-cutout' : undefined} src={data.additionalImages[index]} alt={data.title + ' detail ' + (index + 1)} style={{transform:getCatalogueProductImageTransform(data.imageTransforms[`additional-${index+1}`])}} /> : <div className="cs-empty">Additional photo {index + 1} not available</div>}</div>)}</section>
      <section data-catalogue-edit="featuresPanel" className="cs-features">
        {data.visibleSections.features && <>
          <SectionRibbon editKey="featuresTitle">{data.sectionLabels.features}</SectionRibbon>
          {data.features.some(feature => feature.trim()) && <ul data-catalogue-edit="featuresTable">{data.features.filter(feature => feature.trim()).map((feature, index) => { const Icon=FeatureIcons[index % FeatureIcons.length]; return <li key={index}><span className="cs-feature-icon"><Icon size={17} strokeWidth={1.7}/></span>{feature}</li>; })}</ul>}
        </>}
        {data.applications.some(application => application.trim()) && <p className="cs-applications"><b>Applications:</b> {data.applications.filter(application => application.trim()).join(', ')}</p>}
      </section>
      <section data-catalogue-edit="variantsPanel" className="cs-variants">
        {data.visibleSections.variants && data.variants.length > 0 && columns.length > 0 && <>
          <SectionRibbon editKey="variantsTitle">{data.sectionLabels.variants}</SectionRibbon>
          <div className="cs-table-wrap" data-catalogue-edit="variantsTable"><table><thead><tr>{columns.map(column => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>
            {data.variants.map((variant, row) => <tr key={row}>{columns.map(column => <td key={column.key}>{String((variant as Record<string, unknown>)[column.key] ?? '')}</td>)}</tr>)}
          </tbody></table></div>
        </>}
      </section>
      <section data-catalogue-edit="cctPanel" className="cs-cct">
        {data.visibleSections.cct && data.cctOptions.length > 0 && <>
          <SectionRibbon editKey="cctTitle">{data.sectionLabels.cct}</SectionRibbon>
          <div className="cs-cct-row" data-catalogue-edit="cctTable" style={{"--cs-cct-count":data.cctOptions.length} as React.CSSProperties}>{data.cctOptions.map((cct, index) => <div className={'cs-cct-card cs-cct-' + cctTone(cct)} key={cct}><div className="cs-glow"><span /></div><b>{cct}</b><small>{cctLabel(cct)}</small></div>)}</div>
        </>}
      </section>
    </main>
    <footer className="cs-footer"><span className="cs-footer-website" data-catalogue-edit="footerWebsite" data-catalogue-text="true">{displayCatalogueWebsite(design.companyWebsite)}</span>{pageNumber !== null && <span data-catalogue-edit="footerPageNumber">Page {String(pageNumber).padStart(2, '0')}</span>}</footer>
  </article>;
}



export const CatalogueStudio: React.FC = () => {
  const { products } = useCatalogue();
  const [query, setQuery] = useState('');
  const [currentId, setCurrentId] = useState('');
  const [overrides, setOverrides] = useState<SavedOverrides>({});
  const [designDraft, setDesignDraftState] = useState<CatalogueDesignSettings>(DEFAULT_CATALOGUE_DESIGN);
  const [fullCatalogueMode, setFullCatalogueMode] = useState(false);
  const [productDrafts, setProductDraftsState] = useState<SavedOverrides>({});
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);
  const [imageUploadBusy, setImageUploadBusy] = useState(false);
  const [activePageKey, setActivePageKey] = useState('front-cover');
  const [designMode, setDesignMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ribbonColorDraft, setRibbonColorDraft] = useState('#07589a');
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const settingsPanelRef = useRef<HTMLDivElement>(null);
  const [previewZoomPercent, setPreviewZoomPercent] = useState(100);
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedComponents, setSelectedComponents] = useState<string[]>([]);
  const [elementClipboard, setElementClipboard] = useState<CatalogueUserElement | null>(null);
  const [offCanvasElements, setOffCanvasElements] = useState<OffCanvasCatalogueElement[]>([]);
  const [multilineDrafts, setMultilineDrafts] = useState<Record<string, string>>({});
  const editorSnapshotRef = React.useRef<CatalogueEditorSnapshot>({designDraft,productDrafts});
  const historyRef = React.useRef(createUndoRedoHistory<CatalogueEditorSnapshot>(20));
  const [historyAvailability, setHistoryAvailability] = useState({canUndo:false,canRedo:false});
  const refreshHistoryAvailability = () => setHistoryAvailability({canUndo:historyRef.current.canUndo(),canRedo:historyRef.current.canRedo()});
  const setDesignDraft: React.Dispatch<React.SetStateAction<CatalogueDesignSettings>> = action => {
    const current = editorSnapshotRef.current;
    const next = typeof action === 'function' ? action(current.designDraft) : action;
    if (next === current.designDraft || JSON.stringify(next) === JSON.stringify(current.designDraft)) return;
    historyRef.current.record(current);
    const snapshot = {...current,designDraft:next};
    editorSnapshotRef.current = snapshot;
    setDesignDraftState(next);
    refreshHistoryAvailability();
  };
  const setProductDrafts: React.Dispatch<React.SetStateAction<SavedOverrides>> = action => {
    const current = editorSnapshotRef.current;
    const next = typeof action === 'function' ? action(current.productDrafts) : action;
    if (next === current.productDrafts || JSON.stringify(next) === JSON.stringify(current.productDrafts)) return;
    historyRef.current.record(current);
    const snapshot = {...current,productDrafts:next};
    editorSnapshotRef.current = snapshot;
    setProductDraftsState(next);
    refreshHistoryAvailability();
  };
  const multilineValue = (key: string, fallback: string) => multilineDrafts[key] ?? fallback;
  const updateMultilineDraft = (key: string, value: string) => setMultilineDrafts(current => ({...current,[key]:value}));
  const replaceEditorSnapshot = (snapshot: CatalogueEditorSnapshot) => {
    historyRef.current.reset();
    editorSnapshotRef.current = snapshot;
    setDesignDraftState(snapshot.designDraft);
    setProductDraftsState(snapshot.productDrafts);
    refreshHistoryAvailability();
  };
  const applyHistorySnapshot = (snapshot: CatalogueEditorSnapshot | null) => {
    if (!snapshot) return;
    editorSnapshotRef.current = snapshot;
    setDesignDraftState(snapshot.designDraft);
    setProductDraftsState(snapshot.productDrafts);
    refreshHistoryAvailability();
  };
  const undoLastChange = () => applyHistorySnapshot(historyRef.current.undo(editorSnapshotRef.current));
  const redoLastChange = () => applyHistorySnapshot(historyRef.current.redo(editorSnapshotRef.current));
  const beginEditorControlChange = (event: React.FocusEvent<HTMLElement> | React.PointerEvent<HTMLElement>) => {
    if ((event.target as HTMLElement).matches('input,textarea,select')) historyRef.current.begin(editorSnapshotRef.current);
  };
  const endEditorControlChange = () => { historyRef.current.end(); refreshHistoryAvailability(); };
  const previewRef = React.useRef<HTMLElement>(null);
  const dragRef = React.useRef<{ items: Array<{component:string;productId:string;local:boolean;key:string;layout:CatalogueComponentLayout}>; startX: number; startY: number; pageWidth: number } | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/catalogue-studio/overrides').then(async response => {
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.message || 'Could not load saved catalogue overrides.');
      return payload;
    }).then(data => { if (active) { const saved = data.overrides || {}; const productOverrides = Object.fromEntries(Object.entries(saved).filter(([id]) => id !== '_master')) as SavedOverrides; setOverrides(productOverrides); const storedDesign=saved._master?.designSettings || {}; const componentLayouts={...DEFAULT_CATALOGUE_DESIGN.componentLayouts,...(storedDesign.componentLayouts||{})}; ['product:title','product:model'].forEach(key=>{const layout=componentLayouts[key]; if(layout && layout.y<0) componentLayouts[key]={...layout,y:0};}); const mergedDesign={...DEFAULT_CATALOGUE_DESIGN,...storedDesign,componentLayouts}; if(Number(storedDesign.designSchemaVersion||0)<2){ if(!storedDesign.coverHeroImageUrl) mergedDesign.coverHeroImageUrl=DEFAULT_CATALOGUE_DESIGN.coverHeroImageUrl; if(!storedDesign.backQrUrl) mergedDesign.backQrUrl=DEFAULT_CATALOGUE_DESIGN.backQrUrl; if(!storedDesign.companyAddress) mergedDesign.companyAddress=DEFAULT_CATALOGUE_DESIGN.companyAddress; if(!storedDesign.companyPhone) mergedDesign.companyPhone=DEFAULT_CATALOGUE_DESIGN.companyPhone; if(!storedDesign.companyEmail) mergedDesign.companyEmail=DEFAULT_CATALOGUE_DESIGN.companyEmail; if(storedDesign.backTitle==='CONTACT & COMPANY DETAILS') mergedDesign.backTitle=DEFAULT_CATALOGUE_DESIGN.backTitle; mergedDesign.designSchemaVersion=2; } replaceEditorSnapshot({designDraft:mergedDesign,productDrafts:productOverrides}); } })
      .catch(error => { if (active) setStatus(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!settingsOpen) return;
    const closeSettings = (event: PointerEvent) => {
      const target = event.target as Node;
      if (settingsButtonRef.current?.contains(target) || settingsPanelRef.current?.contains(target)) return;
      setSettingsOpen(false);
    };
    document.addEventListener('pointerdown', closeSettings);
    return () => document.removeEventListener('pointerdown', closeSettings);
  }, [settingsOpen]);

  const filtered = useMemo(() => products.filter(product =>
    (String(product.name + ' ' + product.modelNumber + ' ' + product.categoryName).toLowerCase().includes(query.toLowerCase()))
  ), [products, query]);
  const pageProductId = activePageKey.startsWith('product:') ? activePageKey.slice(8) : currentId;
  const product = products.find(item => item.id === pageProductId) || filtered[0] || products[0];
  const visibleProducts = products.filter(item => !designDraft.hiddenCataloguePages.includes(`product:${item.id}`));
  const cataloguePhotos = [...new Set(visibleProducts.map(item => item.mainImage).filter((url): url is string => Boolean(url)))];
  const featuredPhotos = cataloguePhotos.slice(0, 5);
  const hocIntroPhotos = cataloguePhotos.slice(0, 4);
  const lactoIntroPhotos = cataloguePhotos.slice(4, 8).length ? cataloguePhotos.slice(4, 8) : cataloguePhotos.slice(-4);
  const activeDraft = product ? resolveCatalogueDraft(product.id, productDrafts, overrides) : {};
  const data = product ? mapProductToCatalogue(product, activeDraft, designDraft) : null;
  const defaultPageKeys = ['front-cover','introduction',...products.map(item => `product:${item.id}`),'back-cover',...designDraft.customPages.map(page => `custom:${page.id}`)];
  const savedPageKeys = [...new Set(designDraft.cataloguePageOrder.filter(key => defaultPageKeys.includes(key)))];
  const missingPageKeys = defaultPageKeys.filter(key => !savedPageKeys.includes(key));
  const missingProductKeys = missingPageKeys.filter(key => key.startsWith('product:'));
  const missingOtherKeys = missingPageKeys.filter(key => !key.startsWith('product:'));
  const backPageIndex = savedPageKeys.indexOf('back-cover');
  const pageKeys = savedPageKeys.length === 0 ? defaultPageKeys : backPageIndex >= 0
    ? [...savedPageKeys.slice(0, backPageIndex), ...missingProductKeys, ...savedPageKeys.slice(backPageIndex), ...missingOtherKeys]
    : [...savedPageKeys, ...missingProductKeys, ...missingOtherKeys];
  const visiblePageKeys = getVisibleCataloguePageKeys(pageKeys, designDraft.hiddenCataloguePages);
  const activePageIndex = Math.max(0, pageKeys.indexOf(activePageKey));
  const activeCustomPage = activePageKey.startsWith('custom:') ? designDraft.customPages.find(page => `custom:${page.id}` === activePageKey) : undefined;
  const isProductPage = activePageKey.startsWith('product:');
  const activeProductId = isProductPage ? activePageKey.slice('product:'.length) : '';
  const activeProduct = products.find(item => item.id === activeProductId);
  const activeProductDraft = activeProduct ? resolveCatalogueDraft(activeProduct.id, productDrafts, overrides) : {};
  const activeProductData = activeProduct ? mapProductToCatalogue(activeProduct, activeProductDraft, designDraft) : null;
  const activeLayoutPageType = activePageKey === 'front-cover' ? 'cover' : activePageKey === 'introduction' ? 'introduction' : activePageKey === 'back-cover' ? 'back' : activePageKey.startsWith('product:') ? 'product' : 'custom';
  const selectedComponent = selectedComponents[selectedComponents.length - 1] || '';
  const selectedUserElement = selectedComponent.startsWith('layer_') ? designDraft.customElements.find(item=>item.id===selectedComponent.slice(6)) : undefined;
  const selectedElement = selectedComponent ? Array.from(previewRef.current?.querySelectorAll<HTMLElement>('[data-catalogue-edit]') || []).find(element => element.dataset.catalogueEdit === selectedComponent) : undefined;
  const selectedElementIsText = Boolean(selectedElement?.dataset.catalogueText === 'true');
  const selectedElementIsRibbon = Boolean(selectedElement && (selectedElement.classList.contains('cs-ribbon') || selectedElement.classList.contains('cs-contact-ribbon') || selectedElement.classList.contains('cs-user-layer-ribbon')));
  const selectedTextSample = (selectedElement?.innerText || selectedElement?.textContent || 'LED LIGHTING').trim().replace(/\s+/g,' ').slice(0,48) || 'LED LIGHTING';
  const selectedImageKey = selectedComponent === 'mainImage' ? 'main'
    : /^additionalImage-[12]$/.test(selectedComponent) ? `additional-${selectedComponent.slice(-1)}` : '';
  const selectedImageTransform = activeDraft.imageTransforms?.[selectedImageKey] || {x:0,y:0,zoom:1};
  const activeLayoutKey = selectedComponent ? (isProductLocalLayout(activeLayoutPageType, selectedComponent) ? selectedComponent : `${catalogueLayoutScope(activeLayoutPageType, selectedComponent)}:${selectedComponent}`) : '';
  const selectedLogoField = selectedComponent === 'logo-hoc' ? 'hocLogoUrl' : selectedComponent === 'logo-secondary' ? 'secondaryLogoUrl' : null;
  const canReplaceSelected = Boolean(selectedLogoField || selectedUserElement?.kind==='image' || selectedComponent === 'canvas' || selectedComponent === 'scene' || selectedComponent === 'mainPhoto' || selectedComponent === 'mainImage' || selectedComponent === 'qr' || /^coverProduct(?:Image)?-[0-4]$/.test(selectedComponent) || /^extraPhoto-[12]$/.test(selectedComponent) || /^additionalImage-[12]$/.test(selectedComponent) || /^(hoc|lacto)Photo-[0-3]$/.test(selectedComponent));
  const selectedLayout = (isProductLocalLayout(activeLayoutPageType, selectedComponent) ? activeDraft.componentLayouts?.[activeLayoutKey] : designDraft.componentLayouts[activeLayoutKey]) || {x:0,y:0,scale:1,fontSize:0};
  useEffect(() => { setRibbonColorDraft(selectedLayout.backgroundColor || designDraft.ribbonGradientStart); }, [selectedComponent, selectedLayout.backgroundColor, designDraft.ribbonGradientStart]);
  const updateSelectedLayout = (patch: Partial<typeof selectedLayout>) => {
    if (!selectedComponents.length) return;
    const localComponents = selectedComponents.filter(component => isProductLocalLayout(activeLayoutPageType, component));
    const sharedComponents = selectedComponents.filter(component => !isProductLocalLayout(activeLayoutPageType, component));
    if (sharedComponents.length) setDesignDraft(value=>({...value,componentLayouts:{...value.componentLayouts,...Object.fromEntries(sharedComponents.map(component=>{const key=`${catalogueLayoutScope(activeLayoutPageType,component)}:${component}`;return [key,{...(value.componentLayouts[key]||{x:0,y:0,scale:1,fontSize:0}),...patch}]}))}}));
    if (localComponents.length && activeProductId) setProductDrafts(value => {
      const draft = resolveCatalogueDraft(activeProductId, value, overrides);
      const componentLayouts = {...(draft.componentLayouts || {})};
      localComponents.forEach(component => { componentLayouts[component] = {...(componentLayouts[component] || {x:0,y:0,scale:1,fontSize:0}),...patch}; });
      return {...value,[activeProductId]:{...draft,componentLayouts}};
    });
  };
  const recoverOffCanvasElement = (component: string) => {
    setSelectedComponents([component]);
    if (isProductLocalLayout(activeLayoutPageType, component) && activeProductId) {
      setProductDrafts(value => {
        const draft = resolveCatalogueDraft(activeProductId, value, overrides);
        const componentLayouts = {...(draft.componentLayouts || {})};
        componentLayouts[component] = {...(componentLayouts[component] || {x:0,y:0,scale:1,fontSize:0}),x:0,y:0,scale:1};
        return {...value,[activeProductId]:{...draft,componentLayouts}};
      });
      return;
    }
    const key = `${catalogueLayoutScope(activeLayoutPageType, component)}:${component}`;
    setDesignDraft(value => ({...value,componentLayouts:{...value.componentLayouts,[key]:{...(value.componentLayouts[key]||{x:0,y:0,scale:1,fontSize:0}),x:0,y:0,scale:1}}}));
  };
  const reportOffCanvasElements = (elements: OffCanvasCatalogueElement[]) => setOffCanvasElements(previous =>
    JSON.stringify(previous) === JSON.stringify(elements) ? previous : elements
  );
  const updateSelectedProductImage = (patch: Partial<typeof selectedImageTransform>) => {
    if (!product || !selectedImageKey) return;
    const current = activeDraft.imageTransforms?.[selectedImageKey] || {x:0,y:0,zoom:1};
    update({imageTransforms:{...activeDraft.imageTransforms,[selectedImageKey]:{...current,...patch}}});
  };
  useEffect(() => {
    new Set([...Object.values(designDraft.componentLayouts), ...Object.values(activeDraft.componentLayouts || {})].map(layout => layout.fontFamily).filter((family): family is string => Boolean(family)))
      .forEach(loadCatalogueFont);
  }, [designDraft.componentLayouts, activeDraft.componentLayouts]);
  const adjustSelectedLayout = (axis: 'x'|'y'|'scale'|'fontSize', amount: number) => {
    const current = axis === 'x' ? selectedLayout.x : axis === 'y' ? selectedLayout.y : axis === 'scale' ? selectedLayout.scale : (selectedLayout.fontSize || 16);
    const value = axis === 'scale' ? Math.min(3,Math.max(0.25,Number((current+amount).toFixed(2)))) : axis === 'fontSize' ? Math.min(72,Math.max(8,current+amount)) : Math.min(2000,Math.max(-2000,current+amount));
    updateSelectedLayout({[axis]:value});
  };
  useEffect(() => {
    const root=previewRef.current; if(!root) return;
    root.querySelectorAll<HTMLElement>('[data-catalogue-edit]').forEach(element=>{
      const target=element.closest<HTMLElement>('[data-catalogue-page]');
      const pageType=target?.dataset.cataloguePage||'';
      const component=element.dataset.catalogueEdit||'';
      const key=isProductLocalLayout(pageType,component)?component:`${catalogueLayoutScope(pageType,component)}:${component}`;
      element.contentEditable=designMode&&selectedComponents.length===1&&key===activeLayoutKey&&element.dataset.catalogueText==='true'?'true':'false';
      if (designMode && selectedComponents.includes(element.dataset.catalogueEdit||'')) element.dataset.catalogueSelected='true'; else delete element.dataset.catalogueSelected;
      element.spellcheck=false;
    });
  },[designMode,selectedComponents,activePageKey]);
  useEffect(() => { if (activeProductId && activeProductId !== currentId) setCurrentId(activeProductId); }, [activeProductId, currentId]);
  const allProductData = products.map(item => mapProductToCatalogue(item, productDrafts[item.id] ?? overrides[item.id], designDraft));
  const renderPage = (key: string, _index: number): React.ReactNode => {
    const printedPageNumber = getCataloguePrintedPageNumber(visiblePageKeys, key);
    if (key === 'front-cover') return <CatalogueCover key={key} pageNumber={0} productCount={visibleProducts.length} design={designDraft} featuredImages={featuredPhotos}/>;
    if (key === 'introduction') return <CatalogueIntroduction key={key} pageNumber={printedPageNumber} design={designDraft} hocImages={hocIntroPhotos} lactoImages={lactoIntroPhotos}/>;
    if (key === 'back-cover') return <CatalogueBackCover key={key} pageNumber={null} design={designDraft}/>;
    if (key.startsWith('product:')) { const item = allProductData.find(value => `product:${value.id}` === key); return item ? <CataloguePage key={key} data={item} design={designDraft} pageNumber={printedPageNumber}/> : null; }
    if (key.startsWith('custom:')) { const custom = designDraft.customPages.find(value => `custom:${value.id}` === key); return custom ? <CatalogueCustomPage key={key} pageKey={key} pageNumber={printedPageNumber} design={designDraft} title={custom.title} body={custom.body} images={custom.images}/> : null; }
    return null;
  };
  const renderKeys = fullCatalogueMode ? visiblePageKeys : [activePageKey];
  const cataloguePages: React.ReactNode[] = renderKeys.map(key => renderPage(key, pageKeys.indexOf(key) >= 0 ? pageKeys.indexOf(key) : renderKeys.indexOf(key))).filter(Boolean);

  const update = (patch: Partial<CatalogueOverride>) => {
    if (!product) return;
    setProductDrafts(value => patchCatalogueDraft(product.id, patch, value, overrides));
  };
  const uploadCatalogueImage = async (file: File, slot: 'main' | 'additional', index = 0) => {
    if (!['image/png', 'image/webp', 'image/jpeg'].includes(file.type)) {
      setStatus('Choose a PNG, WebP, or JPEG catalogue image.');
      return;
    }
    setImageUploadBusy(true);
    setStatus('Uploading catalogue-only image…');
    try {
      const dataUrl = (await compressImageForUpload(file, { preset: 'photo-4:3' })).dataUrl;
      const response = await fetch('/api/catalogue-studio/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message || result.error || 'Could not upload catalogue image.');
      if (slot === 'main') {
        update({ mainImage: result.url, mainImageHasTransparency: Boolean(result.hasTransparency) });
      } else {
        const images = [...(data?.additionalImages || [])];
        const transparency = [...(data?.additionalImageTransparency || [])];
        images[index] = result.url;
        transparency[index] = Boolean(result.hasTransparency);
        update({ additionalImages: images.slice(0, 2), additionalImageTransparency: transparency.slice(0, 2) });
      }
      setStatus(result.hasTransparency ? 'Transparent catalogue image uploaded. A soft product shadow is enabled.' : 'Catalogue image uploaded.');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Could not upload catalogue image.');
    } finally {
      setImageUploadBusy(false);
    }
  };
  const updateDesign = (patch: Partial<CatalogueDesignSettings>) => setDesignDraft(value => ({...value, ...patch}));
  const updateCoverPhotoCrop = (index: number, patch: Partial<CatalogueDesignSettings['coverProductImageCrops'][number]>) => setDesignDraft(value => {
    const crops = Array.from({length:5}, (_, slot) => ({x:0,y:0,zoom:1,...value.coverProductImageCrops[slot]}));
    crops[index] = normalizeCatalogueCoverPhotoFit({...crops[index], ...patch});
    return {...value, coverProductImageCrops:crops};
  });
  const uploadDesignImage = async (file: File, field: 'canvasBackgroundUrl'|'coverHeroImageUrl'|'hocLogoUrl'|'secondaryLogoUrl'|'backQrUrl'|'coverProductImages'|'introProductImages'|'customPages', index = 0) => {
    if (!['image/png','image/webp','image/jpeg'].includes(file.type)) { setStatus('Choose a PNG, WebP, or JPEG image.'); return; }
    if (field === 'coverProductImages') {
      if (!['image/png', 'image/webp'].includes(file.type)) {
        setStatus('Front cover photos must be transparent PNG or WebP images.');
        return;
      }
      try {
        if (!(await hasTransparentPixels(file))) {
          setStatus('This front cover photo has no transparent pixels. Upload a cutout PNG or WebP.');
          return;
        }
      } catch {
        setStatus('Could not verify transparency. Choose a transparent PNG or WebP image.');
        return;
      }
    }
    setImageUploadBusy(true); setStatus('Uploading catalogue artwork…');
    try {
      let uploadFile=file;
      if(field==='canvasBackgroundUrl') {
        const bitmap=await createImageBitmap(file); const canvas=document.createElement('canvas'); canvas.width=CATALOGUE_PAGE_PIXEL_WIDTH; canvas.height=CATALOGUE_PAGE_PIXEL_HEIGHT;
        canvas.getContext('2d')!.drawImage(bitmap,0,0,bitmap.width,bitmap.height,0,0,canvas.width,canvas.height); bitmap.close();
        uploadFile=await new Promise<File>((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(new File([blob],'catalogue-canvas.jpg',{type:'image/jpeg'})):reject(new Error('Could not normalize the canvas image.')),'image/jpeg',0.9));
      }
      const dataUrl = await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Could not read this image.'));reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('Could not read this image.'));reader.readAsDataURL(uploadFile);});
      const response=await fetch('/api/catalogue-studio/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dataUrl})});
      const result=await response.json().catch(()=>({})); if(!response.ok) throw new Error(result.message||result.error||'Could not upload catalogue artwork.');
      if(field==='coverProductImages'||field==='introProductImages'){const list=[...designDraft[field]];list[index]=result.url;updateDesign({[field]:list} as Partial<CatalogueDesignSettings>);setStatus('Catalogue artwork uploaded. Save Master Design to keep it.');}
      else if(field==='customPages'&&activeCustomPage){const images=[...activeCustomPage.images];images[index]=result.url;updateDesign({customPages:designDraft.customPages.map(page=>page.id===activeCustomPage.id?{...page,images}:page)});setStatus('Custom page image uploaded. Save the page to keep it.');}
      else if(field==='canvasBackgroundUrl') {
        const nextDesign={...designDraft,canvasBackgroundUrl:result.url}; setDesignDraft(nextDesign);
        const saveResponse=await fetch('/api/catalogue-studio/overrides/_master',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({designSettings:nextDesign})});
        const saved=await saveResponse.json().catch(()=>({})); if(!saveResponse.ok) throw new Error(saved.message||'Canvas uploaded but could not save the master design.');
        setStatus('Master canvas saved and applied to all catalogue pages.');
      } else {updateDesign({[field]:result.url} as Partial<CatalogueDesignSettings>);setStatus('Catalogue artwork uploaded. Save Master Design to keep it.');}
    } catch(error) { setStatus(error instanceof Error?error.message:'Could not upload catalogue artwork.'); } finally { setImageUploadBusy(false); }
  };
  const replaceCopiedImage = async (file:File, elementId:string) => {
    if(!['image/png','image/webp','image/jpeg'].includes(file.type)){setStatus('Choose a PNG, WebP, or JPEG image.');return;}
    setImageUploadBusy(true);setStatus('Uploading replacement image…');
    try{const dataUrl=(await compressImageForUpload(file,{preset:'photo-4:3'})).dataUrl;const response=await fetch('/api/catalogue-studio/assets',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({dataUrl})});const result=await response.json().catch(()=>({}));if(!response.ok)throw new Error(result.message||'Could not upload replacement image.');updateDesign({customElements:designDraft.customElements.map(item=>item.id===elementId?{...item,src:result.url}:item)});setStatus('Replacement image uploaded. Save Master Design to keep it.');}
    catch(error){setStatus(error instanceof Error?error.message:'Could not upload replacement image.');}finally{setImageUploadBusy(false);}
  };
  const save = async (): Promise<boolean> => {
    if (!product) return false;
    setStatus('Saving catalogue overrides…');
    try {
      const submitted = JSON.stringify(activeDraft);
      const response = await fetch('/api/catalogue-studio/overrides/' + encodeURIComponent(product.id), {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: submitted
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not save catalogue overrides.');
      const savedOverride = result.override as CatalogueOverride | undefined;
      if (!savedOverride) throw new Error('The server did not confirm the saved product settings. Please retry.');
      const submittedKeys = Object.keys(JSON.parse(submitted) as Record<string, unknown>);
      const missingKeys = submittedKeys.filter(key => !Object.prototype.hasOwnProperty.call(savedOverride, key));
      if (missingKeys.length) throw new Error('The server did not confirm every product setting. Please retry the save.');
      setOverrides(value => ({ ...value, [product.id]: savedOverride }));
      setProductDrafts(value => ({ ...value, [product.id]: savedOverride }));
      setStatus('Draft saved.');
      return true;
    } catch (error) { setStatus(error instanceof Error ? error.message : 'Could not save catalogue overrides.'); return false; }
  };
  const saveDesign = async (): Promise<boolean> => {
    const submittedDesign = designDraft;
    setStatus('Saving page and master design settings…');
    try {
      const response = await fetch('/api/catalogue-studio/overrides/_master', { method:'PUT', headers:{'Content-Type':'application/json'}, body:JSON.stringify({designSettings:submittedDesign}) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || 'Could not save master design settings.');
      const savedDesign = result.override?.designSettings as CatalogueDesignSettings | undefined;
      const missingKeys = Object.keys(DEFAULT_CATALOGUE_DESIGN).filter(key => !savedDesign || !Object.prototype.hasOwnProperty.call(savedDesign, key));
      if (missingKeys.length) throw new Error('The server did not confirm every catalogue design setting. Please retry the save.');
      const normalizedDesign = { ...DEFAULT_CATALOGUE_DESIGN, ...savedDesign, componentLayouts:{...DEFAULT_CATALOGUE_DESIGN.componentLayouts, ...savedDesign.componentLayouts} };
      setDesignDraft(current => current === submittedDesign ? normalizedDesign : current);
      setStatus('Page and master design settings saved.');
      return true;
    } catch(error) { setStatus(error instanceof Error ? error.message : 'Could not save master design settings.'); return false; }
  };
  const saveActivePage = async () => {
    if (isProductPage && !(await save())) return;
    await saveDesign();
  };
  const movePage = (key: string, position: number) => {
    const current = pageKeys.filter(item => item !== key);
    const target = Math.max(0, Math.min(current.length, Math.floor(position) - 1));
    current.splice(target, 0, key);
    updateDesign({cataloguePageOrder:current});
  };
  const addCustomPage = () => {
    const id = `custom-${Date.now().toString(36)}`;
    const nextPages = [...designDraft.customPages, {id,title:'New Catalogue Page',body:'',images:['','','','']}];
    const nextOrder = [...pageKeys]; nextOrder.splice(Math.max(0,nextOrder.length-1),0,`custom:${id}`);
    setDesignDraft(value => ({...value,customPages:nextPages,cataloguePageOrder:nextOrder}));
    setActivePageKey(`custom:${id}`); setFullCatalogueMode(false);
  };
  const deleteSelectedUserElement = () => {
    if (!selectedUserElement) return;
    const id = selectedUserElement.id;
    setDesignDraft(value => {
      const componentLayouts = { ...value.componentLayouts };
      const layoutKey = `${catalogueLayoutScope(activeLayoutPageType, `layer_${id}`)}:layer_${id}`;
      delete componentLayouts[layoutKey];
      return { ...value, customElements: value.customElements.filter(item => item.id !== id), componentLayouts };
    });
    setSelectedComponents([]);
    setStatus('Selected copied element deleted. Save the page to keep this change.');
  };
  const updateCustomPage = (patch: Partial<NonNullable<typeof activeCustomPage>>) => {
    if (!activeCustomPage) return;
    updateDesign({customPages:designDraft.customPages.map(page => page.id === activeCustomPage.id ? {...page,...patch} : page)});
  };
  const handleDesignPointerDown = (event: React.PointerEvent<HTMLElement>) => {
    if (!designMode) return;
    const target=(event.target as HTMLElement).closest<HTMLElement>('[data-catalogue-edit]');
    const page=target?.closest<HTMLElement>('[data-catalogue-page]');
    if(!target||!page) return;
    const pageType=page.dataset.cataloguePage||'custom';
    const component=target.dataset.catalogueEdit||'';
    const productId=page.dataset.catalogueProductId || activeProductId;
    const local=isProductLocalLayout(pageType,component);
    const key=local?component:`${catalogueLayoutScope(pageType,component)}:${component}`;
    const toggleSelection=multiSelectMode||event.ctrlKey||event.metaKey||event.shiftKey;
    setSelectedComponents(previous=>toggleSelection
      ? previous.includes(component)?previous.filter(item=>item!==component):[...previous,component]
      : previous.includes(component)?previous:[component]);
    if (component.startsWith('coverProductImage-')) {
      event.preventDefault();
      dragRef.current = null;
      return;
    }
    if (component === 'mainImage' || /^additionalImage-[12]$/.test(component)) {
      event.preventDefault();
      dragRef.current = null;
      return;
    }
    if(target.dataset.catalogueText==='true'&&activeLayoutKey===key&&selectedComponents.length<=1&&!toggleSelection) return;
    historyRef.current.begin(editorSnapshotRef.current);
    const bounds=page.getBoundingClientRect();
    const selected=toggleSelection
      ? (selectedComponents.includes(component)?selectedComponents.filter(item=>item!==component):[...selectedComponents,component])
      : selectedComponents.includes(component)?selectedComponents:[component];
    dragRef.current={items:selected.map(item=>{
      const itemLocal=isProductLocalLayout(pageType,item);
      const itemKey=itemLocal?item:`${catalogueLayoutScope(pageType,item)}:${item}`;
      const layout=itemLocal?activeDraft.componentLayouts?.[itemKey]:designDraft.componentLayouts[itemKey];
      return {component:item,productId:itemLocal?productId:'',local:itemLocal,key:itemKey,layout:{...(layout||{x:0,y:0,scale:1,fontSize:0})}};
    }),startX:event.clientX,startY:event.clientY,pageWidth:bounds.width};
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Pointer capture is optional on older mobile browsers. */ }
  };
  const handleDesignPointerMove = (event: React.PointerEvent<HTMLElement>) => {
    const drag=dragRef.current; if(!designMode||!drag) return;
    const dx=(event.clientX-drag.startX)*210/drag.pageWidth,dy=(event.clientY-drag.startY)*210/drag.pageWidth;
    const shared=drag.items.filter(item=>!item.local);
    if(shared.length) setDesignDraft(value=>({...value,componentLayouts:{...value.componentLayouts,...Object.fromEntries(shared.map(item=>[item.key,{...item.layout,x:item.layout.x+dx,y:item.layout.y+dy}]))}}));
    const local=drag.items.filter(item=>item.local&&item.productId);
    if(local.length) setProductDrafts(value=>{
      const next={...value};
      const grouped=new Map<string,typeof local>();
      local.forEach(item=>grouped.set(item.productId,[...(grouped.get(item.productId)||[]),item]));
      grouped.forEach((items,id)=>{
        const draft=resolveCatalogueDraft(id,value,overrides);
        const componentLayouts={...(draft.componentLayouts||{})};
        items.forEach(item=>{componentLayouts[item.key]={...item.layout,x:item.layout.x+dx,y:item.layout.y+dy};});
        next[id]={...draft,componentLayouts};
      });
      return next;
    });
  };
  const handleDesignPointerUp = () => { dragRef.current=null; historyRef.current.end(); refreshHistoryAvailability(); };
  const handleDesignSelect = (event: React.MouseEvent<HTMLElement>) => {
    if(!designMode) return;
    const target=(event.target as HTMLElement).closest<HTMLElement>('[data-catalogue-edit]');
    const page=target?.closest<HTMLElement>('[data-catalogue-page]');
    if(!target||!page) return;
    const type=page.dataset.cataloguePage||'custom';
    const component=target.dataset.catalogueEdit||'';
    if(target.dataset.catalogueText==='true'&&selectedComponents.length<=1&&!multiSelectMode) setTimeout(()=>target.focus(),0);
    if(type==='product'&&activeProductId)setCurrentId(activeProductId);
  };
  const snapshotSelectedElement = (): CatalogueUserElement | null => {
    const page = previewRef.current?.querySelector<HTMLElement>('[data-catalogue-page]');
    const selected = Array.from(page?.querySelectorAll<HTMLElement>('[data-catalogue-edit]') || []).find(element=>element.dataset.catalogueEdit===selectedComponent);
    if(!page||!selected) return null;
    const pageBounds=page.getBoundingClientRect(), bounds=selected.getBoundingClientRect();
    if(!pageBounds.width||!bounds.width||!bounds.height) return null;
    const image=selected instanceof HTMLImageElement?selected:selected.querySelector('img');
    const rows=Array.from(selected.querySelectorAll('tr')).map(row=>Array.from(row.querySelectorAll('th,td')).map(cell=>(cell.textContent||'').trim()).slice(0,12)).filter(row=>row.length).slice(0,20);
    const kind:CatalogueUserElement['kind']=image?'image':rows.length?'table':selected.classList.contains('cs-ribbon')||selected.classList.contains('cs-contact-ribbon')?'ribbon':'text';
    const rgb=getComputedStyle(selected).color.match(/\d+/g)?.slice(0,3).map(Number);
    const color=rgb?.length===3?'#'+rgb.map(channel=>channel.toString(16).padStart(2,'0')).join('').toUpperCase():'#173C5C';
    return {id:crypto.randomUUID().replace(/-/g,''),pageKey:activePageKey,kind,content:(selected.innerText||selected.textContent||'').trim().slice(0,3000),...(image?{src:image.currentSrc||image.src}:{}),...(rows.length?{cells:rows}:{}),x:(bounds.left-pageBounds.left)/(pageBounds.width/210),y:(bounds.top-pageBounds.top)/(pageBounds.width/210),width:bounds.width/(pageBounds.width/210),height:bounds.height/(pageBounds.width/210),color,backgroundColor:'#DCEBFA'};
  };
  const addCopiedElement = (item:CatalogueUserElement, offset:number) => {
    const copy={...item,id:crypto.randomUUID().replace(/-/g,''),pageKey:activePageKey,x:item.x+offset,y:item.y+offset};
    const layoutKey=`${catalogueLayoutScope(activeLayoutPageType,`layer_${copy.id}`)}:layer_${copy.id}`;
    updateDesign({customElements:[...designDraft.customElements,copy],componentLayouts:{...designDraft.componentLayouts,[layoutKey]:{...selectedLayout}}});
    setSelectedComponents([`layer_${copy.id}`]);
    setStatus('Element duplicated on this page. Save Master Design to keep it.');
  };
  const handleEditableTextBlur = (event: React.FocusEvent<HTMLElement>) => {
    if(!designMode) return;
    const target=(event.target as HTMLElement).closest<HTMLElement>('[data-catalogue-text="true"][data-catalogue-edit]');
    const page=target?.closest<HTMLElement>('[data-catalogue-page]');
    if(!target||!page) return;
    const value=(target.innerText||target.textContent||'').trim();
    const type=page.dataset.cataloguePage||'';
    const key=target.dataset.catalogueEdit||'';
    if(key.startsWith('layer_')) updateDesign({customElements:designDraft.customElements.map(item=>item.id===key.slice(6)?{...item,content:value}:item)});
    const designFields: Record<string, keyof CatalogueDesignSettings> = type==='cover' ? {title:'coverTitle',subtitle:'coverSubtitle',introduction:'coverIntroduction'}
      : type==='introduction' ? {title:'introTitle',summary:'introSummary',hocText:'hocIntroduction',lactoText:'lactoIntroduction',approachText:'approachText'}
        : type==='back' ? {title:'backThankYou',message:'backMessage',contactTitle:'backTitle',address:'companyAddress',phone:'companyPhone',email:'companyEmail',website:'companyWebsite'} : {};
    const designField=designFields[key];
    if(key==='footerWebsite') setDesignDraft(current=>({...current,companyWebsite:normalizeCatalogueWebsite(value)}));
    else if(designField) setDesignDraft(current=>({...current,[designField]:value}));
    else if(type==='product'&&key==='title') update({title:value});
    else if(type==='product'&&key==='category') update({categoryName:value});
    else if(type==='product'&&/^([a-z]+)Title$/.test(key)) { const [,label]=key.match(/^([a-z]+)Title$/)!; const labelKey=label==='specifications'?'specifications':label==='features'?'features':label==='variants'?'variants':label==='cct'?'cct':''; if(labelKey) update({sectionLabels:{...(activeDraft.sectionLabels||{}),[labelKey]:value}}); }
    else if(type==='product'&&key==='model') update({modelNumber:value.replace(/^Model\s*:\s*/i,'')});
    else if(type==='custom'&&activeCustomPage&&key==='title') updateCustomPage({title:value});
    else if(type==='custom'&&activeCustomPage&&key==='body') updateCustomPage({body:value});
  };
  const saveBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 30000);
  };
function prepareCataloguePageForExport(source: HTMLElement): HTMLElement {
  const page = source.cloneNode(true) as HTMLElement;
  page.setAttribute('data-catalogue-export', 'true');
  // Layout overrides are emitted by CatalogueLayoutStyles on the live page.
  // Exclude the cloned page itself so they are not applied a second time after
  // their computed transforms have been copied inline from the exact preview.
  const cataloguePages = page.matches('.cs-page')
    ? [page]
    : Array.from(page.querySelectorAll<HTMLElement>('.cs-page'));
  cataloguePages.forEach(cataloguePage => cataloguePage.setAttribute('data-catalogue-export', 'true'));
  const sourceElements: Element[] = [source, ...Array.from(source.querySelectorAll('*'))];
  const exportElements: Element[] = [page, ...Array.from(page.querySelectorAll('*'))];
  sourceElements.forEach((element, index) => {
    const computed = window.getComputedStyle(element);
    const exportElement = exportElements[index] as HTMLElement;
    for (const property of Array.from(computed)) {
      const value = computed.getPropertyValue(property);
      if (value) exportElement.style.setProperty(property, value, 'important');
    }
  });
  return page;
}

  const exportRenderedPages = async (includeAllProducts: boolean) => {
    const root = document.querySelector('.cs-export-preview-root') as HTMLElement | null;
    if (!root) { setStatus('The catalogue pages are not ready. Please try again.'); return; }
    const temporaryExportNodes: HTMLElement[] = [];
    try {
      await new Promise<void>(resolve => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
      try { await document.fonts.ready; } catch { /* Continue when the browser does not expose font readiness. */ }
      await Promise.all(Array.from(root.querySelectorAll('img')).map(image => image.decode().catch(() => undefined)));
      // The export tree uses the same React page component and saved database
      // state as the visible preview, at the page's native 3:4 CSS dimensions.
      // Capture it for both single-page JPG and full-catalogue PDF so mobile
      // preview scaling can never change the exported layout.
      const cataloguePageFrames = Array.from(root.querySelectorAll<HTMLElement>('.cs-preview-export-frame'));
      const pageNodes = includeAllProducts ? cataloguePageFrames : cataloguePageFrames.slice(0, 1);
      if (!pageNodes.length) throw new Error('No catalogue pages are available to export.');
      const format = getCatalogueExportFormat(pageNodes.length, includeAllProducts);
      const activeFilename = activeProductData?.modelNumber || activeProductData?.title || activePageKey.replace(/[^a-z0-9-]+/gi,'-');
      const filename = (includeAllProducts ? 'HOC-Light-Full-Catalogue' : activeFilename).replace(/[^a-z0-9-]+/gi,'-');
      const pdf = format === 'pdf' ? await PDFDocument.create() : null;
      let singleJpeg: Blob | null = null;
      for (let index = 0; index < pageNodes.length; index++) {
        setStatus(`Rendering page ${index + 1} of ${pageNodes.length} at 3000 × 4000…`);
        const sourcePage = pageNodes[index];
        const pageNode = prepareCataloguePageForExport(sourcePage);
        const exportFrame = sourcePage.parentElement;
        if (!exportFrame) throw new Error('The selected catalogue page is not attached to the export canvas.');
        exportFrame.appendChild(pageNode);
        temporaryExportNodes.push(pageNode);
        await document.fonts.ready;
        const pageStyle = window.getComputedStyle(pageNode);
        const width = Number.parseFloat(pageStyle.width);
        const height = Number.parseFloat(pageStyle.height);
        if (!width || !height) throw new Error('The selected catalogue page has no renderable size.');
        let renderedCanvas: HTMLCanvasElement;
        try {
          // Use the same CSS serialization path as the visible preview. Keeping
          // layout rules in document.head prevents transformed styles from being
          // cloned into and applied twice within the exported page.
          renderedCanvas = await toCanvas(pageNode, {
            canvasWidth: CATALOGUE_PAGE_PIXEL_WIDTH,
            canvasHeight: CATALOGUE_PAGE_PIXEL_HEIGHT,
            pixelRatio: 1,
            cacheBust: true,
            backgroundColor: '#ffffff'
          });
        } catch {
          // Keep a native-canvas fallback for browsers that cannot serialize
          // a page's CSS or embedded image assets.
          renderedCanvas = await html2canvas(pageNode, {
            backgroundColor: '#ffffff',
            width,
            height,
            scale: CATALOGUE_PAGE_PIXEL_WIDTH / width,
            windowWidth: Math.max(window.innerWidth, width),
            windowHeight: Math.max(window.innerHeight, height),
            scrollX: 0,
            scrollY: 0,
            useCORS: true,
            allowTaint: false,
            removeContainer: true
          });
        }
        if (!hasCatalogueArtwork(renderedCanvas)) {
          throw new Error('The browser renderer returned a blank page.');
        }
        const canvas = normalizeCatalogueCanvas(renderedCanvas);
        pageNode.remove();
        const jpegBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Could not encode the rendered page.')), 'image/jpeg', 0.94);
        });
        if (format === 'jpeg') {
          singleJpeg = jpegBlob;
        } else if (pdf) {
          const imageBytes = new Uint8Array(await jpegBlob.arrayBuffer());
          const embedded = await pdf.embedJpg(imageBytes);
          const page = pdf.addPage([CATALOGUE_PDF_PAGE_WIDTH_PT, CATALOGUE_PDF_PAGE_HEIGHT_PT]);
          page.drawImage(embedded, {x:0,y:0,width:CATALOGUE_PDF_PAGE_WIDTH_PT,height:CATALOGUE_PDF_PAGE_HEIGHT_PT});
        }
        canvas.width = 1;
        canvas.height = 1;
      }
      if (format === 'jpeg' && singleJpeg) saveBlob(singleJpeg, filename + '.jpg');
      else if (pdf) { const pdfBytes = await pdf.save(); const pdfBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer; saveBlob(new Blob([pdfBuffer], {type:'application/pdf'}), filename + '.pdf'); }
      setStatus(format === 'jpeg' ? `Current page JPEG downloaded at 3000 × 4000 (${Math.round((singleJpeg?.size || 0)/1024)} KB).` : `PDF downloaded with ${pageNodes.length} compressed 3:4 pages at 3000 × 4000 each.`);
    } catch (error) {
      setStatus(error instanceof Error ? 'Export failed: ' + error.message : 'Catalogue export failed.');
    } finally {
      temporaryExportNodes.forEach(node => node.remove());
      root.querySelectorAll<HTMLElement>('.cs-page[data-catalogue-export="true"]').forEach(page => page.remove());
    }
  };
  const exportCurrent = () => { setFullCatalogueMode(false); setStatus('Preparing the current page JPEG…'); window.setTimeout(() => void exportRenderedPages(false), 120); };
  const exportFullCatalogue = () => { setFullCatalogueMode(true); setStatus('Preparing all ordered catalogue pages…'); window.setTimeout(() => void exportRenderedPages(true), 180); };
  const specsText = (data?.specifications || []).map(row => row.name + ' | ' + row.value).join('\n');
  const featuresText = (data?.features || []).join('\n');

  useEffect(() => {
    const closeMenus = (event: PointerEvent) => {
      const activeMenu = (event.target as HTMLElement).closest('details');
      document.querySelectorAll<HTMLDetailsElement>('.cs-studio details[open]').forEach(menu => {
        if (menu !== activeMenu) menu.open = false;
      });
    };
    document.addEventListener('pointerdown', closeMenus);
    return () => document.removeEventListener('pointerdown', closeMenus);
  }, []);

  if (!products.length) return <div className="cs-studio"><div className="cs-warning">Product data is not available yet. Catalogue Studio reads the existing authenticated product catalogue.</div></div>;
  return <div className="cs-studio">
    {createPortal(<div className="cs-export-preview-root" aria-hidden="true">{cataloguePages.map((page,index)=><div className="cs-preview-export-frame" key={index}><div className="cs-preview-scaled-page">{page}</div></div>)}</div>, document.body)}
    <div className="cs-head"><div><h1>Catalogue Studio</h1><p>Build reference-based, price-free 3:4 product catalogue pages.</p></div>
      <div className="cs-head-actions">
      <button ref={settingsButtonRef} type="button" className="cs-icon-btn cs-settings-trigger" aria-label="Open catalogue settings" title="Catalogue settings" aria-haspopup="dialog" aria-expanded={settingsOpen} onClick={()=>setSettingsOpen(value=>!value)}><Settings2 size={18}/></button>
      <details className="cs-command-menu"><summary className="cs-btn" aria-label="Catalogue commands"><MoreHorizontal size={19}/><span>Menu</span></summary><div className="cs-command-list" role="menu">
        <button type="button" role="menuitem" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');setDesignMode(value=>!value);setSelectedComponents([]);}}>{designMode?'Exit design mode':'Edit design'}</button>
        <button type="button" role="menuitem" aria-label="Save current page" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');saveActivePage();}}><Save size={16}/>Save current page</button>
        <button type="button" role="menuitem" aria-label="Download current page as JPG" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');exportCurrent();}}><Download size={16}/>Download page JPG</button>
        <button type="button" role="menuitem" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');exportFullCatalogue();}}><Download size={16}/>Download full catalogue PDF</button>
        <div className="cs-command-pages" aria-label="Catalogue pages">{pageKeys.map((key,index)=>{const p=key.startsWith('product:')?products.find(item=>item.id===key.slice(8)):undefined;const custom=key.startsWith('custom:')?designDraft.customPages.find(item=>`custom:${item.id}`===key):undefined;const label=key==='front-cover'?'Front cover':key==='introduction'?'Introduction page':key==='back-cover'?'Back cover':p?`${p.modelNumber} · ${p.name}`:custom?.title||'Custom page';const isHidden=designDraft.hiddenCataloguePages.includes(key);return <div key={key} className={key===activePageKey?'active':''}><button type="button" className="cs-command-page-select" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');setSelectedComponents([]);setActivePageKey(key);setFullCatalogueMode(false);if(p)setCurrentId(p.id);}}><span>{String(index+1).padStart(2,'0')} · {label}</span></button><input aria-label={`Page number for ${label}`} type="number" min="1" max={pageKeys.length} value={index+1} onChange={event=>movePage(key,Number(event.target.value))}/><button type="button" className="cs-page-visibility" aria-label={`${isHidden?'Include':'Exclude'} ${label} ${isHidden?'in':'from'} full catalogue`} aria-pressed={!isHidden} onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');updateDesign({hiddenCataloguePages:isHidden?designDraft.hiddenCataloguePages.filter(item=>item!==key):[...designDraft.hiddenCataloguePages,key]});}}>{isHidden?<EyeOff size={16}/>:<Eye size={16}/>}</button></div>;})}<button type="button" className="cs-command-add-page" onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');addCustomPage();}}><span aria-hidden="true">＋</span>Add another page</button></div>
      </div></details>
      </div>
    </div>
    <div className={'cs-workspace'+(designMode?' is-designing':' is-viewing')}>
      <aside className={'cs-editor'+(designMode?'':' is-idle')} data-theme-surface-level="3" onFocusCapture={beginEditorControlChange} onBlurCapture={endEditorControlChange} onPointerDownCapture={beginEditorControlChange} onPointerUpCapture={endEditorControlChange} onPointerCancelCapture={endEditorControlChange}>
        {designMode && <div className="cs-mobile-edit-tools" aria-label="Catalogue controls">
          <button type="button" className="cs-icon-btn" aria-label="Undo last change" title="Undo" disabled={!historyAvailability.canUndo} onClick={undoLastChange}><Undo2 size={18}/></button>
          <button type="button" className="cs-icon-btn" aria-label="Redo last undone change" title="Redo" disabled={!historyAvailability.canRedo} onClick={redoLastChange}><Redo2 size={18}/></button>
          <button type="button" className={multiSelectMode?'cs-icon-btn active':'cs-icon-btn'} aria-label="Toggle multi-select" aria-pressed={multiSelectMode} title="Multi-select" onClick={()=>setMultiSelectMode(value=>!value)}><Layers size={18}/></button>
          {selectedComponent && <>
            <div className="cs-direction-pad" role="group" aria-label="Move selected component">
              <button type="button" aria-label="Move up" onClick={()=>adjustSelectedLayout('y',-1)}>↑</button><button type="button" aria-label="Move left" onClick={()=>adjustSelectedLayout('x',-1)}>←</button><span className="cs-direction-pad-hub" aria-hidden="true"/><button type="button" aria-label="Move right" onClick={()=>adjustSelectedLayout('x',1)}>→</button><button type="button" aria-label="Move down" onClick={()=>adjustSelectedLayout('y',1)}>↓</button>
            </div>
            <div className="cs-compact-adjust" role="group" aria-label="Resize selected component">
              <button type="button" aria-label="Zoom out selected component" onClick={()=>adjustSelectedLayout('scale',-0.05)}><ZoomOut size={17}/></button><button type="button" aria-label="Zoom in selected component" onClick={()=>adjustSelectedLayout('scale',0.05)}><ZoomIn size={17}/></button>
              {selectedElementIsText ? <><button type="button" aria-label="Decrease text size" onClick={()=>adjustSelectedLayout('fontSize',-1)}>A−</button><button type="button" aria-label="Increase text size" onClick={()=>adjustSelectedLayout('fontSize',1)}>A+</button></> : null}
            </div>
            <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Selected element rotation and opacity" title="Rotation and opacity"><SlidersHorizontal size={17}/></summary><div className="cs-tool-popover-panel cs-transform-popover"><label>Rotation · {Math.round(selectedLayout.rotation || 0)}°<input aria-label="Selected component rotation" type="range" min="-180" max="180" step="1" value={selectedLayout.rotation || 0} onChange={event=>updateSelectedLayout({rotation:Number(event.target.value)})}/></label><label>Opacity · {Math.round((selectedLayout.opacity ?? 1)*100)}%<input aria-label="Selected component opacity" type="range" min="0" max="1" step="0.05" value={selectedLayout.opacity ?? 1} onChange={event=>updateSelectedLayout({opacity:Number(event.target.value)})}/></label></div></details>
            {selectedElementIsText && <>
              <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Choose font style" title="Font style"><Type size={17}/></summary><div className="cs-tool-popover-panel cs-font-popover"><strong>Font style</strong><small>Preview: {selectedTextSample}</small><div className="cs-font-options">{CATALOGUE_FONT_OPTIONS.map(font=><button type="button" key={font.value} className={selectedLayout.fontFamily===font.value?'active':''} style={{fontFamily:font.value}} onPointerEnter={()=>loadCatalogueFont(font.value)} onClick={event=>{loadCatalogueFont(font.value);updateSelectedLayout({fontFamily:font.value});event.currentTarget.closest('details')?.removeAttribute('open');}}><span>{font.label}</span><small style={{fontFamily:font.value}}>{selectedTextSample}</small></button>)}</div></div></details>
              <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Text weight and style" title="Bold, italic and underline"><Bold size={17}/></summary><div className="cs-tool-popover-panel cs-format-popover"><button type="button" aria-pressed={Boolean(selectedLayout.bold)} className={selectedLayout.bold?'active':''} onClick={()=>updateSelectedLayout({bold:!selectedLayout.bold})}><Bold size={17}/>Bold</button><button type="button" aria-pressed={Boolean(selectedLayout.italic)} className={selectedLayout.italic?'active':''} onClick={()=>updateSelectedLayout({italic:!selectedLayout.italic})}><Italic size={17}/>Italic</button><button type="button" aria-pressed={Boolean(selectedLayout.underline)} className={selectedLayout.underline?'active':''} onClick={()=>updateSelectedLayout({underline:!selectedLayout.underline})}><Underline size={17}/>Underline</button></div></details>
              <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Text alignment" title="Text alignment">{selectedLayout.textAlign==='center'?<AlignCenter size={17}/>:selectedLayout.textAlign==='right'?<AlignRight size={17}/>:<AlignLeft size={17}/>}</summary><div className="cs-tool-popover-panel cs-format-popover" role="group" aria-label="Text alignment choices"><button type="button" aria-pressed={(selectedLayout.textAlign||'left')==='left'} onClick={()=>updateSelectedLayout({textAlign:'left'})}><AlignLeft size={17}/>Left</button><button type="button" aria-pressed={selectedLayout.textAlign==='center'} onClick={()=>updateSelectedLayout({textAlign:'center'})}><AlignCenter size={17}/>Center</button><button type="button" aria-pressed={selectedLayout.textAlign==='right'} onClick={()=>updateSelectedLayout({textAlign:'right'})}><AlignRight size={17}/>Right</button></div></details>
              <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Text colour" title="Text colour"><Palette size={17}/></summary><div className="cs-tool-popover-panel cs-color-popover"><ThemeColorControl label="Selected text colour" value={activeLayoutPageType==='cover'&&selectedComponent==='title'?designDraft.coverTitleColor:selectedLayout.color||'#173c5c'} onChange={value=>activeLayoutPageType==='cover'&&selectedComponent==='title'?updateDesign({coverTitleColor:value,coverTitleUseGradient:false}):updateSelectedLayout({color:value})}/></div></details>
              <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Text shadow and outline" title="Shadow and outline"><span className="cs-outline-icon">A</span></summary><div className="cs-tool-popover-panel cs-transform-popover"><strong>Text shadow and outline</strong>{activeLayoutPageType==='cover'&&selectedComponent==='title'?<><ThemeColorControl label="Outline colour" value={designDraft.coverTitleOutlineColor} onChange={value=>updateDesign({coverTitleOutlineColor:value})}/><label>Outline width · {designDraft.coverTitleOutlineWidth.toFixed(1)} px<input aria-label="Title outline width in toolbar" type="range" min="0" max="3" step="0.1" value={designDraft.coverTitleOutlineWidth} onChange={event=>updateDesign({coverTitleOutlineWidth:Number(event.target.value)})}/></label><ThemeColorControl label="Shadow colour" value={designDraft.coverTitleShadowColor} onChange={value=>updateDesign({coverTitleShadowColor:value,coverTitleShadowEnabled:true})}/><label>Shadow darkness · {Math.round(designDraft.coverTitleShadowOpacity*100)}%<input aria-label="Title shadow darkness in toolbar" type="range" min="0" max="1" step="0.01" value={designDraft.coverTitleShadowOpacity} onChange={event=>updateDesign({coverTitleShadowOpacity:Number(event.target.value),coverTitleShadowEnabled:true})}/></label><label>Shadow blur · {designDraft.coverTitleShadowBlur} px<input aria-label="Title shadow blur in toolbar" type="range" min="0" max="12" step="0.5" value={designDraft.coverTitleShadowBlur} onChange={event=>updateDesign({coverTitleShadowBlur:Number(event.target.value),coverTitleShadowEnabled:true})}/></label><label>Shadow horizontal · {designDraft.coverTitleShadowOffsetX} px<input aria-label="Title shadow horizontal offset in toolbar" type="range" min="-12" max="12" step="0.5" value={designDraft.coverTitleShadowOffsetX} onChange={event=>updateDesign({coverTitleShadowOffsetX:Number(event.target.value),coverTitleShadowEnabled:true})}/></label><label>Shadow vertical · {designDraft.coverTitleShadowOffsetY} px<input aria-label="Title shadow vertical offset in toolbar" type="range" min="-12" max="12" step="0.5" value={designDraft.coverTitleShadowOffsetY} onChange={event=>updateDesign({coverTitleShadowOffsetY:Number(event.target.value),coverTitleShadowEnabled:true})}/></label></>:<><ThemeColorControl label="Outline colour" value={selectedLayout.textOutlineColor||'#FFFFFF'} onChange={value=>updateSelectedLayout({textOutlineColor:value})}/><label>Outline width · {selectedLayout.textOutlineWidth||0} px<input aria-label="Selected text outline width" type="range" min="0" max="8" step="0.5" value={selectedLayout.textOutlineWidth||0} onChange={event=>updateSelectedLayout({textOutlineWidth:Number(event.target.value)})}/></label><ThemeColorControl label="Shadow colour" value={selectedLayout.textShadowColor||'#173C5C'} onChange={value=>updateSelectedLayout({textShadowColor:value})}/><label>Shadow darkness · {Math.round((selectedLayout.textShadowOpacity??0.6)*100)}%<input aria-label="Selected text shadow opacity" type="range" min="0" max="1" step="0.05" value={selectedLayout.textShadowOpacity??0.6} onChange={event=>updateSelectedLayout({textShadowOpacity:Number(event.target.value)})}/></label><label>Shadow blur · {selectedLayout.textShadowBlur||0} px<input aria-label="Selected text shadow blur" type="range" min="0" max="24" step="1" value={selectedLayout.textShadowBlur||0} onChange={event=>updateSelectedLayout({textShadowBlur:Number(event.target.value)})}/></label><label>Shadow horizontal · {selectedLayout.textShadowOffsetX||0} px<input aria-label="Selected text shadow horizontal offset" type="range" min="-24" max="24" step="1" value={selectedLayout.textShadowOffsetX||0} onChange={event=>updateSelectedLayout({textShadowOffsetX:Number(event.target.value)})}/></label><label>Shadow vertical · {selectedLayout.textShadowOffsetY??2} px<input aria-label="Selected text shadow vertical offset" type="range" min="-24" max="24" step="1" value={selectedLayout.textShadowOffsetY??2} onChange={event=>updateSelectedLayout({textShadowOffsetY:Number(event.target.value)})}/></label></>}</div></details>
            </>}
            {selectedElementIsRibbon && <details className="cs-tool-popover"><summary className="cs-icon-btn" aria-label="Ribbon colour" title="Ribbon colour"><Palette size={17}/></summary><div className="cs-tool-popover-panel cs-color-popover cs-ribbon-popover"><strong>Ribbon colour</strong><ThemeColorControl label="New ribbon colour" value={ribbonColorDraft} onChange={setRibbonColorDraft}/><div className="cs-ribbon-apply-actions"><button type="button" className="cs-btn" onClick={()=>{updateSelectedLayout({backgroundColor:ribbonColorDraft});setStatus('Ribbon colour applied to this ribbon. Save the page to keep it.');}}>Current ribbon</button><button type="button" className="cs-btn cs-btn-primary" onClick={()=>{updateDesign({ribbonGradientStart:ribbonColorDraft,ribbonGradientEnd:ribbonColorDraft});setStatus('Ribbon colour applied throughout the catalogue. Save the master design to keep it.');}}>All ribbons</button></div></div></details>}
            <button type="button" className="cs-icon-btn" title="Copy selected element" aria-label="Copy selected element" onClick={()=>{const item=snapshotSelectedElement();if(item){setElementClipboard(item);setStatus('Element copied. Use Paste or Duplicate to add it to a page.');}else setStatus('Select a visible element to copy.');}}><Copy size={16}/></button>
            <button type="button" className="cs-icon-btn" title="Paste copied element" aria-label="Paste copied element" disabled={!elementClipboard} onClick={()=>elementClipboard&&addCopiedElement(elementClipboard,5)}><ClipboardPaste size={16}/></button>
            <button type="button" className="cs-icon-btn" title="Duplicate selected element" aria-label="Duplicate selected element" onClick={()=>{const item=snapshotSelectedElement();if(item)addCopiedElement(item,5);else setStatus('Select a visible element to duplicate.');}}><Layers size={16}/></button>
            <button type="button" className="cs-icon-btn" title="Delete selected copied element" aria-label="Delete selected copied element" disabled={!selectedUserElement} onClick={deleteSelectedUserElement}><Trash2 size={16}/></button>
            {canReplaceSelected && <label className="cs-icon-btn cs-replace-trigger" title="Replace selected image" aria-label="Replace selected image"><Image size={16}/><input className="cs-replace-input" type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';if(!file)return;const component=selectedComponent;if(selectedUserElement)void replaceCopiedImage(file,selectedUserElement.id);else if(selectedLogoField)void uploadDesignImage(file,selectedLogoField);else if(component==='canvas')void uploadDesignImage(file,'canvasBackgroundUrl');else if(component==='scene')void uploadDesignImage(file,'coverHeroImageUrl');else if(/^coverProduct(?:Image)?-[0-4]$/.test(component))void uploadDesignImage(file,'coverProductImages',Number(component.slice(-1)));else if(/^(hoc|lacto)Photo-[0-3]$/.test(component)){const [,brand,indexText]=component.match(/^(hoc|lacto)Photo-([0-3])$/)!;void uploadDesignImage(file,'introProductImages',Number(indexText)+(brand==='lacto'?4:0));}else if(component==='qr')void uploadDesignImage(file,'backQrUrl');else if(component==='mainPhoto'||component==='mainImage')void uploadCatalogueImage(file,'main');else if(/^extraPhoto-[12]$/.test(component)||/^additionalImage-[12]$/.test(component))void uploadCatalogueImage(file,'additional',Number(component.slice(-1))-1);}}/></label>}
          </>}
          <button type="button" className="cs-btn cs-btn-primary cs-dock-save" onClick={saveActivePage}><Save size={16}/><span>Save</span></button>
        </div>}
        <div ref={settingsPanelRef} className={'cs-editor-settings'+(settingsOpen?' is-open':'')} role="dialog" aria-label="Catalogue settings">
          <header className="cs-settings-dialog-head"><strong>{designMode && selectedComponent ? 'Selected item settings' : 'Catalogue settings'}</strong><button type="button" className="cs-icon-btn" aria-label="Close settings" onClick={()=>setSettingsOpen(false)}><X size={18}/></button></header>
          <div className="cs-editor-settings-content">
        <div className="cs-picker"><Search size={16}/><input aria-label="Search pages and products" placeholder="Search pages or products" value={query} onChange={event => setQuery(event.target.value)}/></div>
        <div className="cs-master-canvas-upload"><b>Master canvas · 3000 × 4000</b><button className="cs-btn" type="button" onClick={()=>{setSelectedComponents(['canvas']);setDesignMode(true);}}>Select canvas</button><small>Canvas edits apply consistently to every page.</small></div>
        {designMode && <section className="cs-off-canvas-list" aria-label="Off-page catalogue elements">
          <b>Off-page elements</b>
          <small>{offCanvasElements.length ? 'These selected-page elements extend beyond the canvas. Reset placement to bring one back inside.' : 'No editable elements are outside this page.'}</small>
          {offCanvasElements.map(item => <div key={item.component}>
            <span><strong>{item.component.replace(/([A-Z])/g,' $1')}</strong><small>Outside: {item.overflow}</small></span>
            <button type="button" className="cs-btn" onClick={()=>recoverOffCanvasElement(item.component)}>Bring into page</button>
          </div>)}
        </section>}
        {designMode && <section className="cs-custom-editor cs-ribbon-style-controls" aria-label="Catalogue ribbon colours">
          <h3>All ribbon colours</h3>
          <ThemeColorControl label="Ribbon gradient start" value={designDraft.ribbonGradientStart} onChange={value=>updateDesign({ribbonGradientStart:value})}/>
          <ThemeColorControl label="Ribbon gradient end" value={designDraft.ribbonGradientEnd} onChange={value=>updateDesign({ribbonGradientEnd:value})}/>
          <button type="button" className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Ribbon Colours</button>
        </section>}
        {designMode && selectedComponent && !selectedComponent.startsWith('coverProductImage-') && !selectedImageKey && <div className="cs-component-controls">
          <b>{selectedComponents.length>1?`${selectedComponents.length} components selected`:`Selected: ${selectedComponent}`}</b>
          <div className="cs-component-axis"><label>Left / right (mm)<input type="number" min="-2000" max="2000" step="1" value={Math.round(selectedLayout.x)} onChange={event=>updateSelectedLayout({x:Number(event.target.value)})}/></label><label>Up / down (mm)<input type="number" min="-2000" max="2000" step="1" value={Math.round(selectedLayout.y)} onChange={event=>updateSelectedLayout({y:Number(event.target.value)})}/></label></div>
          <label>Zoom · {Math.round(selectedLayout.scale*100)}%</label><input type="range" min="0.25" max="3" step="0.05" value={selectedLayout.scale} onChange={event=>updateSelectedLayout({scale:Number(event.target.value)})}/>
          <small>Position and size settings apply to the selected element.</small>
        </div>}
        {designMode && selectedComponent==='canvas' && <div className="cs-custom-editor" aria-label="Master canvas controls"><b>Master canvas · all pages</b><label>Replace background artwork</label><input aria-label="Replace master canvas artwork" type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'canvasBackgroundUrl');event.currentTarget.value='';}}/><small>Move, scale, rotate and change opacity with the selected-element controls; the saved canvas is shared by every page.</small><button type="button" className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save canvas</button></div>}
        {designMode && activeLayoutPageType==='cover' && selectedComponent==='title' && <section className="cs-custom-editor cs-title-style-controls" aria-label="Front cover title style controls">
          <h3>Front cover title style</h3>
          <ThemeColorControl label="Font colour" value={designDraft.coverTitleColor} onChange={value=>updateDesign({coverTitleColor:value})}/>
          <label className="cs-style-toggle"><input type="checkbox" checked={designDraft.coverTitleUseGradient} onChange={event=>updateDesign({coverTitleUseGradient:event.target.checked})}/>Use gradient fill</label>
          {designDraft.coverTitleUseGradient && <div className="cs-title-gradient-colors">
            <ThemeColorControl label="Gradient start" value={designDraft.coverTitleGradientStart} onChange={value=>updateDesign({coverTitleGradientStart:value})}/>
            <ThemeColorControl label="Gradient middle" value={designDraft.coverTitleGradientMiddle} onChange={value=>updateDesign({coverTitleGradientMiddle:value})}/>
            <ThemeColorControl label="Gradient end" value={designDraft.coverTitleGradientEnd} onChange={value=>updateDesign({coverTitleGradientEnd:value})}/>
          </div>}
          <ThemeColorControl label="Font outline colour" value={designDraft.coverTitleOutlineColor} onChange={value=>updateDesign({coverTitleOutlineColor:value})}/>
          <label>Outline width · {designDraft.coverTitleOutlineWidth.toFixed(1)} px</label><input aria-label="Title outline width" type="range" min="0" max="3" step="0.1" value={designDraft.coverTitleOutlineWidth} onChange={event=>updateDesign({coverTitleOutlineWidth:Number(event.target.value)})}/>
          <label className="cs-style-toggle"><input type="checkbox" checked={designDraft.coverTitleShadowEnabled} onChange={event=>updateDesign({coverTitleShadowEnabled:event.target.checked})}/>Show text shadow</label>
          {designDraft.coverTitleShadowEnabled && <div className="cs-title-shadow-controls">
            <ThemeColorControl label="Shadow colour" value={designDraft.coverTitleShadowColor} onChange={value=>updateDesign({coverTitleShadowColor:value})}/>
            <label>Shadow darkness · {Math.round(designDraft.coverTitleShadowOpacity*100)}%</label><input aria-label="Title shadow darkness" type="range" min="0" max="1" step="0.01" value={designDraft.coverTitleShadowOpacity} onChange={event=>updateDesign({coverTitleShadowOpacity:Number(event.target.value)})}/>
            <label>Shadow size / blur · {designDraft.coverTitleShadowBlur} px</label><input aria-label="Title shadow size" type="range" min="0" max="12" step="0.5" value={designDraft.coverTitleShadowBlur} onChange={event=>updateDesign({coverTitleShadowBlur:Number(event.target.value)})}/>
            <label>Shadow left / right · {designDraft.coverTitleShadowOffsetX} px</label><input aria-label="Title shadow horizontal direction" type="range" min="-12" max="12" step="0.5" value={designDraft.coverTitleShadowOffsetX} onChange={event=>updateDesign({coverTitleShadowOffsetX:Number(event.target.value)})}/>
            <label>Shadow up / down · {designDraft.coverTitleShadowOffsetY} px</label><input aria-label="Title shadow vertical direction" type="range" min="-12" max="12" step="0.5" value={designDraft.coverTitleShadowOffsetY} onChange={event=>updateDesign({coverTitleShadowOffsetY:Number(event.target.value)})}/>
          </div>}
          <button type="button" className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Title Style</button>
        </section>}
        {designMode && activeLayoutPageType==='product' && selectedImageKey && <div className="cs-component-controls">
          <b>Adjust {selectedImageKey === 'main' ? 'main photo' : `additional photo ${selectedImageKey.slice(-1)}`} for this product</b>
          <label>Zoom · {Math.round(selectedImageTransform.zoom*100)}%</label><input aria-label="Product photo zoom" type="range" min="0.25" max="3" step="0.05" value={selectedImageTransform.zoom} onChange={event=>updateSelectedProductImage({zoom:Number(event.target.value)})}/>
          <label>Horizontal position · {selectedImageTransform.x}%</label><input aria-label="Product photo horizontal position" type="range" min="-100" max="100" step="1" value={selectedImageTransform.x} onChange={event=>updateSelectedProductImage({x:Number(event.target.value)})}/>
          <label>Vertical position · {selectedImageTransform.y}%</label><input aria-label="Product photo vertical position" type="range" min="-100" max="100" step="1" value={selectedImageTransform.y} onChange={event=>updateSelectedProductImage({y:Number(event.target.value)})}/>
          <small>Photo fit is saved independently for this product image; the product-page frame stays consistent across the catalogue.</small>
        </div>}
        {designMode && activeLayoutPageType==='product' && selectedComponent==='mainPhoto' && <div className="cs-custom-editor"><b>Replace main product photo</b><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadCatalogueImage(file,'main');event.currentTarget.value='';}}/></div>}
        {designMode && activeLayoutPageType==='product' && /^extraPhoto-[12]$/.test(selectedComponent) && <div className="cs-custom-editor"><b>Replace extra photo {selectedComponent.slice(-1)}</b><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadCatalogueImage(file,'additional',Number(selectedComponent.slice(-1))-1);event.currentTarget.value='';}}/></div>}
        {designMode && selectedLogoField && <div className="cs-custom-editor"><b>Selected: {selectedLogoField==='hocLogoUrl'?'HOC Light logo':'LACTO Enterprise logo'}</b><label>Replace selected logo</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,selectedLogoField);event.currentTarget.value='';}}/><button className="cs-btn cs-btn-primary" onClick={saveActivePage}><Save size={16}/>Save Logo</button></div>}
        {designMode && activeLayoutPageType==='cover' && selectedComponent==='scene' && <div className="cs-custom-editor"><b>Replace selected cover scene</b><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'coverHeroImageUrl');event.currentTarget.value='';}}/><button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Scene</button></div>}
        {designMode && activeLayoutPageType==='cover' && selectedComponent.startsWith('coverProduct-') && <div className="cs-custom-editor"><b>Edit featured photo {Number(selectedComponent.slice('coverProduct-'.length))+1}</b><label>Replace this photo</label><input type="file" accept="image/png,image/webp" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'coverProductImages',Number(selectedComponent.slice('coverProduct-'.length)));event.currentTarget.value='';}}/><small>Select the image inside the frame to adjust its fit; select the octagon edge to move or resize the frame.</small><button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Photo</button></div>}
        {designMode && activeLayoutPageType==='cover' && selectedComponent.startsWith('coverProductImage-') && (()=>{const index=Number(selectedComponent.slice('coverProductImage-'.length));const crop=normalizeCatalogueCoverPhotoFit(designDraft.coverProductImageCrops[index]);return <div className="cs-custom-editor"><b>Adjust photo in octagon {index+1}</b><div className="cs-cover-image-nudge"><button type="button" aria-label="Move image up" onClick={()=>updateCoverPhotoCrop(index,{y:Math.max(-40,crop.y-2)})}>↑</button><button type="button" aria-label="Move image left" onClick={()=>updateCoverPhotoCrop(index,{x:Math.max(-40,crop.x-2)})}>←</button><button type="button" aria-label="Move image right" onClick={()=>updateCoverPhotoCrop(index,{x:Math.min(40,crop.x+2)})}>→</button><button type="button" aria-label="Move image down" onClick={()=>updateCoverPhotoCrop(index,{y:Math.min(40,crop.y+2)})}>↓</button></div><label>Horizontal position · {crop.x}%</label><input aria-label="Photo horizontal position" type="range" min="-40" max="40" step="1" value={crop.x} onChange={event=>updateCoverPhotoCrop(index,{x:Number(event.target.value)})}/><label>Vertical position · {crop.y}%</label><input aria-label="Photo vertical position" type="range" min="-40" max="40" step="1" value={crop.y} onChange={event=>updateCoverPhotoCrop(index,{y:Number(event.target.value)})}/><label>Zoom out · {Math.round(crop.zoom*100)}%</label><input aria-label="Photo zoom out" type="range" min="0.5" max="1" step="0.05" value={crop.zoom} onChange={event=>updateCoverPhotoCrop(index,{zoom:Number(event.target.value)})}/><small>The full photo stays inside the safety margin; zoom only reduces its size.</small><button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Photo Fit</button></div>})()}
        {designMode && activeLayoutPageType==='cover' && selectedComponent==='products' && <div className="cs-custom-editor"><b>Replace all featured cover photos</b>{designDraft.coverProductImages.map((_,index)=><React.Fragment key={index}><label>Product photo {index+1}</label><input type="file" accept="image/png,image/webp" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'coverProductImages',index);event.currentTarget.value='';}}/></React.Fragment>)}<button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Photos</button></div>}
        {designMode && activeLayoutPageType==='introduction' && /^((hoc|lacto)Photo)-[0-3]$/.test(selectedComponent) && <div className="cs-custom-editor"><b>Replace selected introduction photo</b><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file){const [,brand,indexText]=selectedComponent.match(/^(hoc|lacto)Photo-([0-3])$/)!;const index=Number(indexText)+(brand==='lacto'?4:0);void uploadDesignImage(file,'introProductImages',index);}event.currentTarget.value='';}}/><button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Photo</button></div>}
        {designMode && activeLayoutPageType==='introduction' && (selectedComponent==='hocPanel'||selectedComponent==='lactoPanel'||selectedComponent==='hoc'||selectedComponent==='lacto') && <div className="cs-custom-editor"><b>Replace introduction photos</b>{[0,1,2,3].map(index=>{const imageIndex=(selectedComponent.startsWith('lacto')?4:0)+index;return <React.Fragment key={imageIndex}><label>Product photo {index+1}</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'introProductImages',imageIndex);event.currentTarget.value='';}}/></React.Fragment>;})}<button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Photos</button></div>}
        {designMode && activeLayoutPageType==='back' && selectedComponent==='qr' && <div className="cs-custom-editor"><b>Replace selected QR code</b><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'backQrUrl');event.currentTarget.value='';}}/><button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save QR Code</button></div>}
        {loading && <p>Loading saved overrides…</p>}{status && <p className="cs-warning" role="status">{status}</p>}
        <details className="cs-settings">
          <summary>Master Design Settings · all catalogue pages</summary>
          <p className="cs-settings-note">These controls apply to the shared 3:4 canvas, brand marks and all editable front, introduction and back page content.</p>
          <label>HOC Light logo URL</label><input value={designDraft.hocLogoUrl} onChange={event=>updateDesign({hocLogoUrl:event.target.value})}/><input aria-label="Upload HOC Light logo" type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'hocLogoUrl');event.currentTarget.value='';}}/>
          <label>Secondary brand logo URL</label><input value={designDraft.secondaryLogoUrl} onChange={event=>updateDesign({secondaryLogoUrl:event.target.value})}/><input aria-label="Upload LACTO logo" type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'secondaryLogoUrl');event.currentTarget.value='';}}/>
          <label>Secondary logo name</label><input value={designDraft.secondaryLogoLabel} onChange={event=>updateDesign({secondaryLogoLabel:event.target.value})}/>
          <label>Header subtitle</label><input value={designDraft.headerSubtitle} onChange={event=>updateDesign({headerSubtitle:event.target.value})}/>
          <label>Header logo size · {Math.round(designDraft.headerLogoScale*100)}%</label><input type="range" min="0.6" max="1.5" step="0.05" value={designDraft.headerLogoScale} onChange={event=>updateDesign({headerLogoScale:Number(event.target.value)})}/>
          <label>Product page logos</label><select value={designDraft.productLogoSelection} onChange={event=>updateDesign({productLogoSelection:event.target.value as CatalogueDesignSettings['productLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Product logo position</label><select value={designDraft.productLogoPosition} onChange={event=>updateDesign({productLogoPosition:event.target.value as CatalogueDesignSettings['productLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Product logo opacity · {Math.round(designDraft.productLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.productLogoOpacity} onChange={event=>updateDesign({productLogoOpacity:Number(event.target.value)})}/>
          <label>Cutout photo shadow · {Math.round(designDraft.photoShadowOpacity*100)}%</label><input type="range" min="0" max="0.5" step="0.01" value={designDraft.photoShadowOpacity} onChange={event=>updateDesign({photoShadowOpacity:Number(event.target.value)})}/>
          <label>Watermark logo</label><select value={designDraft.watermarkSelection} onChange={event=>updateDesign({watermarkSelection:event.target.value as CatalogueDesignSettings['watermarkSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No watermark</option></select>
          <label>Watermark position</label><select value={designDraft.watermarkPosition} onChange={event=>updateDesign({watermarkPosition:event.target.value as CatalogueDesignSettings['watermarkPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Watermark size · {Math.round(designDraft.watermarkScale*100)}%</label><input type="range" min="0.45" max="1.8" step="0.05" value={designDraft.watermarkScale} onChange={event=>updateDesign({watermarkScale:Number(event.target.value)})}/>
          <label>Watermark rotation · {designDraft.watermarkRotation}°</label><input type="range" min="-45" max="45" step="1" value={designDraft.watermarkRotation} onChange={event=>updateDesign({watermarkRotation:Number(event.target.value)})}/>
          <label>Watermark horizontal offset · {designDraft.watermarkX} mm</label><input type="range" min="-60" max="60" step="1" value={designDraft.watermarkX} onChange={event=>updateDesign({watermarkX:Number(event.target.value)})}/>
          <label>Watermark vertical offset · {designDraft.watermarkY} mm</label><input type="range" min="-60" max="60" step="1" value={designDraft.watermarkY} onChange={event=>updateDesign({watermarkY:Number(event.target.value)})}/>
          <ThemeColorControl label="Master blue colour" value={designDraft.themeColor} onChange={value=>updateDesign({themeColor:value})}/>
          <label>Watermark opacity · {Math.round(designDraft.watermarkOpacity*100)}%</label><input type="range" min="0" max="0.3" step="0.01" value={designDraft.watermarkOpacity} onChange={event=>updateDesign({watermarkOpacity:Number(event.target.value)})}/>
          <label>Background wave visibility · {Math.round(designDraft.backgroundWaveOpacity*100)}%</label><input type="range" min="0" max="0.1" step="0.01" value={designDraft.backgroundWaveOpacity} onChange={event=>updateDesign({backgroundWaveOpacity:Number(event.target.value)})}/>
          <label>Front cover title</label><input value={designDraft.coverTitle} onChange={event=>updateDesign({coverTitle:event.target.value})}/>
          <label>Front cover subtitle</label><input value={designDraft.coverSubtitle} onChange={event=>updateDesign({coverSubtitle:event.target.value})}/>
          <label>Front cover introduction</label><textarea value={designDraft.coverIntroduction} onChange={event=>updateDesign({coverIntroduction:event.target.value})}/>
          <label>Front cover logos</label><select value={designDraft.coverLogoSelection} onChange={event=>updateDesign({coverLogoSelection:event.target.value as CatalogueDesignSettings['coverLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Front cover logo position</label><select value={designDraft.coverLogoPosition} onChange={event=>updateDesign({coverLogoPosition:event.target.value as CatalogueDesignSettings['coverLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Front cover logo opacity · {Math.round(designDraft.coverLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.coverLogoOpacity} onChange={event=>updateDesign({coverLogoOpacity:Number(event.target.value)})}/>
          <label>Front cover hero / office scene</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'coverHeroImageUrl');event.currentTarget.value='';}}/>
          <label>Front cover featured product photos · 5 slots</label>{designDraft.coverProductImages.map((url,index)=><input key={'cover-image-'+index} type="file" aria-label={'Front cover product photo '+(index+1)} accept="image/png,image/webp" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'coverProductImages',index);event.currentTarget.value='';}}/>)}
          <label>Introduction page title</label><input value={designDraft.introTitle} onChange={event=>updateDesign({introTitle:event.target.value})}/>
          <label>Company overview</label><textarea value={designDraft.introSummary} onChange={event=>updateDesign({introSummary:event.target.value})}/>
          <label>HOC Light introduction</label><textarea value={designDraft.hocIntroduction} onChange={event=>updateDesign({hocIntroduction:event.target.value})}/>
          <label>LACTO Enterprise introduction</label><textarea value={designDraft.lactoIntroduction} onChange={event=>updateDesign({lactoIntroduction:event.target.value})}/>
          <label>Our approach</label><textarea value={designDraft.approachText} onChange={event=>updateDesign({approachText:event.target.value})}/>
          <label>Introduction product photos · first 4 HOC, next 4 LACTO</label>{designDraft.introProductImages.map((url,index)=><input key={'intro-image-'+index} type="file" aria-label={'Introduction photo '+(index+1)} accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'introProductImages',index);event.currentTarget.value='';}}/>)}
          <label>Back cover thank-you heading</label><input value={designDraft.backThankYou} onChange={event=>updateDesign({backThankYou:event.target.value})}/>
          <label>Back cover thank-you message</label><textarea value={designDraft.backMessage} onChange={event=>updateDesign({backMessage:event.target.value})}/>
          <label>Back cover QR code image</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'backQrUrl');event.currentTarget.value='';}}/>
          <label>Back cover title</label><input value={designDraft.backTitle} onChange={event=>updateDesign({backTitle:event.target.value})}/>
          <label>Company name</label><input value={designDraft.companyName} onChange={event=>updateDesign({companyName:event.target.value})}/>
          <label>Company address</label><textarea value={designDraft.companyAddress} onChange={event=>updateDesign({companyAddress:event.target.value})}/>
          <label>Phone / WhatsApp contacts</label><textarea value={designDraft.companyPhone} onChange={event=>updateDesign({companyPhone:event.target.value})}/>
          <label>Company email</label><input value={designDraft.companyEmail} onChange={event=>updateDesign({companyEmail:event.target.value})}/>
          <label>Company website / product-page footer link</label><input value={designDraft.companyWebsite} onChange={event=>updateDesign({companyWebsite:event.target.value})}/>
          <label>Social links (one label | HTTPS URL per line)</label><textarea value={designDraft.companySocialLinks.map(link=>link.label+' | '+link.url).join('\n')} onChange={event=>updateDesign({companySocialLinks:event.target.value.split('\n').map(line=>{const [label,...parts]=line.split('|');return {label:label.trim(),url:parts.join('|').trim()};})})}/>
          <label>Back cover description</label><textarea value={designDraft.backDescription} onChange={event=>updateDesign({backDescription:event.target.value})}/>
          <label>Back cover logos</label><select value={designDraft.backLogoSelection} onChange={event=>updateDesign({backLogoSelection:event.target.value as CatalogueDesignSettings['backLogoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
          <label>Back cover logo position</label><select value={designDraft.backLogoPosition} onChange={event=>updateDesign({backLogoPosition:event.target.value as CatalogueDesignSettings['backLogoPosition']})}><option value="left">Left</option><option value="center">Center</option><option value="right">Right</option></select>
          <label>Back cover logo opacity · {Math.round(designDraft.backLogoOpacity*100)}%</label><input type="range" min="0" max="1" step="0.05" value={designDraft.backLogoOpacity} onChange={event=>updateDesign({backLogoOpacity:Number(event.target.value)})}/>
          <button className="cs-btn cs-btn-primary" style={{marginTop:10}} onClick={saveDesign}><Save size={16}/>Save Master Design</button>
        </details>

        {activeCustomPage && <div className="cs-custom-editor"><h3>Edit custom page</h3><label>Page title</label><input value={activeCustomPage.title} onChange={event=>updateCustomPage({title:event.target.value})}/><label>Page text</label><textarea value={activeCustomPage.body} onChange={event=>updateCustomPage({body:event.target.value})}/><label>Image URLs · one per line (up to 4)</label><textarea value={activeCustomPage.images.join('\n')} onChange={event=>updateCustomPage({images:event.target.value.split('\n').slice(0,4)})}/>{activeCustomPage.images.map((_,index)=><React.Fragment key={'custom-upload-'+index}><label>Custom page photo {index+1}</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event=>{const file=event.target.files?.[0];if(file)void uploadDesignImage(file,'customPages',index);event.currentTarget.value='';}}/></React.Fragment>)}<button className="cs-btn cs-btn-primary" onClick={saveDesign}><Save size={16}/>Save Custom Page</button></div>}
        {isProductPage && activeProduct && activeProductData && <>
        <label>Product title</label><input value={activeDraft.title ?? data?.title ?? ''} onChange={event => update({title:event.target.value})}/>
        <label>Subtitle</label><input value={activeDraft.subtitle ?? data?.subtitle ?? ''} onChange={event => update({subtitle:event.target.value})}/>
        <label>Model / series</label><input value={activeDraft.modelNumber ?? data?.modelNumber ?? ''} onChange={event => update({modelNumber:event.target.value})}/>
        <label>Category ribbon</label><input value={activeDraft.categoryName ?? data?.categoryName ?? ''} onChange={event => update({categoryName:event.target.value})}/>
        <label>Specifications (one label | value per line)</label><textarea value={specsText} onChange={event => update({specifications:event.target.value.split('\n').map(line => { const [name,...rest] = line.split('|'); return {name:name.trim(),value:rest.join('|').trim()}; })})}/>
        <label>Features (one feature per line)</label><textarea value={featuresText} onChange={event => update({features:event.target.value.split('\n').map(value=>value.trim())})}/>
        <label>Main image URL override</label><input value={data?.mainImage || ''} onChange={event => update({mainImage:event.target.value, mainImageHasTransparency:false})}/>
        <label>Main product photo · catalogue-only upload</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event => { const file=event.target.files?.[0]; if(file) void uploadCatalogueImage(file,'main'); event.currentTarget.value=''; }}/>
        <p className="cs-settings-note">Upload a transparent PNG/WebP for a backgroundless product cutout. The original Product Settings image stays unchanged.</p>
        <label>Additional image URLs (up to two, one per line)</label><textarea value={(data?.additionalImages || []).join('\n')} onChange={event => update({additionalImages:event.target.value.split('\n').map(value=>value.trim()).slice(0,2), additionalImageTransparency:[]})}/>
        {[0,1].map(index => <React.Fragment key={index}><label>Additional photo {index+1} · catalogue-only upload</label><input type="file" accept="image/png,image/webp,image/jpeg" disabled={imageUploadBusy} onChange={event => { const file=event.target.files?.[0]; if(file) void uploadCatalogueImage(file,'additional',index); event.currentTarget.value=''; }}/></React.Fragment>)}
        <label>Applications (one per line)</label><textarea aria-label="Applications, one per line" value={(data?.applications || []).join('\n')} onChange={event=>update({applications:event.target.value.split('\n').map(value=>value.trim())})}/>
        <label>CCT options (one supported value per line)</label><textarea value={multilineValue(`product:${activeProductId}:cctOptions`,(data?.cctOptions || []).join('\n'))} onChange={event=>{const value=event.target.value;updateMultilineDraft(`product:${activeProductId}:cctOptions`,value);update({cctOptions:value.split('\n').map(item=>item.trim()).filter(Boolean), visibleSections:{...activeDraft.visibleSections,cct:value.split('\n').some(Boolean)}})}}/>
        <label>Variant columns (JSON)</label><textarea value={multilineValue(`product:${activeProductId}:variantColumns`,JSON.stringify(data?.variantColumns || [], null, 2))} onChange={event=>{const value=event.target.value;updateMultilineDraft(`product:${activeProductId}:variantColumns`,value);try{update({variantColumns:JSON.parse(value)});}catch{setStatus('Variant columns must be valid JSON.');}}}/>
        <label>Variant rows (JSON)</label><textarea value={multilineValue(`product:${activeProductId}:variants`,JSON.stringify(data?.variants || [], null, 2))} onChange={event=>{const value=event.target.value;updateMultilineDraft(`product:${activeProductId}:variants`,value);try{update({variants:JSON.parse(value)});}catch{setStatus('Variant rows must be valid JSON.');}}}/>
        <label>Product page logo override</label><select value={activeDraft.logoSelection ?? data?.logoSelection ?? 'hoc'} onChange={event=>update({logoSelection:event.target.value as CatalogueOverride['logoSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No logo</option></select>
        <label>Product logo opacity</label><input type="range" min="0" max="1" step="0.05" value={activeDraft.logoOpacity ?? data?.logoOpacity ?? 1} onChange={event=>update({logoOpacity:Number(event.target.value)})}/>
        <label>Product watermark logo</label><select value={activeDraft.watermarkSelection ?? data?.watermarkSelection ?? 'hoc'} onChange={event=>update({watermarkSelection:event.target.value as CatalogueOverride['watermarkSelection']})}><option value="hoc">HOC Light</option><option value="secondary">Secondary / Electro</option><option value="both">Both</option><option value="none">No watermark</option></select>
        <label>Product watermark opacity</label><input type="range" min="0" max="0.3" step="0.01" value={activeDraft.watermarkOpacity ?? data?.watermarkOpacity ?? 0.1} onChange={event=>update({watermarkOpacity:Number(event.target.value)})}/>
        <label>Section labels</label>
        {(['specifications','features','variants','cct'] as const).map(key => <input key={key} style={{marginBottom:6}} aria-label={key+' section title'} value={activeDraft.sectionLabels?.[key] ?? data?.sectionLabels[key] ?? ''} onChange={event=>update({sectionLabels:{...activeDraft.sectionLabels,[key]:event.target.value}})}/>)}
        <label>Section visibility</label>
        {(['specifications','features','variants','cct'] as const).map(key => <label key={key} className="cs-check"><input type="checkbox" checked={activeDraft.visibleSections?.[key] ?? data?.visibleSections[key] ?? false} onChange={event=>update({visibleSections:{...activeDraft.visibleSections,[key]:event.target.checked}})}/>{key}</label>)}
        {(!data?.mainImage || data.additionalImages.length < 2) && <p className="cs-warning">This product has fewer than three distinct photos. Empty frames are shown; no images are fabricated or duplicated.</p>}
        <p style={{fontSize:11,color:'#718398'}}>Inherited values update from Product Settings until overridden. Catalogue Studio never writes to Product Settings.</p>
        </>}
          </div>
        </div>
      </aside>
      <section ref={previewRef} className={'cs-preview'+(designMode?' cs-editing':'')} data-theme-surface-level="3" onPointerDown={handleDesignPointerDown} onPointerMove={handleDesignPointerMove} onPointerUp={handleDesignPointerUp} onPointerCancel={handleDesignPointerUp} onClick={handleDesignSelect} onBlurCapture={handleEditableTextBlur}>
        <CataloguePreview pages={[renderPage(activePageKey,activePageIndex)].filter(Boolean)} pageSetKey={activePageKey+'|'+activePageIndex} designMode={designMode} zoomPercent={previewZoomPercent} onOffCanvasElementsChange={reportOffCanvasElements}/>
        <div className="cs-page-zoom-controls" aria-label="Preview page zoom">
          <button type="button" className="cs-btn" aria-label="Zoom out preview page" title="Zoom out preview page" disabled={previewZoomPercent<=CATALOGUE_PREVIEW_ZOOM_MIN} onClick={()=>setPreviewZoomPercent(value=>clampCataloguePreviewZoomPercent(value-CATALOGUE_PREVIEW_ZOOM_STEP))}><ZoomOut size={16}/></button>
          <output aria-live="polite">{previewZoomPercent}%</output>
          <button type="button" className="cs-btn" aria-label="Zoom in preview page" title="Zoom in preview page" disabled={previewZoomPercent>=CATALOGUE_PREVIEW_ZOOM_MAX} onClick={()=>setPreviewZoomPercent(value=>clampCataloguePreviewZoomPercent(value+CATALOGUE_PREVIEW_ZOOM_STEP))}><ZoomIn size={16}/></button>
        </div>
      </section>
    </div>
  </div>;
};
