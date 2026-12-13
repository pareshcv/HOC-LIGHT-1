import type { Express, Request, Response } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { initMySQLPool } from './mysqlAdapter';
import { inspectCatalogueImageDataUrl } from './catalogueImageValidation';
import { resolveHostingerPersistentUploadsDir } from './uploadStorageUtils';
import { CATALOGUE_FONT_OPTIONS, CATALOGUE_PRODUCT_LOCAL_COMPONENTS, DEFAULT_CATALOGUE_DESIGN, isCatalogueComponentLayoutKey, normalizeCatalogueCoverPhotoFit } from '../src/utils/catalogueStudio';

const TABLE = 'catalogue_product_overrides';
const ALLOWED_SECTIONS = new Set(['specifications', 'features', 'variants', 'cct']);
const COMMERCIAL_LABEL = /\b(price|mrp|sale.?rate|discount|margin|purchase.?cost|commercial.?quotation)\b/i;

function isAdmin(req: Request): boolean {
  const role = String((req as any).user?.role || '').toUpperCase();
  return role === 'ADMIN' || role === 'MAIN_ADMIN' || role === 'SUPER_ADMIN';
}

function cleanText(value: unknown, max = 300): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function cleanStringList(value: unknown, maxItems = 100): string[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, maxItems).map(item => cleanText(item, 500)).filter(Boolean);
}

function cleanSpecifications(value: unknown): Array<{ name: string; value: string; order?: number }> {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 100).flatMap((item: any) => {
    const name = cleanText(item?.name, 80);
    const content = cleanText(item?.value, 500);
    if (!name || !content || COMMERCIAL_LABEL.test(name)) return [];
    return [{ name, value: content, ...(Number.isFinite(item?.order) ? { order: Number(item.order) } : {}) }];
  });
}

function cleanImage(value: unknown): string {
  const image = cleanText(value, 2000);
  if (!image || /^data:/i.test(image) || /^javascript:/i.test(image)) return '';
  return /^(https:\/\/|\/)/i.test(image) ? image : '';
}

function cleanChoice(value: unknown, choices: string[], fallback: string): string {
  const choice = cleanText(value, 30);
  return choices.includes(choice) ? choice : fallback;
}

