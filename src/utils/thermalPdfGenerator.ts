import React from 'react';
import { createRoot } from 'react-dom/client';
import { OrderRecord } from '../types';
import { ThermalPackingSlip } from '../components/dashboard/ThermalPackingSlip';

export interface PrintSlipOptions {
  overrideRoute?: 'SKD' | 'FINISH';
  excludeRejected?: boolean;
}

/**
 * Renders an off-screen slip element into a hidden container,
 * waits for the QR code and layout to complete, and returns the HTMLElement.
 */
async function renderSlipOffscreen(
  order: OrderRecord,
  overrideRoute?: 'SKD' | 'FINISH',
  excludeRejected: boolean = true
): Promise<{ element: HTMLElement; cleanup: () => void }> {
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-9999px';
  container.style.top = '0';
  container.style.width = '80mm';
  container.style.backgroundColor = '#ffffff';
  container.style.zIndex = '-9999';
  container.style.pointerEvents = 'none';
  document.body.appendChild(container);

  const root = createRoot(container);
  root.render(
    React.createElement(ThermalPackingSlip, {
      order,
      overrideRoute,
      excludeRejected,
    })
  );

  // Allow QR code generation effect and DOM layout to complete
  await new Promise((resolve) => setTimeout(resolve, 350));

  // Wait for any <img> (like QR code) inside to finish loading if present
  const img = container.querySelector('img');
  if (img && !img.complete) {
    await new Promise((resolve) => {
      img.onload = () => resolve(true);
      img.onerror = () => resolve(true);
      setTimeout(resolve, 300);
    });
  }

  const slipEl = (container.querySelector('.thermal-packing-slip') as HTMLElement) || container;

  return {
    element: slipEl,
    cleanup: () => {
      try {
        root.unmount();
        container.remove();
      } catch (e) {
        if (container.parentNode) {
          container.parentNode.removeChild(container);
        }
      }
    },
  };
}

/**
 * Captures an HTML element into a high-resolution Canvas using html-to-image.
 * Fully supports modern CSS (including Tailwind v4 OKLCH colors) without parsing errors.
 */
async function captureSlipCanvas(slipEl: HTMLElement): Promise<HTMLCanvasElement> {
  const width = Math.max(slipEl.offsetWidth || 1, 1);
  const height = Math.max(slipEl.offsetHeight || 600, 300);

  try {
    const { toCanvas } = await import('html-to-image');
    return await toCanvas(slipEl, {
      pixelRatio: 3,
      width,
      height,
      backgroundColor: '#ffffff',
      skipFonts: true,
      cacheBust: true,
    });
  } catch (canvasErr) {
    console.warn('toCanvas initial attempt failed, falling back to toPng:', canvasErr);
    const { toPng } = await import('html-to-image');
    const dataUrl = await toPng(slipEl, {
      pixelRatio: 3,
      width,
      height,
      backgroundColor: '#ffffff',
      skipFonts: true,
      cacheBust: true,
    });

    return await new Promise<HTMLCanvasElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const fallbackCanvas = document.createElement('canvas');
        fallbackCanvas.width = img.naturalWidth || width * 3;
        fallbackCanvas.height = img.naturalHeight || height * 3;
        const ctx = fallbackCanvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not get 2D canvas context'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, fallbackCanvas.width, fallbackCanvas.height);
        ctx.drawImage(img, 0, 0, fallbackCanvas.width, fallbackCanvas.height);
        resolve(fallbackCanvas);
      };
      img.onerror = (err) => reject(new Error('Failed to load fallback image data URL: ' + String(err)));
      img.src = dataUrl;
    });
  }
}

/**
 * Generates an 80mm paper PDF with the 74mm packing slip aligned to the left edge,
 * matching the on-screen preview using high-resolution rasterization (300 DPI).
 */
export async function generateThermalPackingSlipPdf(
  orders: OrderRecord[],
  options?: PrintSlipOptions
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const PAGE_WIDTH = 226.8; // 80mm paper width in PDF points (72 points / inch)
  const SLIP_WIDTH = 209.8; // 74mm slip width, left aligned with no extra margin

  for (const order of orders) {
    // 1. Check if the slip is already rendered and visible in DOM (e.g. inside ThermalPrintModal)
    let slipEl = document.getElementById(`thermal-slip-${order.id}`) as HTMLElement | null;
    let cleanupFn: (() => void) | null = null;

    if (!slipEl) {
      // If not in DOM, render offscreen temporarily (default excludeRejected: true)
      const offscreen = await renderSlipOffscreen(order, options?.overrideRoute, options?.excludeRejected ?? true);
      slipEl = offscreen.element;
      cleanupFn = offscreen.cleanup;
    }

    try {
      // 2. Capture the exact rendered DOM element into Canvas using html-to-image
      const canvas = await captureSlipCanvas(slipEl);

      const imgDataUrl = canvas.toDataURL('image/png');
      const base64Data = imgDataUrl.split(',')[1];
      const imgBytes = Uint8Array.from(atob(base64Data), (c) => c.charCodeAt(0));
      const pngImage = await pdfDoc.embedPng(imgBytes);

      // Compute proportional PDF height to match the exact slip aspect ratio
      const pageHeight = (canvas.height / canvas.width) * SLIP_WIDTH;
      const page = pdfDoc.addPage([PAGE_WIDTH, pageHeight]);

      page.drawImage(pngImage, {
        x: 0,
        y: 0,
        width: SLIP_WIDTH,
        height: pageHeight,
      });
    } finally {
      if (cleanupFn) {
        cleanupFn();
      }
    }
  }

  return await pdfDoc.save();
}

/**
 * Trigger immediate browser download of the generated PDF
 */
export function downloadPdfBlob(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
