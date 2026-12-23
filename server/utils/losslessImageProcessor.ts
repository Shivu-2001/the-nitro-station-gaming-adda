import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import { fileURLToPath } from 'url';
import { LosslessCompressionMode } from '../../shared/types';
import {
  deleteSupabaseSiteImageIfManaged,
  uploadLosslessImageToSupabase,
} from './supabaseStorage';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const SITE_IMAGES_DIR = path.resolve(__dirname, '../../data/site-images');
export const MAX_IMAGE_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB input ceiling for high-res raw images
const MAX_IMAGE_DIMENSION = 8192;
const MAX_INPUT_PIXELS = 64_000_000; // 64 MP anti-decompression-bomb ceiling

export type LosslessOutputFormat = 'webp' | 'png' | 'jpg' | 'gif' | 'avif';

export interface LosslessProcessedImage {
  url: string;
  storagePath: string;
  filename: string;
  extension: string;
  fileType: string;
  originalFormat: string;
  outputFormat: LosslessOutputFormat;
  compressionMode: LosslessCompressionMode;
  originalSizeBytes: number;
  savedSizeBytes: number;
  savingsPercent: number;
  width: number;
  height: number;
  hasAlpha: boolean;
}

const ALLOWED_SHARP_RASTER_FORMATS = new Set([
  'png',
  'jpeg',
  'jpg',
  'webp',
  'gif',
  'tiff',
  'tif',
  'heif',
  'avif',
  'bmp',
]);

/**
 * Inspects leading magic bytes to strictly permit genuine raster image headers
 * and immediately reject PDFs, ZIP/Office archives, SVG/XML/HTML/JS scripts,
 * executables, and disguised non-image files before handing data to any decoder.
 */
export function detectRasterMagicSignature(buffer: Buffer): string | null {
  if (!buffer || buffer.length < 12) return null;

  // Explicitly block text/markup/script/archive/binary non-image headers
  const headAscii = buffer.subarray(0, Math.min(buffer.length, 256)).toString('utf8').trimStart().toLowerCase();
  if (
    headAscii.startsWith('<svg') ||
    headAscii.startsWith('<?xml') ||
    headAscii.startsWith('<!doctype') ||
    headAscii.startsWith('<html') ||
    headAscii.startsWith('<script') ||
    headAscii.startsWith('%pdf-') ||
    headAscii.startsWith('#!')
  ) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  // GIF: GIF87a or GIF89a
  const gifSig = buffer.subarray(0, 6).toString('ascii');
  if (gifSig === 'GIF87a' || gifSig === 'GIF89a') {
    return 'gif';
  }

  // BMP: BM
  if (buffer[0] === 0x42 && buffer[1] === 0x4d) {
    return 'bmp';
  }

  // TIFF: II*\0 (little-endian) or MM\0* (big-endian)
  if (
    (buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a && buffer[3] === 0x00) ||
    (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[2] === 0x00 && buffer[3] === 0x2a)
  ) {
    return 'tiff';
  }

  // AVIF / HEIF / HEIC: ISO Base Media File Format with 'ftyp' at bytes 4..8
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').toLowerCase();
    const heifBrands = new Set(['avif', 'avis', 'heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1']);
    if (heifBrands.has(brand)) {
      return brand.startsWith('avi') ? 'avif' : 'heif';
    }
  }

  return null;
}

/**
 * Losslessly strips bloat metadata segments (camera EXIF, thumbnails, XMP, Photoshop IRB,
 * comments) from a JPEG buffer at the binary marker level WITHOUT decoding or re-encoding
 * a single DCT coefficient — preserving 100% bit-exact JPEG visual quality while reducing size.
 */
