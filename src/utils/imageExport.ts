/** Convert image exports to a broadly previewable JPEG while preserving the stored source bytes. */
export async function convertPhotoBlobToJpeg(blob: Blob, fileName: string): Promise<File> {
  if (!blob.type.toLowerCase().startsWith('image/')) {
    return new File([blob], fileName, { type: blob.type || 'application/octet-stream' });
  }
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the photo for JPEG export.');
    // JPEG has no alpha channel. Operational photos are opaque; flatten transparent sources on white.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0);
    const jpeg = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error('Could not encode the photo as JPEG.')), 'image/jpeg', 0.92);
    });
    if (jpeg.type.toLowerCase() !== 'image/jpeg') throw new Error('This browser cannot export JPEG photos.');
    return new File([jpeg], fileName.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } finally {
    bitmap.close();
  }
}
