export const MAX_ORIGINAL_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_OPTIMIZED_AVATAR_BYTES = 500 * 1024; // 500 KB

const ALLOWED_AVATAR_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export interface OptimizedAvatarResult {
  file: File;
  previewUrl: string;
  originalBytes: number;
  optimizedBytes: number;
  width: number;
  height: number;
  format: 'webp' | 'jpeg';
}

function loadImageElement(objectUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the selected image. Please try another photo.'));
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function detectWebpEncodingSupport(): boolean {
  try {
    const test = document.createElement('canvas');
    test.width = 2;
    test.height = 2;
    return test.toDataURL('image/webp', 0.8).startsWith('data:image/webp');
  } catch {
    return false;
  }
}

function renderToCanvas(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  mimeType: string
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Your browser could not prepare this image for upload.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Fill white backing only when exporting opaque JPEG from transparent PNG/WebP
  if (mimeType === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);
  return canvas;
}

/**
 * High-quality progressive browser-side optimizer for customer profile photos.
 * - Accepts JPG, JPEG, PNG, WebP up to 5 MB.
 * - Preserves original aspect ratio and never upscales or stretches.
 * - Starts at highest natural dimensions & high quality, stepping down gently
 *   only as needed until the output is strictly <= 500 KB.
 */
export async function optimizeProfilePhoto(sourceFile: File): Promise<OptimizedAvatarResult> {
  if (!sourceFile) {
    throw new Error('Please select an image file.');
  }

  const normalizedMime = (sourceFile.type || '').toLowerCase();
  const hasValidType = ALLOWED_AVATAR_TYPES.has(normalizedMime) || ALLOWED_EXTENSIONS.test(sourceFile.name);
  if (!hasValidType) {
    throw new Error('Please choose a JPG, JPEG, PNG, or WebP photograph.');
  }

  if (sourceFile.size > MAX_ORIGINAL_AVATAR_BYTES) {
    throw new Error('This photo is larger than 5 MB. Please choose a smaller photograph.');
  }

  if (sourceFile.size === 0) {
    throw new Error('The selected file appears to be empty. Please choose another photo.');
  }

  const objectUrl = URL.createObjectURL(sourceFile);
  try {
    const img = await loadImageElement(objectUrl);
    const naturalW = img.naturalWidth || img.width;
    const naturalH = img.naturalHeight || img.height;
    if (!naturalW || !naturalH) {
      throw new Error('Unable to read image dimensions. Please choose another photo.');
    }

    const supportsWebp = detectWebpEncodingSupport();
    const formats: Array<{ mime: 'image/webp' | 'image/jpeg'; ext: 'webp' | 'jpg'; label: 'webp' | 'jpeg' }> =
      supportsWebp
        ? [
            { mime: 'image/webp', ext: 'webp', label: 'webp' },
            { mime: 'image/jpeg', ext: 'jpg', label: 'jpeg' },
          ]
        : [{ mime: 'image/jpeg', ext: 'jpg', label: 'jpeg' }];

    // Gentle dimension caps preserving natural sharpness and aspect ratio (never upscale)
    const maxEdge = Math.max(naturalW, naturalH);
    const candidateEdges = Array.from(
      new Set(
        [maxEdge, 1600, 1400, 1200, 1024, 900, 768, 640, 512].filter(
          (edge) => edge <= maxEdge && edge >= 320
        )
      )
    ).sort((a, b) => b - a);
    if (candidateEdges.length === 0) {
      candidateEdges.push(maxEdge);
    }

    // Quality ladder stays natural & crisp (avoids aggressive low-quality artifacts)
    const qualitySteps = [0.92, 0.88, 0.84, 0.80, 0.76, 0.72, 0.68, 0.64];

    for (const fmt of formats) {
      for (const edge of candidateEdges) {
        const scale = edge < maxEdge ? edge / maxEdge : 1;
        const targetW = Math.max(1, Math.round(naturalW * scale));
        const targetH = Math.max(1, Math.round(naturalH * scale));
        const canvas = renderToCanvas(img, targetW, targetH, fmt.mime);

        for (const q of qualitySteps) {
          const blob = await canvasToBlob(canvas, fmt.mime, q);
          if (blob && blob.size > 0 && blob.size <= MAX_OPTIMIZED_AVATAR_BYTES) {
            const optimizedFile = new File([blob], `avatar_${Date.now()}.${fmt.ext}`, {
              type: fmt.mime,
              lastModified: Date.now(),
            });
            const previewUrl = URL.createObjectURL(optimizedFile);
            return {
              file: optimizedFile,
              previewUrl,
              originalBytes: sourceFile.size,
              optimizedBytes: optimizedFile.size,
              width: targetW,
              height: targetH,
              format: fmt.label,
            };
          }
        }
      }
    }

    throw new Error(
      'This photograph could not be optimized below 500 KB while preserving clear quality. Please choose a different image.'
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}
