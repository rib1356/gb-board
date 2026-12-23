import { recolourPixels } from './holdStyle';
import { free, loadBitmap } from './warpImage';

// Browser-only (needs a canvas). Gives back a blob URL: revoke it when done.
export async function recolourImage(src, look) {
  const bitmap = await loadBitmap(src);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bitmap, 0, 0);
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    recolourPixels(image.data, look);
    ctx.putImageData(image, 0, 0);
    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not redraw the highlight'))), 'image/png');
    });
    return URL.createObjectURL(blob);
  } finally {
    bitmap.close();
    free(canvas);
  }
}
