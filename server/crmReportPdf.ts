import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb } from 'pdf-lib';

/** Paginated Unicode export. No record limit or silent bottom-of-page truncation. */
export async function createCrmReportPdf(summary: string[], groups: Record<string, any[]>, detailed: boolean): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontPath = ['dist/fonts/NotoSansGujarati.ttf', 'public/fonts/NotoSansGujarati.ttf'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  if (!fontPath) throw new Error('Gujarati report font is missing from the deployment package.');
  const font = await doc.embedFont(fs.readFileSync(fontPath), { subset: true });
  let page = doc.addPage([595.28, 841.89]);
  let y = 790;
  const segmenter = new Intl.Segmenter('gu', { granularity: 'grapheme' });
  const draw = (text: string, size = 10) => {
    const parts = String(text).replace(/[\r\n\t]+/g, ' ').trim();
    let line = '';
    const flush = () => {
      if (y < 55) { page = doc.addPage([595.28, 841.89]); y = 790; }
      page.drawText(line, { x: 40, y, size, font, color: rgb(0.08, 0.12, 0.2) });
      y -= size + 9;
      line = '';
    };
    for (const { segment } of segmenter.segment(parts)) {
      if (line && font.widthOfTextAtSize(line + segment, size) > 510) flush();
      line += segment;
    }
    flush();
  };
  draw('HOC LIGHT · Sales Activity CRM Report', 17);
  draw(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`);
  draw(detailed ? 'FULL REPORT' : 'SUMMARY REPORT', 12);
  summary.forEach(line => draw(line));
  if (detailed) {
    for (const [title, rows] of Object.entries(groups)) {
      y -= 10;
      draw(`${title} (${rows.length})`, 13);
      rows.forEach((row, index) => {
        draw(`${index + 1}. ${Object.entries(row).map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value ?? ''}`).join(' | ')}`);
        y -= 3;
      });
    }
  }
  const pages = doc.getPages();
  pages.forEach((p, index) => p.drawText(`HOC LIGHT | ${index + 1} / ${pages.length}`, { x: 40, y: 28, size: 8, font }));
  return doc.save();
}
