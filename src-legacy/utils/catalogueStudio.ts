import type { Product, ProductSpec, ProductVariant } from '../types';

export interface CatalogueOverride {
  title?: string;
  subtitle?: string;
  modelNumber?: string;
  categoryName?: string;
  sectionLabels?: { specifications?: string; features?: string; variants?: string; cct?: string };
  specifications?: ProductSpec[];
  features?: string[];
  applications?: string[];
  variantColumns?: { key: string; label: string }[];
  variants?: ProductVariant[];
  mainImage?: string;
  additionalImages?: string[];
  mainImageHasTransparency?: boolean;
  additionalImageTransparency?: boolean[];
  imageTransforms?: Record<string, { x: number; y: number; zoom: number }>;
  /** Layout adjustments for variable product sections; these are isolated to this product. */
  componentLayouts?: Record<string, CatalogueComponentLayout>;
  visibleSections?: { specifications?: boolean; features?: boolean; variants?: boolean; cct?: boolean };
  cctOptions?: string[];
  logoSelection?: 'hoc' | 'secondary' | 'both' | 'none';
  logoOpacity?: number;
  watermarkSelection?: 'hoc' | 'secondary' | 'both' | 'none';
  watermarkOpacity?: number;
}

export interface CatalogueComponentLayout {
  x: number; y: number; scale: number; fontSize: number; rotation?: number; opacity?: number;
  fontFamily?: string; bold?: boolean; italic?: boolean; underline?: boolean;
  textAlign?: 'left'|'center'|'right'|'justify'; color?: string; backgroundColor?: string;
  textOutlineColor?: string; textOutlineWidth?: number; textShadowColor?: string; textShadowBlur?: number;
  textShadowOpacity?: number; textShadowOffsetX?: number; textShadowOffsetY?: number;
}

export interface CatalogueUserElement {
  id: string;
  pageKey: string;
  kind: 'text'|'image'|'ribbon'|'table';
  content: string;
  src?: string;
  cells?: string[][];
  x: number; y: number; width: number; height: number;
  color: string; backgroundColor: string;
}

export const CATALOGUE_PRODUCT_LOCAL_COMPONENTS = new Set([
  'specificationsPanel', 'specificationsTitle', 'specificationsTable',
  'featuresPanel', 'featuresTitle', 'featuresTable',
  'variantsPanel', 'variantsTitle', 'variantsTable',
  'cctPanel', 'cctTitle', 'cctTable'
]);

export interface CatalogueDesignSettings {
  designSchemaVersion: number;
  cataloguePageOrder: string[];
  hiddenCataloguePages: string[];
  customPages: { id: string; title: string; body: string; images: string[] }[];
  customElements: CatalogueUserElement[];
  componentLayouts: Record<string, CatalogueComponentLayout>;
  coverProductImageCrops: { x: number; y: number; zoom: number }[];
  hocLogoUrl: string; secondaryLogoUrl: string; secondaryLogoLabel: string;
  headerSubtitle: string; headerLogoScale: number; photoShadowOpacity: number; productLogoSelection: 'hoc'|'secondary'|'both'|'none'; productLogoPosition: 'left'|'center'|'right'; productLogoOpacity: number;
  watermarkSelection: 'hoc'|'secondary'|'both'|'none'; watermarkOpacity: number; watermarkPosition: 'center'|'left'|'right'; watermarkScale: number; watermarkRotation: number; watermarkX: number; watermarkY: number; backgroundWaveOpacity: number; themeColor: string;
  coverTitle: string; coverSubtitle: string; coverIntroduction: string; coverLogoSelection: 'hoc'|'secondary'|'both'|'none'; coverLogoPosition: 'left'|'center'|'right'; coverLogoOpacity: number;
  coverTitleColor: string; coverTitleUseGradient: boolean; coverTitleGradientStart: string; coverTitleGradientMiddle: string; coverTitleGradientEnd: string;
  coverTitleOutlineColor: string; coverTitleOutlineWidth: number;
  coverTitleShadowEnabled: boolean; coverTitleShadowColor: string; coverTitleShadowOpacity: number; coverTitleShadowBlur: number; coverTitleShadowOffsetX: number; coverTitleShadowOffsetY: number;
  ribbonGradientStart: string; ribbonGradientEnd: string;
  canvasBackgroundUrl: string; coverHeroImageUrl: string; coverProductImages: string[]; introTitle: string; introSummary: string; hocIntroduction: string; lactoIntroduction: string; approachText: string; introProductImages: string[]; backThankYou: string; backMessage: string; backQrUrl: string;
  backTitle: string; backDescription: string; companyName: string; companyAddress: string; companyPhone: string; companyEmail: string; companyWebsite: string; companySocialLinks: {label:string;url:string}[]; backLogoSelection: 'hoc'|'secondary'|'both'|'none'; backLogoPosition: 'left'|'center'|'right'; backLogoOpacity: number;
}

