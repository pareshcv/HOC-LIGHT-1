import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { Product, WebsiteSettings } from '../src/types';

export async function generateProductPdf(product: Product, settings?: WebsiteSettings): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // A4 dimensions: 595.28 x 841.89 points
  const page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();

  // 1. Top Header Banner - Navy / Slate
  page.drawRectangle({
    x: 0,
    y: height - 85,
    width,
    height: 85,
    color: rgb(0.06, 0.09, 0.16) // #0f172a
  });

  // Amber Accent Line
  page.drawRectangle({
    x: 0,
    y: height - 88,
    width,
    height: 3,
    color: rgb(0.96, 0.62, 0.04) // #f59e0b
  });

  // Brand Name & Division
  page.drawText('HOC LIGHT  |  LACTO ENTERPRISE', {
    x: 40,
    y: height - 38,
    size: 16,
    font: boldFont,
    color: rgb(0.96, 0.62, 0.04)
  });

  page.drawText('Architectural Luminaires (Finished) & Complete SKD Housing Solutions (Est. 2016)', {
    x: 40,
    y: height - 56,
    size: 9,
    font: font,
    color: rgb(0.85, 0.88, 0.94)
  });

  page.drawText('Surat, Gujarat, India  |  10+ Years of Manufacturing Excellence', {
    x: 40,
    y: height - 70,
    size: 8,
    font: font,
    color: rgb(0.65, 0.70, 0.80)
  });

  // Top Right Datasheet Tag
  page.drawRectangle({
    x: width - 180,
    y: height - 60,
    width: 140,
    height: 32,
    color: rgb(0.12, 0.18, 0.30),
    borderColor: rgb(0.96, 0.62, 0.04),
    borderWidth: 1
  });
  page.drawText('ARCHITECTURAL DATASHEET', {
    x: width - 172,
    y: height - 42,
    size: 8,
    font: boldFont,
    color: rgb(1, 1, 1)
  });
  page.drawText('OFFICIAL SPECIFICATION', {
    x: width - 165,
    y: height - 54,
    size: 7,
    font: font,
    color: rgb(0.96, 0.62, 0.04)
  });

  // 2. Product Title & Model Bar
  let currentY = height - 120;

  page.drawRectangle({
    x: 40,
    y: currentY - 32,
    width: width - 80,
    height: 42,
    color: rgb(0.96, 0.97, 0.99),
    borderColor: rgb(0.85, 0.88, 0.92),
    borderWidth: 1
  });

  page.drawText(`MODEL: ${product.modelNumber.toUpperCase()}`, {
    x: 55,
    y: currentY - 12,
    size: 14,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16)
  });

  page.drawText(`${product.name}  —  Category: ${product.categoryName}`, {
    x: 55,
    y: currentY - 26,
    size: 10,
    font: font,
    color: rgb(0.35, 0.40, 0.50)
  });

  currentY -= 50;

  // 3. Main Specifications Grid
  page.drawText('TECHNICAL & PHOTOMETRIC SPECIFICATIONS', {
    x: 40,
    y: currentY,
    size: 11,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16)
  });

  currentY -= 15;

  const specRows: { label: string; value: string }[] = [
    { label: 'Rated Wattage', value: product.wattage || 'As per project configuration' },
    { label: 'Color Temperature (CCT)', value: product.cct || '3000K / 4000K / 6000K / 3-in-1 Tunable' },
    { label: 'Luminous Efficacy', value: product.brightness || '130 Lumens/Watt Standard' },
    { label: 'Color Rendering Index', value: product.cri ? `CRI > ${product.cri}` : 'CRI > 85 / > 90 High Fidelity' },
    { label: 'Beam Angle', value: product.beamAngle || '15° / 24° / 36° Precision Optical Reflector' },
    { label: 'LED Chip Technology', value: product.ledType || 'Bridgelux / Cree High Reliability COB / SMD' },
    { label: 'Driver Surge Protection', value: 'Up to 4KV Surge Protection, High PF > 0.95, THD < 10%' },
    { label: 'Input Operating Voltage', value: '150V - 275V AC, 50/60 Hz BIS Certified Isolated' },
    { label: 'Thermal Management', value: product.bodyMaterial || 'High Purity Die-Cast ADC12 Aluminium Heatsink' },
    { label: 'Ingress Protection', value: 'IP20 (Indoor Architectural) / IP44 Optional' },
  ];

  if (product.showDriverOption !== false && (product.driverOption || (product.availableDrivers && product.availableDrivers.length > 0))) {
    specRows.push({
      label: 'Driver Type',
      value: product.availableDrivers && product.availableDrivers.length > 0 ? product.availableDrivers.join(' / ') : (product.driverOption || 'HPF / LPF High Performance Driver')
    });
  }

  if (product.showShapeOption !== false && (product.shape || (product.availableShapes && product.availableShapes.length > 0))) {
    specRows.push({
      label: 'Geometry / Shape',
      value: product.availableShapes && product.availableShapes.length > 0 ? product.availableShapes.join(' / ') : (product.shape || 'Architectural Round / Square')
    });
  }

  if (product.showBodyColorOption !== false && (product.bodyColor || (product.availableBodyColors && product.availableBodyColors.length > 0))) {
    specRows.push({
      label: 'Available Body Finishes',
      value: product.availableBodyColors && product.availableBodyColors.length > 0 ? product.availableBodyColors.join(' / ') : (product.bodyColor || 'Matte White / Matte Black')
    });
  }

  if (product.showReflectorOption !== false && (product.reflectorColor || (product.availableReflectorColors && product.availableReflectorColors.length > 0))) {
    specRows.push({
      label: 'Available Reflector Colors',
      value: product.availableReflectorColors && product.availableReflectorColors.length > 0 ? product.availableReflectorColors.join(' / ') : (product.reflectorColor || 'Specular Chrome / Rose Gold / Black')
    });
  }

  const tableX = 40;
  const colWidth1 = 200;
  const colWidth2 = width - 80 - colWidth1;
  const rowHeight = 18;

  for (let i = 0; i < specRows.length; i++) {
    const row = specRows[i];
    const isEven = i % 2 === 0;

    page.drawRectangle({
      x: tableX,
      y: currentY - rowHeight,
      width: width - 80,
      height: rowHeight,
      color: isEven ? rgb(0.97, 0.98, 1) : rgb(1, 1, 1),
      borderColor: rgb(0.88, 0.90, 0.95),
      borderWidth: 0.5
    });

    page.drawText(row.label, {
      x: tableX + 8,
      y: currentY - 13,
      size: 8.5,
      font: boldFont,
      color: rgb(0.2, 0.25, 0.35)
    });

    page.drawText(row.value, {
      x: tableX + colWidth1 + 8,
      y: currentY - 13,
      size: 8.5,
      font: font,
      color: rgb(0.1, 0.15, 0.25)
    });

    currentY -= rowHeight;
  }

  currentY -= 15;

  // 4. Tabular Variant Matrix (Cutout & Dimensions if available)
  if (product.variants && product.variants.length > 0) {
    page.drawText('DIMENSIONAL MATRIX & CUT-OUT SCHEDULE', {
      x: 40,
      y: currentY,
      size: 11,
      font: boldFont,
      color: rgb(0.06, 0.09, 0.16)
    });

    currentY -= 15;

    // Header Row
    page.drawRectangle({
      x: tableX,
      y: currentY - 20,
      width: width - 80,
      height: 20,
      color: rgb(0.09, 0.14, 0.24)
    });

    const vCols = [
      { key: 'watt', label: 'WATTAGE', w: 80 },
      { key: 'cct', label: 'CCT OPTIONS', w: 120 },
      { key: 'outer', label: 'OUTER DIA', w: 100 },
      { key: 'cutout', label: 'CEILING CUT-OUT', w: 110 },
      { key: 'height', label: 'HEIGHT', w: 105 }
    ];

    let hX = tableX + 8;
    for (const c of vCols) {
      page.drawText(c.label, {
        x: hX,
        y: currentY - 14,
        size: 8,
        font: boldFont,
        color: rgb(0.96, 0.62, 0.04)
      });
      hX += c.w;
    }

    currentY -= 20;

    for (let vi = 0; vi < Math.min(product.variants.length, 5); vi++) {
      const v = product.variants[vi];
      const isEven = vi % 2 === 0;

      page.drawRectangle({
        x: tableX,
        y: currentY - 17,
        width: width - 80,
        height: 17,
        color: isEven ? rgb(0.97, 0.98, 1) : rgb(1, 1, 1),
        borderColor: rgb(0.88, 0.90, 0.95),
        borderWidth: 0.5
      });

      let rX = tableX + 8;
      const values = [
        v.watt || product.wattage || '-',
        v.cct || product.cct || '-',
        v.outer || 'Standard',
        v.cutout || 'Standard',
        v.height || 'Standard'
      ];

      for (let ci = 0; ci < vCols.length; ci++) {
        page.drawText(String(values[ci]), {
          x: rX,
          y: currentY - 12,
          size: 8,
          font: font,
          color: rgb(0.1, 0.15, 0.25)
        });
        rX += vCols[ci].w;
      }

      currentY -= 17;
    }
  }

  currentY -= 15;

  // 5. Dual Manufacturing Supply Modes Box
  page.drawRectangle({
    x: 40,
    y: currentY - 70,
    width: width - 80,
    height: 70,
    color: rgb(0.96, 0.97, 0.99),
    borderColor: rgb(0.85, 0.88, 0.92),
    borderWidth: 1
  });

  page.drawText('MANUFACTURING & SUPPLY FORMAT OPTIONS', {
    x: 55,
    y: currentY - 15,
    size: 9.5,
    font: boldFont,
    color: rgb(0.06, 0.09, 0.16)
  });

  page.drawText('• Finished Luminaires (HOC Light): Complete pre-tested fixtures ready for project installation.', {
    x: 55,
    y: currentY - 32,
    size: 8,
    font: font,
    color: rgb(0.25, 0.30, 0.40)
  });

  page.drawText('• Complete SKD Kits (Lacto Enterprise): Knocked-down optical lens, reflector, screws, & housing sets.', {
    x: 55,
    y: currentY - 46,
    size: 8,
    font: font,
    color: rgb(0.25, 0.30, 0.40)
  });

  page.drawText('• Die-Cast Raw Housings: High-conductivity ADC12 aluminium thermal heat dissipation bodies for OEMs.', {
    x: 55,
    y: currentY - 60,
    size: 8,
    font: font,
    color: rgb(0.25, 0.30, 0.40)
  });

  // 6. Bottom Official Certification & Contact Strip
  page.drawRectangle({
    x: 0,
    y: 0,
    width,
    height: 70,
    color: rgb(0.06, 0.09, 0.16)
  });

  page.drawRectangle({
    x: 0,
    y: 68,
    width,
    height: 2,
    color: rgb(0.96, 0.62, 0.04)
  });

  const factoryAddress = settings?.address || '69, Hirachand Industrial, Near Raktdan Kendra, Udhana Magdalla Road, Surat - 395002';
  const callingPhone = settings?.phone || '+91 63567 71469';
  const whatsappNum = settings?.whatsappNumber || '+91 79901 01414';
  const officialEmail = settings?.email || 'lactoenterprise2016@gmail.com';

  page.drawText('FACTORY & REGIONAL HEAD OFFICE:', {
    x: 40,
    y: 50,
    size: 8,
    font: boldFont,
    color: rgb(0.96, 0.62, 0.04)
  });

  page.drawText(`${factoryAddress}, Gujarat, India`, {
    x: 40,
    y: 38,
    size: 7.5,
    font: font,
    color: rgb(0.85, 0.88, 0.94)
  });

  page.drawText(`Phone: ${callingPhone}  |  WhatsApp Desk: ${whatsappNum}  |  Email: ${officialEmail}`, {
    x: 40,
    y: 24,
    size: 7.5,
    font: font,
    color: rgb(0.70, 0.75, 0.85)
  });

  page.drawText('Confidential Architectural Specification  •  Strictly for Registered B2B Trade Partners & Architects', {
    x: 40,
    y: 11,
    size: 6.5,
    font: font,
    color: rgb(0.45, 0.50, 0.60)
  });

  return pdfDoc.save();
}
