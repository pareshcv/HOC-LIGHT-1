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
  const hocLogoPath = ['public/logos/hoc-light.jpg', 'dist/logos/hoc-light.jpg'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  const lactoLogoPath = ['public/logos/lacto-enterprise.jpg', 'dist/logos/lacto-enterprise.jpg'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  const hocLogo = hocLogoPath ? await doc.embedJpg(fs.readFileSync(hocLogoPath)) : null;
  const lactoLogo = lactoLogoPath ? await doc.embedJpg(fs.readFileSync(lactoLogoPath)) : null;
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
  const widths = [48, 38, 92, 62, 62, 104, 60, 57];
  const headers = ['Date', 'Time', 'Shop / Party', 'Contact', 'Mobile', 'Activity / Product', 'Status', 'Amount (Rs.)'];
  let page: PDFPage;
  let y: number;
  const summaryRep = summary.find(line => line.startsWith('Representative:'))?.replace('Representative:', '').trim() || 'Sales Team';
  const summaryMonth = summary.find(line => line.startsWith('Report Month:'))?.replace('Report Month:', '').trim() || '';
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
  const drawBrand = (target: PDFPage, firstPage: boolean) => {
    target.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: pageSize[1], color: surface });
    if (firstPage) {
      const bandWidth = pageSize[0] * 0.5;
      const bandX = (pageSize[0] - bandWidth) / 2;
      const bandHeight = 79.89 * 0.6;
      const bandBottom = pageSize[1] - bandHeight;
      target.drawRectangle({ x: bandX, y: bandBottom, width: bandWidth, height: bandHeight, color: primary });
      target.drawRectangle({ x: bandX, y: bandBottom - 2.4, width: bandWidth, height: 2.4, color: accent });
      const tileSize = 36;
      const tileY = bandBottom + (bandHeight - tileSize) / 2;
      const drawLogoTile = (logo: typeof hocLogo, x: number) => {
        target.drawRectangle({ x, y: tileY, width: tileSize, height: tileSize, color: card, borderColor: accent, borderWidth: .5 });
        if (!logo) return;
        const scale = Math.min(30 / logo.width, 30 / logo.height);
        const width = logo.width * scale, height = logo.height * scale;
        target.drawImage(logo, { x: x + (tileSize - width) / 2, y: tileY + (tileSize - height) / 2, width, height });
      };
      drawLogoTile(hocLogo, bandX + 10);
      drawLogoTile(lactoLogo, bandX + 50);
      const titleX = bandX + 94;
      target.drawText('LACTO ENTERPRISE  ·  HOC LIGHT', { x: titleX, y: bandBottom + 27, size: 9.5, font, color: inverseText });
      target.drawText('Sales CRM Calling & Visit Report', { x: titleX, y: bandBottom + 12, size: 7.5, font, color: inverseText });
    }
  };
  const newPage = (firstPage = false) => {
    page = doc.addPage(pageSize);
    drawBrand(page, firstPage);
    y = firstPage ? 770 : 805;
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
  page.drawText(summaryRep, { x: left, y, size: 17, font, color: primary });
  y -= 21;
  drawLine(`Sales Representative · ${summaryMonth}`, 10, bodyText);
  drawLine(`Generated: ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`, 8);
  y -= 5;
  summary.filter(line => !line.startsWith('Representative:') && !line.startsWith('Report Month:') && !line.startsWith('TARGET|')).forEach(line => drawLine(line, 8));
  const targetLines = summary.filter(value => value.startsWith('TARGET|'));
  for (const line of targetLines) {
    const [, , metric, actualRaw, targetRaw] = line.split('|');
    const actual = Number(actualRaw) || 0; const target = Number(targetRaw) || 0;
    if (target <= 0) continue;
    drawLine(`${metric.toUpperCase()}: ${metric.toLowerCase() === 'revenue' ? 'Rs. ' : ''}${actual.toLocaleString('en-IN')} / ${metric.toLowerCase() === 'revenue' ? 'Rs. ' : ''}${target.toLocaleString('en-IN')} · ${Math.min(100, Math.round(actual * 100 / target))}% achieved`, 8, primary);
  }
  const chartMetrics = targetLines.map(line => { const [, , metric, achievedRaw, targetRaw] = line.split('|'); return { metric, achieved: Number(achievedRaw)||0, target: Number(targetRaw)||0 }; }).filter(item=>item.target>0);
  if (chartMetrics.length) {
    if (y < 100 + chartMetrics.length * 38) newPage();
    chartMetrics.forEach(entry => {
      page.drawRectangle({ x:left, y:y-32, width:523, height:30, color:card, borderColor:surface3, borderWidth:.5 });
      page.drawText(entry.metric.toUpperCase(), { x:left+6, y:y-12, size:7, font, color:primary });
      const barX=left+100, barY=y-21, barWidth=270, scale=entry.target>0?Math.min(1,entry.achieved/entry.target):0;
      page.drawRectangle({x:barX,y:barY,width:barWidth,height:5,color:rgb(37/255,99/255,235/255)});
      page.drawRectangle({x:barX,y:barY,width:barWidth*scale,height:5,color:rgb(22/255,163/255,74/255)});
      page.drawText(`${entry.achieved.toLocaleString('en-IN')} / ${entry.target.toLocaleString('en-IN')}`, { x:left+385,y:y-22,size:6.4,font,color:bodyText });
      y-=35;
    });
    y-=4;
  }
  if (detailed) for (const [title, rows] of Object.entries(groups)) {
    if (!rows.length) continue;
    newPage();
    drawTableHeader(title, rows.length);
    let groupAmount = 0;
    rows.forEach((row: any, index: number) => {
      const amount = amountOf(row); groupAmount += amount;
      const rawWhen = first(row, ['timestamp','createdAt','completedAt','completionDate','date','dueDate','orderDate']);
      const parsedWhen = rawWhen ? new Date(rawWhen) : null;
      const whenDate = parsedWhen && !Number.isNaN(parsedWhen.getTime()) ? parsedWhen.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }) : rawWhen;
      const whenTime = parsedWhen && !Number.isNaN(parsedWhen.getTime()) ? parsedWhen.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '';
      const party = first(row, ['shopName','customerShopName','customerName','partyName','fullName','companyName']) || '—';
      const contact = first(row, ['contactPerson','visitorName','name','customerName']);
      const mobile = first(row, ['mobileNumber','customerMobile','mobile','phone','customerPhone']);
      const activity = first(row, ['productInterest','productName','modelNumber','purpose','title','description','stage','status']) || title;
      const status = first(row, ['outcome','response','interestStatus','orderStatus','status']);
      const values = [whenDate, whenTime, party, contact, mobile, activity, status, amount ? amount.toLocaleString('en-IN') : ''];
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
    if (y - 18 < 55) { newPage(); drawTableHeader(title, rows.length); }
    page.drawRectangle({ x: left, y: y - 18, width: 523, height: 18, color: surface3 });
    page.drawText(`TOTAL · ${rows.length} records`, { x: left + 5, y: y - 12, size: 7.5, font, color: primary });
    page.drawText(`Rs. ${groupAmount.toLocaleString('en-IN')}`, { x: left + 450, y: y - 12, size: 7.5, font, color: primary });
    y -= 28;
  }
  const pages = doc.getPages();
  pages.forEach((p, index) => { p.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: 3, color: accent }); p.drawText(`HOC LIGHT · LACTO ENTERPRISE  ·  ${index + 1} / ${pages.length}`, { x: left, y: 22, size: 7, font, color: primary }); });
  return doc.save();
}