export const CATALOGUE_PAGE_PIXEL_WIDTH = 3000;
export const CATALOGUE_PAGE_PIXEL_HEIGHT = 4000;
export const CATALOGUE_PDF_PAGE_WIDTH_PT = 750;
export const CATALOGUE_PDF_PAGE_HEIGHT_PT = 1000;
export const CATALOGUE_PREVIEW_ZOOM_MIN = 25;
export const CATALOGUE_PREVIEW_ZOOM_MAX = 500;
export const CATALOGUE_PREVIEW_ZOOM_STEP = 25;

export function clampCataloguePreviewZoomPercent(value: number): number {
  return Math.min(CATALOGUE_PREVIEW_ZOOM_MAX, Math.max(CATALOGUE_PREVIEW_ZOOM_MIN, Number.isFinite(value) ? value : 100));
}
const catalogueFontFamilies = [
  'Arial, Helvetica, sans-serif', 'Georgia, "Times New Roman", serif',
  'Inter', 'Roboto', 'Montserrat', 'Poppins', 'Lato', 'Open Sans', 'Nunito Sans', 'Merriweather', 'Playfair Display', 'Oswald',
  'Roboto Condensed', 'Roboto Slab', 'Roboto Mono', 'Source Sans 3', 'Source Serif 4', 'Source Code Pro', 'IBM Plex Sans', 'IBM Plex Serif', 'IBM Plex Mono',
  'Manrope', 'DM Sans', 'DM Serif Display', 'DM Serif Text', 'Work Sans', 'Figtree', 'Plus Jakarta Sans', 'Outfit', 'Urbanist', 'Sora',
  'Space Grotesk', 'Space Mono', 'Archivo', 'Archivo Black', 'Barlow', 'Barlow Condensed', 'Barlow Semi Condensed', 'Public Sans', 'Libre Franklin', 'Karla',
  'Mulish', 'Rubik', 'Quicksand', 'Cabin', 'Oxygen', 'Ubuntu', 'Exo 2', 'Titillium Web', 'Asap', 'Asap Condensed',
  'Noto Sans', 'Noto Serif', 'Noto Sans Display', 'Noto Serif Display', 'Noto Sans Mono', 'Fira Sans', 'Fira Mono', 'Fira Code', 'Inconsolata', 'Alegreya Sans',
  'Alegreya', 'Lora', 'Libre Baskerville', 'Bitter', 'Crimson Text', 'Cormorant Garamond', 'EB Garamond', 'Spectral', 'PT Sans', 'PT Serif',
  'PT Sans Narrow', 'Josefin Sans', 'Raleway', 'Jost', 'Red Hat Display', 'Red Hat Text', 'Red Hat Mono', 'Lexend', 'Signika', 'Kanit',
  'Teko', 'Bebas Neue', 'Anton', 'Archivo Narrow', 'League Spartan', 'Barlow', 'Chakra Petch', 'Rajdhani', 'Space Grotesk', 'Michroma',
  'Exo', 'Orbitron', 'Audiowide', 'Russo One', 'Black Ops One', 'Big Shoulders Display', 'Big Shoulders Text', 'Bree Serif', 'Zilla Slab', 'Arvo',
  'Roboto Flex', 'Instrument Sans', 'Instrument Serif', 'Newsreader', 'Onest', 'Albert Sans', 'Aptos', 'Montserrat Alternates', 'Maven Pro', 'Encode Sans'
] as const;
export const CATALOGUE_FONT_OPTIONS = [...new Set(catalogueFontFamilies)].map(value => ({
  label: value.includes(',') ? value.split(',')[0] : value,
  value
}));

