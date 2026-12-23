import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';

/**
 * Strict, non-executing JPG/PNG upload vault stored outside the public web root.
 *
 * Safeguards enforced:
 * - Allows ONLY genuine JPEG and PNG files verified by leading magic bytes AND full pixel decode.
 * - Rejects files larger than 5 MB before writing anything to disk.
 * - Re-encodes pixel data through sharp (strips embedded metadata/EXIF and trailing polyglot payloads).
 * - Saves with a cryptographically random 128-bit hex filename and 0600 permissions.
 * - Stores strictly inside `data/secure_uploads/` (outside `public/` and `dist/`), never mounted statically.
 * - Prevents path traversal with strict filename regex + resolved path boundary check.
 */

export const MAX_SECURE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB strict cap
const MAX_SECURE_PIXELS = 40_000_000; // 40 MP anti-decompression-bomb ceiling
const MAX_SECURE_DIMENSION = 8192;

export const SECURE_UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'secure_uploads');
const SECURE_UPLOAD_INDEX_PATH = path.resolve(process.cwd(), 'data', 'secure_uploads_index.json');
const SAFE_STORED_FILENAME_RE = /^[a-f0-9]{32}\.(jpg|png)$/;
const SAFE_ID_RE = /^[a-f0-9]{32}$/;

export type AllowedSecureImageFormat = 'jpg' | 'png';

export interface SecureUploadRecord {
  id: string;
  storedName: string;
  format: AllowedSecureImageFormat;
  mimeType: 'image/jpeg' | 'image/png';
  sizeBytes: number;
  width: number;
  height: number;
  uploadedAt: string;
  uploadedBy: string;
}

function ensurePrivateDir(): void {
  if (!fs.existsSync(SECURE_UPLOAD_DIR)) {
    fs.mkdirSync(SECURE_UPLOAD_DIR, { recursive: true, mode: 0o700 });
  }
  try {
    fs.chmodSync(SECURE_UPLOAD_DIR, 0o700);
  } catch {
    // Best-effort on filesystems that restrict chmod
  }
}