function stripJpegMetadataLossless(buffer: Buffer, keepApp1ForOrientation: boolean): Buffer {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer;
  }

  const chunks: Buffer[] = [buffer.subarray(0, 2)]; // SOI (0xFF 0xD8)
  let offset = 2;

  while (offset + 1 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      // Unexpected byte — fall back safely to original buffer
      return buffer;
    }

    // Skip fill 0xFF padding bytes
    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset++;
    }
    if (offset >= buffer.length) break;

    const marker = buffer[offset];
    offset++;

    // EOI (0xD9) or SOS (0xDA): copy everything from SOS marker to EOF intact (entropy-coded scan)
    if (marker === 0xd9) {
      chunks.push(Buffer.from([0xff, 0xd9]));
      return Buffer.concat(chunks);
    }

    if (marker === 0xda) {
      chunks.push(Buffer.from([0xff, 0xda]));
      chunks.push(buffer.subarray(offset));
      return Buffer.concat(chunks);
    }

    // Standalone markers without length (TEM 0x01, RST0..7 0xD0..0xD7)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(Buffer.from([0xff, marker]));
      continue;
    }

    if (offset + 2 > buffer.length) {
      return buffer;
    }

    const segmentLen = buffer.readUInt16BE(offset);
    if (segmentLen < 2 || offset + segmentLen > buffer.length) {
      return buffer;
    }

    const fullSegment = buffer.subarray(offset - 2, offset + segmentLen);
    offset += segmentLen;

    // Strip non-visual bloat markers:
    // - 0xFE (COM comments)
    // - 0xE1 (APP1 EXIF/XMP) unless orientation tag requires keeping APP1
    // - 0xE3..0xED, 0xEF (APP3..APP13 Photoshop/IPTC/camera bloat, APP15)
    // Preserve 0xE0 (APP0 JFIF), 0xE2 (APP2 ICC color profile), 0xEE (APP14 Adobe YCCK/RGB), and all SOF/DHT/DQT/DRI!
    const shouldStrip =
      marker === 0xfe ||
      (marker === 0xe1 && !keepApp1ForOrientation) ||
      (marker >= 0xe3 && marker <= 0xed) ||
      marker === 0xef;

    if (!shouldStrip) {
      chunks.push(fullSegment);
    }
  }

  return buffer;
}

/**
 * Ensures a confined directory exists on disk.
 */