export function loadCatalogueFont(fontFamily: string): void {
  if (typeof document === 'undefined' || !CATALOGUE_FONT_OPTIONS.some(font => font.value === fontFamily)) return;
  const family = CATALOGUE_FONT_OPTIONS.find(font => font.value === fontFamily)?.value || '';
  if (!family || family.includes(',')) return;
  const id = `catalogue-font-${family.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family).replace(/%20/g, '+')}:wght@400;500;600;700;800&display=swap`;
  document.head.appendChild(link);
}
export type CatalogueExportFormat = 'jpeg' | 'pdf';
export interface CatalogueCoverPhotoFit { x: number; y: number; zoom: number }

/** Keep the complete uploaded image inside the cover-photo safety margin. */
export function normalizeCatalogueCoverPhotoFit(value: unknown): CatalogueCoverPhotoFit {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const finite = (candidate: unknown, fallback: number, min: number, max: number) =>
    Number.isFinite(Number(candidate)) ? Math.min(max, Math.max(min, Number(candidate))) : fallback;
  return { x: finite(raw.x, 0, -40, 40), y: finite(raw.y, 0, -40, 40), zoom: finite(raw.zoom, 1, 0.5, 1) };
}

export function getCatalogueCoverPhotoTransform(value: unknown): string {
  const fit = normalizeCatalogueCoverPhotoFit(value);
  return `translate(${fit.x / 40 * 2}%, ${fit.y / 40 * 2}%) scale(${fit.zoom})`;
}

export function getCatalogueProductImageTransform(value: unknown): string {
  const raw = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const finite = (candidate: unknown, fallback: number, min: number, max: number) => Number.isFinite(Number(candidate)) ? Math.min(max, Math.max(min, Number(candidate))) : fallback;
  const x = finite(raw.x, 0, -100, 100);
  const y = finite(raw.y, 0, -100, 100);
  const zoom = finite(raw.zoom, 1, 0.25, 3);
  return `translate(${x}%,${y}%) scale(${zoom})`;
}

export function getCatalogueExportFormat(pageCount: number, fullCatalogue = false): CatalogueExportFormat {
  return !fullCatalogue && pageCount === 1 ? 'jpeg' : 'pdf';
}

/** Front and back covers are unnumbered; every interior page starts at 1. */
export function getCataloguePrintedPageNumber(pageKeys: string[], pageKey: string): number | null {
  if (pageKey === 'front-cover' || pageKey === 'back-cover') return null;
  const currentIndex = pageKeys.indexOf(pageKey);
  if (currentIndex < 0) return null;
  return pageKeys.slice(0, currentIndex).filter(key => key !== 'front-cover' && key !== 'back-cover').length + 1;
}

/** Removes pages intentionally excluded from the master catalogue export. */
export function getVisibleCataloguePageKeys(pageKeys: string[], hiddenPageKeys: string[]): string[] {
  const hidden = new Set(hiddenPageKeys);
  return pageKeys.filter(key => !hidden.has(key));
}

export function isCatalogueComponentLayoutKey(key: string): boolean {
  return /^(cover|introduction|product|back|custom|global):[a-zA-Z0-9_.-]{1,100}$/.test(key);
}

