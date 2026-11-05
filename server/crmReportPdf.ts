import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, rgb, PDFPage, StandardFonts } from 'pdf-lib';

export type CrmReportTheme = { primary?: string; accent?: string; surface?: string; surface2?: string; surface3?: string; card?: string; text?: string; inverseText?: string };

const normalizePdfHex = (value: unknown, fallback: string) => {
  const match = String(value || '').match(/^#?([0-9a-f]{6})$/i);
  return '#' + (match?.[1] || fallback);
};
const pdfLuminance = (hex: string) => {
  const channels = [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map(value => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
};
const pdfContrast = (first: string, second: string) => {
  const [light, dark] = [pdfLuminance(first), pdfLuminance(second)].sort((a, b) => b - a);
  return (light + .05) / (dark + .05);
};
const readablePdfHex = (preferred: string, background: string) => {
  if (pdfContrast(preferred, background) >= 4.5) return preferred;
  return pdfContrast('#000000', background) >= pdfContrast('#FFFFFF', background) ? '#000000' : '#FFFFFF';
};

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
const toEnglishText = (value: unknown) => String(value ?? '').normalize('NFKD').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
const clean = (value: string, limit: number) => toEnglishText(value.replace(/[\r\n\t]+/g, ' ')).slice(0, limit);
const amountOf = (row: any) => Number(row?.totalAmount || row?.grandTotal || row?.amount || row?.revenue || 0) || 0;

export async function createCrmReportPdf(summary: string[], groups: Record<string, any[]>, detailed: boolean, theme: CrmReportTheme = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const hocLogoPath = ['public/logos/hoc-light.jpg', 'dist/logos/hoc-light.jpg'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  const lactoLogoPath = ['public/logos/lacto-enterprise.jpg', 'dist/logos/lacto-enterprise.jpg'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  const hocLogo = hocLogoPath ? await doc.embedJpg(fs.readFileSync(hocLogoPath)) : null;
  const lactoLogo = lactoLogoPath ? await doc.embedJpg(fs.readFileSync(lactoLogoPath)) : null;
  const surfaceHex = normalizePdfHex(theme.surface, 'F4F6FA');
  const darkReport = pdfLuminance(surfaceHex) < 0.24;
  const surface2Hex = normalizePdfHex(theme.surface2, darkReport ? '292B2D' : 'E8EDF4');
  const surface3Hex = normalizePdfHex(theme.surface3, darkReport ? '303234' : 'DEE5EE');
  const cardHex = normalizePdfHex(theme.card, darkReport ? '222426' : 'FFFFFF');
  const primaryBaseHex = normalizePdfHex(theme.primary, '172E4D');
  const accentHex = normalizePdfHex(theme.accent, 'C79532');
  const primaryHex = readablePdfHex(primaryBaseHex, surfaceHex);
  const inverseHex = readablePdfHex(normalizePdfHex(theme.inverseText, 'FFFFFF'), primaryBaseHex);
  const bodyHex = readablePdfHex(normalizePdfHex(theme.text, darkReport ? 'F5F5F4' : '172033'), surfaceHex);
  const bodyOnCardHex = readablePdfHex(normalizePdfHex(theme.text, darkReport ? 'F5F5F4' : '172033'), cardHex);
  const bodyOnSurface2Hex = readablePdfHex(normalizePdfHex(theme.text, darkReport ? 'F5F5F4' : '172033'), surface2Hex);
  const primaryOnSurface3Hex = readablePdfHex(primaryBaseHex, surface3Hex);
  const primary = hexColor(primaryHex, '172E4D');
  const accent = hexColor(accentHex, 'C79532');
  const surface = hexColor(surfaceHex, 'F4F6FA');
  const surface2 = hexColor(surface2Hex, 'E8EDF4');
  const surface3 = hexColor(surface3Hex, 'DEE5EE');
  const card = hexColor(cardHex, 'FFFFFF');
  const bodyText = hexColor(bodyHex, '172033');
  const bodyOnCard = hexColor(bodyOnCardHex, '172033');
  const bodyOnSurface2 = hexColor(bodyOnSurface2Hex, '172033');
  const primaryOnSurface3 = hexColor(primaryOnSurface3Hex, '172E4D');
  const inverseText = hexColor(inverseHex, 'FFFFFF');
  const pageSize: [number, number] = [595.28, 841.89];
  const left = 36;
  const widths = [48, 38, 92, 62, 62, 104, 60, 57];
  const headers = ['Date', 'Time', 'Shop / Party', 'Contact', 'Mobile', 'Activity / Product', 'Status', 'Amount (Rs.)'];
  let page: PDFPage;
  let y: number;
  const summaryRep = toEnglishText(summary.find(line => line.startsWith('Representative:'))?.replace('Representative:', '').trim() || 'Sales Team');
  const summaryMonth = summary.find(line => line.startsWith('Report Month:'))?.replace('Report Month:', '').trim() || '';
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' });
  const drawBrand = (target: PDFPage, firstPage: boolean) => {
    target.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: pageSize[1], color: surface });
    if (firstPage) {
      const bandHeight = 54;
      const bandBottom = pageSize[1] - bandHeight;
      target.drawRectangle({ x: 0, y: bandBottom, width: pageSize[0], height: bandHeight, color: primary });
      target.drawRectangle({ x: 0, y: bandBottom - 2.4, width: pageSize[0], height: 2.4, color: accent });
      const tileSize = 38;
      const tileY = bandBottom + (bandHeight - tileSize) / 2;
      const drawLogoTile = (logo: typeof hocLogo, x: number) => {
        target.drawRectangle({ x, y: tileY, width: tileSize, height: tileSize, color: card, borderColor: accent, borderWidth: .5 });
        if (!logo) return;
        const scale = Math.min(30 / logo.width, 30 / logo.height);
        const width = logo.width * scale, height = logo.height * scale;
        target.drawImage(logo, { x: x + (tileSize - width) / 2, y: tileY + (tileSize - height) / 2, width, height });
      };
      drawLogoTile(hocLogo, 12);
      drawLogoTile(lactoLogo, 54);
      const title = 'Lacto Enterprise · HOC Light';
      const subtitle = 'Sales CRM Call, Visiting and Target Achievement Detail';
      const titleWidth = font.widthOfTextAtSize(title, 17);
      const subtitleWidth = font.widthOfTextAtSize(subtitle, 8.2);
      target.drawText(title, { x: Math.max(112, (pageSize[0] - titleWidth) / 2), y: bandBottom + 29, size: 17, font, color: inverseText });
      target.drawText(subtitle, { x: Math.max(112, (pageSize[0] - subtitleWidth) / 2), y: bandBottom + 12, size: 8.2, font, color: inverseText });
    }
  };
  const newPage = (firstPage = false) => {
    page = doc.addPage(pageSize);
    drawBrand(page, firstPage);
    y = firstPage ? 761 : 805;
  };
  const drawLine = (text: string, size = 9, color = bodyText, maxWidth = 515) => {
    text = toEnglishText(text);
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
    if (y < 78) newPage();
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
    const cols = 2;
    const gap = 9;
    const cardWidth = (523 - gap) / 2;
    const cardHeight = 78;
    const rows = Math.ceil(chartMetrics.length / cols);
    const chartBlockHeight = rows * (cardHeight + 7);
    if (y - chartBlockHeight < 95) newPage();
    chartMetrics.forEach((entry, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = left + col * (cardWidth + gap);
      const top = y - row * (cardHeight + 7);
      const bottom = top - cardHeight;
      page.drawRectangle({ x, y: bottom, width: cardWidth, height: cardHeight, color: card, borderColor: surface3, borderWidth: .65 });
      page.drawText(entry.metric.toUpperCase(), { x: x + 8, y: top - 13, size: 7.2, font, color: primary });
      const maxValue = Math.max(entry.target, entry.achieved, 1);
      const baseY = bottom + 21;
      const maxBarHeight = 40;
      const barWidth = 28;
      const pairWidth = 64;
      const centerX = x + cardWidth * .53;
      const targetX = centerX - pairWidth / 2;
      const achievedX = targetX + barWidth + 8;
      const targetHeight = Math.max(1, entry.target / maxValue * maxBarHeight);
      const achievedHeight = Math.max(entry.achieved > 0 ? 1 : 0, entry.achieved / maxValue * maxBarHeight);
      page.drawRectangle({ x: targetX, y: baseY, width: barWidth, height: targetHeight, color: accent });
      if (achievedHeight > 0) page.drawRectangle({ x: achievedX, y: baseY, width: barWidth, height: achievedHeight, color: rgb(22/255,163/255,74/255) });
      page.drawLine({ start: { x: x + 12, y: baseY }, end: { x: x + cardWidth - 12, y: baseY }, thickness: .5, color: surface3 });
      page.drawText('Target', { x: targetX - 2, y: bottom + 8, size: 5.8, font, color: bodyOnCard });
      page.drawText('Achieved', { x: achievedX - 5, y: bottom + 8, size: 5.8, font, color: bodyOnCard });
      const result = entry.metric.toLowerCase() === 'revenue'
        ? `Rs. ${entry.achieved.toLocaleString('en-IN')} / Rs. ${entry.target.toLocaleString('en-IN')}`
        : `${entry.achieved.toLocaleString('en-IN')} / ${entry.target.toLocaleString('en-IN')}`;
      page.drawText(result, { x: x + 8, y: top - 25, size: 6.2, font, color: bodyOnCard, maxWidth: cardWidth - 16 });
    });
    y -= chartBlockHeight + 8;
  }
  if (detailed) drawLine('Report guide · Calls and Visits list every interaction (repeat parties are expected). Party summaries show unique customers. Inquiries remain in their generated month and indicate conversion; Completed Orders list completed transactions.', 7, bodyText);
  if (detailed) for (const [title, rows] of Object.entries(groups)) {
    if (!rows.length) continue;
    if (y < 82) newPage();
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
      const status = first(row, ['reportStatus','outcome','response','interestStatus','orderStatus','status']);
      const values = [whenDate, whenTime, party, contact, mobile, activity, status, amount ? amount.toLocaleString('en-IN') : ''];
      const lines = values.map((value, i) => wrapCell(clean(String(value || '—'), i === 1 ? 80 : 60), widths[i] - 7, 6.4));
      const lineCount = Math.max(1, ...lines.map(value => value.length));
      const rowHeight = lineCount * 8 + 5;
      if (y - rowHeight < 55) { newPage(); drawTableHeader(title, rows.length); }
      page.drawRectangle({ x: left, y: y - rowHeight + 3, width: 523, height: rowHeight, color: index % 2 ? card : surface2, borderColor: surface3, borderWidth: .25 });
      let x = left + 4;
      lines.forEach((cellLines, col) => {
        cellLines.forEach((value, lineIndex) => page.drawText(value, { x, y: y - 5 - lineIndex * 8, size: 6.4, font, color: index % 2 ? bodyOnCard : bodyOnSurface2 }));
        x += widths[col];
      });
      y -= rowHeight;
    });
    if (y - 18 < 55) { newPage(); drawTableHeader(title, rows.length); }
    page.drawRectangle({ x: left, y: y - 18, width: 523, height: 18, color: surface3 });
    page.drawText(`TOTAL · ${rows.length} records`, { x: left + 5, y: y - 12, size: 7.5, font, color: primaryOnSurface3 });
    page.drawText(`Rs. ${groupAmount.toLocaleString('en-IN')}`, { x: left + 450, y: y - 12, size: 7.5, font, color: primaryOnSurface3 });
    y -= 28;
  }
  if (detailed) {
    const visitRows = groups['Visits'] || [];
    const visitsWithPhotos = visitRows
      .filter((row: any) => typeof row?.photoUrl === 'string' && row.photoUrl.startsWith('data:image/'))
      .slice()
      .sort((a: any, b: any) => new Date(first(a, ['timestamp', 'createdAt', 'date']) || 0).getTime() - new Date(first(b, ['timestamp', 'createdAt', 'date']) || 0).getTime());
    const cols = 5;
    const gap = 6;
    const photoWidth = (523 - gap * (cols - 1)) / cols;
    const rowHeight = 146;
    const drawGalleryHeading = (title: string) => {
      if (y < rowHeight + 40) newPage();
      page.drawText(title, { x: left, y, size: 11, font, color: primary });
      y -= 20;
    };
    if (visitsWithPhotos.length) {
      drawGalleryHeading(`Visit Photos · ${visitsWithPhotos.length} photos`);
      for (const [index, row] of visitsWithPhotos.entries()) {
        const col = index % cols;
        if (col === 0 && y - rowHeight < 48) drawGalleryHeading('Visit Photos · continued');
        const x = left + col * (photoWidth + gap);
        const top = y;
        const encoded = row.photoUrl.split(',')[1] || '';
        try {
          const bytes = Buffer.from(encoded, 'base64');
          const photo = row.photoUrl.startsWith('data:image/png') ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const maxW = photoWidth;
          const maxH = rowHeight - 8;
          const scale = Math.min(maxW / photo.width, maxH / photo.height);
          const imageW = photo.width * scale, imageH = photo.height * scale;
          const imageX = x + (maxW - imageW) / 2;
          const imageY = top - imageH - 2;
          page.drawImage(photo, { x: imageX, y: imageY, width: imageW, height: imageH });
          const badgeWidth = 34;
          page.drawRectangle({ x: imageX + imageW - badgeWidth - 2, y: imageY + imageH - 11, width: badgeWidth, height: 9, color: primary, opacity: .78 });
          page.drawText(`Visit ${index + 1}`, { x: imageX + imageW - badgeWidth + 1, y: imageY + imageH - 9, size: 5.4, font, color: inverseText });
        } catch (error) {
          page.drawText(`Visit ${index + 1} · photo unavailable`, { x, y: top - 18, size: 6, font, color: bodyText, maxWidth: photoWidth });
        }
        if (col === cols - 1 || index === visitsWithPhotos.length - 1) y -= rowHeight + 6;
      }
    }
  }
  const pages = doc.getPages();
  pages.forEach((p, index) => { p.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: 3, color: accent }); p.drawText(`HOC LIGHT · LACTO ENTERPRISE  ·  ${index + 1} / ${pages.length}`, { x: left, y: 22, size: 7, font, color: primary }); });
  return doc.save();
}
