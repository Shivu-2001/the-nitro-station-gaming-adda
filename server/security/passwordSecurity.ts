import crypto from 'crypto';
import { hash as argon2Hash, verify as argon2Verify } from '@node-rs/argon2';

/**
 * OWASP-recommended Argon2id configuration:
 * - Variant: Argon2id (numeric enum value 2 in @node-rs/argon2; hybrid resistant to GPU + side-channel attacks)
 * - Memory cost: 64 MiB (65536 KiB)
 * - Time cost (iterations): 3
 * - Parallelism: 1
 * - Output length: 32 bytes (256-bit)
 * - Salt: cryptographically random 16-byte salt generated per hash by library
 */
const ARGON2ID_OPTIONS = {
  algorithm: 2 as const,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 1,
  outputLen: 32,
};

const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password123',
  'password@123',
  'passw0rd',
  'p@ssw0rd',
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '1234567890',
  '123456789a',
  '111111',
  '11111111',
  '000000',
  '00000000',
  'qwerty',
  'qwerty123',
  'qwerty@123',
  'abc123',
  'admin',
  'admin123',
  'admin@123',
  'admin@2026',
  'administrator',
  'root',
  'welcome',
  'welcome1',
  'welcome123',
  'welcome@123',
  'letmein',
  'iloveyou',
  'monkey',
  'dragon',
  'master',
  'shadow',
  'sunshine',
  'football',
  'cricket',
  'gaming',
  'gaming123',
  'gamer123',
  'playstation',
  'ps5gaming',
  'nitro',
  'nitro123',
  'nitro@123',
  'nitrostation',
  'thenitrostation',
  'changeme',
  'test1234',
  'default',
  'trustno1',
  'superadmin',
  'staff123',
  'hubli123',
]);

export async function hashPasswordArgon2id(plainPassword: string): Promise<string> {
  return argon2Hash(plainPassword, ARGON2ID_OPTIONS);
}

export function isArgon2idHash(storedHash?: string): boolean {
  return typeof storedHash === 'string' && storedHash.startsWith('$argon2id$');
}

export interface PasswordVerifyResult {
  matches: boolean;
  needsRehash: boolean;
}

/**
 * Verifies a password against either:
 * 1. Modern Argon2id PHC hash (`$argon2id$...`)
 * 2. Legacy scrypt hex hash (marked `needsRehash: true` for transparent upgrade on login)
 */
export async function verifyPasswordWithUpgrade(
  plainPassword: string,
  storedHash?: string,
  legacySalt?: string
): Promise<PasswordVerifyResult> {
  if (!plainPassword || !storedHash) {
    return { matches: false, needsRehash: false };
  }

  if (isArgon2idHash(storedHash)) {
    try {
      const ok = await argon2Verify(storedHash, plainPassword, ARGON2ID_OPTIONS);
      return { matches: ok, needsRehash: false };
    } catch {
      return { matches: false, needsRehash: false };
    }
  }

  // Legacy scrypt fallback for zero-downtime migration of existing accounts
  if (!legacySalt) {
    return { matches: false, needsRehash: false };
  }

  try {
    const derived = crypto.scryptSync(plainPassword, legacySalt, 32);
    const expected = Buffer.from(storedHash, 'hex');
    if (derived.length !== expected.length) {
      return { matches: false, needsRehash: false };
    }
    const matches = crypto.timingSafeEqual(derived, expected);
    return { matches, needsRehash: matches };
  } catch {
    return { matches: false, needsRehash: false };
  }
}

/**
 * Synchronous dummy work used when a username/phone does not exist so timing
 * cannot easily distinguish valid vs invalid accounts.
 */
let dummyHashPromise: Promise<string> | null = null;
export async function performDummyPasswordVerify(plainPassword: string): Promise<void> {
  if (!dummyHashPromise) {
    dummyHashPromise = hashPasswordArgon2id(crypto.randomBytes(24).toString('hex'));
  }
  const dummy = await dummyHashPromise;
  try {
    await argon2Verify(dummy, plainPassword || 'dummy-check', ARGON2ID_OPTIONS);
  } catch {
    // intentionally ignored
  }
}