export const DEFAULT_CATALOGUE_DESIGN: CatalogueDesignSettings = {
  designSchemaVersion: 2,
  cataloguePageOrder: [], hiddenCataloguePages: [], customPages: [], customElements: [],
  componentLayouts: {}, coverProductImageCrops: Array.from({length:5},()=>({x:0,y:0,zoom:1})),
  canvasBackgroundUrl: '/catalogue/master-canvas.jpg', coverHeroImageUrl: '/catalogue/office-scene.jpg', coverProductImages: ['', '', '', '', ''], introTitle: 'COMPANY INTRODUCTION', introSummary: 'Two complementary businesses delivering LED lighting solutions — from SKD housings and components to ready-to-install luminaires.', hocIntroduction: 'Finished LED luminaires for residential, commercial, retail and hospitality spaces. Our range includes COB downlights, recessed and surface lights, LED panels, battens and strip lighting.', lactoIntroduction: 'Established 2016 · Surat, Gujarat, India\nSKD and housing solutions for LED assemblers and OEM manufacturers, including aluminium die-cast housings, heat sinks, bezels, reflector trims and component kits.', approachText: 'Custom OEM support  |  Dependable component supply  |  Finished lighting solutions', introProductImages: ['', '', '', '', '', '', '', ''], backThankYou: 'Thank You', backMessage: 'Thank you for viewing our product catalogue.\nWe look forward to illuminating your spaces.',
  hocLogoUrl: '/logos/hoc-light.jpg', secondaryLogoUrl: '/logos/lacto-enterprise.jpg', secondaryLogoLabel: 'LACTO Lighting Solution',
  headerSubtitle: 'PRODUCT CATALOGUE', headerLogoScale: 1, photoShadowOpacity: 0.28, productLogoSelection: 'both', productLogoPosition: 'left', productLogoOpacity: 1,
  watermarkSelection: 'hoc', watermarkOpacity: 0.1, watermarkPosition: 'center', watermarkScale: 1, watermarkRotation: 0, watermarkX: 0, watermarkY: 0, backgroundWaveOpacity: 0.08, themeColor: '#0876bd',
  coverTitle: 'LED LIGHTING', coverSubtitle: 'PRODUCT CATALOGUE', coverIntroduction: 'Finished LED luminaires and SKD lighting components for residential, commercial, retail, hospitality and OEM applications.', coverLogoSelection: 'both', coverLogoPosition: 'center', coverLogoOpacity: 1,
  coverTitleColor: '#2c78b8', coverTitleUseGradient: true, coverTitleGradientStart: '#4d91ce', coverTitleGradientMiddle: '#2d78b7', coverTitleGradientEnd: '#15558d',
  coverTitleOutlineColor: '#f7fcff', coverTitleOutlineWidth: 0.85,
  coverTitleShadowEnabled: true, coverTitleShadowColor: '#123b62', coverTitleShadowOpacity: 0.24, coverTitleShadowBlur: 1, coverTitleShadowOffsetX: 1, coverTitleShadowOffsetY: 1.5,
  ribbonGradientStart: '#07589a', ribbonGradientEnd: '#168ed0',
  backTitle: 'GET IN TOUCH', backDescription: '', companyName: 'HOC Light · LACTO Enterprise', companyAddress: '69 Hirachand Industrial, Near Raktdan Kendra, Udhana Magdalla Road, Udhana, Surat 395002', companyPhone: '+91 63567 71469', companyEmail: 'lactoenterprise2016@gmail.com', companyWebsite: 'https://hoclight.in', companySocialLinks: [], backQrUrl: '/catalogue/hoclight-qr.png', backLogoSelection: 'both', backLogoPosition: 'center', backLogoOpacity: 1
};

export function normalizeCatalogueWebsite(value: unknown): string {
  return String(value ?? '').trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^(?:(?:◎|🌍|🌎|🌏)\s*)+/u, '')
    .replace(/\/+$/, '');
}

