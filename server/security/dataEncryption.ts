import crypto from 'crypto';

const ENVELOPE_PREFIX = 'enc:v1:';
const IV_BYTES = 12;

let cachedFallbackKey: Buffer | null = null;
let fallbackWarned = false;

function resolveEncryptionKey(): Buffer {
  const configured = String(process.env.DATA_ENCRYPTION_KEY || '').trim();
  if (configured) {
    // Support raw 64-char hex or base64 32-byte keys directly; otherwise derive cleanly via SHA-256.
    if (/^[0-9a-f]{64}$/i.test(configured)) {
      return Buffer.from(configured, 'hex');
    }
    try {
      const asBase64 = Buffer.from(configured, 'base64');
      if (asBase64.length === 32) {
        return asBase64;
      }
    } catch {
      // Fall through to SHA-256 derivation.
    }
    return crypto.createHash('sha256').update(configured, 'utf8').digest();
  }

  // Derive a deterministic key when another persistent server secret is present (e.g. SUPABASE_SECRET_KEY / QR_SIGNING_SECRET)
  const fallbackSeed = String(
    process.env.QR_SIGNING_SECRET || process.env.SUPABASE_SECRET_KEY || ''
  ).trim();
  if (fallbackSeed) {
    return crypto
      .createHash('sha256')
      .update(`nitro-data-encryption:v1:${fallbackSeed}`, 'utf8')
      .digest();
  }

  if (!cachedFallbackKey) {
    if (!fallbackWarned) {
      fallbackWarned = true;
      console.warn(
        '[Security] DATA_ENCRYPTION_KEY is not set; using an ephemeral process key for AES-256-GCM encryption. Set DATA_ENCRYPTION_KEY in production secrets so encrypted values persist across restarts.'
      );
    }
    cachedFallbackKey = crypto.randomBytes(32);
  }
  return cachedFallbackKey;
}

export function isEncryptionKeyConfigured(): boolean {
  return Boolean(String(process.env.DATA_ENCRYPTION_KEY || '').trim());
}

export function isEncryptedSecret(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith(ENVELOPE_PREFIX);
}

/**
 * Encrypts sensitive secret strings (e.g. MFA secrets, webhook verify tokens)
 * using authenticated AES-256-GCM. Already-encrypted envelopes are returned as-is.
 */
export function encryptSecret(plaintext: string): string {
  if (typeof plaintext !== 'string' || !plaintext) return plaintext;
  if (isEncryptedSecret(plaintext)) return plaintext;

  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENVELOPE_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
}

/**
 * Decrypts AES-256-GCM envelopes produced by encryptSecret.
 * Legacy plaintext values pass through unchanged so existing records remain usable.
 */
export function decryptSecret(stored: string | undefined | null): string {
  if (typeof stored !== 'string' || !stored) return '';
  if (!isEncryptedSecret(stored)) return stored;

  try {
    const rest = stored.slice(ENVELOPE_PREFIX.length);
    const parts = rest.split(':');
    if (parts.length !== 3) return '';
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const authTag = Buffer.from(tagB64, 'base64');
    const ciphertext = Buffer.from(dataB64, 'base64');

    const key = resolveEncryptionKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}
