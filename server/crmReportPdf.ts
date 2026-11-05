import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, PDFPage } from 'pdf-lib';

/** Paginated Unicode export. No record limit or silent bottom-of-page truncation. */
export type CrmReportTheme = { primary?: string; accent?: string; surface?: string; surface2?: string; surface3?: string; card?: string; text?: string; inverseText?: string };
const hexColor = (value: unknown, fallback: string) => {
  const match = String(value || '').match(/^#?([0-9a-f]{6})$/i);
  const hex = match?.[1] || fallback;
  return rgb(parseInt(hex.slice(0,2),16)/255, parseInt(hex.slice(2,4),16)/255, parseInt(hex.slice(4,6),16)/255);
};

export async function createCrmReportPdf(summary: string[], groups: Record<string, any[]>, detailed: boolean, theme: CrmReportTheme = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const fontPath = ['dist/fonts/NotoSansGujarati.ttf', 'public/fonts/NotoSansGujarati.ttf'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  if (!fontPath) throw new Error('Gujarati report font is missing from the deployment package.');
  const font = await doc.embedFont(fs.readFileSync(fontPath), { subset: true });
  const primary = hexColor(theme.primary, '172E4D');
  const accent = hexColor(theme.accent, 'C79532');
  const surface = hexColor(theme.surface, 'F4F6FA');
  const surface2 = hexColor(theme.surface2, 'E8EDF4');
  const surface3 = hexColor(theme.surface3, 'DEE5EE');
  const card = hexColor(theme.card, 'FFFFFF');
  const bodyText = hexColor(theme.text, '172033');
  const inverseText = hexColor(theme.inverseText, 'FFFFFF');
  let page = doc.addPage([595.28, 841.89]);
  let y = 790;
  const paintPage = (target: PDFPage, firstPage = false) => {
    target.drawRectangle({ x: 0, y: 0, width: 595.28, height: 841.89, color: surface });
    target.drawRectangle({ x: 0, y: 790, width: 595.28, height: 51.89, color: primary });
    target.drawRectangle({ x: 0, y: 786, width: 595.28, height: 4, color: accent });
    if (!firstPage) target.drawText('HOC LIGHT  ·  MONTHLY SALES REPORT', { x: 40, y: 807, size: 10, font, color: inverseText });
  };
  paintPage(page, true);
  const segmenter = new Intl.Segmenter('gu', { granularity: 'grapheme' });
  const draw = (text: string, size = 10) => {
    const parts = String(text).replace(/[\r\n\t]+/g, ' ').trim();
    let line = '';
    const flush = () => {
      if (y < 55) { page = doc.addPage([595.28, 841.89]); paintPage(page); y = 760; }
      page.drawText(line, { x: 40, y, size, font, color: bodyText });
      y -= size + 9;
      line = '';
    };
    for (const { segment } of segmenter.segment(parts)) {
      if (line && font.widthOfTextAtSize(line + segment, size) > 510) flush();
      line += segment;
    }
    flush();
  };
  page.drawText('HOC Lighting · Lacto Enterprise', { x: 40, y: 813, size: 18, font, color: inverseText });
  page.drawText('Sales Activity CRM Report', { x: 40, y: 797, size: 10, font, color: inverseText });
  y = 770;
  draw(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`);
  draw(detailed ? 'DETAILED MONTHLY REPORT' : 'MONTHLY SUMMARY', 12);
  summary.forEach((line, index) => {
    if (y < 80) { page = doc.addPage([595.28, 841.89]); paintPage(page); y = 760; }
    if (line.startsWith('TARGET|')) {
      const [, rep, metric, actualRaw, targetRaw] = line.split('|');
      const actual = Number(actualRaw) || 0; const target = Number(targetRaw) || 0;
      const pct = target > 0 ? Math.min(100, actual * 100 / target) : actual > 0 ? 100 : 0;
      page.drawRectangle({ x: 36, y: y - 7, width: 523, height: 34, color: card, borderColor: accent, borderWidth: .45 });
      page.drawText(`${rep}  ·  ${metric.toUpperCase()}`, { x: 46, y: y + 12, size: 8, font, color: primary });
      const amountText = metric.toLowerCase() === 'revenue' ? `₹${actual.toLocaleString('en-IN')} / ₹${target.toLocaleString('en-IN')}` : `${actual.toLocaleString('en-IN')} / ${target.toLocaleString('en-IN')}`;
      page.drawText(`${amountText}  (${Math.round(pct)}%)`, { x: 352, y: y + 12, size: 8, font, color: bodyText });
      page.drawRectangle({ x: 46, y: y - 1, width: 493, height: 5, color: surface3 });
      page.drawRectangle({ x: 46, y: y - 1, width: Math.max(0, 493 * pct / 100), height: 5, color: primary });
      y -= 42;
      return;
    }
    page.drawRectangle({ x: 36, y: y - 5, width: 523, height: 25, color: index % 2 ? card : surface2, borderColor: accent, borderWidth: .45 });
    page.drawText(line, { x: 46, y: y + 2, size: 9, font, color: bodyText });
    y -= 32;
  });
  if (detailed) {
    for (const [title, rows] of Object.entries(groups)) {
      y -= 10;
      if (y < 90) { page = doc.addPage([595.28, 841.89]); paintPage(page); y = 760; }
      page.drawRectangle({ x: 36, y: y - 6, width: 523, height: 25, color: primary });
      page.drawText(`${title} (${rows.length})`, { x: 46, y: y + 2, size: 11, font, color: inverseText });
      y -= 30;
      rows.forEach((row, index) => {
        draw(`${index + 1}. ${Object.entries(row).map(([key, value]) => {
          if (value == null || value === '') return '';
          if (/photo|image|avatar/i.test(key)) return `${key}: ${String(value).startsWith('data:') ? 'Photo attached' : String(value).slice(0, 420)}`;
          const formatted = typeof value === 'object' ? JSON.stringify(value) : String(value);
          return `${key}: ${formatted.slice(0, 260)}`;
        }).filter(Boolean).join(' | ')}`);
        y -= 3;
      });
    }
  }
  const pages = doc.getPages();
  pages.forEach((p, index) => { p.drawRectangle({ x: 0, y: 0, width: 595.28, height: 3, color: accent }); p.drawText(`HOC LIGHT  ·  ${index + 1} / ${pages.length}`, { x: 40, y: 22, size: 8, font, color: primary }); });
  return doc.save();
}
