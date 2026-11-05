export type WorkbookSheet = { name: string; rows: Array<Array<string | number | null | undefined>> };

const encoder = new TextEncoder();
const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; table[n] = c >>> 0; }
  return table;
})();
const crc32 = (bytes: Uint8Array) => { let c = 0xffffffff; for (const b of bytes) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const u16 = (v: number) => [v & 255, (v >>> 8) & 255];
const u32 = (v: number) => [...u16(v), ...u16(v >>> 16)];
const concat = (parts: Uint8Array[]) => { const out = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let offset = 0; for (const p of parts) { out.set(p, offset); offset += p.length; } return out; };
const xml = (value: unknown) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const colName = (n: number) => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/** Creates a compact, standards-based XLSX workbook with themed title/header rows and separate report sheets. */
export function buildXlsxWorkbook(sheets: WorkbookSheet[], title: string, palette: { primary?: string; accent?: string; card?: string; surface2?: string; cardText?: string; inverseText?: string } = {}): Blob {
  sheets = sheets.map(sheet => {
    const headers = sheet.rows[0] || [];
    const records = sheet.rows.slice(1);
    if (!records.length) return sheet;
    const amountColumn = headers.findIndex(header => /amount|revenue/i.test(String(header || '')));
    const totalRow: Array<string | number> = [`TOTAL · ${records.length} records`];
    for (let column = 1; column < headers.length; column++) {
      const key = String(headers[column] || '');
      const shouldSum = /amount|revenue|target|achieved|remaining/i.test(key) && !/%/.test(key);
      totalRow[column] = shouldSum ? records.reduce((sum, row) => sum + (typeof row[column] === 'number' ? Number(row[column]) : 0), 0) : '';
    }
    if (amountColumn >= 0 && !totalRow[amountColumn]) {
      totalRow[amountColumn] = records.reduce((sum, row) => sum + (Number(row[amountColumn]) || 0), 0);
    }
    return { ...sheet, rows: [...sheet.rows, totalRow] };
  });
  const primary = /^#[0-9a-f]{6}$/i.test(palette.primary || '') ? palette.primary!.slice(1).toUpperCase() : '172E4D';
  const accent = /^#[0-9a-f]{6}$/i.test(palette.accent || '') ? palette.accent!.slice(1).toUpperCase() : 'C79532';
  const card = /^#[0-9a-f]{6}$/i.test(palette.card || '') ? palette.card!.slice(1).toUpperCase() : 'FFFFFF';
  const surface2 = /^#[0-9a-f]{6}$/i.test(palette.surface2 || '') ? palette.surface2!.slice(1).toUpperCase() : 'F4F6FA';
  const cardText = /^#[0-9a-f]{6}$/i.test(palette.cardText || '') ? palette.cardText!.slice(1).toUpperCase() : '172033';
  const inverseText = /^#[0-9a-f]{6}$/i.test(palette.inverseText || '') ? palette.inverseText!.slice(1).toUpperCase() : 'FFFFFF';
  const escTitle = xml(title);
  const files: Array<[string, string]> = [
    ['[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s,i)=>`<sheet name="${xml(s.name.slice(0,31))}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join('')}</sheets></workbook>`],
    ['xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="3"><font><color rgb="FF${cardText}"/><sz val="11"/><name val="Aptos"/></font><font><b/><color rgb="FF${inverseText}"/><sz val="11"/><name val="Aptos"/></font><font><b/><color rgb="FF${primary}"/><sz val="16"/><name val="Aptos Display"/></font></fonts><fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${primary}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${accent}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${card}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${surface2}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD8DEE8"/></left><right style="thin"><color rgb="FFD8DEE8"/></right><top style="thin"><color rgb="FFD8DEE8"/></top><bottom style="thin"><color rgb="FFD8DEE8"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="4" borderId="0"/></cellStyleXfs><cellXfs count="6"><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="4" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="3" borderId="1" xfId="0"/><xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]
  ];
  sheets.forEach((sheet, index) => {
    const rows = [[title], [`Generated: ${new Date().toLocaleString('en-IN')}`], ...sheet.rows];
    const data = rows.map((row, ri) => `<row r="${ri+1}">${row.map((value,ci)=>{ const ref=`${colName(ci)}${ri+1}`; const style=ri===0?2:ri===2?1:ri%2===0?5:4; if(typeof value==='number'&&Number.isFinite(value)) return `<c r="${ref}" s="${style}"><v>${value}</v></c>`; return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`; }).join('')}</row>`).join('');
    files.push([`xl/worksheets/sheet${index+1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="3" topLeftCell="A4" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${Array.from({length:Math.max(1,...sheet.rows.map(r=>r.length))},(_,i)=>`<col min="${i+1}" max="${i+1}" width="22" customWidth="1"/>`).join('')}</cols><sheetData>${data}</sheetData><autoFilter ref="A3:${colName(Math.max(0,...sheet.rows.map(r=>r.length))-1)}${Math.max(3,rows.length)}"/></worksheet>`]);
  });
  // ZIP method 0 (stored) keeps this dependency-free and interoperable in browsers.
  const local: Uint8Array[] = []; const central: Uint8Array[] = []; let offset = 0;
  for (const [name, source] of files) {
    const nameBytes = encoder.encode(name); const bytes = encoder.encode(source); const crc = crc32(bytes);
    const header = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(bytes.length), ...u32(bytes.length), ...u16(nameBytes.length), ...u16(0)]);
    local.push(header, nameBytes, bytes);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(crc), ...u32(bytes.length), ...u32(bytes.length), ...u16(nameBytes.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), nameBytes);
    offset += header.length + nameBytes.length + bytes.length;
  }
  const centralBytes = concat(central); const end = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(files.length), ...u16(files.length), ...u32(centralBytes.length), ...u32(offset), ...u16(0)]);
  return new Blob([concat([...local, centralBytes, end])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
