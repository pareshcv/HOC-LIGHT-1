/**
 * Utility to compress image files (photos, shop logos, avatars, product photos) on the client side
 * into lightweight base64 data URIs or validate image URLs.
 */
export interface ImageCompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
}

export const compressImageFile = (
  file: File, 
  maxWidth = 500, 
  quality = 0.82
): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Only image files (JPEG, PNG, WebP) are supported.'));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let { width, height } = img;
        if (width > maxWidth || height > maxWidth) {
          if (width > height) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          } else {
            width = Math.round((width * maxWidth) / height);
            height = maxWidth;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => resolve(e.target?.result as string);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
};

export const compressMultipleImageFiles = async (
  files: File[],
  options: ImageCompressionOptions = {}
): Promise<string[]> => {
  const maxWidth = options.maxWidth || 1200;
  const quality = options.quality || 0.75;
  const results: string[] = [];

  for (const file of files) {
    try {
      const dataUrl = await compressImageFile(file, maxWidth, quality);
      results.push(dataUrl);
    } catch (err) {
      console.warn('Failed to compress file:', file.name, err);
    }
  }

  return results;
};