export function cleanDesignSettings(value: unknown): Record<string, unknown> {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
  const selection = (key: string) => cleanChoice(source[key], ['hoc', 'secondary', 'both', 'none'], 'hoc');
  const position = (key: string) => cleanChoice(source[key], ['left', 'center', 'right'], 'center');
  const opacity = (key: string, fallback: number, max: number) => {
    const number = Number(source[key]);
    return Number.isFinite(number) ? Math.min(max, Math.max(0, number)) : fallback;
  };
  const range = (key: string, fallback: number, min: number, max: number) => {
    const number = Number(source[key]);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
  };
  const color = (key: string, fallback: string) => /^#[0-9a-f]{6}$/i.test(String(source[key] || '')) ? String(source[key]) : fallback;
  const boolean = (key: string, fallback: boolean) => typeof source[key] === 'boolean' ? source[key] : fallback;
  const themeColor = color('themeColor', DEFAULT_CATALOGUE_DESIGN.themeColor);
  return {
    designSchemaVersion: Number.isFinite(Number(source.designSchemaVersion)) ? Math.max(0, Math.min(2, Number(source.designSchemaVersion))) : 0,
    cataloguePageOrder: Array.isArray(source.cataloguePageOrder) ? source.cataloguePageOrder.slice(0, 250).map((key: unknown) => cleanText(key, 100)).filter(Boolean) : [],
    hiddenCataloguePages: Array.isArray(source.hiddenCataloguePages) ? [...new Set(source.hiddenCataloguePages.slice(0, 250).map((key: unknown) => cleanText(key, 100)).filter(Boolean))] : [],
    customPages: Array.isArray(source.customPages) ? source.customPages.slice(0, 50).flatMap((page: any) => {
      const id = cleanText(page?.id, 80).replace(/[^a-zA-Z0-9_-]/g, '');
      if (!id) return [];
      return [{ id, title: cleanText(page?.title, 160), body: cleanText(page?.body, 5000), images: Array.isArray(page?.images) ? page.images.slice(0, 4).map(cleanImage) : [] }];
    }) : [],
    customElements: Array.isArray(source.customElements) ? source.customElements.slice(0, 200).flatMap((item: any) => {
      const id = cleanText(item?.id, 80).replace(/[^a-zA-Z0-9_-]/g, '');
      const pageKey = cleanText(item?.pageKey, 100);
      const kind = ['text','image','ribbon','table'].includes(item?.kind) ? item.kind : null;
      if (!id || !kind || !/^(front-cover|introduction|back-cover|product:[\w.-]+|custom:[\w-]+|contents)$/.test(pageKey)) return [];
      const finite = (value: unknown, fallback: number, min: number, max: number) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
      const cells = Array.isArray(item.cells) ? item.cells.slice(0, 20).map((row: unknown) => Array.isArray(row) ? row.slice(0, 12).map(cell => cleanText(cell, 160)) : []) : undefined;
      return [{ id, pageKey, kind, content: cleanText(item.content, 3000), ...(kind === 'image' ? {src:cleanImage(item.src)} : {}), ...(kind === 'table' ? {cells:cells || []} : {}), x:finite(item.x, 10, -500, 710), y:finite(item.y, 10, -500, 780), width:finite(item.width, 40, 2, 210), height:finite(item.height, 20, 2, 280), color:/^#[0-9a-f]{6}$/i.test(String(item.color || '')) ? String(item.color).toUpperCase() : '#173C5C', backgroundColor:/^#[0-9a-f]{6}$/i.test(String(item.backgroundColor || '')) ? String(item.backgroundColor).toUpperCase() : '#DCEBFA' }];
    }) : [],
    componentLayouts: source.componentLayouts && typeof source.componentLayouts === 'object' && !Array.isArray(source.componentLayouts)
      ? Object.fromEntries(Object.entries(source.componentLayouts).slice(0, 150).flatMap(([key, raw]: [string, any]) => {
        if (!isCatalogueComponentLayoutKey(key) || !raw || typeof raw !== 'object') return [];
        const finite = (value: unknown, fallback: number, min: number, max: number) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
        const fontFamily = CATALOGUE_FONT_OPTIONS.find(font => font.value === raw.fontFamily)?.value;
        const textAlign = ['left', 'center', 'right', 'justify'].includes(raw.textAlign) ? raw.textAlign : undefined;
        const color = /^#[0-9a-f]{6}$/i.test(String(raw.color || '')) ? String(raw.color) : undefined;
        const backgroundColor = /^#[0-9a-f]{6}$/i.test(String(raw.backgroundColor || '')) ? String(raw.backgroundColor).toUpperCase() : undefined;
        const textOutlineColor = /^#[0-9a-f]{6}$/i.test(String(raw.textOutlineColor || '')) ? String(raw.textOutlineColor).toUpperCase() : undefined;
        const textShadowColor = /^#[0-9a-f]{6}$/i.test(String(raw.textShadowColor || '')) ? String(raw.textShadowColor).toUpperCase() : undefined;
        return [[key, { x: finite(raw.x, 0, -2000, 2000), y: finite(raw.y, 0, -2000, 2000), scale: finite(raw.scale, 1, 0.25, 3), fontSize: finite(raw.fontSize, 0, 0, 100), ...(raw.rotation !== undefined ? {rotation:finite(raw.rotation, 0, -180, 180)} : {}), ...(raw.opacity !== undefined ? {opacity:finite(raw.opacity, 1, 0, 1)} : {}), ...(fontFamily ? {fontFamily} : {}), ...(typeof raw.bold === 'boolean' ? {bold:raw.bold} : {}), ...(typeof raw.italic === 'boolean' ? {italic:raw.italic} : {}), ...(typeof raw.underline === 'boolean' ? {underline:raw.underline} : {}), ...(textAlign ? {textAlign} : {}), ...(color ? {color} : {}), ...(backgroundColor ? {backgroundColor} : {}), ...(textOutlineColor ? {textOutlineColor} : {}), ...(raw.textOutlineWidth !== undefined ? {textOutlineWidth:finite(raw.textOutlineWidth, 0, 0, 8)} : {}), ...(textShadowColor ? {textShadowColor} : {}), ...(raw.textShadowBlur !== undefined ? {textShadowBlur:finite(raw.textShadowBlur, 0, 0, 24)} : {}), ...(raw.textShadowOpacity !== undefined ? {textShadowOpacity:finite(raw.textShadowOpacity, 0.6, 0, 1)} : {}), ...(raw.textShadowOffsetX !== undefined ? {textShadowOffsetX:finite(raw.textShadowOffsetX, 0, -24, 24)} : {}), ...(raw.textShadowOffsetY !== undefined ? {textShadowOffsetY:finite(raw.textShadowOffsetY, 2, -24, 24)} : {}) }]];
      })) : {},
    coverProductImageCrops: Array.from({ length: 5 }, (_, index) => normalizeCatalogueCoverPhotoFit(
      Array.isArray(source.coverProductImageCrops) ? source.coverProductImageCrops[index] : null
    )),
    canvasBackgroundUrl: cleanImage(source.canvasBackgroundUrl) || '/catalogue/master-canvas.jpg', coverHeroImageUrl: cleanImage(source.coverHeroImageUrl),
    coverProductImages: Array.isArray(source.coverProductImages) ? source.coverProductImages.slice(0,5).map(cleanImage) : ['', '', '', '', ''],
    introTitle: cleanText(source.introTitle,120), introSummary: cleanText(source.introSummary,1000), hocIntroduction: cleanText(source.hocIntroduction,3000), lactoIntroduction: cleanText(source.lactoIntroduction,3000), approachText: cleanText(source.approachText,500), introProductImages: Array.isArray(source.introProductImages) ? source.introProductImages.slice(0,8).map(cleanImage) : Array(8).fill(''),
    backThankYou: cleanText(source.backThankYou,120), backMessage: cleanText(source.backMessage,1000), backQrUrl: cleanImage(source.backQrUrl),
    hocLogoUrl: cleanImage(source.hocLogoUrl),
    secondaryLogoUrl: cleanImage(source.secondaryLogoUrl),
    secondaryLogoLabel: cleanText(source.secondaryLogoLabel, 80),
    headerSubtitle: cleanText(source.headerSubtitle, 100),
    headerLogoScale: range('headerLogoScale', 1, 0.6, 1.5),
    productLogoSelection: selection('productLogoSelection'),
    productLogoPosition: position('productLogoPosition'),
    productLogoOpacity: opacity('productLogoOpacity', 1, 1),
    photoShadowOpacity: opacity('photoShadowOpacity', 0.28, 0.5),
    watermarkSelection: selection('watermarkSelection'),
    watermarkOpacity: opacity('watermarkOpacity', 0.1, 0.3),
    watermarkPosition: position('watermarkPosition'),
    watermarkScale: range('watermarkScale', 1, 0.45, 1.8),
    watermarkRotation: range('watermarkRotation', 0, -45, 45),
    watermarkX: range('watermarkX', 0, -60, 60),
    watermarkY: range('watermarkY', 0, -60, 60),
    backgroundWaveOpacity: opacity('backgroundWaveOpacity', 0.08, 0.1),
    themeColor,
    coverTitle: cleanText(source.coverTitle, 120),
    coverSubtitle: cleanText(source.coverSubtitle, 160),
    coverIntroduction: cleanText(source.coverIntroduction, 3000),
    coverLogoSelection: cleanChoice(source.coverLogoSelection, ['hoc', 'secondary', 'both', 'none'], 'hoc'),
    coverLogoPosition: position('coverLogoPosition'),
    coverLogoOpacity: opacity('coverLogoOpacity', 1, 1),
    coverTitleColor: color('coverTitleColor', DEFAULT_CATALOGUE_DESIGN.coverTitleColor),
    coverTitleUseGradient: boolean('coverTitleUseGradient', DEFAULT_CATALOGUE_DESIGN.coverTitleUseGradient),
    coverTitleGradientStart: color('coverTitleGradientStart', DEFAULT_CATALOGUE_DESIGN.coverTitleGradientStart),
    coverTitleGradientMiddle: color('coverTitleGradientMiddle', DEFAULT_CATALOGUE_DESIGN.coverTitleGradientMiddle),
    coverTitleGradientEnd: color('coverTitleGradientEnd', DEFAULT_CATALOGUE_DESIGN.coverTitleGradientEnd),
    coverTitleOutlineColor: color('coverTitleOutlineColor', DEFAULT_CATALOGUE_DESIGN.coverTitleOutlineColor),
    coverTitleOutlineWidth: range('coverTitleOutlineWidth', DEFAULT_CATALOGUE_DESIGN.coverTitleOutlineWidth, 0, 3),
    coverTitleShadowEnabled: boolean('coverTitleShadowEnabled', DEFAULT_CATALOGUE_DESIGN.coverTitleShadowEnabled),
    coverTitleShadowColor: color('coverTitleShadowColor', DEFAULT_CATALOGUE_DESIGN.coverTitleShadowColor),
    coverTitleShadowOpacity: opacity('coverTitleShadowOpacity', DEFAULT_CATALOGUE_DESIGN.coverTitleShadowOpacity, 1),
    coverTitleShadowBlur: range('coverTitleShadowBlur', DEFAULT_CATALOGUE_DESIGN.coverTitleShadowBlur, 0, 12),
    coverTitleShadowOffsetX: range('coverTitleShadowOffsetX', DEFAULT_CATALOGUE_DESIGN.coverTitleShadowOffsetX, -12, 12),
    coverTitleShadowOffsetY: range('coverTitleShadowOffsetY', DEFAULT_CATALOGUE_DESIGN.coverTitleShadowOffsetY, -12, 12),
    ribbonGradientStart: color('ribbonGradientStart', DEFAULT_CATALOGUE_DESIGN.ribbonGradientStart),
    ribbonGradientEnd: color('ribbonGradientEnd', DEFAULT_CATALOGUE_DESIGN.ribbonGradientEnd),
    backTitle: cleanText(source.backTitle, 120),
    backDescription: cleanText(source.backDescription, 3000),
    companyName: cleanText(source.companyName, 160),
    companyAddress: cleanText(source.companyAddress, 500),
    companyPhone: cleanText(source.companyPhone, 300),
    companyEmail: cleanText(source.companyEmail, 200),
    companyWebsite: cleanText(source.companyWebsite, 200),
    companySocialLinks: Array.isArray(source.companySocialLinks) ? source.companySocialLinks.slice(0, 8).flatMap((item: any) => {
      const label = cleanText(item?.label, 40);
      const url = cleanText(item?.url, 300);
      return label && /^https:\/\/[A-Za-z0-9.-]+(?:\/[^\s]*)?$/i.test(url) ? [{ label, url }] : [];
    }) : [],
    backLogoSelection: cleanChoice(source.backLogoSelection, ['hoc', 'secondary', 'both', 'none'], 'hoc'),
    backLogoPosition: position('backLogoPosition'),
    backLogoOpacity: opacity('backLogoOpacity', 1, 1)
  };
}

export function cleanOverride(value: unknown): Record<string, unknown> {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, any> : {};
  const result: Record<string, unknown> = {};
  for (const key of ['title', 'subtitle', 'modelNumber', 'categoryName'] as const) {
    if (typeof source[key] === 'string') result[key] = cleanText(source[key], 240);
  }
  if (Array.isArray(source.specifications)) result.specifications = cleanSpecifications(source.specifications);
  if (Array.isArray(source.features)) result.features = cleanStringList(source.features).filter(text => !COMMERCIAL_LABEL.test(text));
  if (Array.isArray(source.applications)) result.applications = cleanStringList(source.applications).filter(text => !COMMERCIAL_LABEL.test(text));
  if (Array.isArray(source.cctOptions)) result.cctOptions = cleanStringList(source.cctOptions, 12);
  if (Array.isArray(source.variants)) {
    result.variants = source.variants.slice(0, 100).map((row: any) => {
      const clean: Record<string, string> = {};
      for (const [key, cell] of Object.entries(row || {}).slice(0, 30)) {
        if (/price|mrp|rate|discount|cost|margin/i.test(key)) continue;
        const text = cleanText(cell, 120);
        if (text && !COMMERCIAL_LABEL.test(text)) clean[key] = text;
      }
      return clean;
    });
  }
  if (Array.isArray(source.variantColumns)) {
    result.variantColumns = source.variantColumns.slice(0, 20).flatMap((column: any) => {
      const key = cleanText(column?.key, 60);
      const label = cleanText(column?.label, 80);
      if (!key || !label || /price|mrp|rate|discount|cost|margin/i.test(key + ' ' + label)) return [];
      return [{ key, label }];
    });
  }
  if (typeof source.mainImage === 'string') result.mainImage = cleanImage(source.mainImage);
  if (Array.isArray(source.additionalImages)) result.additionalImages = source.additionalImages.slice(0, 2).map(cleanImage).filter(Boolean);
  if (typeof source.mainImageHasTransparency === 'boolean') result.mainImageHasTransparency = source.mainImageHasTransparency;
  if (Array.isArray(source.additionalImageTransparency)) result.additionalImageTransparency = source.additionalImageTransparency.slice(0, 2).map((value: unknown) => value === true);
  if (source.imageTransforms && typeof source.imageTransforms === 'object' && !Array.isArray(source.imageTransforms)) {
    result.imageTransforms = Object.fromEntries(Object.entries(source.imageTransforms).slice(0, 3).flatMap(([key, raw]: [string, any]) => {
      if (!['main', 'additional-1', 'additional-2'].includes(key) || !raw || typeof raw !== 'object') return [];
      const finite = (value: unknown, fallback: number, min: number, max: number) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
      return [[key, { x: finite(raw.x, 0, -100, 100), y: finite(raw.y, 0, -100, 100), zoom: finite(raw.zoom, 1, 0.25, 3) }]];
    }));
  }
  if (source.componentLayouts && typeof source.componentLayouts === 'object' && !Array.isArray(source.componentLayouts)) {
    result.componentLayouts = Object.fromEntries(Object.entries(source.componentLayouts).slice(0, 20).flatMap(([key, raw]: [string, any]) => {
      if (!CATALOGUE_PRODUCT_LOCAL_COMPONENTS.has(key) || !raw || typeof raw !== 'object') return [];
      const finite = (value: unknown, fallback: number, min: number, max: number) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Number(value))) : fallback;
      const fontFamily = CATALOGUE_FONT_OPTIONS.find(font => font.value === raw.fontFamily)?.value;
      const textAlign = ['left', 'center', 'right', 'justify'].includes(raw.textAlign) ? raw.textAlign : undefined;
      const color = /^#[0-9a-f]{6}$/i.test(String(raw.color || '')) ? String(raw.color) : undefined;
      const backgroundColor = /^#[0-9a-f]{6}$/i.test(String(raw.backgroundColor || '')) ? String(raw.backgroundColor).toUpperCase() : undefined;
      const textOutlineColor = /^#[0-9a-f]{6}$/i.test(String(raw.textOutlineColor || '')) ? String(raw.textOutlineColor).toUpperCase() : undefined;
      const textShadowColor = /^#[0-9a-f]{6}$/i.test(String(raw.textShadowColor || '')) ? String(raw.textShadowColor).toUpperCase() : undefined;
      return [[key, { x: finite(raw.x, 0, -2000, 2000), y: finite(raw.y, 0, -2000, 2000), scale: finite(raw.scale, 1, 0.25, 3), fontSize: finite(raw.fontSize, 0, 0, 100), ...(raw.rotation !== undefined ? {rotation:finite(raw.rotation, 0, -180, 180)} : {}), ...(raw.opacity !== undefined ? {opacity:finite(raw.opacity, 1, 0, 1)} : {}), ...(fontFamily ? {fontFamily} : {}), ...(typeof raw.bold === 'boolean' ? {bold:raw.bold} : {}), ...(typeof raw.italic === 'boolean' ? {italic:raw.italic} : {}), ...(typeof raw.underline === 'boolean' ? {underline:raw.underline} : {}), ...(textAlign ? {textAlign} : {}), ...(color ? {color} : {}), ...(backgroundColor ? {backgroundColor} : {}), ...(textOutlineColor ? {textOutlineColor} : {}), ...(raw.textOutlineWidth !== undefined ? {textOutlineWidth:finite(raw.textOutlineWidth, 0, 0, 8)} : {}), ...(textShadowColor ? {textShadowColor} : {}), ...(raw.textShadowBlur !== undefined ? {textShadowBlur:finite(raw.textShadowBlur, 0, 0, 24)} : {}), ...(raw.textShadowOpacity !== undefined ? {textShadowOpacity:finite(raw.textShadowOpacity, 0.6, 0, 1)} : {}), ...(raw.textShadowOffsetX !== undefined ? {textShadowOffsetX:finite(raw.textShadowOffsetX, 0, -24, 24)} : {}), ...(raw.textShadowOffsetY !== undefined ? {textShadowOffsetY:finite(raw.textShadowOffsetY, 2, -24, 24)} : {}) }]];
    }));
  }
  if (source.visibleSections && typeof source.visibleSections === 'object') {
    const visible: Record<string, boolean> = {};
    for (const key of ALLOWED_SECTIONS) if (typeof source.visibleSections[key] === 'boolean') visible[key] = source.visibleSections[key];
    result.visibleSections = visible;
  }
  if (source.sectionLabels && typeof source.sectionLabels === 'object') {
    const labels: Record<string, string> = {};
    for (const key of ALLOWED_SECTIONS) if (typeof source.sectionLabels[key] === 'string') labels[key] = cleanText(source.sectionLabels[key], 80);
    result.sectionLabels = labels;
  }
  if (source.designSettings && typeof source.designSettings === 'object') result.designSettings = cleanDesignSettings(source.designSettings);
  return result;
}