export interface CatalogueProductData {
  id: string;
  title: string;
  subtitle: string;
  modelNumber: string;
  categoryName: string;
  mainImage: string;
  additionalImages: string[];
  mainImageHasTransparency: boolean;
  additionalImageTransparency: boolean[];
  imageTransforms: Record<string, { x: number; y: number; zoom: number }>;
  componentLayouts: Record<string, CatalogueComponentLayout>;
  specifications: ProductSpec[];
  features: string[];
  applications: string[];
  variantColumns: { key: string; label: string }[];
  variants: ProductVariant[];
  cctOptions: string[];
  visibleSections: Required<NonNullable<CatalogueOverride['visibleSections']>>;
  sectionLabels: Required<NonNullable<CatalogueOverride['sectionLabels']>>;
  logoSelection: NonNullable<CatalogueOverride['logoSelection']>;
  logoOpacity: number;
  watermarkSelection: NonNullable<CatalogueOverride['watermarkSelection']>;
  watermarkOpacity: number;
}

const COMMERCIAL_LABEL = /\b(price|mrp|sale.?rate|discount|margin|purchase.?cost|commercial.?quotation)\b/i;

export type CatalogueDraftMap = Record<string, CatalogueOverride>;

/** Resolves the active product's in-session draft before its last persisted override. */
export function resolveCatalogueDraft(productId: string, drafts: CatalogueDraftMap, saved: CatalogueDraftMap): CatalogueOverride {
  return drafts[productId] ?? saved[productId] ?? {};
}

/** Updates one product's draft without replacing another product's pending edits. */
export function patchCatalogueDraft(productId: string, patch: Partial<CatalogueOverride>, drafts: CatalogueDraftMap, saved: CatalogueDraftMap): CatalogueDraftMap {
  return { ...drafts, [productId]: { ...resolveCatalogueDraft(productId, drafts, saved), ...patch } };
}

function normalizeCctOption(value: string): string {
  const text = value.trim();
  const standard = text.match(/^(\d{3,4})\s*K$/i);
  if (standard) return standard[1] + 'K';
  const shorthand = text.match(/^(\d(?:\.\d)?)\s*K$/i);
  if (shorthand) return String(Math.round(Number(shorthand[1]) * 1000)) + 'K';
  return '';
}

