import fs from 'node:fs';
import path from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, PDFPage } from 'pdf-lib';

export type CrmReportTheme = { primary?: string; accent?: string; surface?: string; surface2?: string; surface3?: string; card?: string; text?: string; inverseText?: string };
const hexColor = (value: unknown, fallback: string) => {
  const match = String(value || '').match(/^#?([0-9a-f]{6})$/i);
  const hex = match?.[1] || fallback;
  return rgb(parseInt(hex.slice(0,2),16)/255, parseInt(hex.slice(2,4),16)/255, parseInt(hex.slice(4,6),16)/255);
};
const first = (row: any, keys: string[]) => {
  for (const key of keys) {
    const value = row?.[key];
    if (value === undefined || value === null || value === '') continue;
    if (typeof value === 'object') {
      const nested = value.name || value.fullName || value.shopName || value.mobile || value.phone || '';
      if (nested) return String(nested);
      continue;
    }
    return String(value);
  }
  return '';
};
const clean = (value: string, limit: number) => value.replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);
const amountOf = (row: any) => Number(row?.totalAmount || row?.grandTotal || row?.amount || row?.revenue || 0) || 0;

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
  const pageSize: [number, number] = [595.28, 841.89];
  const left = 36;
  const widths = [62, 104, 68, 68, 94, 66, 61];
  const headers = ['Date / Time', 'Shop / Party', 'Contact', 'Mobile', 'Activity / Product', 'Status', 'Amount (Rs.)'];
  let page: PDFPage;
  let y: number;
  const summaryRep = summary.find(line => line.startsWith('Representative:'))?.replace('Representative:', '').trim() || 'Sales Team';
  const summaryMonth = summary.find(line => line.startsWith('Report Month:'))?.replace('Report Month:', '').trim() || '';
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
  const drawBrand = (target: PDFPage, firstPage: boolean) => {
    target.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: pageSize[1], color: surface });
    target.drawRectangle({ x: 0, y: 790, width: pageSize[0], height: 51.89, color: primary });
    target.drawRectangle({ x: 0, y: 786, width: pageSize[0], height: 4, color: accent });
    target.drawRectangle({ x: left, y: 801, width: 30, height: 25, color: card, borderColor: accent, borderWidth: 1 });
    target.drawText('HOC', { x: left + 2, y: 809, size: 9, font, color: primary });
    target.drawText('LIGHT', { x: left + 2, y: 803, size: 5.5, font, color: primary });
    target.drawText('LACTO', { x: left + 38, y: 809, size: 10, font, color: inverseText });
    target.drawText('ENTERPRISE', { x: left + 38, y: 801, size: 6, font, color: inverseText });
    if (!firstPage) target.drawText('MONTHLY SALES REPORT', { x: 420, y: 808, size: 8, font, color: inverseText });
  };
  const newPage = (firstPage = false) => {
    page = doc.addPage(pageSize);
    drawBrand(page, firstPage);
    y = firstPage ? 772 : 765;
  };
  const drawLine = (text: string, size = 9, color = bodyText, maxWidth = 515) => {
    let line = '';
    const chars = [...segmenter.segment(String(text))].map(part => part.segment);
    for (const ch of chars) {
      if (line && font.widthOfTextAtSize(line + ch, size) > maxWidth) {
        if (y < 55) newPage();
        page.drawText(line, { x: left, y, size, font, color }); y -= size + 5; line = '';
      }
      line += ch;
    }
    if (line) { if (y < 55) newPage(); page.drawText(line, { x: left, y, size, font, color }); y -= size + 5; }
  };
  const drawTableHeader = (title: string, count: number) => {
    if (y < 120) newPage();
    page.drawText(`${title} · ${count} records`, { x: left, y, size: 11, font, color: primary });
    y -= 17;
    page.drawRectangle({ x: left, y: y - 3, width: 523, height: 18, color: primary });
    let x = left + 4;
    headers.forEach((header, index) => { page.drawText(header, { x, y: y + 2, size: 6.3, font, color: inverseText, maxWidth: widths[index] - 5 }); x += widths[index]; });
    y -= 21;
  };
  const wrapCell = (value: string, maxWidth: number, size: number) => {
    const out: string[] = [];
    let line = '';
    for (const part of segmenter.segment(value)) {
      if (line && font.widthOfTextAtSize(line + part.segment, size) > maxWidth) { out.push(line); line = ''; }
      line += part.segment;
    }
    if (line) out.push(line);
    return out.slice(0, 3);
  };
  newPage(true);
  page.drawText('HOC Lighting · Lacto Enterprise', { x: left, y: 765, size: 15, font, color: inverseText });
  page.drawText('Monthly Sales Activity Report', { x: left, y: 747, size: 9, font, color: inverseText });
  y = 765;
  page.drawText(summaryRep, { x: left, y, size: 17, font, color: primary });
  y -= 21;
  drawLine(`Sales Representative · ${summaryMonth}`, 10, bodyText);
  drawLine(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`, 8);
  y -= 5;
  summary.filter(line => !line.startsWith('Representative:') && !line.startsWith('Report Month:') && !line.startsWith('TARGET|')).forEach(line => drawLine(line, 8));
  const targetLines = summary.filter(value => value.startsWith('TARGET|'));
  for (const line of targetLines) {
    const [, rep, metric, actualRaw, targetRaw] = line.split('|');
    const actual = Number(actualRaw) || 0; const target = Number(targetRaw) || 0;
    drawLine(`${rep} · ${metric.toUpperCase()}: ${metric.toLowerCase() === 'revenue' ? 'Rs. ' : ''}${actual.toLocaleString('en-IN')} / ${metric.toLowerCase() === 'revenue' ? 'Rs. ' : ''}${target.toLocaleString('en-IN')} · ${target ? Math.round(actual * 100 / target) : (actual ? 100 : 0)}% achieved`, 8, primary);
  }
  const chartGroups = [
    { title: 'CALLS & VISITS', metrics: ['calls','visits'] },
    { title: 'INQUIRIES & ORDERS', metrics: ['inquiries','orders'] },
    { title: 'REVENUE', metrics: ['revenue'] }
  ];
  if (targetLines.length) {
    if (y < 175) newPage();
    chartGroups.forEach(group => {
      const values = group.metrics.map(metric => {
        const parts = targetLines.find(value => value.split('|')[2].toLowerCase() === metric);
        return { metric, achieved: Number(parts?.split('|')[3]) || 0, target: Number(parts?.split('|')[4]) || 0 };
      });
      page.drawRectangle({ x: left, y: y - 39, width: 523, height: 38, color: card, borderColor: surface3, borderWidth: .5 });
      page.drawText(group.title, { x: left + 6, y: y - 10, size: 7, font, color: primary });
      values.forEach((entry, index) => {
        const rowY = y - 21 - index * 9;
        const label = entry.metric.toUpperCase();
        page.drawText(label, { x: left + 7, y: rowY, size: 5.8, font, color: bodyText });
        page.drawRectangle({ x: left + 93, y: rowY - 1, width: 320, height: 4, color: surface3 });
        const ratio = entry.target > 0 ? Math.min(1, entry.achieved / entry.target) : (entry.achieved > 0 ? 1 : 0);
        page.drawRectangle({ x: left + 93, y: rowY - 1, width: 320 * ratio, height: 4, color: primary });
        page.drawText(`${entry.achieved.toLocaleString('en-IN')} / ${entry.target.toLocaleString('en-IN')}`, { x: left + 420, y: rowY - 1, size: 5.8, font, color: bodyText });
      });
      y -= 45;
    });
  }
  if (detailed) for (const [title, rows] of Object.entries(groups)) {
    drawTableHeader(title, rows.length);
    let groupAmount = 0;
    rows.forEach((row: any, index: number) => {
      const amount = amountOf(row); groupAmount += amount;
      const when = first(row, ['timestamp','createdAt','completedAt','completionDate','date','dueDate','orderDate']);
      const party = first(row, ['shopName','customerShopName','customerName','partyName','fullName','companyName']) || '—';
      const contact = first(row, ['contactPerson','visitorName','name','customerName']);
      const mobile = first(row, ['mobileNumber','customerMobile','mobile','phone','customerPhone']);
      const activity = first(row, ['productInterest','productName','modelNumber','purpose','title','description','stage','status']) || title;
      const status = first(row, ['outcome','response','interestStatus','orderStatus','status']);
      const values = [when, party, contact, mobile, activity, status, amount ? amount.toLocaleString('en-IN') : ''];
      const lines = values.map((value, i) => wrapCell(clean(String(value || '—'), i === 1 ? 80 : 60), widths[i] - 7, 6.4));
      const lineCount = Math.max(1, ...lines.map(value => value.length));
      const rowHeight = lineCount * 8 + 5;
      if (y - rowHeight < 55) { newPage(); drawTableHeader(title, rows.length); }
      page.drawRectangle({ x: left, y: y - rowHeight + 3, width: 523, height: rowHeight, color: index % 2 ? card : surface2, borderColor: surface3, borderWidth: .25 });
      let x = left + 4;
      lines.forEach((cellLines, col) => {
        cellLines.forEach((value, lineIndex) => page.drawText(value, { x, y: y - 5 - lineIndex * 8, size: 6.4, font, color: bodyText }));
        x += widths[col];
      });
      y -= rowHeight;
    });
    const totalY = y - 17;
    if (totalY < 55) newPage();
    page.drawRectangle({ x: left, y: y - 18, width: 523, height: 18, color: surface3 });
    page.drawText(`TOTAL · ${rows.length} records`, { x: left + 5, y: y - 12, size: 7.5, font, color: primary });
    page.drawText(`Rs. ${groupAmount.toLocaleString('en-IN')}`, { x: left + 450, y: y - 12, size: 7.5, font, color: primary });
    y -= 28;
  }
  const pages = doc.getPages();
  pages.forEach((p, index) => { p.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: 3, color: accent }); p.drawText(`HOC LIGHT · LACTO ENTERPRISE  ·  ${index + 1} / ${pages.length}`, { x: left, y: 22, size: 7, font, color: primary }); });
  return doc.save();
}
