/**
 * Resizes and compresses images client-side before optional Gemini cloud analysis
 * or local thumbnail history storage, keeping bandwidth minimal and UX crisp.
 */
export async function compressImageFile(
  file: File,
  maxDim = 1280,
  quality = 0.85
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadHtmlImage(objectUrl);
    return drawResizedDataUrl(img, maxDim, quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function createSmallThumbnail(dataUrl: string, maxDim = 260): Promise<string> {
  const img = await loadHtmlImage(dataUrl);
  return drawResizedDataUrl(img, maxDim, 0.7);
}

export function captureVideoFrameDataUrl(
  video: HTMLVideoElement,
  maxDim = 1024,
  quality = 0.85,
  mirror = false
): string | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
  const w = Math.max(1, Math.round(video.videoWidth * scale));
  const h = Math.max(1, Math.round(video.videoHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(video, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

export function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode image.'));
    img.src = src;
  });
}

function drawResizedDataUrl(
  img: HTMLImageElement,
  maxDim: number,
  quality: number
): string {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const scale = Math.min(1, maxDim / Math.max(naturalW, naturalH));
  const w = Math.max(1, Math.round(naturalW * scale));
  const h = Math.max(1, Math.round(naturalH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable');
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}