/** Explicitly maps only catalogue-safe product fields; no source object spread reaches the renderer. */
export function mapProductToCatalogue(product: Product, override: CatalogueOverride = {}, design: CatalogueDesignSettings = DEFAULT_CATALOGUE_DESIGN): CatalogueProductData {
  const rawImages = [product.mainImage, ...(Array.isArray(product.images) ? product.images : [])]
    .filter((image): image is string => typeof image === 'string' && Boolean(image.trim()));
  const uniqueImages = [...new Set(rawImages)];
  const baseSpecs: ProductSpec[] = Array.isArray(product.specifications)
    ? product.specifications
      .filter(row => row && String(row.name || '').trim() && String(row.value || '').trim() && !COMMERCIAL_LABEL.test(String(row.name)))
      .map(row => ({ name: String(row.name), value: String(row.value), order: row.order }))
    : [];
  const knownSpecs = [
    ['Wattage', product.wattage], ['CCT (Light Colour)', product.cct], ['Beam Angle', product.beamAngle],
    ['CRI', product.cri], ['Body Material', product.bodyMaterial], ['Body Colour', product.bodyColor],
    ['Reflector Colour', product.reflectorColor], ['Applications', Array.isArray(product.applications) ? product.applications.join(', ') : '']
  ] as const;
  for (const [name, value] of knownSpecs) {
    if (value && !baseSpecs.some(row => row.name.toLowerCase() === name.toLowerCase()) && !COMMERCIAL_LABEL.test(name)) {
      baseSpecs.push({ name, value: String(value) });
    }
  }
  const supportedCcts = (Array.isArray(product.availableCcts) ? product.availableCcts : [])
    .map(String).map(normalizeCctOption).filter(Boolean);
  if (!supportedCcts.length && product.cct) {
    supportedCcts.push(...String(product.cct).split(/[,/|]/).map(normalizeCctOption).filter(value => /\d{4}K/i.test(value)));
  }
  const variantColumns = Array.isArray(product.variantColumns)
    ? product.variantColumns
      .filter(column => column?.key && column?.label && !COMMERCIAL_LABEL.test(String(column.key)) && !COMMERCIAL_LABEL.test(String(column.label)))
      .map(column => ({ key: String(column.key), label: String(column.label) }))
    : [];
  const variantKeys = new Set(['watt', 'cct', 'outer', 'cutout', 'height', 'length', 'voltage', 'vdc', 'pf', 'cc', 'surge', 'amp', 'smd', 'ledCount', 'size', 'color']);
  const safeVariants = (override.variants ?? (Array.isArray(product.variants) ? product.variants : [])).map(variant =>
    Object.fromEntries(Object.entries(variant as Record<string, unknown>).filter(([key, value]) => variantKeys.has(key) && value !== undefined && value !== null))
  ) as ProductVariant[];
  const features = Array.isArray(product.features)
    ? product.features.filter(value => Boolean(value) && !COMMERCIAL_LABEL.test(String(value))).map(String)
    : [];
  return {
    id: String(product.id),
    title: override.title ?? String(product.name || ''),
    subtitle: override.subtitle ?? String(product.shortDescription || ''),
    modelNumber: override.modelNumber ?? String(product.modelNumber || ''),
    categoryName: override.categoryName ?? String(product.categoryName || ''),
    mainImage: override.mainImage ?? String(product.mainImage || ''),
    additionalImages: override.additionalImages ?? uniqueImages.filter(image => image !== (override.mainImage ?? product.mainImage)).slice(0, 2),
    mainImageHasTransparency: override.mainImageHasTransparency ?? false,
    additionalImageTransparency: [0, 1].map(index => Boolean(override.additionalImageTransparency?.[index])),
    imageTransforms: override.imageTransforms ?? {},
    componentLayouts: override.componentLayouts ?? {},
    specifications: (override.specifications ?? baseSpecs).filter(row => row && !COMMERCIAL_LABEL.test(String(row.name))),
    features: (override.features ?? features).filter(value => !COMMERCIAL_LABEL.test(String(value))),
    applications: (override.applications ?? (Array.isArray(product.applications) ? product.applications.filter(Boolean).map(String) : [])).filter(value => !COMMERCIAL_LABEL.test(String(value))),
    variantColumns: (override.variantColumns ?? variantColumns).filter(column => column && !COMMERCIAL_LABEL.test(String(column.key)) && !COMMERCIAL_LABEL.test(String(column.label))),
    variants: safeVariants,
    cctOptions: (override.cctOptions ?? supportedCcts).map(normalizeCctOption).filter(Boolean),
    logoSelection: override.logoSelection ?? design.productLogoSelection,
    logoOpacity: Math.min(1, Math.max(0, Number(override.logoOpacity ?? design.productLogoOpacity))),
    watermarkSelection: override.watermarkSelection ?? design.watermarkSelection,
    watermarkOpacity: Math.min(0.3, Math.max(0, Number(override.watermarkOpacity ?? design.watermarkOpacity))),
    visibleSections: {
      specifications: override.visibleSections?.specifications ?? true,
      features: override.visibleSections?.features ?? true,
      variants: override.visibleSections?.variants ?? true,
      cct: override.visibleSections?.cct ?? supportedCcts.length > 0
    },
    sectionLabels: {
      specifications: override.sectionLabels?.specifications ?? 'Technical Specifications',
      features: override.sectionLabels?.features ?? 'Key Features & Highlights',
      variants: override.sectionLabels?.variants ?? 'Product Variants',
      cct: override.sectionLabels?.cct ?? 'CCT / Light Colour Options'
    }
  };
}
