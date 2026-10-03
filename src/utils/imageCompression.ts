/**
 * Universal Client-Side Image Compression Utility
 * Resizes images to max 1080px and compresses quality to ~200-300 KB.
 */

export interface CompressionOptions {
  maxDimension?: number;
  quality?: number;
  targetMaxBytes?: number;
}

export async function compressImageFile(
  fileOrBlob: File | Blob,
  options: CompressionOptions = {}
): Promise<{ dataUrl: string; blob: Blob; sizeKb: number }> {
  const {
    maxDimension = 1080,
    quality = 0.82,
    targetMaxBytes = 300 * 1024 // 300 KB target
  } = options;

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Failed to load image into DOM'));
      img.onload = () => {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        // Resize proportionally if larger than maxDimension (1080px)
        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return reject(new Error('Failed to create 2D canvas context'));
        }

        // Draw image on canvas
        ctx.drawImage(img, 0, 0, width, height);

        // Try WebP first for optimal compression, fallback to JPEG
        let currentQuality = quality;
        let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);

        // If file size exceeds targetMaxBytes, progressively reduce quality slightly
        let attempts = 0;
        while (dataUrl.length * 0.75 > targetMaxBytes && currentQuality > 0.5 && attempts < 3) {
          currentQuality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
          attempts++;
        }

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              return reject(new Error('Failed to convert canvas to blob'));
            }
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