function sendStorageError(res: Response, error: unknown): void {
  const message = String((error as any)?.message || error || '');
  const missingTable = /doesn't exist|no such table|ER_NO_SUCH_TABLE|unknown table/i.test(message);
  res.status(missingTable ? 503 : 500).json({
    error: missingTable ? 'CATALOGUE_SCHEMA_NOT_INSTALLED' : 'CATALOGUE_STORAGE_ERROR',
    message: missingTable ? 'Catalogue Studio storage is not installed. Apply the reviewed migration after owner approval.' : 'Catalogue Studio storage is temporarily unavailable.'
  });
}

export function registerCatalogueStudioRoutes(app: Express): void {
  app.post('/api/catalogue-studio/assets', async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: 'FORBIDDEN' });
    try {
      const image = await inspectCatalogueImageDataUrl(req.body?.dataUrl);
      const configured = String(process.env.UPLOAD_STORAGE_PATH || process.env.HOC_DATA_DIR || process.env.DATA_DIR || '').trim();
      const uploadsRoot = configured
        ? path.resolve(configured)
        : resolveHostingerPersistentUploadsDir(process.cwd()) || path.join(process.cwd(), 'data', 'uploads');
      await fs.mkdir(uploadsRoot, { recursive: true });
      const filename = 'catalogue-' + randomUUID() + '.' + image.format;
      await fs.writeFile(path.join(uploadsRoot, filename), image.buffer, { flag: 'wx', mode: 0o640 });
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(201).json({
        url: '/uploads/' + filename,
        hasTransparency: image.hasTransparency,
        width: image.width,
        height: image.height
      });
    } catch (error) {
      const code = String((error as any)?.message || '');
      if (code.startsWith('CATALOGUE_IMAGE_')) {
        return res.status(code === 'CATALOGUE_IMAGE_TOO_LARGE_OR_INVALID' ? 413 : 400).json({ error: code });
      }
      res.status(500).json({ error: 'CATALOGUE_ASSET_STORAGE_ERROR', message: 'Could not store this catalogue image.' });
    }
  });
  app.get('/api/catalogue-studio/overrides', async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: 'FORBIDDEN' });
    try {
      const pool = await initMySQLPool();
      if (!pool) return res.status(503).json({ error: 'DATABASE_UNAVAILABLE', message: 'Catalogue storage is unavailable.' });
      const [rows] = await pool.execute<any[]>(`SELECT product_id, override_json FROM ${TABLE} ORDER BY updated_at DESC LIMIT 2000`);
      const overrides: Record<string, unknown> = {};
      for (const row of rows) {
        try { overrides[String(row.product_id)] = cleanOverride(JSON.parse(String(row.override_json))); } catch { /* Ignore one malformed override; other products remain available. */ }
      }
      res.setHeader('Cache-Control', 'private, no-store');
      res.json({ overrides });
    } catch (error) { sendStorageError(res, error); }
  });

  app.put('/api/catalogue-studio/overrides/:productId', async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: 'FORBIDDEN' });
    const productId = cleanText(req.params.productId, 191);
    if (!productId) return res.status(400).json({ error: 'INVALID_PRODUCT_ID' });
    const override = cleanOverride(req.body);
    const encoded = JSON.stringify(override);
    if (encoded.length > 1_000_000) return res.status(413).json({ error: 'OVERRIDE_TOO_LARGE' });
    try {
      const pool = await initMySQLPool();
      if (!pool) return res.status(503).json({ error: 'DATABASE_UNAVAILABLE', message: 'Catalogue storage is unavailable.' });
      const actor = cleanText((req as any).user?.userId || (req as any).user?.identifier, 191) || null;
      await pool.execute(
        `INSERT INTO ${TABLE} (product_id, override_json, updated_by) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE override_json = VALUES(override_json), updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP`,
        [productId, encoded, actor]
      );
      res.json({ success: true, override });
    } catch (error) { sendStorageError(res, error); }
  });

  app.delete('/api/catalogue-studio/overrides/:productId', async (req, res) => {
    if (!isAdmin(req)) return res.status(403).json({ error: 'FORBIDDEN' });
    const productId = cleanText(req.params.productId, 191);
    if (!productId) return res.status(400).json({ error: 'INVALID_PRODUCT_ID' });
    try {
      const pool = await initMySQLPool();
      if (!pool) return res.status(503).json({ error: 'DATABASE_UNAVAILABLE', message: 'Catalogue storage is unavailable.' });
      await pool.execute(`DELETE FROM ${TABLE} WHERE product_id = ?`, [productId]);
      res.json({ success: true });
    } catch (error) { sendStorageError(res, error); }
  });
}
