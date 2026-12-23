import crypto from 'crypto';

/**
 * Signed email unsubscribe token utility (RFC 8058 compatible).
 * Uses an environment secret when provided, with an in-memory CSPRNG fallback.
 */

const EPHEMERAL_FALLBACK_KEY = crypto.randomBytes(32);

function getSigningKey(): Buffer {
  const envKey = String(
    process.env.EMAIL_UNSUBSCRIBE_SECRET || process.env.SESSION_SECRET || ''
  ).trim();
  if (envKey.length >= 16) {
    return crypto.createHash('sha256').update(envKey).digest();
  }
  return EPHEMERAL_FALLBACK_KEY;
}

export function createUnsubscribeToken(email: string): string {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized || !normalized.includes('@')) {
    throw new Error('Valid email is required to generate an unsubscribe token.');
  }
  const payload = Buffer.from(
    JSON.stringify({ e: normalized, t: Date.now() }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyUnsubscribeToken(token: string): string | null {
  const raw = String(token || '').trim();
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSigningKey())
    .update(payloadB64)
    .digest('base64url');

  const a = Buffer.from(sigB64);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    const email = String(decoded?.e || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
    return email;
  } catch {
    return null;
  }
}

export function buildUnsubscribeUrl(baseOrigin: string, email: string): string {
  const cleanOrigin = String(baseOrigin || '').replace(/\/$/, '');
  const token = createUnsubscribeToken(email);
  return `${cleanOrigin}/api/unsubscribe?token=${encodeURIComponent(token)}`;
}

/**
 * Generates compliant RFC 8058 headers and footer text/HTML snippet
 * for any outbound promotional or notification email.
 */
export function buildCompliantEmailExtras(baseOrigin: string, email: string): {
  headers: Record<string, string>;
  unsubscribeUrl: string;
  textFooter: string;
  htmlFooter: string;
} {
  const unsubscribeUrl = buildUnsubscribeUrl(baseOrigin, email);
  return {
    unsubscribeUrl,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
    textFooter: `\n\n---\nYou received this email from The Nitro Station – Gaming Adda (Hubballi).\nTo stop receiving promotional emails, unsubscribe here: ${unsubscribeUrl}\n`,
    htmlFooter: `<div style="margin-top:24px;padding-top:14px;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;font-family:system-ui,-apple-system,sans-serif;">You received this message from The Nitro Station – Gaming Adda, Channamma Arcade, Vidya Nagar, Hubballi. <a href="${unsubscribeUrl}" style="color:#0f172a;text-decoration:underline;">Unsubscribe from future emails</a>.</div>`,
  };
}