export function ensureDirectory(dirPath: string): void {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

export function ensureSiteImagesDir(): void {
  ensureDirectory(SITE_IMAGES_DIR);
}

/**
 * Safely removes a previously uploaded managed file from /data/site-images.
 * Strictly ignores default/external URLs and guards against path traversal.
 */
export function deleteManagedSiteImageFile(imageUrl?: string | null): void {
  if (!imageUrl || typeof imageUrl !== 'string') return;
  if (imageUrl.includes('/storage/v1/object/public/nitro-site-images/') || imageUrl.startsWith('supabase://nitro-site-images/')) {
    deleteSupabaseSiteImageIfManaged(imageUrl);
    return;
  }
  if (!imageUrl.startsWith('/site-images/')) return;

  const rawName = imageUrl.slice('/site-images/'.length).split('?')[0];
  if (!rawName || rawName.includes('/') || rawName.includes('\\') || rawName.includes('..')) {
    return;
  }

  const targetPath = path.resolve(SITE_IMAGES_DIR, rawName);
  if (!targetPath.startsWith(SITE_IMAGES_DIR + path.sep)) {
    return;
  }

  try {
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  } catch (err) {
    console.warn('[LosslessImageProcessor] Failed to clean up old asset:', rawName, err);
  }
}

function mapFormatToMimeAndExt(fmt: LosslessOutputFormat): { ext: string; mime: string } {
  switch (fmt) {
    case 'webp':
      return { ext: '.webp', mime: 'image/webp' };
    case 'png':
      return { ext: '.png', mime: 'image/png' };
    case 'jpg':
      return { ext: '.jpg', mime: 'image/jpeg' };
    case 'gif':
      return { ext: '.gif', mime: 'image/gif' };
    case 'avif':
      return { ext: '.avif', mime: 'image/avif' };
  }
}

/**
 * Validates that an uploaded buffer is a genuine raster image across ANY supported format
 * (PNG, JPG/JPEG, WebP, GIF, BMP, TIFF, AVIF, HEIF) while strictly blocking non-image files
 * and SVGs. Compresses with strict 100% lossless size reduction — guaranteeing zero quality
 * degradation and never inflating a file beyond its input size in 'auto' mode.
 */
export async function processAndSaveLosslessImage(options: {
  buffer: Buffer;
  slotId?: string;
  mode?: LosslessCompressionMode;
  targetDir?: string;
  urlPrefix?: string;
  filePrefix?: string;
  customFilename?: string;
  maxBytes?: number;
}): Promise<LosslessProcessedImage> {
  const {
    buffer,
    slotId = 'asset',
    mode = 'auto',
    targetDir = SITE_IMAGES_DIR,
    urlPrefix = '/site-images',
    filePrefix,
    customFilename,
    maxBytes = MAX_IMAGE_UPLOAD_BYTES,
  } = options;

  if (!buffer || buffer.length === 0) {
    throw new Error('Uploaded file is empty. Please choose a valid image file.');
  }
  if (buffer.length > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024));
    throw new Error(`Image exceeds the ${limitMb} MB upload limit.`);
  }

  // Layer 1: Magic-byte header verification
  const magicFormat = detectRasterMagicSignature(buffer);
  if (!magicFormat) {
    throw new Error(
      'Only genuine image files (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF) are allowed. Non-image files and SVGs are blocked.'
    );
  }

  // Layer 2: Real raster pixel decoding & decompression-bomb protection
  let metadata: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>;
  try {
    metadata = await sharp(buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      animated: true,
      failOn: 'error',
    }).metadata();
  } catch {
    throw new Error(
      'Unable to decode this file as a valid image. Only uncorrupted raster image files are accepted.'
    );
  }

  const decodedFormat = (metadata.format || '').toLowerCase();
  if (!decodedFormat || decodedFormat === 'svg' || !ALLOWED_SHARP_RASTER_FORMATS.has(decodedFormat)) {
    throw new Error(
      'Unsupported or unsafe file format. Only genuine raster images (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF) are allowed.'
    );
  }

  const width = metadata.width || 0;
  const height = metadata.height || 0;
  if (width < 1 || height < 1) {
    throw new Error('Image dimensions could not be read. Please upload a valid image.');
  }
  if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
    throw new Error(`Image dimensions (${width}×${height}) exceed the ${MAX_IMAGE_DIMENSION}px limit.`);
  }

  const isAnimated = Boolean(metadata.pages && metadata.pages > 1);
  const needsRotation = Boolean(metadata.orientation && metadata.orientation !== 1);

  const basePipeline = (animatedSupport: boolean) =>
    sharp(buffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
      animated: animatedSupport,
      failOn: 'error',
    })
      .rotate()
      .keepIccProfile();

  const effectiveMode: LosslessCompressionMode =
    mode === 'webp' || mode === 'png' ? mode : 'auto';

  let finalBuffer: Buffer;
  let outputFormat: LosslessOutputFormat;

  if (effectiveMode === 'webp') {
    finalBuffer = await basePipeline(isAnimated)
      .webp({
        lossless: true,
        exact: true,
        effort: 6,
        alphaQuality: 100,
      })
      .toBuffer();
    outputFormat = 'webp';
  } else if (effectiveMode === 'png') {
    finalBuffer = await basePipeline(false)
      .png({
        compressionLevel: 9,
        effort: 10,
        adaptiveFiltering: true,
        palette: false,
      })
      .toBuffer();
    outputFormat = 'png';
  } else {
    // Universal 100% lossless auto mode for ALL image formats (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF):
    // Compares lossless candidates and guarantees zero quality loss AND never larger than input.
    const candidates: Array<{ format: LosslessOutputFormat; buf: Buffer }> = [];

    // Candidate A: 100% Lossless WebP (supports both static & animated images + exact alpha)
    try {
      const webpBuf = await basePipeline(isAnimated)
        .webp({
          lossless: true,
          exact: true,
          effort: 6,
          alphaQuality: 100,
        })
        .toBuffer();
      candidates.push({ format: 'webp', buf: webpBuf });
    } catch {
      // Ignore encoder fallback edge cases
    }

    // Candidate B: Level-9 100% Lossless PNG (static images)
    if (!isAnimated) {
      try {
        const pngBuf = await basePipeline(false)
          .png({
            compressionLevel: 9,
            effort: 10,
            adaptiveFiltering: true,
            palette: false,
          })
          .toBuffer();
        candidates.push({ format: 'png', buf: pngBuf });
      } catch {
        // Ignore encoder fallback edge cases
      }
    }

    // Candidate C: Native lossless metadata-stripped / verified original for already-encoded formats
    // (JPEG, WebP, AVIF, GIF, PNG) so JPG/WebP/AVIF/GIF never inflate larger than the upload!
    if (decodedFormat === 'jpeg' || decodedFormat === 'jpg') {
      const strippedJpg = stripJpegMetadataLossless(buffer, needsRotation);
      let verifiedJpg = buffer;
      if (strippedJpg.length < buffer.length) {
        try {
          await sharp(strippedJpg, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).metadata();
          verifiedJpg = strippedJpg;
        } catch {
          verifiedJpg = buffer;
        }
      }
      candidates.push({ format: 'jpg', buf: verifiedJpg });
    } else if (decodedFormat === 'png') {
      candidates.push({ format: 'png', buf: buffer });
    } else if (decodedFormat === 'webp') {
      candidates.push({ format: 'webp', buf: buffer });
    } else if (decodedFormat === 'gif') {
      candidates.push({ format: 'gif', buf: buffer });
    } else if (decodedFormat === 'avif') {
      candidates.push({ format: 'avif', buf: buffer });
    }

    if (candidates.length === 0) {
      throw new Error('Failed to optimize image safely.');
    }

    candidates.sort((a, b) => a.buf.length - b.buf.length);
    finalBuffer = candidates[0].buf;
    outputFormat = candidates[0].format;
  }

  // Read oriented output dimensions & alpha status
  const outMeta = await sharp(finalBuffer, { animated: isAnimated }).metadata();
  const finalWidth = outMeta.width || width;
  const finalHeight = outMeta.height || height;
  const hasAlpha = Boolean(outMeta.hasAlpha ?? metadata.hasAlpha);

  const resolvedDir = path.resolve(targetDir);
  ensureDirectory(resolvedDir);

  const { ext, mime } = mapFormatToMimeAndExt(outputFormat);
  const safeSlug =
    String(filePrefix || slotId || 'asset')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
      .slice(0, 36) || 'asset';
  const safeFilename = customFilename
    ? `${customFilename}${ext}`
    : `${safeSlug}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}${ext}`;

  const destinationPath = path.resolve(resolvedDir, safeFilename);
  if (!destinationPath.startsWith(resolvedDir + path.sep)) {
    throw new Error('Invalid image storage path.');
  }

  await fs.promises.writeFile(destinationPath, finalBuffer);

  const cleanPrefix = urlPrefix.replace(/\/+$/, '');
  let finalUrl = `${cleanPrefix}/${safeFilename}`;
  let finalStoragePath = destinationPath;

  // Permanently persist storefront site images in Supabase Storage once the bucket exists
  if (cleanPrefix === '/site-images') {
    const uploaded = await uploadLosslessImageToSupabase({
      buffer: finalBuffer,
      filename: safeFilename,
      contentType: mime,
      folder: safeSlug,
    });
    if (uploaded) {
      finalUrl = uploaded.publicUrl;
      finalStoragePath = uploaded.storagePath;
    }
  }

  const originalSizeBytes = buffer.length;
  const savedSizeBytes = finalBuffer.length;
  const rawSavings =
    originalSizeBytes > 0
      ? Math.max(0, Math.round(((originalSizeBytes - savedSizeBytes) / originalSizeBytes) * 100))
      : 0;

  return {
    url: finalUrl,
    storagePath: finalStoragePath,
    filename: safeFilename,
    extension: ext,
    fileType: mime,
    originalFormat: magicFormat.toUpperCase(),
    outputFormat,
    compressionMode: effectiveMode,
    originalSizeBytes,
    savedSizeBytes,
    savingsPercent: rawSavings,
    width: finalWidth,
    height: finalHeight,
    hasAlpha,
  };
}
