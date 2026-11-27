/**
 * Universal Client-Side Operational Image Compression Utility
 * Preserves Full HD-class image clarity:
 * Up to 1920×1080 landscape / 1080×1920 portrait, preserving the original
 * aspect ratio without cropping, stretching, or artificial upscaling.
 * Adaptive compression ensures parcel labels, material photos, and Bilty/LR
 * document text remain sharp and clearly readable.
 */

export interface CompressionOptions {
  maxDimension?: number;
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  targetMaxBytes?: number;
  /** Absolute safety ceiling for the encoded image. */
  maxBytes?: number;
}

export async function compressImageFile(
  fileOrBlob: File | Blob,
  options: CompressionOptions = {}
): Promise<{ dataUrl: string; blob: Blob; sizeKb: number }> {
  const {
    maxWidth,
    maxHeight,
    maxDimension,
    quality = 0.85,
    targetMaxBytes = 300 * 1024,
    maxBytes = 400 * 1024
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to load image into DOM'));
      img.onload = () => {
        const originalWidth = img.naturalWidth || img.width;
        const originalHeight = img.naturalHeight || img.height;

        // Full HD bounding standard:
        // Landscape (w >= h): max 1920 x 1080
        // Portrait (h > w): max 1080 x 1920
        let boundW: number;
        let boundH: number;

        if (maxWidth && maxHeight) {
          boundW = maxWidth;
          boundH = maxHeight;
        } else if (maxDimension) {
          if (originalWidth >= originalHeight) {
            boundW = maxDimension;
            boundH = Math.round((maxDimension * 1080) / 1920);
          } else {
            boundW = Math.round((maxDimension * 1080) / 1920);
            boundH = maxDimension;
          }
        } else {
          // Standard Full HD bounds
          if (originalWidth >= originalHeight) {
            boundW = 1920;
            boundH = 1080;
          } else {
            boundW = 1080;
            boundH = 1920;
          }
        }

        let width = originalWidth;
        let height = originalHeight;

        // Downscale ONLY if original exceeds Full HD bounds; NEVER upscale or crop.
        // Aspect ratio is strictly preserved.
        if (width > boundW || height > boundH) {
          const ratio = Math.min(boundW / width, boundH / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Failed to create 2D canvas context'));
        }

        // Enable high-quality image smoothing for text/barcode sharpness
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';

        // Draw image on canvas
        ctx.drawImage(img, 0, 0, width, height);

        // Reduce JPEG quality to the 300 KB target; enforce a strict 400 KB upload ceiling.
        let currentQuality = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
        let attempts = 0;
        while (dataUrl.length * 0.75 > targetMaxBytes && currentQuality > 0.45 && attempts < 12) {
          currentQuality = Math.max(0.45, currentQuality - 0.04);
          dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
          attempts++;
        }
        if (dataUrl.length * 0.75 > maxBytes) {
          return reject(new Error(`Compressed image exceeds the ${Math.round(maxBytes / 1024)} KB upload limit.`));
        }

        canvas.toBlob(
          (blob) => {
            if (!blob) return reject(new Error('Failed to convert canvas to blob'));
            if (blob.size > maxBytes) return reject(new Error(`Compressed image exceeds the ${Math.round(maxBytes / 1024)} KB upload limit.`));
            const sizeKb = Math.round(blob.size / 1024);
            resolve({ dataUrl, blob, sizeKb });
          },
          'image/jpeg',
          currentQuality
        );
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(fileOrBlob);
  });
}

/**
 * Copies an image directly to the system clipboard as a PNG blob.
 * Allows user to paste (Ctrl+V) directly into WhatsApp without text description.
 */
export async function copyImageToClipboard(imageUrl: string): Promise<boolean> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = imageUrl;
    });

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/png')
    );

    if (!blob) return false;

    if (navigator.clipboard && typeof ClipboardItem !== 'undefined') {
      await navigator.clipboard.write([
        new ClipboardItem({ 'image/png': blob })
      ]);
      return true;
    }
    return false;
  } catch (e) {
    console.warn('Clipboard write image failed:', e);
    return false;
  }
}
