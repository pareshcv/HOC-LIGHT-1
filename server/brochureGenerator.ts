import fs from 'fs';
import path from 'path';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export async function ensureDefaultBrochureExists(brochurePath: string): Promise<void> {
  if (fs.existsSync(brochurePath)) {
    return;
  }

  try {
    const pdfDoc = await PDFDocument.create();
    const timesRomanFont = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const timesRomanBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    // Page 1: Cover Page
    const page1 = pdfDoc.addPage([595.28, 841.89]); // A4 size
    const { width, height } = page1.getSize();

    // Dark slate background
    page1.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(0.05, 0.08, 0.14) // #0d1424
    });

    // Amber accent header strip
    page1.drawRectangle({
      x: 0,
      y: height - 12,
      width,
      height: 12,
      color: rgb(0.96, 0.62, 0.04) // Amber 500
    });

    // Subtitle badge
    page1.drawRectangle({
      x: 50,
      y: height - 120,
      width: 320,
      height: 28,
      color: rgb(0.12, 0.18, 0.28)
    });
    page1.drawText('ARCHITECTURAL LIGHTING & SKD MANUFACTURING', {
      x: 60,
      y: height - 102,
      size: 10,
      font: timesRomanBold,
      color: rgb(0.96, 0.62, 0.04)
    });

    // Main Brand Name
    page1.drawText('HOC LIGHT', {
      x: 50,
      y: height - 180,
      size: 40,
      font: timesRomanBold,
      color: rgb(1, 1, 1)
    });
    page1.drawText('& LACTO ENTERPRISE', {
      x: 50,
      y: height - 225,
      size: 32,
      font: timesRomanBold,
      color: rgb(0.96, 0.62, 0.04)
    });

    // Tagline
    page1.drawText('Official Product Catalogue & Specification Guide', {
      x: 50,
      y: height - 265,
      size: 16,
      font: timesRomanFont,
      color: rgb(0.8, 0.85, 0.92)
    });

    // White horizontal line
    page1.drawLine({
      start: { x: 50, y: height - 290 },
      end: { x: width - 50, y: height - 290 },
      thickness: 1.5,
      color: rgb(0.3, 0.38, 0.5)
    });

    // Key Offerings Box
    page1.drawRectangle({
      x: 50,
      y: height - 470,
      width: width - 100,
      height: 155,
      color: rgb(0.09, 0.13, 0.22)
    });

    page1.drawText('CORE CAPABILITIES & SOLUTIONS', {
      x: 70,
      y: height - 330,
      size: 13,
      font: timesRomanBold,
      color: rgb(0.96, 0.62, 0.04)
    });

    const bulletPoints = [
      '1. Architectural COB Downlights & Anti-Glare Spotlights (3W - 50W)',
      '2. Surface Cylinders, Suspended Pendants & Linear Track Luminaires',
      '3. Complete SKD Kits & Die-Cast Aluminium Housings (Lacto Enterprise)',
      '4. OEM / ODM Manufacturing & Custom Private Label Supply',
      '5. High-Efficiency Drivers (4KV Surge Protection, PF > 0.95, 130 lm/W)'
    ];

    let yOffset = height - 360;
    for (const bp of bulletPoints) {
      page1.drawText(bp, {
        x: 70,
        y: yOffset,
        size: 11,
        font: timesRomanFont,
        color: rgb(0.9, 0.92, 0.96)
      });
      yOffset -= 22;
    }

    // Company & Factory Details Box
    page1.drawRectangle({
      x: 50,
      y: 90,
      width: width - 100,
      height: 160,
      color: rgb(0.09, 0.13, 0.22)
    });

    page1.drawText('MANUFACTURING UNIT & HEAD OFFICE', {
      x: 70,
      y: 225,
      size: 12,
      font: timesRomanBold,
      color: rgb(0.96, 0.62, 0.04)
    });

    page1.drawText('Lacto Enterprise / HOC Light', {
      x: 70,
      y: 200,
      size: 12,
      font: timesRomanBold,
      color: rgb(1, 1, 1)
    });

    page1.drawText('69, Hirachand Industrial, Near Raktdan Kendra,', {
      x: 70,
      y: 180,
      size: 10,
      font: timesRomanFont,
      color: rgb(0.8, 0.85, 0.9)
    });
    page1.drawText('Udhana - Magdalla Road, Udhana, Surat - 395002, Gujarat, India', {
      x: 70,
      y: 162,
      size: 10,
      font: timesRomanFont,
      color: rgb(0.8, 0.85, 0.9)
    });
    page1.drawText('Phone: +91 63567 71469  |  WhatsApp: +91 79901 01414', {
      x: 70,
      y: 138,
      size: 11,
      font: timesRomanBold,
      color: rgb(0.2, 0.8, 0.5) // Emerald green
    });
    page1.drawText('Email: lactoenterprise2016@gmail.com  |  Established: 2016', {
      x: 70,
      y: 118,
      size: 10,
      font: timesRomanFont,
      color: rgb(0.7, 0.75, 0.82)
    });

    // Footer copyright
    page1.drawText('Copyright 2016-2026 HOC Light & Lacto Enterprise. All rights reserved.', {
      x: 50,
      y: 45,
      size: 9,
      font: timesRomanFont,
      color: rgb(0.5, 0.55, 0.65)
    });

    // Page 2: Product Specifications Overview
    const page2 = pdfDoc.addPage([595.28, 841.89]);
    page2.drawRectangle({
      x: 0,
      y: 0,
      width,
      height,
      color: rgb(0.98, 0.98, 0.99)
    });

    // Top Header Banner
    page2.drawRectangle({
      x: 0,
      y: height - 60,
      width,
      height: 60,
      color: rgb(0.06, 0.09, 0.16)
    });
    page2.drawText('HOC LIGHT - PRODUCT CATEGORIES & SPECIFICATIONS', {
      x: 40,
      y: height - 38,
      size: 14,
      font: timesRomanBold,
      color: rgb(0.96, 0.62, 0.04)
    });

    const categories = [
      {
        title: 'Deep Anti-Glare COB Downlights',
        desc: 'UGR < 19, Bridgelux / Cree COB chipsets, Genuine 130 lm/W output. Die-cast aluminium heatsink for optimum thermal management. Ideal for luxury residential, boutique hotels, and offices.'
      },
      {
        title: 'Surface Mounted Cylinders & Pendants',
        desc: 'Sleek cylindrical geometry, available in Matte Black, Pure White, and Brushed Gold. IP20/IP44 ratings, wide and narrow beam angle reflectors (15, 24, 36 degrees).'
      },
      {
        title: 'Commercial & Architectural Spotlights',
        desc: 'Adjustable gimbal and track-mounted spotlights with 350 deg rotation and 90 deg tilt. High CRI > 90 for natural color rendering in retail showrooms and galleries.'
      },
      {
        title: 'Linear Architectural & High-Density LED Strips',
        desc: 'Dotless COB LED flex strips (24V DC), 320 to 528 LEDs/meter, seamless diffuse illumination with matching aluminium extrusion profiles.'
      },
      {
        title: 'Flicker-Free Constant Current LED Drivers',
        desc: 'Surge protection up to 4KV, high power factor > 0.95, THD < 10%, BIS certified. Phase-cut, 0-10V, and DALI dimming options available.'
      },
      {
        title: 'Complete SKD Kits & Housing Components (Lacto Enterprise)',
        desc: 'Complete aluminium die-cast housings, optical lenses, polycarbonate diffusers, reflector cups, and mounting accessories for OEM lighting manufacturers.'
      }
    ];

    let catY = height - 100;
    for (const cat of categories) {
      page2.drawRectangle({
        x: 40,
        y: catY - 70,
        width: width - 80,
        height: 75,
        color: rgb(1, 1, 1),
        borderColor: rgb(0.85, 0.88, 0.92),
        borderWidth: 1
      });

      // Colored left tag
      page2.drawRectangle({
        x: 40,
        y: catY - 70,
        width: 6,
        height: 75,
        color: rgb(0.96, 0.62, 0.04)
      });

      page2.drawText(cat.title, {
        x: 58,
        y: catY - 20,
        size: 12,
        font: timesRomanBold,
        color: rgb(0.08, 0.12, 0.2)
      });

      page2.drawText(cat.desc, {
        x: 58,
        y: catY - 45,
        size: 9.5,
        font: timesRomanFont,
        color: rgb(0.3, 0.35, 0.42),
        lineHeight: 14,
        maxWidth: width - 110
      });

      catY -= 90;
    }

    // Page 2 Bottom Note
    page2.drawText('For customized photometric IES files, bulk pricing, or SKD component drawings, contact our technical desk.', {
      x: 40,
      y: 40,
      size: 9,
      font: timesRomanFont,
      color: rgb(0.4, 0.45, 0.55)
    });

    const pdfBytes = await pdfDoc.save();
    fs.writeFileSync(brochurePath, pdfBytes);
    console.log('Default brochure PDF successfully created at:', brochurePath);
  } catch (err) {
    console.error('Error creating default brochure PDF:', err);
  }
}
