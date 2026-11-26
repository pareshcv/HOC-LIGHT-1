import fs from 'fs';
import path from 'path';
import { PDFDocument } from 'pdf-lib';
import { Product, WebsiteSettings } from '../src/types';
import { generateProductPdf } from './productPdfGenerator';

interface BrochureSource {
  products?: Product[];
  settings?: WebsiteSettings;
}

/**
 * Build a default catalogue only from persisted, active products and settings.
 * No bundled catalogue records or contact details are introduced.
 */
export async function ensureDefaultBrochureExists(
  brochurePath: string,
  source?: BrochureSource
): Promise<boolean> {
  if (fs.existsSync(brochurePath)) return true;

  const products = (Array.isArray(source?.products) ? source.products : [])
    .filter(product => product && product.id && product.status === 'active');
  if (products.length === 0) return false;

  const catalogue = await PDFDocument.create();
  for (const product of products) {
    const bytes = await generateProductPdf(product, source?.settings);
    const productPdf = await PDFDocument.load(bytes);
    const pages = await catalogue.copyPages(productPdf, productPdf.getPageIndices());
    pages.forEach(page => catalogue.addPage(page));
  }

  const directory = path.dirname(brochurePath);
  fs.mkdirSync(directory, { recursive: true });
  const temporaryPath = `${brochurePath}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(temporaryPath, await catalogue.save());
    fs.renameSync(temporaryPath, brochurePath);
    return true;
  } catch (error) {
    try { if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath); } catch {}
    throw error;
  }
}
