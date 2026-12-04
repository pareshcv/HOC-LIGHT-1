import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, rgb, PDFPage, StandardFonts, type RGB } from 'pdf-lib';

export type CrmReportTheme = { primary?: string; accent?: string; surface?: string; surface2?: string; surface3?: string; card?: string; text?: string; inverseText?: string };
const normalizedHex = (value: unknown, fallback: string) => {
  const match = String(value || '').match(/^#?([0-9a-f]{6})$/i);
  return (match?.[1] || fallback).toUpperCase();
};
const hexColor = (value: unknown, fallback: string) => {
  const hex = normalizedHex(value, fallback);
  return rgb(parseInt(hex.slice(0,2),16)/255, parseInt(hex.slice(2,4),16)/255, parseInt(hex.slice(4,6),16)/255);
};
const luminance = ({ red, green, blue }: RGB) => {
  const [r, g, b] = [red, green, blue].map(channel =>
    channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

const contrastColor = (background: RGB) => {
  const lightness = luminance(background);
  const contrastWithBlack = (lightness + 0.05) / 0.05;
  const contrastWithWhite = 1.05 / (lightness + 0.05);
  return contrastWithBlack >= contrastWithWhite ? rgb(0, 0, 0) : rgb(1, 1, 1);
};
const mixColor = (color: RGB, toward: RGB, fraction: number): RGB => rgb(
  color.red + (toward.red - color.red) * fraction,
  color.green + (toward.green - color.green) * fraction,
  color.blue + (toward.blue - color.blue) * fraction
);

const darkBand = (color: RGB): RGB => {
  while (luminance(color) > 0.15) color = mixColor(color, rgb(0, 0, 0), 0.25);
  return color;
};

const accessibleStatus = (color: RGB, background: RGB, foreground: RGB): RGB => {
  const base = luminance(background) + 0.05;
  let value = luminance(color) + 0.05;
  while (Math.max(base / value, value / base) < 4.5) {
    color = mixColor(color, foreground, 0.25);
    value = luminance(color) + 0.05;
  }
  return color;
};

const toEnglishText = (value: unknown) => String(value ?? '').normalize('NFKD').replace(/[^\x20-\x7E]/g, ' ').replace(/\s+/g, ' ').trim();
export type CrmReportSections = {
  calls: { date: string; party: string; outcome: string; followUp: string }[];
  visits: { date: string; party: string; purpose: string; outcome: string; followUp: string; photoUrl?: string }[];
  inquiries: { date: string; party: string; interest: string; status: string; reason: string }[];
  orders: { date: string; party: string; status: string; amount: number }[];
};

export function sumCrmReportRevenue(orders: CrmReportSections['orders']): number {
  return orders.reduce((paise, order) => paise + Math.round(order.amount * 100), 0) / 100;
}

export async function createCrmReportPdf(summary: string[], sections: CrmReportSections, detailed: boolean, theme: CrmReportTheme = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const hocLogoPath = ['public/logos/hoc-light.jpg', 'dist/logos/hoc-light.jpg'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  const lactoLogoPath = ['public/logos/lacto-enterprise.jpg', 'dist/logos/lacto-enterprise.jpg'].map(p => path.resolve(p)).find(p => fs.existsSync(p));
  const hocLogo = hocLogoPath ? await doc.embedJpg(fs.readFileSync(hocLogoPath)) : null;
  const lactoLogo = lactoLogoPath ? await doc.embedJpg(fs.readFileSync(lactoLogoPath)) : null;
  const primary = hexColor(theme.primary, '172E4D');
  const accent = hexColor(theme.accent, 'C79532');
  const surface = hexColor(theme.surface, 'F4F6FA');
  const darkTheme = contrastColor(surface).red === 1;
  const surface2 = hexColor(theme.surface2, darkTheme ? '292929' : 'E8EDF4');
  const surface3 = hexColor(theme.surface3, darkTheme ? '363636' : 'DEE5EE');
  const card = hexColor(theme.card, darkTheme ? '202020' : 'FFFFFF');
  const bodyText = contrastColor(surface);
  const cardText = contrastColor(card);
  const alternateText = contrastColor(surface2);
  const panelText = contrastColor(surface3);
  const inverseText = contrastColor(primary);
  const tableHeaderFill = darkBand(primary);
  const totalFill = darkBand(mixColor(tableHeaderFill, accent, 0.2));
  const bandText = rgb(1, 1, 1);
  const belowTargetText = accessibleStatus(hexColor(undefined, darkTheme ? 'FF979D' : 'A20B25'), surface, bodyText);
  const targetMetText = accessibleStatus(hexColor(undefined, darkTheme ? '8FF0A9' : '00733B'), surface, bodyText);
  const pageSize: [number, number] = [595.28, 841.89];
  const left = 36;
  const dateHeaders = ['Date', 'Time', 'Shop / Party'];
  const dateWidths = [49, 45, 216];
  const dateTime = (value: string) => {
    const date = value ? new Date(value) : null;
    if (!date || Number.isNaN(date.getTime())) return [value, ''];
    const time = /^\d{4}-\d{2}-\d{2}$/.test(value) ? '' : date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
    return [date.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' }), time];
  };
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
  const tableWidth = 523;
  const footerClearance = 55;
  const tableHeaderHeight = 39;
  const totalHeight = 23;

  const drawTableHeader = (title: string, count: number, headers: string[], widths: number[]) => {
    page.drawText(`${title} · ${count} records`, { x: left, y, size: 11, font: bold, color: bodyText });
    const bandBottom = y - 31;
    page.drawRectangle({ x: left, y: bandBottom, width: tableWidth, height: 21, color: tableHeaderFill });
    let x = left + 4;
    headers.forEach((header, index) => {
      page.drawText(header, { x, y: bandBottom + 7, size: 7.4, font: bold, color: bandText, maxWidth: widths[index] - 5 });
      x += widths[index];
    });
    y -= tableHeaderHeight;
  };
  const wrapCell = (value: string, maxWidth: number, size: number) => {
    const out: string[] = [];
    let line = '';
    for (const part of segmenter.segment(value)) {
      if (line && font.widthOfTextAtSize(line + part.segment, size) > maxWidth) { out.push(line); line = ''; }
      line += part.segment;
    }
    if (line) out.push(line);
    return out.length > 10 ? [...out.slice(0, 9), out[9].slice(0, -3) + '...'] : out;
  };
  newPage(true);
  page.drawText(summaryRep, { x: left, y, size: 17, font, color: bodyText });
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
    const currency = metric.toLowerCase() === 'revenue' ? 'Rs. ' : '';
    const values = `${metric.toUpperCase()}: ${currency}${actual.toLocaleString('en-IN')} / ${currency}${target.toLocaleString('en-IN')}`;
    const met = actual >= target;
    const percent = met ? 100 : Math.min(99, Math.round(actual * 100 / target));
    if (y < footerClearance) newPage();
    const size = 8;
    const divider = Math.max(left + 160, left + font.widthOfTextAtSize(values, size) + 12);
    page.drawText(values, { x: left, y, size, font, color: bodyText });
    page.drawLine({ start: { x: divider, y: y - 1 }, end: { x: divider, y: y + 7 }, thickness: 0.6, color: bodyText, opacity: 0.65 });
    const percentLabel = `${percent}%`;
    const percentX = divider + 9;
    page.drawText(percentLabel, { x: percentX, y, size, font: bold, color: met ? targetMetText : belowTargetText });
    page.drawText('achieved', { x: percentX + bold.widthOfTextAtSize(percentLabel, size) + 3, y, size, font, color: bodyText });
    y -= 13;
  }
  const metricLabels: Record<string, string> = {
    calls: 'Calls', visits: 'Shop Visits', inquiries: 'Inquiries', orders: 'Completed Orders', revenue: 'Revenue'
  };
  const chartMetrics = targetLines.map(line => {
    const [, , metric, achieved, target] = line.split('|');
    return { metric, achieved: Number(achieved) || 0, target: Number(target) || 0 };
  }).filter(entry => entry.target > 0);
  const columns = 5;
  const gap = 7;
  const chartWidth = (523 - gap * (columns - 1)) / columns;
  const chartHeight = 133;
  const targetColor = rgb(37 / 255, 99 / 255, 235 / 255);
  const achievedColor = rgb(22 / 255, 163 / 255, 74 / 255);
  const compactNumber = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });

  for (let offset = 0; offset < chartMetrics.length; offset += columns) {
    if (y - chartHeight < 60) newPage();
    const bottom = y - chartHeight;
    chartMetrics.slice(offset, offset + columns).forEach((entry, col) => {
      const x = left + col * (chartWidth + gap);
      const title = metricLabels[entry.metric] || toEnglishText(entry.metric);
      const revenue = entry.metric === 'revenue';
      const valueLabel = (value: number) => `${revenue ? 'Rs. ' : ''}${value.toLocaleString('en-IN')}`;
      page.drawRectangle({ x, y: bottom, width: chartWidth, height: chartHeight, color: surface3, borderColor: card, borderWidth: .65 });
      page.drawText(title, { x: x + 5, y: y - 13, size: 8, font, color: panelText });
      page.drawText(`Target: ${valueLabel(entry.target)}`, { x: x + 5, y: y - 24, size: 6.5, font, color: panelText });
      page.drawText(`Achieved: ${valueLabel(entry.achieved)}`, { x: x + 5, y: y - 34, size: 6.5, font, color: panelText });

      const maxValue = Math.max(entry.target, entry.achieved, 1);
      const baseY = bottom + 24;
      const plotHeight = 66;
      const plotLeft = x + 25;
      const plotRight = x + chartWidth - 6;
      for (let tick = 0; tick <= 4; tick++) {
        const tickY = baseY + plotHeight * tick / 4;
        const label = compactNumber.format(Math.round(maxValue * tick / 4));
        page.drawLine({ start: { x: plotLeft, y: tickY }, end: { x: plotRight, y: tickY }, thickness: .4, color: panelText, opacity: .45, dashArray: tick ? [2, 2] : undefined });
        page.drawText(label, { x: plotLeft - 3 - font.widthOfTextAtSize(label, 5.5), y: tickY - 1.5, size: 5.5, font, color: panelText });
      }

      const center = (plotLeft + plotRight) / 2;
      const barWidth = 10;
      page.drawRectangle({ x: center - barWidth - 2, y: baseY, width: barWidth, height: Math.max(1, entry.target / maxValue * plotHeight), color: targetColor });
      if (entry.achieved > 0) {
        page.drawRectangle({ x: center + 2, y: baseY, width: barWidth, height: Math.max(1, entry.achieved / maxValue * plotHeight), color: achievedColor });
      }
      const legendY = bottom + 9;
      page.drawRectangle({ x: x + 6, y: legendY, width: 5, height: 5, color: achievedColor });
      page.drawText('Achieved', { x: x + 14, y: legendY, size: 6.5, font, color: panelText });
      page.drawRectangle({ x: x + 54, y: legendY, width: 5, height: 5, color: targetColor });
      page.drawText('Target', { x: x + 62, y: legendY, size: 6.5, font, color: panelText });
    });
    y -= chartHeight + gap;
  }
  const tables = [
    {
      title: 'Call Log',
      headers: [...dateHeaders, 'Outcome / Interest', 'Follow-up'],
      widths: [...dateWidths, 107, 106],
      rows: sections.calls.map(row => [...dateTime(row.date), row.party, row.outcome, row.followUp])
    },
    {
      title: 'Visit Log',
      headers: [...dateHeaders, 'Visit Purpose', 'Outcome / Interest', 'Follow-up'],
      widths: [...dateWidths, 70, 70, 73],
      rows: sections.visits.map(row => [...dateTime(row.date), row.party, row.purpose, row.outcome, row.followUp])
    },
    {
      title: 'Inquiries',
      headers: [...dateHeaders, 'Interest', 'Status', 'Reason'],
      widths: [...dateWidths, 52, 65, 96],
      rows: sections.inquiries.map(row => [...dateTime(row.date), row.party, row.interest, row.status, row.reason])
    },
    {
      title: 'Orders',
      headers: [...dateHeaders, 'Status', 'Revenue (Rs.)'],
      widths: [...dateWidths, 106, 107],
      rows: sections.orders.map(row => [...dateTime(row.date), row.party, row.status, row.amount.toLocaleString('en-IN')]),
      totalAmount: sumCrmReportRevenue(sections.orders)
    }
  ];

  if (detailed) for (const { title, headers, widths, rows, totalAmount } of tables) {
    const data = rows.length ? rows : [['No records for this month.']];
    data.forEach((values, index) => {
      const lines = values.map((value, i) => wrapCell(toEnglishText(value) || '-', rows.length ? widths[i] - 8 : tableWidth - 8, 7.6));
      const lineCount = Math.max(1, ...lines.map(value => value.length));
      const rowHeight = lineCount * 10 + 7;
      const totalSpace = index === data.length - 1 ? totalHeight + 5 : 0;
      if (y - rowHeight - totalSpace - (index === 0 ? tableHeaderHeight : 0) < footerClearance) {
        newPage();
        drawTableHeader(title, rows.length, headers, widths);
      } else if (index === 0) {
        drawTableHeader(title, rows.length, headers, widths);
      }
      page.drawRectangle({ x: left, y: y - rowHeight, width: tableWidth, height: rowHeight, color: index % 2 ? card : surface2, borderColor: surface3, borderWidth: .25 });
      let x = left + 4;
      const rowText = index % 2 ? cardText : alternateText;
      lines.forEach((cellLines, col) => {
        const cellBaseline = y - (rowHeight - (cellLines.length - 1) * 10) / 2 - 2.2;
        const rightAligned = totalAmount !== undefined && col === widths.length - 1;
        cellLines.forEach((value, lineIndex) => page.drawText(value, {
          x: rightAligned ? left + tableWidth - 6 - font.widthOfTextAtSize(value, 7.6) : x,
          y: cellBaseline - lineIndex * 10, size: 7.6, font, color: rowText
        }));
        x += widths[col];
      });
      y -= rowHeight;
    });
    y -= 5;
    page.drawRectangle({ x: left, y: y - totalHeight, width: tableWidth, height: totalHeight, color: totalFill });
    const totalSize = 10.5;
    const totalY = y - 15;
    page.drawText(`TOTAL · ${rows.length} records`, { x: left + 6, y: totalY, size: totalSize, font: bold, color: bandText });
    if (totalAmount !== undefined) {
      const totalLabel = `Rs. ${totalAmount.toLocaleString('en-IN')}`;
      page.drawText(totalLabel, { x: left + tableWidth - bold.widthOfTextAtSize(totalLabel, totalSize) - 6, y: totalY, size: totalSize, font: bold, color: bandText });
    }
    y -= totalHeight + 20;
  }
  if (detailed) {
    const visitsWithPhotos = sections.visits.flatMap((visit, index) =>
      visit.photoUrl && /^data:image\/(jpeg|jpg|png);base64,/i.test(visit.photoUrl)
        ? [{ photoUrl: visit.photoUrl, visitNumber: index + 1 }]
        : []
    );
    const cols = 5;
    const gap = 6;
    const photoWidth = (523 - gap * (cols - 1)) / cols;
    const rowHeight = 146;
    const drawGalleryHeading = (title: string) => {
      if (y < rowHeight + 40) newPage();
      page.drawText(title, { x: left, y, size: 11, font, color: bodyText });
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
          const photo = /^data:image\/png;/i.test(row.photoUrl) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
          const maxW = photoWidth;
          const maxH = rowHeight - 8;
          const scale = Math.min(maxW / photo.width, maxH / photo.height);
          const imageW = photo.width * scale, imageH = photo.height * scale;
          const imageX = x + (maxW - imageW) / 2;
          const imageY = top - imageH - 2;
          page.drawImage(photo, { x: imageX, y: imageY, width: imageW, height: imageH });
          const badgeWidth = 34;
          page.drawRectangle({ x: imageX + imageW - badgeWidth - 2, y: imageY + imageH - 11, width: badgeWidth, height: 9, color: primary });
          page.drawText(`Visit ${row.visitNumber}`, { x: imageX + imageW - badgeWidth + 1, y: imageY + imageH - 9, size: 5.4, font, color: inverseText });
        } catch (error) {
          page.drawText(`Visit ${row.visitNumber} · photo unavailable`, { x, y: top - 18, size: 6, font, color: bodyText, maxWidth: photoWidth });
        }
        if (col === cols - 1 || index === visitsWithPhotos.length - 1) y -= rowHeight + 6;
      }
    }
  }
  const pages = doc.getPages();
  pages.forEach((p, index) => { p.drawRectangle({ x: 0, y: 0, width: pageSize[0], height: 3, color: accent }); p.drawText(`HOC LIGHT · LACTO ENTERPRISE  ·  ${index + 1} / ${pages.length}`, { x: left, y: 22, size: 7, font, color: bodyText }); });
  return doc.save();
}