function hasSequentialOrRepeatedPattern(lower: string): boolean {
  if (/(.)\1{4,}/.test(lower)) return true;
  const seqs = ['012345', '123456', '234567', '345678', '456789', 'abcdef', 'bcdefg', 'qwerty', 'asdfgh', 'zxcvbn'];
  return seqs.some((s) => lower.includes(s));
}

export type PersonalHint =
  | string
  | undefined
  | { kind: 'username' | 'email' | 'phone'; value?: string };

function getPersonalHintReason(kind?: 'username' | 'email' | 'phone'): string {
  if (kind === 'phone') {
    return 'Your password should not contain your mobile number.';
  }
  if (kind === 'email') {
    return 'Your password should not contain your email prefix.';
  }
  if (kind === 'username') {
    return 'Your password should not contain your username.';
  }
  return 'Your password should not contain your username, email prefix, or phone number.';
}

export function isCommonOrCompromisedPassword(
  password: string,
  personalHints: PersonalHint[] = []
): { compromised: boolean; reason?: string } {
  const lower = String(password || '').trim().toLowerCase();
  const stripped = lower.replace(/[^a-z0-9]/g, '');

  if (COMMON_PASSWORDS.has(lower) || COMMON_PASSWORDS.has(stripped)) {
    return {
      compromised: true,
      reason: 'This password is too common and easily guessed. Please choose a unique password.',
    };
  }

  if (hasSequentialOrRepeatedPattern(lower)) {
    return {
      compromised: true,
      reason: 'Avoid repeated characters or simple keyboard/number sequences in your password.',
    };
  }

  const passwordDigits = lower.replace(/\D/g, '');
  for (const hint of personalHints) {
    if (!hint) continue;
    const isTagged = typeof hint === 'object';
    const rawValue = isTagged ? hint.value : hint;
    const kind = isTagged ? hint.kind : undefined;
    if (!rawValue) continue;
    const clean = String(rawValue).trim().toLowerCase();
    if (kind === 'phone') {
      const hintDigits = clean.replace(/\D/g, '');
      if (hintDigits.length >= 4 && (lower.includes(hintDigits) || passwordDigits.includes(hintDigits))) {
        return {
          compromised: true,
          reason: getPersonalHintReason('phone'),
        };
      }
      continue;
    }
    if (clean.length >= 4 && lower.includes(clean)) {
      return {
        compromised: true,
        reason: getPersonalHintReason(kind),
      };
    }
  }

  return { compromised: false };
}

export function validateAdminPasswordPolicy(
  password: string,
  minLength = 8,
  personalHints: PersonalHint[] = []
): { valid: boolean; reason?: string } {
  const effectiveMin = Math.max(8, minLength);
  if (typeof password !== 'string' || password.length < effectiveMin) {
    return { valid: false, reason: `Password must be at least ${effectiveMin} characters long.` };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password must not exceed 128 characters.' };
  }
  if (!/[A-Z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one uppercase letter (A-Z).' };
  }
  if (!/[a-z]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one lowercase letter (a-z).' };
  }
  if (!/[0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one number (0-9).' };
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return { valid: false, reason: 'Password must include at least one special character (e.g. @, #, !, $).' };
  }
  const commonCheck = isCommonOrCompromisedPassword(password, personalHints);
  if (commonCheck.compromised) {
    return { valid: false, reason: commonCheck.reason };
  }
  return { valid: true };
}

export function validateCustomerPasswordPolicy(
  password: string,
  personalHints: PersonalHint[] = []
): { valid: boolean; reason?: string } {
  if (typeof password !== 'string' || password.length < 8) {
    return { valid: false, reason: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 128) {
    return { valid: false, reason: 'Password is too long (maximum 128 characters).' };
  }
  const commonCheck = isCommonOrCompromisedPassword(password, personalHints);
  if (commonCheck.compromised) {
    return { valid: false, reason: commonCheck.reason };
  }
  return { valid: true };
}