function readIndex(): SecureUploadRecord[] {
  try {
    if (!fs.existsSync(SECURE_UPLOAD_INDEX_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(SECURE_UPLOAD_INDEX_PATH, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeIndex(records: SecureUploadRecord[]): void {
  const parentDir = path.dirname(SECURE_UPLOAD_INDEX_PATH);
  if (!fs.existsSync(parentDir)) {
    fs.mkdirSync(parentDir, { recursive: true, mode: 0o700 });
  }
  const tmp = `${SECURE_UPLOAD_INDEX_PATH}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(records, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmp, SECURE_UPLOAD_INDEX_PATH);
  try {
    fs.chmodSync(SECURE_UPLOAD_INDEX_PATH, 0o600);
  } catch {
    // Best-effort
  }
}

/**
 * Inspects exact binary magic bytes. Ignores file extensions and client MIME types.
 * Returns ONLY 'jpg' or 'png', or null for every other format (SVG, HTML, PDF, GIF, WebP, EXE, etc.).
 */
export function detectStrictJpgOrPngSignature(buffer: Buffer): AllowedSecureImageFormat | null {
  if (!buffer || buffer.length < 12) return null;

  // PNG exact 8-byte signature: 89 50 4E 47 0D 0A 1A 0A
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

  // JPEG SOI marker + frame marker prefix: FF D8 FF (and block obvious script/HTML payloads)
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    // Validate fourth byte is a legitimate JPEG marker prefix (E0-EF, DB, C0-CF, FE, DD)
    const m = buffer[3];
    if (
      (m >= 0xe0 && m <= 0xef) ||
      m === 0xdb ||
      (m >= 0xc0 && m <= 0xcf) ||
      m === 0xfe ||
      m === 0xdd
    ) {
      return 'jpg';
    }
  }

  return null;
}

export function resolveSafeUploadPath(storedName: string): string | null {
  if (!SAFE_STORED_FILENAME_RE.test(storedName)) return null;
  const resolved = path.resolve(SECURE_UPLOAD_DIR, storedName);
  if (!resolved.startsWith(SECURE_UPLOAD_DIR + path.sep)) return null;
  return resolved;
}

export async function validateAndSaveSecureUpload(
  buffer: Buffer,
  uploadedBy: string
): Promise<SecureUploadRecord> {
  if (!buffer || buffer.length === 0) {
    throw new Error('No file data received.');
  }

  if (buffer.length > MAX_SECURE_UPLOAD_BYTES) {
    throw new Error('File exceeds the 5 MB maximum upload limit.');
  }

  // 1. Strict binary signature check (never trusts filename or Content-Type header)
  const detectedFormat = detectStrictJpgOrPngSignature(buffer);
  if (!detectedFormat) {
    throw new Error('Only genuine JPG and PNG images are allowed (invalid file signature).');
  }

  // 2. Full decode + pixel/dimension validation + sanitized re-encode (strips metadata & polyglot bytes)
  const decoder = sharp(buffer, { limitInputPixels: MAX_SECURE_PIXELS, failOn: 'error' });
  const meta = await decoder.metadata();

  if (
    (detectedFormat === 'png' && meta.format !== 'png') ||
    (detectedFormat === 'jpg' && meta.format !== 'jpeg')
  ) {
    throw new Error('Image content does not match a valid JPG or PNG structure.');
  }

  if (
    !meta.width ||
    !meta.height ||
    meta.width > MAX_SECURE_DIMENSION ||
    meta.height > MAX_SECURE_DIMENSION
  ) {
    throw new Error('Image dimensions exceed the allowed limit (8192×8192).');
  }

  const sanitizedBuffer =
    detectedFormat === 'png'
      ? await sharp(buffer, { limitInputPixels: MAX_SECURE_PIXELS })
          .rotate()
          .png({ compressionLevel: 9 })
          .toBuffer()
      : await sharp(buffer, { limitInputPixels: MAX_SECURE_PIXELS })
          .rotate()
          .jpeg({ quality: 92, mozjpeg: true })
          .toBuffer();

  if (sanitizedBuffer.length > MAX_SECURE_UPLOAD_BYTES) {
    throw new Error('Processed image exceeds the 5 MB maximum size limit.');
  }

  // 3. Generate random filename & save strictly outside web root with 0600 mode
  ensurePrivateDir();
  const id = crypto.randomBytes(16).toString('hex');
  const storedName = `${id}.${detectedFormat}`;
  const targetPath = resolveSafeUploadPath(storedName);
  if (!targetPath) {
    throw new Error('Unable to allocate safe storage path.');
  }

  fs.writeFileSync(targetPath, sanitizedBuffer, { mode: 0o600, flag: 'wx' });
  try {
    fs.chmodSync(targetPath, 0o600);
  } catch {
    // Best-effort
  }

  const sanitizedMeta = await sharp(sanitizedBuffer).metadata();
  const record: SecureUploadRecord = {
    id,
    storedName,
    format: detectedFormat,
    mimeType: detectedFormat === 'png' ? 'image/png' : 'image/jpeg',
    sizeBytes: sanitizedBuffer.length,
    width: sanitizedMeta.width || meta.width,
    height: sanitizedMeta.height || meta.height,
    uploadedAt: new Date().toISOString(),
    uploadedBy: String(uploadedBy || 'admin').slice(0, 80),
  };

  const index = readIndex();
  index.unshift(record);
  writeIndex(index.slice(0, 500));

  return record;
}

export function listSecureUploads(): SecureUploadRecord[] {
  return readIndex();
}

export function readSecureUploadFile(
  id: string
): { record: SecureUploadRecord; buffer: Buffer } | null {
  if (!SAFE_ID_RE.test(String(id || ''))) return null;
  const record = readIndex().find((r) => r.id === id);
  if (!record) return null;
  const filePath = resolveSafeUploadPath(record.storedName);
  if (!filePath || !fs.existsSync(filePath)) return null;
  const buffer = fs.readFileSync(filePath);
  return { record, buffer };
}

export function deleteSecureUpload(id: string): boolean {
  if (!SAFE_ID_RE.test(String(id || ''))) return false;
  const index = readIndex();
  const pos = index.findIndex((r) => r.id === id);
  if (pos === -1) return false;
  const [removed] = index.splice(pos, 1);
  const filePath = resolveSafeUploadPath(removed.storedName);
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
  writeIndex(index);
  return true;
}
