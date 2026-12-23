import { Router, Request, Response } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { db } from '../db/database';
import { getSupabasePublicClient, inspectSupabaseHealth } from '../db/supabaseClient';
import { getSupabaseTableCounts } from '../db/supabaseSync';
import sharp from 'sharp';
import {
  ensureNitroSiteImagesBucket,
  uploadLosslessImageToSupabase,
  deleteSupabaseSiteImageIfManaged,
} from '../utils/supabaseStorage';
import { realtimeHub } from '../realtime';
import { User, AdminPermission, Customer, LosslessCompressionMode } from '../../shared/types';
import { createRateLimiter } from '../security/rateLimiter';
import {
  MAX_IMAGE_UPLOAD_BYTES,
  processAndSaveLosslessImage,
} from '../utils/losslessImageProcessor';
import {
  MAX_SECURE_UPLOAD_BYTES,
  validateAndSaveSecureUpload,
  listSecureUploads,
  readSecureUploadFile,
  deleteSecureUpload,
} from '../security/secureUpload';
import {
  verifyUnsubscribeToken,
} from '../security/emailCompliance';
import {
  addContactInquiry,
  addDataDeletionRequest,
  getPrivacyComplianceSnapshot,
  recordEmailUnsubscribe,
  updateDeletionRequestStatus,
  updateContactInquiryStatus,
} from '../security/privacyStore';
import { detectSubmissionBot } from '../security/botShield';

export const apiRouter = Router();

function asSafeString(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed.length > maxLen) return null;
  return trimmed;
}

function isValidEmailFormat(email: string): boolean {
  return email.length <= 160 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);
}

function rejectIfBot(req: Request, res: Response): boolean {
  const botReason = detectSubmissionBot(req);
  if (botReason) {
    res.status(403).json({
      success: false,
      code: 'BOT_BLOCKED',
      message: 'Automated submission rejected.'
    });
    return true;
  }
  return false;
}

function trimPublicStoreClosureEntry(entry: any) {
  if (!entry || typeof entry !== 'object') return entry;
  return {
    date: entry.date,
    type: entry.type,
    ...(entry.startTime && entry.endTime
      ? { startTime: entry.startTime, endTime: entry.endTime }
      : {}),
    reason: entry.reason,
    closedAt: entry.closedAt,
    closedBy: 'Store Management'
  };
}

function trimPublicStoreClosureStatus(status: any) {
  if (!status || typeof status !== 'object') return status;
  return {
    status: status.status,
    todayDate: status.todayDate,
    isClosedToday: Boolean(status.isClosedToday),
    todayClosure: status.todayClosure ? trimPublicStoreClosureEntry(status.todayClosure) : null,
    activeClosures: Array.isArray(status.activeClosures)
      ? status.activeClosures.map(trimPublicStoreClosureEntry)
      : [],
    upcomingClosures: Array.isArray(status.upcomingClosures)
      ? status.upcomingClosures.map(trimPublicStoreClosureEntry)
      : [],
    nextClosedDate: status.nextClosedDate || null,
    affectedBookingsToday: 0
  };
}

function trimPublicSettings(settings: any) {
  if (!settings || typeof settings !== 'object') return settings;
  const trimmedStatus = trimPublicStoreClosureStatus(settings.storeClosureStatus);
  return {
    ...settings,
    storeClosures: trimmedStatus?.activeClosures || [],
    storeClosureStatus: trimmedStatus
  };
}

export interface AuthenticatedRequest extends Request {
  user?: User;
  adminToken?: string;
}

export interface CustomerAuthenticatedRequest extends Request {
  customer?: Customer;
  customerToken?: string;
}

const CUSTOMER_SESSION_COOKIE = 'nitro_cust_sess';
const ADMIN_SESSION_COOKIE = 'nitro_admin_sess';

function parseCookieHeader(req: Request, cookieName: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === cookieName) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const xfProto = String(req.headers['x-forwarded-proto'] || '').toLowerCase();
  return req.secure || xfProto.includes('https');
}

function setCustomerSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = 7 * 24 * 60 * 60; // 7 days
  const parts = [
    `${CUSTOMER_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearCustomerSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${CUSTOMER_SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0'
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractCustomerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const candidate = authHeader.substring(7).trim();
    if (candidate.startsWith('cust_sess_')) {
      return candidate;
    }
  }
  const cookieToken = parseCookieHeader(req, CUSTOMER_SESSION_COOKIE);
  if (cookieToken && cookieToken.startsWith('cust_sess_')) {
    return cookieToken;
  }
  return null;
}

function getClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).replace(/^::ffff:/, '');
}

function setAdminSessionCookie(req: Request, res: Response, token: string): void {
  const maxAge = 8 * 60 * 60; // 8 hours
  const parts = [
    `${ADMIN_SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAge}`
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearAdminSessionCookie(req: Request, res: Response): void {
  const parts = [
    `${ADMIN_SESSION_COOKIE}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0'
  ];
  if (isHttpsRequest(req)) {
    parts.push('SameSite=None', 'Secure', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function extractAdminToken(req: Request): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const candidate = authHeader.substring(7).trim();
    if (candidate) return { token: candidate, viaCookie: false };
  }
  const cookieToken = parseCookieHeader(req, ADMIN_SESSION_COOKIE);
  if (cookieToken) return { token: cookieToken, viaCookie: true };
  return { token: null, viaCookie: false };
}

function passesCsrfCheck(req: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method.toUpperCase())) return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim().toLowerCase();
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.trim()) {
    try {
      return Boolean(expectedHost && new URL(origin).host.toLowerCase() === expectedHost);
    } catch {
      return false;
    }
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.trim()) {
    try {
      return Boolean(expectedHost && new URL(referer).host.toLowerCase() === expectedHost);
    } catch {
      return false;
    }
  }
  // Reject cookie-authenticated state-changing requests lacking both Origin/Referer and X-Requested-With
  return false;
}

const logRateLimitViolation = (info: { bucket: string; key: string; ip: string; path: string; count: number }) => {
  db.recordSecurityEvent({
    severity: info.bucket === 'auth' ? 'high' : 'warning',
    category: 'rate_limit',
    action: 'RATE_LIMIT_BLOCKED',
    ipAddress: info.ip,
    path: info.path,
    summary: `Rate limit exceeded on ${info.bucket} bucket (${info.count} requests from ${info.ip}).`
  });
};

const globalApiLimiter = createRateLimiter({
  bucket: 'api_global',
  windowMs: 60 * 1000,
  maxRequests: 300,
  onLimitExceeded: logRateLimitViolation
});

const authRateLimiter = createRateLimiter({
  bucket: 'auth',
  windowMs: 15 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many authentication attempts. Please wait before trying again.',
  onLimitExceeded: logRateLimitViolation
});

const accountAuthRateLimiter = createRateLimiter({
  bucket: 'auth_account',
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  message: 'Too many authentication attempts for this account. Please wait before trying again.',
  keyGenerator: (req: Request) => {
    const raw = String(req.body?.identifier || req.body?.phone || req.body?.email || '').trim().toLowerCase();
    return raw ? `acct:${raw.slice(0, 100)}` : `ip:${getClientIp(req)}`;
  },
  onLimitExceeded: logRateLimitViolation
});

const bookingRateLimiter = createRateLimiter({
  bucket: 'booking_ops',
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many booking requests from this network. Please pause briefly and retry.',
  onLimitExceeded: logRateLimitViolation
});

const qrRateLimiter = createRateLimiter({
  bucket: 'qr_ops',
  windowMs: 5 * 60 * 1000,
  maxRequests: 60,
  onLimitExceeded: logRateLimitViolation
});

const availabilityRateLimiter = createRateLimiter({
  bucket: 'availability',
  windowMs: 60 * 1000,
  maxRequests: 120,
  onLimitExceeded: logRateLimitViolation
});

const inquiryRateLimiter = createRateLimiter({
  bucket: 'inquiries',
  windowMs: 10 * 60 * 1000,
  maxRequests: 15,
  message: 'Too many inquiry or waitlist submissions. Please wait a few minutes.',
  onLimitExceeded: logRateLimitViolation
});

const promoRateLimiter = createRateLimiter({
  bucket: 'promo_checks',
  windowMs: 5 * 60 * 1000,
  maxRequests: 30,
  message: 'Too many promo or discount validation attempts. Please pause briefly.',
  onLimitExceeded: logRateLimitViolation
});

const lookupRateLimiter = createRateLimiter({
  bucket: 'account_lookup',
  windowMs: 5 * 60 * 1000,
  maxRequests: 45,
  message: 'Too many lookup requests. Please wait a moment and try again.',
  onLimitExceeded: logRateLimitViolation
});

const adTrackRateLimiter = createRateLimiter({
  bucket: 'ad_track',
  windowMs: 60 * 1000,
  maxRequests: 120,
  onLimitExceeded: logRateLimitViolation
});

const webhookRateLimiter = createRateLimiter({
  bucket: 'webhook',
  windowMs: 60 * 1000,
  maxRequests: 120,
  onLimitExceeded: logRateLimitViolation
});

apiRouter.use(globalApiLimiter);

export function requireCustomerAuth(req: CustomerAuthenticatedRequest, res: Response, next: () => void) {
  const authHeader = req.headers.authorization;
  const hasBearer = Boolean(authHeader && authHeader.startsWith('Bearer '));
  const token = extractCustomerToken(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      code: 'CUSTOMER_AUTH_REQUIRED',
      message: 'Please sign in with your mobile number and password to access your account.'
    });
  }
  if (!hasBearer && !passesCsrfCheck(req)) {
    return res.status(403).json({ success: false, message: 'Cross-site request rejected.' });
  }
  const customer = db.verifyCustomerToken(token);
  if (!customer) {
    clearCustomerSessionCookie(req, res);
    return res.status(401).json({
      success: false,
      code: 'CUSTOMER_SESSION_EXPIRED',
      message: 'Your session has expired. Please sign in again.'
    });
  }
  req.customer = customer;
  req.customerToken = token;
  next();
}

export function requireAuth(requiredPermission?: AdminPermission) {
  return (req: AuthenticatedRequest, res: Response, next: () => void) => {
    const { token, viaCookie } = extractAdminToken(req);
    if (!token) {
      return res.status(401).json({ success: false, message: 'Authentication required. Please login.' });
    }
    if (viaCookie && !passesCsrfCheck(req)) {
      db.recordSecurityEvent({
        severity: 'high',
        category: 'access_control',
        action: 'CSRF_ORIGIN_BLOCKED',
        ipAddress: getClientIp(req),
        path: req.originalUrl,
        summary: `Blocked cross-site cookie mutation attempt on ${req.originalUrl}.`
      });
      return res.status(403).json({ success: false, message: 'Cross-site request rejected.' });
    }

    const user = db.verifyAdminToken(token);
    if (!user) {
      clearAdminSessionCookie(req, res);
      return res.status(401).json({ success: false, message: 'Session expired or invalid. Please login again.' });
    }

    req.user = user;
    req.adminToken = token;

    if (requiredPermission && requiredPermission !== '*') {
      const hasWildcard = user.permissions.includes('*') || user.roleId === 'role_super_admin';
      const hasPerm = user.permissions.includes(requiredPermission);
      if (!hasWildcard && !hasPerm) {
        db.recordSecurityEvent({
          severity: 'warning',
          category: 'access_control',
          action: 'PERMISSION_DENIED',
          actorId: user.id,
          actorName: user.name,
          ipAddress: getClientIp(req),
          path: req.originalUrl,
          summary: `${user.name} (${user.role || user.roleId}) denied access to ${req.originalUrl} (missing ${requiredPermission}).`
        });
        return res.status(403).json({ success: false, message: `Access denied. Requires permission: ${requiredPermission}` });
      }
    }

    next();
  };
}

// GET /api/realtime/events (Server-Sent Events connection)
apiRouter.get('/realtime/events', (req: Request, res: Response) => {
  realtimeHub.handleSseConnection(req, res);
});

// GET /api/settings
apiRouter.get('/settings', (_req: Request, res: Response) => {
  try {
    const settings = trimPublicSettings(db.getSettings());
    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch settings' });
  }
});

// GET /api/experiences
apiRouter.get('/experiences', (_req: Request, res: Response) => {
  try {
    const experiences = db.getExperiences();
    res.json({ success: true, data: experiences });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch experiences' });
  }
});

// GET /api/public/live-status (read-only station counts, zero customer PII)
apiRouter.get('/public/live-status', availabilityRateLimiter, (_req: Request, res: Response) => {
  try {
    const data = db.getPublicLiveStatus();
    const storeClosure = trimPublicStoreClosureStatus(db.getStoreClosureStatus());
    res.json({ success: true, data, storeClosure, updatedAt: new Date().toISOString() });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch live station status' });
  }
});

// GET /api/public/store-status (public open/closed/scheduled closure state, Asia/Kolkata)
apiRouter.get('/public/store-status', availabilityRateLimiter, (_req: Request, res: Response) => {
  try {
    const status = trimPublicStoreClosureStatus(db.getStoreClosureStatus());
    res.json({ success: true, data: status });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch store status' });
  }
});

// GET /api/games
apiRouter.get('/games', (req: Request, res: Response) => {
  try {
    const { experience } = req.query;
    const games = db.getGames(experience ? String(experience) : undefined);
    res.json({ success: true, data: games });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch games' });
  }
});

// GET /api/pricing
apiRouter.get('/pricing', (_req: Request, res: Response) => {
  try {
    const pricing = db.getPricingTiers();
    res.json({ success: true, data: pricing });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch pricing' });
  }
});

// GET /api/snacks
apiRouter.get('/snacks', (_req: Request, res: Response) => {
  try {
    const snacks = db.getSnacks();
    res.json({ success: true, data: snacks });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch snacks' });
  }
});

// GET /api/server-time
apiRouter.get('/server-time', (_req: Request, res: Response) => {
  try {
    const timeInfo = db.getIndiaTime();
    res.json({ success: true, data: timeInfo });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch server time' });
  }
});

// GET /api/health (minimal unauthenticated liveness check — zero internal metadata)
apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({ success: true, status: 'ok' });
});

// GET /api/availability
apiRouter.get('/availability', availabilityRateLimiter, (req: Request, res: Response) => {
  try {
    const { experienceId, date, durationMinutes, playersCount } = req.query;
    if (!experienceId || !date || !durationMinutes) {
      return res.status(400).json({
        success: false,
        message: 'Missing required parameters: experienceId, date, durationMinutes'
      });
    }

    const duration = parseInt(String(durationMinutes), 10);
    const players = parseInt(String(playersCount || '1'), 10);

    const dateStr = String(date);
    const closure = db.getStoreClosureForDate(dateStr);
    const isFullDayClosure = Boolean(closure && !db.isPartialClosure(closure));
    const todayDate = db.getIndiaDateStr();
    const slots = isFullDayClosure ? [] : db.getAvailableSlots(String(experienceId), dateStr, duration, players);

    const formatHm = (hm?: string) => {
      if (!hm) return '';
      const [h, m] = hm.split(':').map(Number);
      const suffix = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 === 0 ? 12 : h % 12;
      return `${h12}:${String(m).padStart(2, '0')} ${suffix}`;
    };

    res.json({
      success: true,
      data: slots,
      meta: {
        experienceId,
        date: dateStr,
        durationMinutes: duration,
        playersCount: players,
        totalSlots: slots.length,
        isClosed: isFullDayClosure,
        isPartiallyClosed: Boolean(closure && !isFullDayClosure),
        closureStartTime: closure?.startTime || null,
        closureEndTime: closure?.endTime || null,
        closureType: closure?.type || null,
        closureReason: closure?.reason || null,
        closureMessage: closure
          ? closure.date === todayDate
            ? closure.startTime && closure.endTime
              ? `We're Closed Today from ${formatHm(closure.startTime)} to ${formatHm(closure.endTime)}. Other hours remain open for booking.`
              : "We're Closed Today! Our store is currently closed. Online bookings are temporarily unavailable for this date. Please check another available date."
            : `Store Closed on ${db.formatIndiaDateDisplay(closure.date)}. Online bookings are unavailable for this scheduled closure date. Please choose another available date.`
          : null,
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to fetch availability' });
  }
});

// POST /api/holds
apiRouter.post('/holds', bookingRateLimiter, async (req: Request, res: Response) => {
  try {
    const { experienceId, date, startTime, durationMinutes, playersCount, clientIdentifier, customerPhone } = req.body;
    if (!experienceId || !date || !startTime || !durationMinutes) {
      return res.status(400).json({
        success: false,
        message: 'Missing required fields for temporary hold'
      });
    }

    const hold = await db.createTemporaryHold({
      experienceId: String(experienceId),
      date: String(date),
      startTime: String(startTime),
      durationMinutes: parseInt(String(durationMinutes), 10),
      playersCount: parseInt(String(playersCount || '1'), 10),
      clientIdentifier: clientIdentifier ? String(clientIdentifier) : undefined,
      customerPhone: customerPhone ? String(customerPhone).replace(/\D/g, '').slice(-10) : undefined
    });

    res.status(201).json({
      success: true,
      data: hold,
      message: 'Temporary hold successfully created for 5 minutes.'
    });
  } catch (error: any) {
    const msg = error?.message || '';
    const isBlocked = /paused for this number/i.test(msg);
    const isClosed = /Closed Today|Store Closed on/i.test(msg);
    res.status(isBlocked ? 403 : 409).json({
      success: false,
      ...(isClosed ? { code: 'STORE_CLOSED' } : {}),
      message: msg || 'Sorry, this time is no longer available. Please select another time.'
    });
  }
});

// GET /api/holds/:holdToken
apiRouter.get('/holds/:holdToken', (req: Request, res: Response) => {
  try {
    const { holdToken } = req.params;
    const holdInfo = db.getHold(holdToken);
    if (!holdInfo.hold) {
      return res.status(404).json({
        success: false,
        message: 'Hold session not found or already expired.'
      });
    }

    res.json({
      success: true,
      data: holdInfo.hold,
      remainingSeconds: holdInfo.remainingSeconds,
      isExpired: holdInfo.isExpired
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to check hold' });
  }
});

// POST /api/holds/:holdToken/release
apiRouter.post('/holds/:holdToken/release', async (req: Request, res: Response) => {
  try {
    const { holdToken } = req.params;
    const released = await db.releaseHold(holdToken);
    res.json({ success: true, released });
  } catch (error: any) {
    res.status(500).json({ success: false, message: error.message || 'Failed to release hold' });
  }
});

// POST /api/bookings
apiRouter.post('/bookings', bookingRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const {
      holdToken,
      clientRequestId,
      experienceId,
      gameId,
      date,
      startTime,
      durationMinutes,
      playersCount,
      customerName,
      customerPhone,
      customerEmail,
      customerNotes,
      snacks,
      bookingMethod,
      offerCode
    } = req.body || {};

    const safeHoldToken = asSafeString(holdToken, 160);
    const safeExperienceId = asSafeString(experienceId, 80);
    const safeDate = asSafeString(date, 20);
    const safeStartTime = asSafeString(startTime, 16);
    const safeName = asSafeString(customerName, 100);
    const safePhoneRaw = asSafeString(customerPhone, 32);
    const safeEmail = customerEmail === undefined || customerEmail === null || customerEmail === ''
      ? undefined
      : asSafeString(customerEmail, 160);
    const safeNotes = customerNotes === undefined || customerNotes === null || customerNotes === ''
      ? undefined
      : asSafeString(customerNotes, 500);
    const safeOfferCode = offerCode === undefined || offerCode === null || offerCode === ''
      ? undefined
      : asSafeString(offerCode, 40);

    if (!safeHoldToken || !safeExperienceId || !safeDate || !safeStartTime || !durationMinutes || !safeName || !safePhoneRaw) {
      return res.status(400).json({
        success: false,
        message: 'Please provide all required customer and booking fields.'
      });
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(safeDate)) {
      return res.status(400).json({
        success: false,
        message: 'Please select a valid booking date.'
      });
    }

    if (safeName.length < 2) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your name (at least 2 characters).'
      });
    }

    if (customerEmail && (!safeEmail || !isValidEmailFormat(safeEmail))) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid email address.'
      });
    }

    const parsedDuration = Number(durationMinutes);
    const parsedPlayers = playersCount === undefined || playersCount === null ? 1 : Number(playersCount);
    if (!Number.isFinite(parsedDuration) || parsedDuration < 15 || parsedDuration > 720) {
      return res.status(400).json({
        success: false,
        message: 'Please choose a valid session duration.'
      });
    }
    if (!Number.isFinite(parsedPlayers) || parsedPlayers < 1 || parsedPlayers > 20) {
      return res.status(400).json({
        success: false,
        message: 'Please choose a valid player count.'
      });
    }

    const cleanPhone = safePhoneRaw.replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      return res.status(400).json({
        success: false,
        message: 'Please provide a valid 10-digit mobile number.'
      });
    }

    const booking = await db.createBooking({
      holdToken: safeHoldToken,
      clientRequestId: typeof clientRequestId === 'string' && clientRequestId.trim() ? clientRequestId.trim().slice(0, 120) : undefined,
      experienceId: safeExperienceId,
      gameId: typeof gameId === 'string' && gameId.trim() ? gameId.trim().slice(0, 80) : undefined,
      date: safeDate,
      startTime: safeStartTime,
      durationMinutes: Math.round(parsedDuration),
      playersCount: Math.round(parsedPlayers),
      customerName: safeName,
      customerPhone: cleanPhone,
      customerEmail: safeEmail ?? undefined,
      customerNotes: safeNotes ?? undefined,
      snacks: Array.isArray(snacks) ? snacks.slice(0, 30) : [],
      bookingMethod: bookingMethod === 'whatsapp' ? 'whatsapp' : 'website',
      offerCode: safeOfferCode || undefined
    });

    res.status(201).json({
      success: true,
      data: booking,
      message: 'Booking Request Submitted. Status: Pending Confirmation.'
    });
  } catch (error: any) {
    const msg = error?.message || '';
    const isBlocked = /paused for this number/i.test(msg);
    const isClosed = /Closed Today|Store Closed on/i.test(msg);
    res.status(isBlocked ? 403 : isClosed ? 409 : 400).json({
      success: false,
      ...(isClosed ? { code: 'STORE_CLOSED' } : {}),
      message: msg || 'Failed to complete booking.'
    });
  }
});

// GET /api/bookings/lookup (Secured Booking Status Lookup — prevents PII scraping & IDOR)
apiRouter.get('/bookings/lookup', bookingRateLimiter, (req: Request, res: Response) => {
  try {
    const { code, phone } = req.query;
    const customerToken = extractCustomerToken(req);
    const verifiedCustomer = customerToken ? db.verifyCustomerToken(customerToken) : null;

    if (!code && !verifiedCustomer) {
      return res.status(400).json({
        success: false,
        message: 'Please provide your Booking ID along with the last 4 digits of your registered mobile number (or sign in).'
      });
    }

    const allBookings = db.adminGetBookings({ dateFilter: 'all' });
    let match = null;

    if (code) {
      const cleanCode = String(code).trim().toUpperCase();
      match = allBookings.find((b) => b.bookingCode.toUpperCase() === cleanCode || b.id === String(code).trim());
    } else if (verifiedCustomer) {
      const cleanCustPhone = verifiedCustomer.phone.replace(/\D/g, '').slice(-10);
      const byPhone = allBookings
        .filter((b) => b.customerPhone.replace(/\D/g, '').slice(-10) === cleanCustPhone)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      match = byPhone[0] || null;
    }

    if (!match) {
      return res.status(404).json({
        success: false,
        message: 'No booking found matching your details.'
      });
    }

    const matchPhone10 = match.customerPhone.replace(/\D/g, '').slice(-10);
    const isOwner = Boolean(
      verifiedCustomer && verifiedCustomer.phone.replace(/\D/g, '').slice(-10) === matchPhone10
    );

    if (!isOwner) {
      const providedPhone = String(phone || '').replace(/\D/g, '');
      if (providedPhone.length < 4 || !matchPhone10.endsWith(providedPhone.slice(-4))) {
        return res.status(403).json({
          success: false,
          message: 'Please provide the last 4 digits of the registered mobile number to verify this booking.'
        });
      }
    }

    const maskedPhone = isOwner ? match.customerPhone : `******${matchPhone10.slice(-4)}`;
    const maskedName = isOwner
      ? match.customerName
      : `${match.customerName.slice(0, 2)}${'*'.repeat(Math.max(2, match.customerName.length - 2))}`;

    res.json({
      success: true,
      data: {
        id: match.id,
        bookingCode: match.bookingCode,
        customerName: maskedName,
        customerPhone: maskedPhone,
        experienceId: match.experienceId,
        experienceName: match.experienceName,
        gameName: match.gameName,
        date: match.date,
        startTime: match.startTime,
        endTime: match.endTime,
        displayTimeRange: match.displayTimeRange,
        durationMinutes: match.durationMinutes,
        durationLabel: match.durationLabel,
        playersCount: match.playersCount,
        stationName: match.stationName,
        snacks: match.snacks,
        pricing: match.pricing,
        paymentStatus: match.paymentStatus,
        paymentMethod: match.paymentMethod,
        amountPaid: match.amountPaid,
        status: match.status,
        sessionStatus: match.sessionStatus,
        rejectionReason: match.rejectionReason,
        alternativeSlot: match.alternativeSlot,
        createdAt: match.createdAt,
        updatedAt: match.updatedAt
      }
    });
  } catch (error: any) {
    res.status(500).json({ success: false, message: 'Error looking up booking' });
  }
});

// ==========================================
// CUSTOMER PASSWORD AUTH & ZERO-OTP RECOVERY
// ==========================================

// GET /api/customer/auth/status?phone=...
apiRouter.get('/customer/auth/status', lookupRateLimiter, (req: Request, res: Response) => {
  try {
    const { phone } = req.query;
    if (!phone) {
      return res.status(400).json({ success: false, message: 'Mobile number is required.' });
    }
    const status = db.checkCustomerPhoneStatus(String(phone));
    res.json({ success: true, data: status });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Unable to verify mobile number.' });
  }
});

// GET /api/customer/me (Session hydration via HttpOnly cookie or Bearer token)
apiRouter.get('/customer/me', (req: Request, res: Response) => {
  const token = extractCustomerToken(req);
  if (!token) {
    return res.json({ success: true, authenticated: false, customer: null });
  }
  const customer = db.verifyCustomerToken(token);
  if (!customer) {
    clearCustomerSessionCookie(req, res);
    return res.json({ success: true, authenticated: false, customer: null });
  }
  return res.json({
    success: true,
    authenticated: true,
    customer,
    sessionToken: token
  });
});

// POST /api/customer/register (New signup OR claim existing guest account with password + security question)
apiRouter.post('/customer/register', authRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { phone, name, email, password, securityQuestion, securityAnswer } = req.body || {};
    const safePhone = asSafeString(phone, 32);
    const safeName = asSafeString(name, 100);
    const safePassword = typeof password === 'string' && password.length <= 200 ? password : null;
    const safeQuestion = asSafeString(securityQuestion, 240);
    const safeAnswer = asSafeString(securityAnswer, 200);
    const safeEmail = email === undefined || email === null || email === '' ? undefined : asSafeString(email, 160);
    if (!safePhone || !safeName || !safePassword || !safeQuestion || !safeAnswer) {
      return res.status(400).json({ success: false, message: 'Please provide valid account details.' });
    }
    if (email && (!safeEmail || !isValidEmailFormat(safeEmail))) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    const normPhone = db.normalizeCustomerPhone(safePhone);
    const rateKey = `reg:${getClientIp(req)}:${normPhone}`;
    const result = await db.customerRegisterOrClaim(
      {
        phone: safePhone,
        name: safeName,
        email: safeEmail ?? undefined,
        password: safePassword,
        securityQuestion: safeQuestion,
        securityAnswer: safeAnswer
      },
      rateKey
    );
    setCustomerSessionCookie(req, res, result.sessionToken);
    res.status(201).json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Could not create account.' });
  }
});

// POST /api/customer/login (Mobile Number + Password)
apiRouter.post('/customer/login', authRateLimiter, accountAuthRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { phone, password } = req.body || {};
    const safePhone = asSafeString(phone, 32);
    const safePassword = typeof password === 'string' && password.length > 0 && password.length <= 200 ? password : null;
    if (!safePhone || !safePassword) {
      return res.status(400).json({
        success: false,
        message: 'Both mobile number and password are required.'
      });
    }
    const normPhone = db.normalizeCustomerPhone(safePhone);
    const rateKey = `login:${getClientIp(req)}:${normPhone}`;
    const result = await db.customerLoginWithPassword(safePhone, safePassword, rateKey);
    setCustomerSessionCookie(req, res, result.sessionToken);
    res.json(result);
  } catch (err: any) {
    const statusCode = err?.code === 'ACCOUNT_UNCLAIMED' ? 409 : 400;
    res.status(statusCode).json({
      success: false,
      code: err?.code,
      message: err.message || 'Customer login failed'
    });
  }
});

// POST /api/customer/logout
apiRouter.post('/customer/logout', (req: Request, res: Response) => {
  const token = extractCustomerToken(req);
  if (token) {
    db.revokeCustomerSession(token);
  }
  clearCustomerSessionCookie(req, res);
  res.json({ success: true, message: 'Signed out successfully.' });
});

// POST /api/customer/forgot-password/question
apiRouter.post('/customer/forgot-password/question', authRateLimiter, (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { phone } = req.body || {};
    const safePhone = asSafeString(phone, 32);
    if (!safePhone) {
      return res.status(400).json({ success: false, message: 'Please enter a valid mobile number.' });
    }
    const normPhone = db.normalizeCustomerPhone(safePhone);
    const rateKey = `reset:${getClientIp(req)}:${normPhone}`;
    const info = db.customerGetSecurityQuestion(safePhone, rateKey);
    res.json({ success: true, data: info });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Unable to look up security question.' });
  }
});

// POST /api/customer/forgot-password/reset
apiRouter.post('/customer/forgot-password/reset', authRateLimiter, accountAuthRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { phone, securityAnswer, newPassword } = req.body || {};
    const safePhone = asSafeString(phone, 32);
    const safeAnswer = asSafeString(securityAnswer, 200);
    const safePassword = typeof newPassword === 'string' && newPassword.length <= 200 ? newPassword : null;
    if (!safePhone || !safeAnswer || !safePassword) {
      return res.status(400).json({ success: false, message: 'Please provide valid reset details.' });
    }
    const normPhone = db.normalizeCustomerPhone(safePhone);
    const rateKey = `reset:${getClientIp(req)}:${normPhone}`;
    const result = await db.customerResetPasswordWithSecurityAnswer(
      safePhone,
      safeAnswer,
      safePassword,
      rateKey
    );
    setCustomerSessionCookie(req, res, result.sessionToken);
    res.json({ ...result, message: 'Password reset successfully! You are now signed in.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Unable to reset password.' });
  }
});

// POST /api/customer/change-password (Authenticated customer)
apiRouter.post('/customer/change-password', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newPassword, securityQuestion, securityAnswer } = req.body || {};
    const result = await db.customerChangePassword(
      req.customer!.phone,
      currentPassword ? String(currentPassword) : undefined,
      String(newPassword || ''),
      {
        securityQuestion: securityQuestion ? String(securityQuestion) : undefined,
        securityAnswer: securityAnswer ? String(securityAnswer) : undefined
      }
    );
    setCustomerSessionCookie(req, res, result.sessionToken);
    res.json({ ...result, message: 'Password updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update password.' });
  }
});

// PUT /api/customer/security-question (Authenticated customer)
apiRouter.put('/customer/security-question', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, securityQuestion, securityAnswer } = req.body || {};
    const updated = await db.customerUpdateSecurityQuestion(
      req.customer!.phone,
      String(currentPassword || ''),
      String(securityQuestion || ''),
      String(securityAnswer || '')
    );
    res.json({ success: true, data: updated, message: 'Security question updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update security question.' });
  }
});

// ==========================================
// STEP 10: PROTECTED CUSTOMER BOOKINGS, WALLET & PROFILE APIS
// ==========================================

// GET /api/customer/bookings
apiRouter.get('/customer/bookings', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const bookings = db.customerGetBookingsByPhone(req.customer!.phone);
    res.json({ success: true, data: bookings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch customer bookings' });
  }
});

// GET /api/customer/bookings/:id
apiRouter.get('/customer/bookings/:id', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const booking = db.customerGetBookingById(id, req.customer!.phone);
    res.json({ success: true, data: booking });
  } catch (err: any) {
    res.status(404).json({ success: false, message: err.message || 'Booking not found' });
  }
});

// POST /api/customer/bookings/:id/cancel (Submits Cancellation Request for Admin approval & refund)
apiRouter.post('/customer/bookings/:id/cancel', bookingRateLimiter, requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};
    // Verify booking ownership first
    db.customerGetBookingById(id, req.customer!.phone);
    const booking = await db.requestBookingCancellation(
      id,
      reason ? String(reason) : 'Customer requested cancellation',
      'customer'
    );
    res.json({
      success: true,
      data: booking,
      message:
        booking.status === 'Cancelled'
          ? (booking.cancellationRequest?.refundStatus === 'pending_review'
              ? 'Booking cancelled and slot released. Any eligible refund will be reviewed by our desk team.'
              : 'Booking cancelled and slot released immediately.')
          : 'Cancellation request submitted for counter staff review.'
    });
  } catch (err: any) {
    const msg = err.message || 'Failed to cancel booking';
    const isBlocked = /not allowed after check-in/i.test(msg);
    res.status(isBlocked ? 403 : 400).json({ success: false, message: msg });
  }
});

// GET /api/customer/bookings/:id/reschedule-availability
apiRouter.get('/customer/bookings/:id/reschedule-availability', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { date, durationMinutes, playersCount } = req.query;
    if (!date) {
      return res.status(400).json({ success: false, message: 'Date is required' });
    }
    // Verify booking ownership first
    db.customerGetBookingById(id, req.customer!.phone);
    const slots = db.customerGetRescheduleAvailability(
      id,
      String(date),
      durationMinutes ? parseInt(String(durationMinutes), 10) : undefined,
      playersCount ? parseInt(String(playersCount), 10) : undefined
    );
    res.json({ success: true, data: slots });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to load availability' });
  }
});

// POST /api/customer/bookings/:id/reschedule
apiRouter.post('/customer/bookings/:id/reschedule', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { newDate, newStartTime, holdToken, durationMinutes, playersCount } = req.body || {};
    if (!newDate || !newStartTime) {
      return res.status(400).json({ success: false, message: 'newDate and newStartTime are required.' });
    }
    const booking = await db.customerRescheduleBooking(id, req.customer!.phone, {
      newDate: String(newDate),
      newStartTime: String(newStartTime),
      holdToken: holdToken ? String(holdToken) : undefined,
      durationMinutes: durationMinutes ? parseInt(String(durationMinutes), 10) : undefined,
      playersCount: playersCount ? parseInt(String(playersCount), 10) : undefined
    });
    res.json({ success: true, data: booking, message: 'Booking rescheduled successfully.' });
  } catch (err: any) {
    const msg = err?.message || '';
    const isClosed = /Closed Today|Store Closed on/i.test(msg);
    res.status(isClosed ? 409 : 400).json({
      success: false,
      ...(isClosed ? { code: 'STORE_CLOSED' } : {}),
      message: msg || 'Failed to reschedule booking'
    });
  }
});

// GET /api/customer/profile
apiRouter.get('/customer/profile', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const profile = db.customerGetProfile(req.customer!.phone);
    res.json({ success: true, data: profile });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch customer profile' });
  }
});

// PUT /api/customer/profile
apiRouter.put('/customer/profile', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { name, email } = req.body || {};
    const safeName = name === undefined ? undefined : asSafeString(name, 100);
    const safeEmail = email === undefined || email === null || email === '' ? undefined : asSafeString(email, 160);
    if (name !== undefined && (!safeName || safeName.length < 2)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid name (2–100 characters).' });
    }
    if (email && (!safeEmail || !isValidEmailFormat(safeEmail))) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }
    const updated = await db.customerUpdateProfile(req.customer!.phone, {
      name: safeName ?? undefined,
      email: safeEmail ?? undefined
    });
    res.json({ success: true, data: updated, message: 'Profile updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update profile' });
  }
});

// Strict customer avatar upload (optimized file <= 500 KB only; JPG/PNG/WebP verified via magic bytes & sharp)
const MAX_CUSTOMER_AVATAR_BYTES = 500 * 1024;
const CUSTOMER_AVATAR_LOCAL_DIR = path.resolve(process.cwd(), 'data/site-images/avatars');

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_CUSTOMER_AVATAR_BYTES,
    files: 1,
    fields: 4,
  },
  fileFilter: (_req, file, cb) => {
    const allowed = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
    if (!allowed.has((file.mimetype || '').toLowerCase())) {
      cb(new Error('Only JPG, JPEG, PNG, and WebP profile photos are allowed.'));
      return;
    }
    cb(null, true);
  },
});

function detectSafeAvatarFormat(buffer: Buffer): { format: 'jpeg' | 'png' | 'webp'; ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buffer.length < 12) return null;
  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { format: 'jpeg', ext: 'jpg', mime: 'image/jpeg' };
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
    return { format: 'png', ext: 'png', mime: 'image/png' };
  }
  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

function removeLocalAvatarIfManaged(avatarUrl?: string | null): void {
  if (!avatarUrl || typeof avatarUrl !== 'string') return;
  const prefix = '/site-images/avatars/';
  if (!avatarUrl.startsWith(prefix)) return;
  const filename = path.basename(avatarUrl.slice(prefix.length).split('?')[0]);
  if (!filename || filename.includes('..')) return;
  const resolved = path.resolve(CUSTOMER_AVATAR_LOCAL_DIR, filename);
  if (!resolved.startsWith(CUSTOMER_AVATAR_LOCAL_DIR + path.sep)) return;
  try {
    if (fs.existsSync(resolved)) fs.unlinkSync(resolved);
  } catch {
    // Non-fatal cleanup
  }
}

// POST /api/customer/profile/avatar
apiRouter.post('/customer/profile/avatar', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  avatarUpload.single('avatar')(req, res, async (multerErr: any) => {
    if (multerErr) {
      if (multerErr.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({
          success: false,
          message: 'Optimized profile photo must be 500 KB or smaller. Please choose another image.',
        });
      }
      return res.status(400).json({
        success: false,
        message: multerErr.message || 'Invalid profile photo upload.',
      });
    }

    try {
      const file = req.file;
      if (!file || !file.buffer || file.buffer.length === 0) {
        return res.status(400).json({ success: false, message: 'Please select a photo to upload.' });
      }
      if (file.buffer.length > MAX_CUSTOMER_AVATAR_BYTES) {
        return res.status(413).json({
          success: false,
          message: 'Optimized profile photo exceeds the 500 KB limit.',
        });
      }

      const detected = detectSafeAvatarFormat(file.buffer);
      if (!detected) {
        return res.status(400).json({
          success: false,
          message: 'Unsupported or corrupted image file. Please upload a valid JPG, PNG, or WebP photo.',
        });
      }

      // Verify image decodes cleanly and strip hidden metadata without bloating file size
      let finalBuffer: Buffer;
      try {
        const img = sharp(file.buffer, { limitInputPixels: 24_000_000 });
        const meta = await img.metadata();
        if (!meta.width || !meta.height) {
          throw new Error('Missing image dimensions');
        }
        finalBuffer = await img.rotate().toBuffer();
        if (finalBuffer.length > MAX_CUSTOMER_AVATAR_BYTES) {
          // If metadata-stripped re-buffer somehow grew slightly, keep validated original buffer
          finalBuffer = file.buffer;
        }
      } catch {
        return res.status(400).json({
          success: false,
          message: 'Unable to verify image integrity. Please choose another photograph.',
        });
      }

      const phoneHash = crypto
        .createHash('sha256')
        .update(req.customer!.phone)
        .digest('hex')
        .slice(0, 12);
      const filename = `cust_${phoneHash}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.${detected.ext}`;

      // Store in existing Supabase Storage bucket first; fallback to confined local storage if bucket is unavailable
      const supaUpload = await uploadLosslessImageToSupabase({
        buffer: finalBuffer,
        filename,
        contentType: detected.mime,
        folder: 'avatars',
      });

      let avatarUrl: string;
      let avatarStoragePath: string | undefined;

      if (supaUpload) {
        avatarUrl = supaUpload.publicUrl;
        avatarStoragePath = supaUpload.storagePath;
      } else {
        if (!fs.existsSync(CUSTOMER_AVATAR_LOCAL_DIR)) {
          fs.mkdirSync(CUSTOMER_AVATAR_LOCAL_DIR, { recursive: true });
        }
        const safePath = path.resolve(CUSTOMER_AVATAR_LOCAL_DIR, filename);
        if (!safePath.startsWith(CUSTOMER_AVATAR_LOCAL_DIR + path.sep)) {
          return res.status(400).json({ success: false, message: 'Invalid storage path.' });
        }
        fs.writeFileSync(safePath, finalBuffer);
        avatarUrl = `/site-images/avatars/${filename}`;
        avatarStoragePath = `local://avatars/${filename}`;
      }

      const { customer, previousAvatarUrl, previousStoragePath } = await db.customerUpdateAvatar(
        req.customer!.phone,
        avatarUrl,
        avatarStoragePath
      );

      // Cleanly remove previous image only after DB points to the new photo
      if (previousStoragePath && previousStoragePath !== avatarStoragePath) {
        deleteSupabaseSiteImageIfManaged(previousStoragePath);
      }
      if (previousAvatarUrl && previousAvatarUrl !== avatarUrl) {
        deleteSupabaseSiteImageIfManaged(previousAvatarUrl);
        removeLocalAvatarIfManaged(previousAvatarUrl);
      }

      return res.json({
        success: true,
        data: {
          avatarUrl: customer.avatarUrl,
          sizeBytes: finalBuffer.length,
          format: detected.format,
          storage: supaUpload ? 'supabase' : 'local',
        },
        message: 'Profile photo updated.',
      });
    } catch (err: any) {
      return res.status(500).json({
        success: false,
        message: err?.message || 'Failed to save profile photo.',
      });
    }
  });
});

// DELETE /api/customer/profile/avatar
apiRouter.delete('/customer/profile/avatar', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { previousAvatarUrl, previousStoragePath } = await db.customerUpdateAvatar(
      req.customer!.phone,
      undefined,
      undefined
    );
    if (previousStoragePath) deleteSupabaseSiteImageIfManaged(previousStoragePath);
    if (previousAvatarUrl) {
      deleteSupabaseSiteImageIfManaged(previousAvatarUrl);
      removeLocalAvatarIfManaged(previousAvatarUrl);
    }
    return res.json({ success: true, message: 'Profile photo removed.' });
  } catch (err: any) {
    return res.status(400).json({ success: false, message: err?.message || 'Failed to remove profile photo.' });
  }
});

// GET /api/customer/notifications
apiRouter.get('/customer/notifications', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { filter } = req.query;
    const notifications = db.customerGetNotifications(req.customer!.phone, filter ? String(filter) : undefined);
    res.json({ success: true, data: notifications });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch customer notifications' });
  }
});

// POST /api/customer/notifications/:id/read
apiRouter.post('/customer/notifications/:id/read', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const ok = await db.customerMarkNotificationRead(id, req.customer!.phone);
    res.json({ success: ok });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to mark notification as read' });
  }
});

// POST /api/customer/notifications/read-all
apiRouter.post('/customer/notifications/read-all', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const count = await db.customerMarkAllNotificationsRead(req.customer!.phone);
    res.json({ success: true, count, message: `${count} notifications marked as read.` });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to mark all notifications as read' });
  }
});

// GET /api/customer/notification-preferences
apiRouter.get('/customer/notification-preferences', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const prefs = db.customerGetNotificationPreferences(req.customer!.phone);
    res.json({ success: true, data: prefs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch notification preferences' });
  }
});

// PUT /api/customer/notification-preferences
apiRouter.put('/customer/notification-preferences', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { phone: _ignored, ...updates } = req.body || {};
    const updated = await db.customerUpdateNotificationPreferences(req.customer!.phone, updates);
    res.json({ success: true, data: updated, message: 'Notification preferences updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update notification preferences' });
  }
});

// GET /api/customer/rewards (Public reward catalog)
apiRouter.get('/customer/rewards', (_req: Request, res: Response) => {
  try {
    const rewards = db.customerGetRewards();
    res.json({ success: true, data: rewards });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch rewards' });
  }
});

// GET /api/customer/redemptions
apiRouter.get('/customer/redemptions', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const redemptions = db.customerGetRedemptions(req.customer!.phone);
    res.json({ success: true, data: redemptions });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch redemptions' });
  }
});

// GET /api/customer/credits
apiRouter.get('/customer/credits', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const credits = db.customerGetCreditBalance(req.customer!.phone);
    res.json({ success: true, data: credits });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch credit balance' });
  }
});

// POST /api/customer/rewards/redeem
apiRouter.post('/customer/rewards/redeem', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { rewardId } = req.body || {};
    if (!rewardId) {
      return res.status(400).json({ success: false, message: 'Reward ID is required.' });
    }
    const redemption = await db.customerRedeemReward(req.customer!.phone, String(rewardId));
    res.json({ success: true, data: redemption, message: 'Reward redeemed successfully!' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to redeem reward' });
  }
});

// GET /api/leaderboard?period=monthly|lifetime
apiRouter.get('/leaderboard', (req: Request, res: Response) => {
  try {
    const { period } = req.query;
    const leaderboard = db.getLeaderboard(period === 'lifetime' ? 'lifetime' : 'monthly');
    res.json({ success: true, data: leaderboard });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch leaderboard' });
  }
});

// GET /api/admin/notification-settings
apiRouter.get('/admin/notification-settings', requireAuth('MANAGE_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const settings = db.adminGetNotificationSettings();
    res.json({ success: true, data: settings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch notification settings' });
  }
});

// PUT /api/admin/notification-settings
apiRouter.put('/admin/notification-settings', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateNotificationSettings(req.body, req.user!);
    res.json({ success: true, data: updated, message: 'Notification settings updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update notification settings' });
  }
});

// Admin Availability Endpoints (Staff & Admin Real-Time Operations)
// POST /api/admin/block-slot
apiRouter.post('/admin/block-slot', requireAuth('MANAGE_BLOCKED_TIME'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { experienceId, stationId, date, startTime, endTime, reason, note } = req.body;
    if (!date || !startTime || !endTime) {
      return res.status(400).json({ success: false, message: 'Missing date, startTime, or endTime' });
    }

    const blocked = await db.blockTimeSlot({
      experienceId: experienceId ? String(experienceId) : undefined,
      stationId: stationId ? String(stationId) : undefined,
      date: String(date),
      startTime: String(startTime),
      endTime: String(endTime),
      reason: reason || 'admin_block',
      note: note ? String(note) : undefined
    });

    res.status(201).json({ success: true, data: blocked, message: 'Time slot blocked successfully.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to block time slot' });
  }
});

// DELETE /api/admin/blocked-slots/:id
apiRouter.delete('/admin/blocked-slots/:id', requireAuth('MANAGE_BLOCKED_TIME'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const unblocked = await db.unblockTimeSlot(id);
    res.json({ success: true, unblocked });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to unblock slot' });
  }
});

// GET /api/admin/blocked-slots
apiRouter.get('/admin/blocked-slots', requireAuth('VIEW_BOOKINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date } = req.query;
    const list = db.getBlockedTimeSlots(date ? String(date) : undefined);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to get blocked slots' });
  }
});

// POST /api/admin/stations/:id/status
apiRouter.post('/admin/stations/:id/status', requireAuth('MANAGE_EQUIPMENT'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const station = await db.updateStationStatus(id, status);
    if (!station) {
      return res.status(404).json({ success: false, message: 'Station not found' });
    }
    res.json({ success: true, data: station });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to update station status' });
  }
});

// POST /api/admin/bookings/:id/cancel
apiRouter.post('/admin/bookings/:id/cancel', requireAuth('CANCEL_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { reason } = req.body || {};
    const booking = await db.cancelBooking(id, reason);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }
    await db.recordAudit({
      userId: req.user!.id,
      userName: req.user!.name,
      action: 'ADMIN_CANCEL_BOOKING',
      recordType: 'booking',
      recordId: booking.id,
      newValue: { bookingCode: booking.bookingCode, reason: reason || 'Cancelled by admin' }
    });
    res.json({ success: true, data: booking, message: 'Booking cancelled and slot released.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to cancel booking' });
  }
});

// POST /api/admin/bookings/:id/reschedule
apiRouter.post('/admin/bookings/:id/reschedule', requireAuth('RESCHEDULE_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { newDate, newStartTime, holdToken } = req.body || {};
    if (!newDate || !newStartTime) {
      return res.status(400).json({ success: false, message: 'Missing newDate or newStartTime' });
    }
    const booking = await db.rescheduleBooking(id, newDate, newStartTime, holdToken);
    if (!booking) {
      return res.status(404).json({ success: false, message: 'Booking not found' });
    }
    res.json({ success: true, data: booking, message: 'Booking successfully rescheduled.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to reschedule booking' });
  }
});

// POST /api/inquiries
apiRouter.post('/inquiries', inquiryRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { customerName, phone, experienceId, message } = req.body || {};
    const safeName = asSafeString(customerName, 100);
    const safePhone = asSafeString(phone, 32);
    const safeExp = experienceId ? asSafeString(experienceId, 80) : undefined;
    const safeMsg = message ? asSafeString(message, 1000) : undefined;
    if (!safeName || safeName.length < 2) {
      return res.status(400).json({ success: false, message: 'Please provide a valid name.' });
    }
    const cleanPhone = (safePhone || '').replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit phone number.' });
    }

    const inquiry = await db.recordInquiry({
      customerName: safeName,
      phone: cleanPhone,
      experienceId: safeExp ?? undefined,
      message: safeMsg ?? undefined
    });

    res.status(201).json({
      success: true,
      data: inquiry,
      message: 'Your inquiry has been received. Our team will contact you shortly.'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to submit inquiry' });
  }
});

// ========================================================
// ADMIN AUTHENTICATION & MANAGEMENT ENDPOINTS
// ========================================================

// GET /api/admin/auth/bootstrap-status
apiRouter.get('/admin/auth/bootstrap-status', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: db.getAdminBootstrapStatus() });
  } catch {
    res.status(500).json({ success: false, message: 'Unable to check administrator setup status.' });
  }
});

// POST /api/admin/auth/claim (One-time first-run Super Admin password setup)
apiRouter.post('/admin/auth/claim', authRateLimiter, async (req: Request, res: Response) => {
  try {
    const { password } = req.body || {};
    if (!password) {
      return res.status(400).json({ success: false, message: 'Please choose a strong administrator password.' });
    }
    const result = await db.claimInitialAdminPassword(String(password), {
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent']
    });
    setAdminSessionCookie(req, res, result.token);
    res.status(201).json({
      success: true,
      data: { ...result, mfaRequired: false },
      message: 'Super Admin password configured securely. You are now signed in.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Setup failed.' });
  }
});

// POST /api/admin/login
apiRouter.post('/admin/login', authRateLimiter, accountAuthRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { identifier, password } = req.body || {};
    const safeIdentifier = asSafeString(identifier, 160);
    const safePassword = typeof password === 'string' && password.length > 0 && password.length <= 200 ? password : null;
    if (!safeIdentifier || !safePassword) {
      return res.status(400).json({ success: false, message: 'Please provide mobile/email/username and password.' });
    }
    const result = await db.adminLogin(safeIdentifier, safePassword, {
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'],
      requestId: (req as any).requestId
    });
    if (!result.mfaRequired && 'token' in result) {
      setAdminSessionCookie(req, res, result.token);
    }
    res.json({
      success: true,
      data: result,
      message: result.mfaRequired
        ? 'Enter your 6-digit authenticator code to complete sign-in.'
        : 'Welcome back! Authentication successful.'
    });
  } catch (err: any) {
    res.status(401).json({ success: false, message: err.message || 'Login failed.' });
  }
});

// POST /api/admin/mfa/verify (Complete MFA sign-in challenge)
apiRouter.post('/admin/mfa/verify', authRateLimiter, async (req: Request, res: Response) => {
  try {
    if (rejectIfBot(req, res)) return;
    const { mfaToken, code } = req.body || {};
    const safeToken = asSafeString(mfaToken, 200);
    const safeCode = asSafeString(code, 40);
    if (!safeToken || !safeCode) {
      return res.status(400).json({ success: false, message: 'MFA session token and verification code are required.' });
    }
    const result = await db.adminVerifyMfaLogin(safeToken, safeCode, {
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent']
    });
    setAdminSessionCookie(req, res, result.token);
    res.json({ success: true, data: result, message: 'MFA verified. Authentication successful.' });
  } catch (err: any) {
    res.status(401).json({ success: false, message: err.message || 'MFA verification failed.' });
  }
});

// POST /api/admin/logout
apiRouter.post('/admin/logout', (req: Request, res: Response) => {
  try {
    const { token } = extractAdminToken(req);
    if (token) {
      db.adminLogout(token);
    }
    clearAdminSessionCookie(req, res);
    res.json({ success: true, message: 'Logged out successfully.' });
  } catch {
    clearAdminSessionCookie(req, res);
    res.json({ success: true });
  }
});

// GET /api/admin/me
apiRouter.get('/admin/me', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
  res.json({
    success: true,
    data: {
      ...db.sanitizeAdminUser(req.user!),
      sessionToken: req.adminToken
    }
  });
});

// POST /api/admin/mfa/setup
apiRouter.post('/admin/mfa/setup', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const enrollment = await db.adminStartMfaEnrollment(req.user!.id);
    res.json({ success: true, data: enrollment });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to start MFA setup.' });
  }
});

// POST /api/admin/mfa/confirm
apiRouter.post('/admin/mfa/confirm', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { code } = req.body || {};
    const result = await db.adminConfirmMfaEnrollment(req.user!.id, String(code || ''));
    res.json({
      success: true,
      data: result,
      message: 'Multi-factor authentication is now active. Save your recovery codes securely.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to confirm MFA.' });
  }
});

// POST /api/admin/mfa/disable
apiRouter.post('/admin/mfa/disable', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, code } = req.body || {};
    await db.adminDisableMfa(req.user!.id, String(currentPassword || ''), String(code || ''));
    res.json({ success: true, message: 'Multi-factor authentication has been disabled.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to disable MFA.' });
  }
});

// GET /api/admin/dashboard/stats
apiRouter.get('/admin/dashboard/stats', requireAuth('VIEW_DASHBOARD'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const stats = db.adminGetDashboardStats();
    res.json({ success: true, data: stats });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch dashboard stats' });
  }
});

// GET /api/admin/bookings
apiRouter.get('/admin/bookings', requireAuth('VIEW_BOOKINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    const { dateFilter, customDate, fromDate, toDate, status, paymentStatus, experienceId, gameId, bookingSource, search } = req.query;
    const bookings = db.adminGetBookings({
      dateFilter: dateFilter as any,
      customDate: customDate as string,
      fromDate: fromDate as string,
      toDate: toDate as string,
      status: status as string,
      paymentStatus: paymentStatus as string,
      experienceId: experienceId as string,
      gameId: gameId as string,
      bookingSource: bookingSource as string,
      search: search as string
    });
    res.json({ success: true, data: bookings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch bookings' });
  }
});

// GET /api/admin/bookings/:id
apiRouter.get('/admin/bookings/:id', requireAuth('VIEW_BOOKINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = db.adminGetBookingById(req.params.id);
    if (!booking) return res.status(404).json({ success: false, message: 'Booking not found' });
    res.json({ success: true, data: booking });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch booking' });
  }
});

// POST /api/admin/bookings/walk-in
apiRouter.post('/admin/bookings/walk-in', requireAuth('CREATE_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = await db.adminCreateWalkInBooking(req.body, req.user!);
    res.status(201).json({ success: true, data: booking, message: 'Walk-in booking created successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to create walk-in booking' });
  }
});

// POST /api/admin/bookings/:id/accept
apiRouter.post('/admin/bookings/:id/accept', requireAuth('ACCEPT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = await db.adminAcceptBooking(req.params.id, req.user!);
    res.json({ success: true, data: booking, message: 'Booking accepted and marked Confirmed.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to accept booking' });
  }
});

// POST /api/admin/bookings/:id/reject
apiRouter.post('/admin/bookings/:id/reject', requireAuth('REJECT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reason } = req.body;
    const booking = await db.adminRejectBooking(req.params.id, reason, req.user!);
    res.json({ success: true, data: booking, message: 'Booking rejected.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reject booking' });
  }
});

// POST /api/admin/bookings/qr-lookup
apiRouter.post('/admin/bookings/qr-lookup', qrRateLimiter, requireAuth('CHECK_IN'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { pass, code, qrToken, query } = req.body || {};
    const result = db.adminLookupBookingForCheckIn({
      pass: pass ? String(pass) : undefined,
      code: code ? String(code) : undefined,
      qrToken: qrToken ? String(qrToken) : undefined,
      query: query ? String(query) : undefined
    });
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Booking lookup failed' });
  }
});

// GET /api/admin/offline-revenue
apiRouter.get('/admin/offline-revenue', requireAuth('VIEW_PAYMENTS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const entries = db.adminGetOfflineRevenues(startDate, endDate);
    res.json({ success: true, data: entries });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load offline revenue entries' });
  }
});

// POST /api/admin/offline-revenue
apiRouter.post('/admin/offline-revenue', requireAuth('MANAGE_PAYMENTS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date, amount, paymentMethod, note } = req.body || {};
    const result = await db.adminAddOfflineRevenue(
      {
        date: date ? String(date) : undefined,
        amount: Number(amount),
        paymentMethod: paymentMethod === 'cash' || paymentMethod === 'upi' || paymentMethod === 'mixed' ? paymentMethod : 'mixed',
        note: note ? String(note) : undefined
      },
      req.user!
    );
    res.json({ success: true, data: result, message: `Added ₹${result.entry.amount} offline store revenue.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to record offline revenue' });
  }
});

// DELETE /api/admin/offline-revenue/:id
apiRouter.delete('/admin/offline-revenue/:id', requireAuth('MANAGE_PAYMENTS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await db.adminDeleteOfflineRevenue(String(req.params.id), req.user!);
    res.json({ success: true, data: result, message: 'Offline revenue entry removed.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to delete offline revenue entry' });
  }
});

// POST /api/admin/bookings/qr-checkin
apiRouter.post('/admin/bookings/qr-checkin', qrRateLimiter, requireAuth('CHECK_IN'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      bookingIdOrCode,
      qrToken,
      checkInMethod,
      extraSnacks,
      collectPayment,
      paymentAmount,
      paymentMethod,
      referenceNumber,
      notes,
      startSessionNow
    } = req.body || {};

    if (!bookingIdOrCode) {
      return res.status(400).json({ success: false, message: 'Booking ID or code is required.' });
    }

    const result = await db.adminCompleteQrCheckIn(
      {
        bookingIdOrCode: String(bookingIdOrCode),
        qrToken: qrToken ? String(qrToken) : undefined,
        checkInMethod: checkInMethod === 'qr' ? 'qr' : 'manual',
        extraSnacks: Array.isArray(extraSnacks) ? extraSnacks : [],
        collectPayment: Boolean(collectPayment),
        paymentAmount: paymentAmount !== undefined && paymentAmount !== null && paymentAmount !== ''
          ? Number(paymentAmount)
          : undefined,
        paymentMethod: paymentMethod === 'cash' ? 'cash' : 'upi',
        referenceNumber: referenceNumber ? String(referenceNumber) : undefined,
        notes: notes ? String(notes) : undefined,
        startSessionNow: Boolean(startSessionNow)
      },
      req.user!
    );

    res.json({
      success: true,
      data: result,
      message: result.payment
        ? `Check-in complete & ₹${result.payment.amount} recorded.`
        : 'Customer checked in and dashboards synced.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to complete check-in' });
  }
});

// POST /api/admin/bookings/:id/check-in
apiRouter.post('/admin/bookings/:id/check-in', requireAuth('CHECK_IN'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = await db.adminCheckInBooking(req.params.id, req.user!);
    res.json({ success: true, data: booking, message: 'Customer marked as arrived.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to check-in customer' });
  }
});

// POST /api/admin/bookings/:id/start-session
apiRouter.post('/admin/bookings/:id/start-session', requireAuth('START_SESSION'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = await db.adminStartSession(req.params.id, req.user!);
    res.json({ success: true, data: booking, message: 'Session started. Station marked in session.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to start session' });
  }
});

// POST /api/admin/bookings/:id/extend-session
apiRouter.post('/admin/bookings/:id/extend-session', requireAuth('EXTEND_SESSION'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { extensionMinutes } = req.body;
    const minutes = parseInt(String(extensionMinutes || '30'), 10);
    const booking = await db.adminExtendSession(req.params.id, minutes, req.user!);
    res.json({ success: true, data: booking, message: `Session successfully extended by ${minutes} minutes.` });
  } catch (err: any) {
    res.status(409).json({ success: false, message: err.message || 'Failed to extend session' });
  }
});

// POST /api/admin/bookings/:id/complete-session
apiRouter.post('/admin/bookings/:id/complete-session', requireAuth('START_SESSION'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = await db.adminCompleteSession(req.params.id, req.user!);
    res.json({ success: true, data: booking, message: 'Session marked as Completed. Station released.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to complete session' });
  }
});

// POST /api/admin/bookings/:id/no-show
apiRouter.post('/admin/bookings/:id/no-show', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reason } = req.body;
    const booking = await db.adminNoShowBooking(req.params.id, reason, req.user!);
    res.json({ success: true, data: booking, message: 'Booking marked as No-show.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to mark no-show' });
  }
});

// POST /api/admin/bookings/:id/reassign-station
apiRouter.post('/admin/bookings/:id/reassign-station', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { newStationId } = req.body;
    if (!newStationId) {
      return res.status(400).json({ success: false, message: 'Missing newStationId' });
    }
    const booking = await db.adminReassignStation(req.params.id, String(newStationId), req.user!);
    res.json({ success: true, data: booking, message: 'Booking station reassigned successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reassign station' });
  }
});

// POST /api/admin/bookings/:id/notes
apiRouter.post('/admin/bookings/:id/notes', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { noteText } = req.body;
    if (!noteText || !String(noteText).trim()) {
      return res.status(400).json({ success: false, message: 'Note text cannot be empty' });
    }
    const booking = await db.adminAddBookingNotes(req.params.id, String(noteText), req.user!);
    res.json({ success: true, data: booking, message: 'Operational note added.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to add note' });
  }
});

// GET /api/admin/maintenance
apiRouter.get('/admin/maintenance', requireAuth('MANAGE_EQUIPMENT'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const list = db.adminGetMaintenanceTickets();
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch maintenance tickets' });
  }
});

// POST /api/admin/maintenance
apiRouter.post('/admin/maintenance', requireAuth('MANAGE_EQUIPMENT'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { stationId, problem, description, priority } = req.body;
    if (!stationId || !problem || !priority) {
      return res.status(400).json({ success: false, message: 'Missing stationId, problem, or priority' });
    }
    const ticket = await db.adminCreateMaintenanceTicket(
      { stationId: String(stationId), problem: String(problem), description: String(description || ''), priority },
      req.user!
    );
    res.status(201).json({ success: true, data: ticket, message: 'Maintenance problem reported. Station set to maintenance.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to report maintenance' });
  }
});

// POST /api/admin/maintenance/:id/resolve
apiRouter.post('/admin/maintenance/:id/resolve', requireAuth('MANAGE_EQUIPMENT'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { resolutionNotes } = req.body;
    const ticket = await db.adminResolveMaintenanceTicket(req.params.id, resolutionNotes ? String(resolutionNotes) : '', req.user!);
    res.json({ success: true, data: ticket, message: 'Maintenance resolved. Station marked Available.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to resolve maintenance' });
  }
});

// GET /api/admin/waitlist
apiRouter.get('/admin/waitlist', requireAuth('VIEW_BOOKINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date } = req.query;
    const list = db.getWaitlistEntries(date ? String(date) : undefined);
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch waitlist' });
  }
});

// POST /api/admin/waitlist/:id/notify
apiRouter.post('/admin/waitlist/:id/notify', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const entry = await db.adminNotifyWaitlistEntry(req.params.id, req.user!);
    res.json({ success: true, data: entry, message: 'Customer notified of available slot.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to notify waitlist customer' });
  }
});

// POST /api/waitlist (Public)
apiRouter.post('/waitlist', inquiryRateLimiter, async (req: Request, res: Response) => {
  try {
    const { customerName, customerPhone, customerEmail, experienceId, gameId, date, preferredTime, durationMinutes, playersCount, notes } = req.body;
    if (!customerName || !customerPhone || !experienceId || !date || !preferredTime) {
      return res.status(400).json({ success: false, message: 'Please complete required waitlist fields.' });
    }
    const cleanPhone = String(customerPhone).replace(/\D/g, '');
    if (cleanPhone.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number.' });
    }
    const entry = await db.createWaitlistEntry({
      customerName: String(customerName),
      customerPhone: cleanPhone,
      customerEmail: customerEmail ? String(customerEmail) : undefined,
      experienceId: String(experienceId),
      gameId: gameId ? String(gameId) : undefined,
      date: String(date),
      preferredTime: String(preferredTime),
      durationMinutes: parseInt(String(durationMinutes || '60'), 10),
      playersCount: parseInt(String(playersCount || '1'), 10),
      notes: notes ? String(notes) : undefined
    });
    res.status(201).json({ success: true, data: entry, message: 'Added to waitlist! We will notify you when a slot opens up.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to join waitlist' });
  }
});

// POST /api/admin/bookings/:id/payments
apiRouter.post('/admin/bookings/:id/payments', requireAuth('MANAGE_PAYMENTS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { amount, paymentMethod, paymentStatus, referenceNumber, notes } = req.body;
    if (!amount || !paymentMethod) {
      return res.status(400).json({ success: false, message: 'Missing amount or paymentMethod' });
    }
    const payment = await db.adminRecordPayment(
      {
        bookingId: req.params.id,
        amount: parseFloat(String(amount)),
        paymentMethod,
        paymentStatus: paymentStatus || 'paid',
        referenceNumber,
        notes
      },
      req.user!
    );
    res.status(201).json({ success: true, data: payment, message: 'Payment recorded successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to record payment' });
  }
});

// GET /api/admin/analytics/summary
apiRouter.get('/admin/analytics/summary', requireAuth('VIEW_BUSINESS_DASHBOARD'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { period = 'today', customStart, customEnd } = req.query;
    const analytics = db.adminGetBusinessAnalytics(
      period as any,
      customStart as string,
      customEnd as string
    );
    res.json({ success: true, data: analytics });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch business analytics' });
  }
});

// GET /api/admin/closing/preview
apiRouter.get('/admin/closing/preview', requireAuth('VIEW_DAILY_CLOSING'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date } = req.query;
    const result = db.adminGetDailyClosingPreview(date as string);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch daily closing preview' });
  }
});

// POST /api/admin/closing/close
apiRouter.post('/admin/closing/close', requireAuth('CREATE_DAILY_CLOSING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const closing = await db.adminCreateDailyClosing(req.body, req.user!, {
      ipAddress: req.ip,
      deviceInfo: String(req.headers['user-agent'] || '').slice(0, 160)
    });
    res.status(201).json({ success: true, data: closing, message: 'Daily business closing completed successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to complete daily closing' });
  }
});

// POST /api/admin/closing/reopen
apiRouter.post('/admin/closing/reopen', requireAuth('REOPEN_DAILY_CLOSING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date, reason } = req.body;
    const closing = await db.adminReopenDailyClosing(date, reason, req.user!);
    res.json({ success: true, data: closing, message: 'Business day reopened successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reopen business day' });
  }
});

// GET /api/admin/closing/records
apiRouter.get('/admin/closing/records', requireAuth('VIEW_DAILY_CLOSING'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const records = db.adminGetDailyClosingRecords();
    res.json({ success: true, data: records });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch daily closing records' });
  }
});

// GET /api/admin/floor/stations
apiRouter.get('/admin/floor/stations', requireAuth('VIEW_DASHBOARD'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const liveFloor = db.adminGetLiveFloor();
    res.json({ success: true, data: liveFloor });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch floor stations' });
  }
});

// GET /api/admin/calendar
apiRouter.get('/admin/calendar', requireAuth('VIEW_BOOKINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { startDate, endDate } = req.query;
    const bookings = db.adminGetCalendarBookings(startDate as string, endDate as string);
    res.json({ success: true, data: bookings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch calendar bookings' });
  }
});

// GET /api/admin/customers
apiRouter.get('/admin/customers', requireAuth('VIEW_CUSTOMERS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { search } = req.query;
    const customers = db.adminGetCustomers(search as string);
    res.json({ success: true, data: customers });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch customers' });
  }
});

// GET /api/admin/customers/:id/history
apiRouter.get('/admin/customers/:id/history', requireAuth('VIEW_CUSTOMERS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const history = db.adminGetCustomerHistory(req.params.id);
    res.json({ success: true, data: history });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch customer history' });
  }
});

// POST /api/admin/customers/:id/reset-password (Staff Desk Password Reset — restricted to booking/user managers)
apiRouter.post('/admin/customers/:id/reset-password', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { tempPassword, requirePasswordChange } = req.body || {};
    if (!tempPassword || String(tempPassword).trim().length < 6) {
      return res.status(400).json({ success: false, message: 'Temporary password must be at least 6 characters.' });
    }
    const updatedCustomer = await db.adminResetCustomerPassword(
      req.params.id,
      String(tempPassword),
      requirePasswordChange !== false,
      req.user!
    );
    res.json({
      success: true,
      data: updatedCustomer,
      message: `Password reset for ${updatedCustomer.name}. Share the temporary password securely at the counter.`
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reset customer password.' });
  }
});

// POST /api/admin/customers/:id/unblock (Requires written explanation, resets consecutive no-show count to 0)
apiRouter.post('/admin/customers/:id/unblock', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const explanation = String(req.body?.reason || '').trim();
    if (explanation.length < 5) {
      return res.status(400).json({
        success: false,
        message: 'Please provide an explanation of at least 5 characters to unblock this number.'
      });
    }
    const updatedCustomer = await db.adminUnblockCustomerBookings(
      req.params.id,
      explanation,
      req.user!
    );
    res.json({
      success: true,
      data: updatedCustomer,
      message: `Booking access restored for ${updatedCustomer.name}. Missed count reset to 0.`
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to unblock customer.' });
  }
});

// GET /api/admin/games (All games including hidden & archived for admin management)
apiRouter.get('/admin/games', requireAuth('MANAGE_GAMES'), (_req: AuthenticatedRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ success: true, data: db.getAllGamesAdmin() });
});

// POST /api/admin/games
apiRouter.post('/admin/games', requireAuth('MANAGE_GAMES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const game = await db.adminAddGame(req.body, req.user!);
    res.status(201).json({ success: true, data: game, message: 'Game added successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to add game' });
  }
});

// PUT /api/admin/experiences/:id
apiRouter.put('/admin/experiences/:id', requireAuth('MANAGE_EXPERIENCES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const exp = await db.adminUpdateExperience(req.params.id, req.body, req.user!);
    res.json({ success: true, data: exp, message: 'Experience updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update experience' });
  }
});

// PATCH /api/admin/experiences/:id/toggle
apiRouter.patch('/admin/experiences/:id/toggle', requireAuth('MANAGE_EXPERIENCES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { isActive } = req.body;
    const exp = await db.adminToggleExperienceActive(req.params.id, Boolean(isActive), req.user!);
    res.json({ success: true, data: exp, message: `Experience marked as ${isActive ? 'active' : 'inactive'}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to toggle experience status' });
  }
});

// PUT /api/admin/games/:id
apiRouter.put('/admin/games/:id', requireAuth('MANAGE_GAMES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const game = await db.adminUpdateGame(req.params.id, req.body, req.user!);
    res.json({ success: true, data: game, message: 'Game updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update game' });
  }
});

// PATCH /api/admin/games/:id/toggle
apiRouter.patch('/admin/games/:id/toggle', requireAuth('MANAGE_GAMES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { isActive, hiddenReason } = req.body || {};
    const game = await db.adminToggleGameActive(req.params.id, Boolean(isActive), req.user!, hiddenReason);
    res.json({ success: true, data: game, message: `Game marked as ${isActive ? 'active' : 'hidden'}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to toggle game status' });
  }
});

// DELETE /api/admin/games/:id (Soft-archive to preserve historical booking references)
apiRouter.delete('/admin/games/:id', requireAuth('MANAGE_GAMES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const game = await db.adminArchiveGame(req.params.id, req.user!, req.body?.reason);
    res.json({ success: true, data: game, message: 'Game archived and hidden from website.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to archive game' });
  }
});

// POST /api/admin/snacks
apiRouter.post('/admin/snacks', requireAuth('MANAGE_SNACKS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const snack = await db.adminAddSnack(req.body, req.user!);
    res.status(201).json({ success: true, data: snack, message: 'Snack product added successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to add snack' });
  }
});

// PUT /api/admin/snacks/:id
apiRouter.put('/admin/snacks/:id', requireAuth('MANAGE_SNACKS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const snack = await db.adminUpdateSnack(req.params.id, req.body, req.user!);
    res.json({ success: true, data: snack, message: 'Snack product updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update snack' });
  }
});

// PATCH /api/admin/snacks/:id/toggle
apiRouter.patch('/admin/snacks/:id/toggle', requireAuth('MANAGE_SNACKS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { isAvailable, hiddenReason } = req.body || {};
    const snack = await db.adminToggleSnackActive(req.params.id, Boolean(isAvailable), req.user!, hiddenReason);
    res.json({ success: true, data: snack, message: `Snack marked as ${isAvailable ? 'available' : 'hidden'}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to toggle snack status' });
  }
});

// DELETE /api/admin/snacks/:id (Soft-archive to preserve historical sales records)
apiRouter.delete('/admin/snacks/:id', requireAuth('MANAGE_SNACKS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const snack = await db.adminArchiveSnack(req.params.id, req.user!, req.body?.reason);
    res.json({ success: true, data: snack, message: 'Snack archived and hidden from website.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to archive snack' });
  }
});

// PUT /api/admin/equipment/:id/status
apiRouter.put('/admin/equipment/:id/status', requireAuth('MANAGE_EQUIPMENT'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { status } = req.body;
    const station = await db.adminUpdateEquipmentStatus(req.params.id, status, req.user!);
    res.json({ success: true, data: station, message: `Station status updated to ${status}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update equipment status' });
  }
});

// PUT /api/admin/pricing/:id
apiRouter.put('/admin/pricing/:id', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const tier = await db.adminUpdatePricingTier(req.params.id, req.body, req.user!);
    res.json({ success: true, data: tier, message: 'Pricing tier updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update pricing tier' });
  }
});

// GET /api/admin/users
apiRouter.get('/admin/users', requireAuth('MANAGE_USERS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const users = db.adminGetUsers();
    res.json({ success: true, data: users });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch users' });
  }
});

// POST /api/admin/users
apiRouter.post('/admin/users', requireAuth('MANAGE_USERS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await db.adminCreateUser(req.body, req.user!);
    res.status(201).json({ success: true, data: user, message: 'Staff user created successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to create user' });
  }
});

// PUT /api/admin/users/:id
apiRouter.put('/admin/users/:id', requireAuth('MANAGE_USERS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const user = await db.adminUpdateUser(req.params.id, req.body, req.user!);
    res.json({ success: true, data: user, message: 'Staff user updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update user' });
  }
});

// PATCH /api/admin/users/:id/toggle
apiRouter.patch('/admin/users/:id/toggle', requireAuth('MANAGE_USERS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { isActive } = req.body;
    const user = await db.adminToggleUserActive(req.params.id, Boolean(isActive), req.user!);
    res.json({ success: true, data: user, message: `User marked as ${isActive ? 'active' : 'deactivated'}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to toggle user status' });
  }
});

// POST /api/admin/users/:id/reset-password
apiRouter.post('/admin/users/:id/reset-password', requireAuth('MANAGE_USERS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { newPassword } = req.body;
    await db.adminResetPassword(req.params.id, newPassword, req.user!);
    res.json({ success: true, message: 'Password reset successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reset password' });
  }
});

// POST /api/auth/change-password (Self password change — rotates token & revokes all other sessions)
apiRouter.post('/auth/change-password', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Please provide both current and new password.' });
    }
    const { rotatedToken } = await db.adminChangePassword(req.user!.id, String(currentPassword), String(newPassword), req.adminToken);
    if (rotatedToken) {
      setAdminSessionCookie(req, res, rotatedToken);
    }
    res.json({
      success: true,
      data: { token: rotatedToken },
      message: 'Your password has been changed and all other active sessions were signed out.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to change password' });
  }
});

// GET /api/admin/roles
apiRouter.get('/admin/roles', requireAuth('VIEW_USERS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const roles = db.adminGetRoles();
    res.json({ success: true, data: roles });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch roles' });
  }
});

// PUT /api/admin/roles/:id
apiRouter.put('/admin/roles/:id', requireAuth('MANAGE_ROLES'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { permissions } = req.body;
    const role = await db.adminUpdateRolePermissions(req.params.id, permissions, req.user!);
    res.json({ success: true, data: role, message: `Role "${role.name}" permissions updated successfully.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update role permissions' });
  }
});

// GET /api/admin/security/settings
apiRouter.get('/admin/security/settings', requireAuth('MANAGE_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const settings = db.adminGetSecuritySettings();
    res.json({ success: true, data: settings });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch security settings' });
  }
});

// PUT /api/admin/security/settings
apiRouter.put('/admin/security/settings', requireAuth('MANAGE_SECURITY_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const settings = await db.adminUpdateSecuritySettings(req.body, req.user!);
    res.json({ success: true, data: settings, message: 'Security settings updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update security settings' });
  }
});

// GET /api/admin/reports
apiRouter.get('/admin/reports', requireAuth('VIEW_REPORTS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { period, customStart, customEnd } = req.query;
    const report = db.adminGetReports(period as any, customStart as string, customEnd as string);
    res.json({ success: true, data: report });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to generate report' });
  }
});

// GET /api/admin/export-all — single-click complete business data export for a date range
apiRouter.get('/admin/export-all', requireAuth('EXPORT_REPORTS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
    const rawStart = String(req.query.startDate || '').trim();
    const rawEnd = String(req.query.endDate || '').trim();
    const periodLabel = typeof req.query.label === 'string' ? req.query.label.slice(0, 80) : undefined;

    if (!dateRegex.test(rawStart) || !dateRegex.test(rawEnd)) {
      res.status(400).json({ success: false, message: 'Valid startDate and endDate (YYYY-MM-DD) are required.' });
      return;
    }
    const startDate = rawStart <= rawEnd ? rawStart : rawEnd;
    const endDate = rawStart <= rawEnd ? rawEnd : rawStart;

    const payload = await db.adminExportAllData(startDate, endDate, req.user!, periodLabel);
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, data: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to export data' });
  }
});

// GET /api/admin/audit-logs
apiRouter.get('/admin/audit-logs', requireAuth('VIEW_AUDIT_LOG'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { limit, filterType } = req.query;
    const logs = db.adminGetAuditLogs(limit ? parseInt(String(limit), 10) : 100, filterType as string);
    res.json({ success: true, data: logs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch audit logs' });
  }
});

// GET /api/admin/notifications
apiRouter.get('/admin/notifications', requireAuth('VIEW_DASHBOARD'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const notifs = db.adminGetNotifications();
    res.json({ success: true, data: notifs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch notifications' });
  }
});

// PATCH /api/admin/notifications/:id/read
apiRouter.patch('/admin/notifications/:id/read', requireAuth('VIEW_DASHBOARD'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    await db.adminMarkNotificationRead(req.params.id);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ success: false });
  }
});

// PUT /api/admin/settings
apiRouter.put('/admin/settings', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateSettings(req.body, req.user!);
    res.json({ success: true, data: updated, message: 'Settings updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update settings' });
  }
});

// GET /api/admin/store-status (Read live store open/closed/scheduled closure status)
apiRouter.get('/admin/store-status', requireAuth('VIEW_DASHBOARD'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const status = db.getStoreClosureStatus();
    res.json({ success: true, data: status });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch store status' });
  }
});

// POST /api/admin/store-status/affected-bookings (Preview bookings affected before confirming closure)
apiRouter.post('/admin/store-status/affected-bookings', requireAuth('MANAGE_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const dates = Array.isArray(req.body?.dates) ? req.body.dates.map(String) : [];
    const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : undefined;
    const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : undefined;
    const affected = db.getAffectedBookingsForDates(dates, startTime, endTime);
    res.json({ success: true, data: affected });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to check affected bookings' });
  }
});

// POST /api/admin/store-status/close (One-click Close Today or Scheduled Dates Closure — Admin only)
apiRouter.post('/admin/store-status/close', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const mode = req.body?.mode === 'dates' ? 'dates' : 'today';
    const dates = Array.isArray(req.body?.dates) ? req.body.dates.map(String) : undefined;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const startTime = typeof req.body?.startTime === 'string' ? req.body.startTime : undefined;
    const endTime = typeof req.body?.endTime === 'string' ? req.body.endTime : undefined;
    const result = await db.adminCloseStore({ mode, dates, reason, startTime, endTime }, req.user!);
    res.json({
      success: true,
      data: result.status,
      affectedBookings: result.affectedBookings,
      message:
        mode === 'today'
          ? startTime && endTime
            ? `Store closed today from ${startTime} to ${endTime}. Existing bookings remain protected.`
            : 'Store closed for today. Existing confirmed bookings remain protected.'
          : 'Scheduled closure saved. Online bookings are blocked for selected dates.',
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to close store' });
  }
});

// POST /api/admin/store-status/reopen (Reopen today, selected dates, or clear all closures — Admin only)
apiRouter.post('/admin/store-status/reopen', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const rawMode = req.body?.mode;
    const mode = rawMode === 'dates' || rawMode === 'all' ? rawMode : 'today';
    const dates = Array.isArray(req.body?.dates) ? req.body.dates.map(String) : undefined;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const status = await db.adminReopenStore({ mode, dates, reason }, req.user!);
    res.json({
      success: true,
      data: status,
      message: 'Store reopened. Normal booking availability has been restored.',
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reopen store' });
  }
});

// ==========================================
// STEP 9: NOTIFICATIONS, FCM & WHATSAPP API
// ==========================================

// GET /api/notifications & /api/admin/notifications
const getNotificationsHandler = (req: AuthenticatedRequest, res: Response) => {
  try {
    const { unreadOnly, priority, type, limit } = req.query;
    const notifs = db.adminGetNotifications({
      unreadOnly: unreadOnly === 'true',
      priority: priority as string,
      type: type as string,
      limit: limit ? parseInt(String(limit), 10) : undefined
    });
    res.json({ success: true, data: notifs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch notifications' });
  }
};

apiRouter.get('/notifications', requireAuth(), getNotificationsHandler);
apiRouter.get('/admin/notifications', requireAuth('VIEW_DASHBOARD'), getNotificationsHandler);

// PATCH /api/notifications/:id/read & /api/admin/notifications/:id/read
const markNotificationReadHandler = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const ok = await db.adminMarkNotificationRead(req.params.id);
    res.json({ success: ok });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
};

apiRouter.patch('/notifications/:id/read', requireAuth(), markNotificationReadHandler);
apiRouter.patch('/admin/notifications/:id/read', requireAuth('VIEW_DASHBOARD'), markNotificationReadHandler);

// POST /api/notifications/read-all
apiRouter.post('/notifications/read-all', requireAuth(), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const count = await db.adminMarkAllNotificationsRead();
    res.json({ success: true, count, message: `${count} notifications marked as read.` });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/notifications/preferences
apiRouter.get('/notifications/preferences', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
  try {
    const prefs = db.adminGetNotificationPreferences(req.user!.id);
    res.json({ success: true, data: prefs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/notifications/preferences
apiRouter.put('/notifications/preferences', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateNotificationPreferences(req.user!.id, req.body);
    res.json({ success: true, data: updated, message: 'Notification preferences updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/notifications/device-tokens
apiRouter.get('/notifications/device-tokens', requireAuth(), (req: AuthenticatedRequest, res: Response) => {
  try {
    const tokens = db.adminGetDeviceTokens(req.user!.id);
    res.json({ success: true, data: tokens });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/notifications/device-tokens
apiRouter.post('/notifications/device-tokens', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { token, deviceName, platform } = req.body;
    if (!token) {
      return res.status(400).json({ success: false, message: 'Device token is required' });
    }
    const device = await db.adminRegisterDeviceToken(req.user!.id, token, deviceName, platform);
    res.status(201).json({ success: true, data: device, message: 'FCM push device registered.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE /api/notifications/device-tokens
apiRouter.delete('/notifications/device-tokens', requireAuth(), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({ success: false, message: 'Token required for deregistration' });
    }
    const removed = await db.adminRemoveDeviceToken(token);
    res.json({ success: true, removed, message: 'Device unregistered successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// POST /api/notifications/test (Send test notification)
apiRouter.post('/notifications/test', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { title = 'Test Notification', message = 'This is a test notification from The Nitro Station.', priority = 'normal' } = req.body;
    const notif = await db.createNotification({
      type: 'system',
      title,
      message,
      priority,
      channel: 'all'
    });
    res.json({ success: true, data: notif, message: 'Test notification dispatched across active channels.' });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ==========================================
// STEP 12: REFERRAL & MEMBERSHIP API ROUTES
// ==========================================

// GET /api/customer/referrals
apiRouter.get('/customer/referrals', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const info = db.customerGetReferralInfo(req.customer!.phone);
    res.json({ success: true, data: info });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch referral info' });
  }
});

// POST /api/customer/referrals/apply
apiRouter.post('/customer/referrals/apply', promoRateLimiter, requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { referralCode } = req.body || {};
    if (!referralCode) {
      return res.status(400).json({ success: false, message: 'Referral code is required.' });
    }
    const result = await db.customerApplyReferralCode(req.customer!.phone, String(referralCode), req.customer!.name);
    res.json(result);
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to apply referral code' });
  }
});

// GET /api/memberships/plans (Read-only public storefront catalog — no customer PII)
apiRouter.get('/memberships/plans', (_req: Request, res: Response) => {
  try {
    const plans = db.getMembershipPlans(true);
    res.json({ success: true, data: plans });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch membership plans' });
  }
});

// GET /api/customer/memberships
apiRouter.get('/customer/memberships', requireCustomerAuth, (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const info = db.customerGetMembershipInfo(req.customer!.phone);
    res.json({ success: true, data: info });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch membership info' });
  }
});

// POST /api/customer/memberships/purchase (Submits a Pending pass request — requires Admin approval)
apiRouter.post('/customer/memberships/purchase', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    const { planId, paymentMethod } = req.body || {};
    if (!planId) {
      return res.status(400).json({ success: false, message: 'planId is required.' });
    }
    const membership = await db.customerPurchaseOrRenewMembership(req.customer!.phone, String(planId), paymentMethod);
    res.status(201).json({
      success: true,
      data: membership,
      message: 'Membership pass request submitted! Benefits apply once approved by admin.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to submit membership request' });
  }
});

// POST /api/customer/memberships/calculate-discount (Works for both logged-in and guest booking checkout)
apiRouter.post('/customer/memberships/calculate-discount', promoRateLimiter, (req: Request, res: Response) => {
  try {
    const { phone, gamingTotal = 0, snacksTotal = 0 } = req.body || {};
    const token = extractCustomerToken(req);
    const verifiedCustomer = token ? db.verifyCustomerToken(token) : null;
    const effectivePhone = verifiedCustomer?.phone || String(phone || '');
    const discountInfo = db.calculateBookingMembershipDiscount(effectivePhone, Number(gamingTotal), Number(snacksTotal));
    res.json({ success: true, data: discountInfo });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to calculate membership discount' });
  }
});

// Admin Referral Dashboard
apiRouter.get('/admin/referrals/dashboard', requireAuth('VIEW_DASHBOARD'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const dashboard = db.adminGetReferralDashboard();
    res.json({ success: true, data: dashboard });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch referral dashboard' });
  }
});

// Admin Referral Settings
apiRouter.put('/admin/referrals/settings', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateReferralSettings(req.body, req.user!);
    res.json({ success: true, data: updated, message: 'Referral settings updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update referral settings' });
  }
});

// Admin Membership Dashboard
apiRouter.get('/admin/memberships/dashboard', requireAuth('VIEW_DASHBOARD'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const dashboard = db.adminGetMembershipDashboard();
    res.json({ success: true, data: dashboard });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch membership dashboard' });
  }
});

// Admin Membership Plan CRUD
apiRouter.post('/admin/memberships/plans', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const plan = await db.adminCreateOrEditMembershipPlan(req.body, req.user!);
    res.json({ success: true, data: plan, message: 'Membership plan saved successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to save membership plan' });
  }
});

apiRouter.delete('/admin/memberships/plans/:id', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const plan = await db.adminArchiveMembershipPlan(req.params.id, req.user!, req.body?.reason);
    res.json({ success: true, data: plan, message: 'Membership plan archived safely.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to archive membership plan' });
  }
});

// Admin Customer Membership Update
apiRouter.put('/admin/memberships/customer/:id', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateCustomerMembership(req.params.id, req.body, req.user!);
    res.json({ success: true, data: updated, message: 'Customer membership updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update customer membership' });
  }
});

// ==========================================
// SITE IMAGE MANAGEMENT API ROUTES
// (Strict Image-Only Validation + 100% Lossless WebP/PNG Pipeline)
// ==========================================

const siteImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_UPLOAD_BYTES,
    files: 1,
  },
});

// GET /api/site-images?category=...
apiRouter.get('/site-images', (req: Request, res: Response) => {
  try {
    const { category } = req.query;
    const images = db.getSiteImages(category ? String(category) : undefined);
    res.json({ success: true, data: images });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to fetch site images' });
  }
});

// POST /api/admin/site-images/upload — Strict image-only 100% lossless upload
apiRouter.post(
  '/admin/site-images/upload',
  requireAuth('MANAGE_SETTINGS'),
  (req: AuthenticatedRequest, res: Response, next) => {
    siteImageUpload.single('file')(req, res, (err: any) => {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Image file exceeds the 25 MB upload limit.'
            : err.message || 'Failed to read uploaded image file.';
        return res.status(400).json({ success: false, message });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        return res.status(400).json({
          success: false,
          message: 'Please select an image file (PNG, JPG, WebP, GIF, BMP, TIFF, or AVIF).',
        });
      }

      const rawMode = String(req.body?.compressionMode || 'auto').toLowerCase();
      const compressionMode: LosslessCompressionMode =
        rawMode === 'webp' || rawMode === 'png' ? rawMode : 'auto';

      const id = String(req.body?.id || `img_${Date.now()}`);
      const category = (String(req.body?.category || 'OTHER').toUpperCase() as any);
      const itemType = req.body?.itemType ? String(req.body.itemType) : undefined;
      const itemId = req.body?.itemId ? String(req.body.itemId) : undefined;
      const title = req.body?.title ? String(req.body.title) : 'Site Image';

      // Strict magic-byte check + full raster pixel decode + 100% lossless encoding
      const processed = await processAndSaveLosslessImage({
        buffer: file.buffer,
        slotId: itemId || id,
        mode: compressionMode,
      });

      const updated = await db.adminUpdateSiteImage(
        id,
        {
          category,
          itemType,
          itemId,
          title,
          imageUrl: processed.url,
          storagePath: processed.storagePath,
          fileType: processed.fileType,
          isCustomUploaded: true,
          originalFormat: processed.originalFormat,
          outputFormat: processed.outputFormat,
          compressionMode: processed.compressionMode,
          originalSizeBytes: processed.originalSizeBytes,
          savedSizeBytes: processed.savedSizeBytes,
          savingsPercent: processed.savingsPercent,
          width: processed.width,
          height: processed.height,
          hasAlpha: processed.hasAlpha,
          active: true,
        },
        req.user!
      );

      res.status(201).json({
        success: true,
        data: updated,
        stats: processed,
        message: `Saved 100% lossless ${processed.outputFormat.toUpperCase()} image (${processed.savingsPercent >= 0 ? `${processed.savingsPercent}% smaller` : 'lossless verified'}).`,
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        message: err.message || 'Only genuine raster image files are allowed.',
      });
    }
  }
);

// POST /api/admin/site-images (Hardened compatibility route — processes data URLs through lossless pipeline)
apiRouter.post('/admin/site-images', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id, category, itemType, itemId, title, imageUrl, compressionMode } = req.body || {};
    if (!imageUrl || typeof imageUrl !== 'string') {
      return res.status(400).json({ success: false, message: 'A valid image file is required.' });
    }

    // Strict enforcement: convert base64 image data URLs through the exact same magic-byte + 100% lossless pipeline
    const dataUrlMatch = imageUrl.match(/^data:([^;]+);base64,(.+)$/i);
    if (!dataUrlMatch) {
      return res.status(400).json({
        success: false,
        message: 'Direct image upload is required. Non-image payloads are blocked.',
      });
    }

    const buffer = Buffer.from(dataUrlMatch[2], 'base64');
    const mode: LosslessCompressionMode =
      compressionMode === 'webp' || compressionMode === 'png' ? compressionMode : 'auto';
    const processed = await processAndSaveLosslessImage({
      buffer,
      slotId: itemId || id || 'site',
      mode,
    });

    const updated = await db.adminUpdateSiteImage(
      id || `img_${Date.now()}`,
      {
        category,
        itemType,
        itemId,
        title,
        imageUrl: processed.url,
        storagePath: processed.storagePath,
        fileType: processed.fileType,
        isCustomUploaded: true,
        originalFormat: processed.originalFormat,
        outputFormat: processed.outputFormat,
        compressionMode: processed.compressionMode,
        originalSizeBytes: processed.originalSizeBytes,
        savedSizeBytes: processed.savedSizeBytes,
        savingsPercent: processed.savingsPercent,
        width: processed.width,
        height: processed.height,
        hasAlpha: processed.hasAlpha,
        active: true,
      },
      req.user!
    );
    res.json({ success: true, data: updated, stats: processed, message: 'Image saved losslessly!' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Only genuine image files are accepted.' });
  }
});

// POST /api/admin/site-images/:id/reset — Restore default artwork & delete custom file
apiRouter.post('/admin/site-images/:id/reset', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const reset = await db.adminResetSiteImage(req.params.id, req.user!);
    if (!reset) {
      return res.status(404).json({ success: false, message: 'Image slot not found.' });
    }
    res.json({ success: true, data: reset, message: 'Restored default storefront artwork.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reset site image' });
  }
});

// DELETE /api/admin/site-images/:id (Resets custom upload cleanly to default artwork)
apiRouter.delete('/admin/site-images/:id', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const success = await db.adminDeleteSiteImage(req.params.id, req.user!);
    res.json({ success, message: success ? 'Custom image removed and default artwork restored.' : 'Image not found.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to reset site image' });
  }
});

// POST /api/admin/bookings/:id/alternative (Staff suggests alternative slot)
apiRouter.post('/admin/bookings/:id/alternative', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date, startTime, note } = req.body;
    if (!date || !startTime) {
      return res.status(400).json({ success: false, message: 'Alternative date and start time are required.' });
    }
    const booking = await db.adminSuggestAlternativeSlot(req.params.id, { date, startTime, note }, req.user!);
    res.json({ success: true, data: booking, message: 'Alternative slot suggested to customer.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to suggest alternative slot' });
  }
});

// POST /api/bookings/:id/accept-alternative (Authenticated customer owns booking)
apiRouter.post('/bookings/:id/accept-alternative', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    db.customerGetBookingById(req.params.id, req.customer!.phone);
    const booking = await db.customerRespondToAlternativeSlot(req.params.id, 'accept');
    res.json({ success: true, data: booking, message: 'Alternative slot accepted. Booking confirmed!' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to accept alternative slot' });
  }
});

// POST /api/bookings/:id/decline-alternative (Authenticated customer owns booking)
apiRouter.post('/bookings/:id/decline-alternative', requireCustomerAuth, async (req: CustomerAuthenticatedRequest, res: Response) => {
  try {
    db.customerGetBookingById(req.params.id, req.customer!.phone);
    const booking = await db.customerRespondToAlternativeSlot(req.params.id, 'decline');
    res.json({ success: true, data: booking, message: 'Alternative slot declined.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to decline alternative slot' });
  }
});

// GET /api/admin/whatsapp/config
apiRouter.get('/admin/whatsapp/config', requireAuth('MANAGE_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const cfg = db.adminGetWhatsAppConfigMasked();
    res.json({ success: true, data: cfg });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to load WhatsApp configuration.' });
  }
});

// PUT /api/admin/whatsapp/config
apiRouter.put('/admin/whatsapp/config', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateWhatsAppConfig(req.body, req.user!);
    res.json({ success: true, data: updated, message: 'WhatsApp configuration updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/admin/whatsapp/messages
apiRouter.get('/admin/whatsapp/messages', requireAuth('VIEW_BOOKINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { phone, limit } = req.query;
    const msgs = db.adminGetWhatsAppMessages(phone as string, limit ? parseInt(String(limit), 10) : undefined);
    res.json({ success: true, data: msgs });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/whatsapp/simulate (Restricted to authenticated administrators)
apiRouter.post('/whatsapp/simulate', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { phone = '+91 98765 43210', text, name = 'Simulated Customer' } = req.body;
    if (!text || !String(text).trim()) {
      return res.status(400).json({ success: false, message: 'Message text is required' });
    }
    const result = await db.whatsAppHandleIncomingMessage(phone, text, name);
    res.json({ success: true, data: result });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// GET /api/whatsapp/webhook (Meta verification handshake)
apiRouter.get('/whatsapp/webhook', (req: Request, res: Response) => {
  try {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];
    const config = db.adminGetWhatsAppConfig();

    const expectedBuf = Buffer.from(String(config.webhookVerifyToken || ''), 'utf8');
    const providedBuf = Buffer.from(String(token || ''), 'utf8');
    const tokenMatches =
      expectedBuf.length > 0 &&
      expectedBuf.length === providedBuf.length &&
      crypto.timingSafeEqual(expectedBuf, providedBuf);

    if (mode === 'subscribe' && tokenMatches) {
      return res.status(200).send(String(challenge || ''));
    }
    res.status(403).json({ success: false, message: 'Invalid verification token' });
  } catch {
    res.status(500).send('Error');
  }
});

// POST /api/whatsapp/webhook (Meta incoming message webhook with mandatory HMAC-SHA256 verification in production)
apiRouter.post('/whatsapp/webhook', webhookRateLimiter, async (req: Request, res: Response) => {
  try {
    const appSecret = process.env.WHATSAPP_APP_SECRET;
    const isProd = process.env.NODE_ENV === 'production';
    if (!appSecret || appSecret.trim().length === 0) {
      if (isProd) {
        db.recordSecurityEvent({
          severity: 'high',
          category: 'access_control',
          action: 'WEBHOOK_SECRET_MISSING',
          ipAddress: getClientIp(req),
          path: req.originalUrl,
          requestId: (req as any).requestId,
          summary: 'Rejected WhatsApp webhook in production because WHATSAPP_APP_SECRET is not configured.'
        });
        return res.status(503).json({
          success: false,
          code: 'WEBHOOK_SECRET_NOT_CONFIGURED',
          message: 'Webhook signature verification is not configured.'
        });
      }
    } else {
      const sigHeader = String(req.headers['x-hub-signature-256'] || '');
      const rawBuf: Buffer = (req as any).rawBody || Buffer.from(JSON.stringify(req.body || {}), 'utf8');
      const expectedSig = `sha256=${crypto.createHmac('sha256', appSecret).update(rawBuf).digest('hex')}`;
      const sigBuf = Buffer.from(sigHeader, 'utf8');
      const expBuf = Buffer.from(expectedSig, 'utf8');
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        db.recordSecurityEvent({
          severity: 'high',
          category: 'access_control',
          action: 'WEBHOOK_SIGNATURE_INVALID',
          ipAddress: getClientIp(req),
          path: req.originalUrl,
          requestId: (req as any).requestId,
          summary: 'Rejected WhatsApp webhook with invalid X-Hub-Signature-256.'
        });
        return res.status(403).send('Invalid signature');
      }
    }

    const body = req.body;
    if (body && body.object === 'whatsapp_business_account') {
      const entry = body.entry?.[0];
      const change = entry?.changes?.[0]?.value;
      const message = change?.messages?.[0];
      const contact = change?.contacts?.[0];

      if (message && message.type === 'text') {
        const fromPhone = message.from;
        const textBody = message.text?.body;
        const senderName = contact?.profile?.name;

        await db.whatsAppHandleIncomingMessage(fromPhone, textBody, senderName);
      }
      return res.status(200).send('EVENT_RECEIVED');
    }
    res.sendStatus(404);
  } catch (err: any) {
    console.error('WhatsApp webhook error:', err?.message || err);
    res.status(500).send('Webhook processing error');
  }
});

// ==========================================
// HERO VIDEO FRAME SEQUENCE (SCROLL SCRUBBER)
// ==========================================

const HERO_FRAMES_DIR = path.resolve(process.cwd(), 'data/hero-frames');
const MANIFEST_PATH = path.resolve(process.cwd(), 'data/hero-frames-manifest.json');

if (!fs.existsSync(HERO_FRAMES_DIR)) fs.mkdirSync(HERO_FRAMES_DIR, { recursive: true });

function scanForImageFiles(dir: string, rootBoundary: string, list: string[] = []): string[] {
  if (!fs.existsSync(dir)) return list;
  const entries = fs.readdirSync(dir);
  for (const entry of entries) {
    if (list.length >= 240) break;
    const full = path.resolve(dir, entry);
    // Strict Zip-Slip & symlink confinement check
    if (!full.startsWith(rootBoundary + path.sep)) continue;
    const stat = fs.lstatSync(full);
    if (stat.isSymbolicLink()) continue;
    if (stat.isDirectory()) {
      if (entry !== '__MACOSX' && entry !== '.git') {
        scanForImageFiles(full, rootBoundary, list);
      }
    } else if (stat.isFile() && /\.(jpe?g|png|webp|avif)$/i.test(entry)) {
      list.push(full);
    }
  }
  return list;
}

// GET /api/hero-sequence (Get all frames manifest)
apiRouter.get('/hero-sequence', (_req: Request, res: Response) => {
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      const data = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
      return res.json({ success: true, ...data });
    }

    const foundImages = scanForImageFiles(HERO_FRAMES_DIR, HERO_FRAMES_DIR);
    if (foundImages.length > 0) {
      foundImages.sort((a, b) => path.basename(a).localeCompare(path.basename(b), undefined, { numeric: true, sensitivity: 'base' }));
      const frames = foundImages.map((f) => `/hero-frames/${path.basename(f)}`);
      return res.json({ success: true, frameCount: frames.length, frames });
    }

    return res.json({ success: true, frameCount: 0, frames: [] });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to read hero frames' });
  }
});
// ==========================================
// ADVERTISING & MONETISATION ROUTES
// (Google AdSense + Direct Brand Sponsorships)
// ==========================================

const AD_CREATIVES_DIR = path.resolve(process.cwd(), 'data/ad-creatives');
if (!fs.existsSync(AD_CREATIVES_DIR)) {
  fs.mkdirSync(AD_CREATIVES_DIR, { recursive: true });
}

const adCreativeUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 } // 15 MB maximum — compressed losslessly on save
});

// GET /api/ads/public — Strictly public active ads & AdSense config (no financial data)
apiRouter.get('/ads/public', (_req: Request, res: Response) => {
  try {
    const payload = db.getPublicAds();
    res.json({ success: true, data: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load advertisements' });
  }
});

// POST /api/ads/track — Server-deduplicated impression & click tracking
apiRouter.post('/ads/track', adTrackRateLimiter, async (req: Request, res: Response) => {
  try {
    const { adId, eventType, placement, visitorKey } = req.body || {};
    if (!adId || (eventType !== 'impression' && eventType !== 'click')) {
      return res.status(400).json({ success: false, message: 'Invalid tracking payload' });
    }
    const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
    const safeVisitorKey = `${String(visitorKey || '').slice(0, 32)}_${crypto
      .createHash('sha256')
      .update(clientIp)
      .digest('hex')
      .slice(0, 12)}`;

    const result = await db.trackPublicAdEvent({
      adId: String(adId),
      eventType,
      placement: placement ? String(placement) : undefined,
      visitorKey: safeVisitorKey
    });

    res.json({ success: true, data: result });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to record ad event' });
  }
});

// GET /api/admin/ads/overview
apiRouter.get('/admin/ads/overview', requireAuth('MANAGE_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const overview = db.adminGetAdsOverview();
    res.json({ success: true, data: overview });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load advertising overview' });
  }
});

// PUT /api/admin/ads/config
apiRouter.put('/admin/ads/config', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const updated = await db.adminUpdateAdConfig(req.body || {}, req.user!);
    res.json({ success: true, data: updated, message: 'Advertising & AdSense configuration saved.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update advertising configuration' });
  }
});

// POST /api/admin/ads/campaigns
apiRouter.post('/admin/ads/campaigns', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id: _ignoredId, ...createPayload } = req.body || {};
    const campaign = await db.adminSaveAdCampaign(createPayload, req.user!);
    res.status(201).json({ success: true, data: campaign, message: 'Advertisement campaign created.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to create campaign' });
  }
});

// PUT /api/admin/ads/campaigns/:id
apiRouter.put('/admin/ads/campaigns/:id', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const campaign = await db.adminSaveAdCampaign({ ...(req.body || {}), id: req.params.id }, req.user!);
    res.json({ success: true, data: campaign, message: 'Advertisement campaign updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update campaign' });
  }
});

// PATCH /api/admin/ads/campaigns/:id/toggle
apiRouter.patch('/admin/ads/campaigns/:id/toggle', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { isActive } = req.body || {};
    const campaign = await db.adminToggleAdCampaign(req.params.id, Boolean(isActive), req.user!);
    res.json({
      success: true,
      data: campaign,
      message: campaign.isActive ? 'Campaign activated.' : 'Campaign paused.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update campaign status' });
  }
});

// DELETE /api/admin/ads/campaigns/:id
apiRouter.delete('/admin/ads/campaigns/:id', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    await db.adminDeleteAdCampaign(req.params.id, req.user!);
    res.json({ success: true, message: 'Advertisement campaign deleted.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to delete campaign' });
  }
});

// POST /api/admin/ads/upload-creative — Strict image-only upload with 100% lossless compression across all formats
apiRouter.post(
  '/admin/ads/upload-creative',
  requireAuth('MANAGE_SETTINGS'),
  (req: AuthenticatedRequest, res: Response, next) => {
    adCreativeUpload.single('file')(req, res, (err: any) => {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Creative file exceeds the 15 MB limit.'
            : err.message || 'Failed to process uploaded creative.';
        return res.status(400).json({ success: false, message });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        return res.status(400).json({
          success: false,
          message: 'Please choose a genuine image file (PNG, JPG, WebP, GIF, BMP, TIFF, or AVIF).'
        });
      }

      const processed = await processAndSaveLosslessImage({
        buffer: file.buffer,
        mode: 'auto',
        targetDir: AD_CREATIVES_DIR,
        urlPrefix: '/ad-creatives',
        filePrefix: 'creative',
        maxBytes: 15 * 1024 * 1024,
      });

      res.status(201).json({
        success: true,
        data: {
          url: processed.url,
          sizeBytes: processed.savedSizeBytes,
          originalSizeBytes: processed.originalSizeBytes,
          savingsPercent: processed.savingsPercent,
          outputFormat: processed.outputFormat,
          extension: processed.extension
        },
        message: `Creative saved losslessly (${processed.outputFormat.toUpperCase()}${processed.savingsPercent > 0 ? `, ${processed.savingsPercent}% smaller` : ''}).`
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        message: err.message || 'Only genuine image files (PNG, JPG, WebP, GIF, BMP, TIFF, AVIF) are accepted.'
      });
    }
  }
);

// POST /api/admin/ads/revenue
apiRouter.post('/admin/ads/revenue', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const record = await db.adminRecordAdRevenue(req.body || {}, req.user!);
    res.status(201).json({ success: true, data: record, message: 'Sponsorship revenue recorded.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to record sponsorship revenue' });
  }
});

// DELETE /api/admin/ads/revenue/:id
apiRouter.delete('/admin/ads/revenue/:id', requireAuth('MANAGE_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    await db.adminDeleteAdRevenue(req.params.id, req.user!);
    res.json({ success: true, message: 'Revenue entry removed.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to delete revenue entry' });
  }
});

// =========================================================================
// ENTERPRISE ERP & CA FINANCIAL MANAGEMENT API ROUTES
// =========================================================================

// --- CANCELLATION MANAGEMENT ---
apiRouter.get('/admin/cancellations', requireAuth('VIEW_BOOKINGS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const list = db.adminGetCancellationRequests();
    res.json({ success: true, data: list });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load cancellation requests' });
  }
});

apiRouter.post('/admin/cancellations/:id/review', requireAuth('CANCEL_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { decision, reviewNotes, refundAmount, refundMethod, refundReference } = req.body || {};
    if (decision !== 'approve' && decision !== 'reject') {
      return res.status(400).json({ success: false, message: 'Decision must be "approve" or "reject".' });
    }
    const booking = await db.adminReviewCancellationRequest(
      id,
      decision,
      {
        reviewNotes,
        refundAmount: refundAmount !== undefined && refundAmount !== '' ? Number(refundAmount) : 0,
        refundMethod: refundMethod === 'cash' ? 'cash' : refundMethod === 'bank' ? 'bank' : 'upi',
        refundReference
      },
      req.user!
    );
    res.json({
      success: true,
      data: booking,
      message: decision === 'approve' ? 'Cancellation approved and slot released.' : 'Cancellation request declined.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to process cancellation review' });
  }
});

// --- ADMIN EDIT / RESCHEDULE BOOKING ---
apiRouter.put('/admin/bookings/:id', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const booking = await db.adminUpdateBooking(req.params.id, req.body || {}, req.user!);
    res.json({ success: true, data: booking, message: 'Booking updated successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update booking' });
  }
});

// --- WAITLIST CONVERSION & EXPIRED CLEANUP ---
apiRouter.post('/admin/waitlist/:id/convert', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await db.adminConvertWaitlistToBooking(req.params.id, req.body || {}, req.user!);
    res.status(201).json({
      success: true,
      data: result,
      message: `Waitlist entry converted to booking ${result.booking.bookingCode}.`
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to convert waitlist entry' });
  }
});

apiRouter.delete('/admin/waitlist/expired', requireAuth('EDIT_BOOKING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await db.adminPurgeExpiredWaitlist(req.user!);
    res.json({
      success: true,
      data: result,
      message: result.removedCount > 0 ? `Removed ${result.removedCount} expired waitlist entries.` : 'No expired waitlist entries found.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to purge expired waitlist entries' });
  }
});

// --- PAYMENTS, REFUNDS & OTHER INCOME LEDGER ---
apiRouter.get('/admin/payments', requireAuth('VIEW_PAYMENTS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { dateFilter, fromDate, toDate, paymentMethod, paymentStatus, search } = req.query;
    const records = db.adminGetPayments({
      dateFilter: dateFilter ? String(dateFilter) : undefined,
      fromDate: fromDate ? String(fromDate) : undefined,
      toDate: toDate ? String(toDate) : undefined,
      paymentMethod: paymentMethod ? String(paymentMethod) : undefined,
      paymentStatus: paymentStatus ? String(paymentStatus) : undefined,
      search: search ? String(search) : undefined
    });
    res.json({ success: true, data: records });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load payments ledger' });
  }
});

apiRouter.post('/admin/payments/refund', requireAuth('MANAGE_PAYMENTS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { bookingId, refundAmount, paymentMethod, referenceNumber, reason } = req.body || {};
    if (!bookingId || !refundAmount || !reason) {
      return res.status(400).json({ success: false, message: 'Booking ID, refund amount, and reason are required.' });
    }
    const record = await db.adminRecordRefund(
      {
        bookingId: String(bookingId),
        refundAmount: Number(refundAmount),
        paymentMethod: paymentMethod === 'cash' ? 'cash' : paymentMethod === 'bank' ? 'bank' : 'upi',
        referenceNumber: referenceNumber ? String(referenceNumber) : undefined,
        reason: String(reason)
      },
      req.user!
    );
    res.status(201).json({ success: true, data: record, message: 'Refund recorded successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to record refund' });
  }
});

apiRouter.post('/admin/payments/other-income', requireAuth('MANAGE_PAYMENTS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { date, category, description, amount, paymentMethod, referenceNumber, customerName } = req.body || {};
    const record = await db.adminRecordOtherIncome(
      {
        date: date ? String(date) : undefined,
        category: category ? String(category) : 'Other Income',
        description: String(description || ''),
        amount: Number(amount),
        paymentMethod: paymentMethod === 'cash' ? 'cash' : paymentMethod === 'bank' ? 'bank' : 'upi',
        referenceNumber: referenceNumber ? String(referenceNumber) : undefined,
        customerName: customerName ? String(customerName) : undefined
      },
      req.user!
    );
    res.status(201).json({ success: true, data: record, message: 'Other income recorded successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to record other income' });
  }
});

// --- SECURE EXPENSE INVOICE / RECEIPT UPLOAD ---
const EXPENSE_INVOICES_DIR = path.resolve(process.cwd(), 'data/expense-invoices');
if (!fs.existsSync(EXPENSE_INVOICES_DIR)) {
  fs.mkdirSync(EXPENSE_INVOICES_DIR, { recursive: true });
}

const invoiceUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 } // 10 MB maximum per invoice/receipt
});

const getAuditMeta = (req: AuthenticatedRequest) => ({
  ipAddress: req.ip,
  deviceInfo: String(req.headers['user-agent'] || '').slice(0, 160)
});

apiRouter.post(
  '/admin/expenses/upload-invoice',
  requireAuth('CREATE_EXPENSE'),
  (req: AuthenticatedRequest, res: Response, next) => {
    invoiceUpload.single('file')(req, res, (err: any) => {
      if (err) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Invoice file exceeds the 10 MB limit.'
            : err.message || 'Failed to process uploaded invoice.';
        return res.status(400).json({ success: false, message });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        return res.status(400).json({
          success: false,
          message: 'Please select an invoice or receipt (PDF or any valid image format).'
        });
      }

      // Allow PDF receipts directly after magic-byte check
      if (file.buffer.subarray(0, 5).toString('ascii') === '%PDF-') {
        const safeFilename = `inv_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.pdf`;
        const destinationPath = path.resolve(EXPENSE_INVOICES_DIR, safeFilename);
        if (!destinationPath.startsWith(EXPENSE_INVOICES_DIR + path.sep)) {
          return res.status(400).json({ success: false, message: 'Invalid storage path.' });
        }
        await fs.promises.writeFile(destinationPath, file.buffer);
        return res.status(201).json({
          success: true,
          data: {
            url: `/api/admin/expenses/invoices/${safeFilename}`,
            filename: safeFilename,
            sizeBytes: file.size,
            extension: '.pdf'
          },
          message: 'PDF invoice uploaded securely.'
        });
      }

      // Any raster image receipt goes through 100% lossless size reduction
      const processed = await processAndSaveLosslessImage({
        buffer: file.buffer,
        mode: 'auto',
        targetDir: EXPENSE_INVOICES_DIR,
        urlPrefix: '/api/admin/expenses/invoices',
        filePrefix: 'inv',
        maxBytes: 10 * 1024 * 1024,
      });

      res.status(201).json({
        success: true,
        data: {
          url: processed.url,
          filename: processed.filename,
          sizeBytes: processed.savedSizeBytes,
          originalSizeBytes: processed.originalSizeBytes,
          savingsPercent: processed.savingsPercent,
          extension: processed.extension
        },
        message: 'Receipt image compressed losslessly and saved securely.'
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        message: err.message || 'Invalid file format. Only PDF or genuine image receipts are accepted.'
      });
    }
  }
);

apiRouter.get('/admin/expenses/invoices/:filename', requireAuth('VIEW_EXPENSES'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const filename = String(req.params.filename || '');
    if (!/^inv_[a-zA-Z0-9_-]+\.(png|jpg|webp|gif|avif|pdf)$/.test(filename)) {
      return res.status(400).json({ success: false, message: 'Invalid invoice filename.' });
    }
    const filePath = path.resolve(EXPENSE_INVOICES_DIR, filename);
    if (!filePath.startsWith(EXPENSE_INVOICES_DIR + path.sep) || !fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: 'Invoice file not found.' });
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.sendFile(filePath);
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to retrieve invoice' });
  }
});

// --- EXPENSES MANAGEMENT ---
apiRouter.get('/admin/expenses/categories', requireAuth('VIEW_EXPENSES'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json({ success: true, data: db.adminGetExpenseCategories() });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load expense categories' });
  }
});

apiRouter.post('/admin/expenses/categories', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { name } = req.body || {};
    const categories = await db.adminAddExpenseCategory(String(name || ''), req.user!, getAuditMeta(req));
    res.status(201).json({ success: true, data: categories, message: 'Expense category added.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to add expense category' });
  }
});

apiRouter.put('/admin/expenses/categories', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { oldName, newName } = req.body || {};
    const categories = await db.adminUpdateExpenseCategory(
      String(oldName || ''),
      String(newName || ''),
      req.user!,
      getAuditMeta(req)
    );
    res.json({ success: true, data: categories, message: 'Expense category updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update expense category' });
  }
});

apiRouter.patch('/admin/expenses/categories/toggle', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { name, isDisabled } = req.body || {};
    const categories = await db.adminToggleExpenseCategory(
      String(name || ''),
      Boolean(isDisabled),
      req.user!,
      getAuditMeta(req)
    );
    res.json({
      success: true,
      data: categories,
      message: Boolean(isDisabled) ? 'Expense category disabled.' : 'Expense category enabled.'
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to toggle expense category' });
  }
});

apiRouter.delete('/admin/expenses/categories', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const name = req.body?.name ?? req.query?.name;
    const reassignTo = req.body?.reassignTo ?? req.query?.reassignTo;
    const categories = await db.adminDeleteExpenseCategory(
      String(name || ''),
      { reassignTo: reassignTo ? String(reassignTo) : undefined },
      req.user!,
      getAuditMeta(req)
    );
    res.json({ success: true, data: categories, message: 'Expense category deleted.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to delete expense category' });
  }
});

apiRouter.get('/admin/expenses/dashboard', requireAuth('VIEW_EXPENSES'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const preset = req.query.preset ? String(req.query.preset) : 'this_month';
    const fromDate = req.query.fromDate ? String(req.query.fromDate) : undefined;
    const toDate = req.query.toDate ? String(req.query.toDate) : undefined;
    const summary = db.adminGetExpenseDashboard(preset, fromDate, toDate);
    res.json({ success: true, data: summary });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load expense dashboard' });
  }
});

apiRouter.get('/admin/expenses', requireAuth('VIEW_EXPENSES'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { dateFilter, preset, fromDate, toDate, category, paymentMethod, paymentStatus, vendor, staff, search, includeVoided } = req.query;
    const records = db.adminGetExpenses({
      dateFilter: dateFilter ? String(dateFilter) : undefined,
      preset: preset ? String(preset) : undefined,
      fromDate: fromDate ? String(fromDate) : undefined,
      toDate: toDate ? String(toDate) : undefined,
      category: category ? String(category) : undefined,
      paymentMethod: paymentMethod ? String(paymentMethod) : undefined,
      paymentStatus: paymentStatus ? String(paymentStatus) : undefined,
      vendor: vendor ? String(vendor) : undefined,
      staff: staff ? String(staff) : undefined,
      search: search ? String(search) : undefined,
      includeVoided: includeVoided === 'false' ? false : true
    });
    res.json({ success: true, data: records });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load expenses' });
  }
});

apiRouter.post('/admin/expenses', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const {
      date,
      time,
      title,
      category,
      description,
      amount,
      paymentMethod,
      paymentStatus,
      referenceNumber,
      vendorName,
      invoiceNumber,
      invoiceUrl,
      notes
    } = req.body || {};
    const record = await db.adminCreateExpense(
      {
        date: date ? String(date) : '',
        time: time ? String(time) : undefined,
        title: title ? String(title) : undefined,
        category: String(category || 'Miscellaneous Expenses'),
        description: String(description || title || ''),
        amount: Number(amount),
        paymentMethod: paymentMethod || 'Cash',
        paymentStatus: paymentStatus || 'paid',
        referenceNumber: referenceNumber ? String(referenceNumber) : undefined,
        vendorName: vendorName ? String(vendorName) : undefined,
        invoiceNumber: invoiceNumber ? String(invoiceNumber) : undefined,
        invoiceUrl: invoiceUrl ? String(invoiceUrl) : undefined,
        notes: notes ? String(notes) : undefined
      },
      req.user!,
      getAuditMeta(req)
    );
    res.status(201).json({ success: true, data: record, message: 'Expense recorded successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to record expense' });
  }
});

apiRouter.put('/admin/expenses/:id', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reason, ...updates } = req.body || {};
    const record = await db.adminUpdateExpense(
      req.params.id,
      {
        date: updates.date !== undefined ? String(updates.date) : undefined,
        time: updates.time !== undefined ? String(updates.time) : undefined,
        title: updates.title !== undefined ? String(updates.title) : undefined,
        category: updates.category !== undefined ? String(updates.category) : undefined,
        description: updates.description !== undefined ? String(updates.description) : undefined,
        amount: updates.amount !== undefined ? Number(updates.amount) : undefined,
        paymentMethod: updates.paymentMethod,
        paymentStatus: updates.paymentStatus,
        referenceNumber: updates.referenceNumber !== undefined ? String(updates.referenceNumber) : undefined,
        vendorName: updates.vendorName !== undefined ? String(updates.vendorName) : undefined,
        invoiceNumber: updates.invoiceNumber !== undefined ? String(updates.invoiceNumber) : undefined,
        invoiceUrl: updates.invoiceUrl !== undefined ? String(updates.invoiceUrl) : undefined,
        notes: updates.notes !== undefined ? String(updates.notes) : undefined
      },
      String(reason || ''),
      req.user!,
      getAuditMeta(req)
    );
    res.json({ success: true, data: record, message: 'Expense updated with audit trail.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update expense' });
  }
});

apiRouter.post('/admin/expenses/:id/void', requireAuth('VOID_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reason } = req.body || {};
    const record = await db.adminVoidExpense(req.params.id, String(reason || ''), req.user!, getAuditMeta(req));
    res.json({ success: true, data: record, message: 'Expense voided with audit trail.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to void expense' });
  }
});

// --- MONTHLY & RECURRING EXPENSES ---
apiRouter.get('/admin/recurring-expenses', requireAuth('VIEW_EXPENSES'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const month = req.query.month ? String(req.query.month) : undefined;
    const records = db.adminGetRecurringExpenses(month);
    res.json({ success: true, data: records });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load recurring bills' });
  }
});

apiRouter.post('/admin/recurring-expenses', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const record = await db.adminCreateRecurringExpense(
      {
        title: String(body.title || ''),
        category: String(body.category || 'Miscellaneous Expenses'),
        expectedAmount: Number(body.expectedAmount),
        vendorName: String(body.vendorName || ''),
        dueDayOfMonth: Number(body.dueDayOfMonth || 1),
        paymentMethod: body.paymentMethod || 'UPI',
        reminderDaysBefore: body.reminderDaysBefore !== undefined ? Number(body.reminderDaysBefore) : 5,
        notes: body.notes ? String(body.notes) : undefined
      },
      req.user!,
      getAuditMeta(req)
    );
    res.status(201).json({ success: true, data: record, message: 'Recurring expense schedule created.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to create recurring expense' });
  }
});

apiRouter.put('/admin/recurring-expenses/:id', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { reason, ...body } = req.body || {};
    const record = await db.adminUpdateRecurringExpense(
      req.params.id,
      {
        title: body.title !== undefined ? String(body.title) : undefined,
        category: body.category !== undefined ? String(body.category) : undefined,
        expectedAmount: body.expectedAmount !== undefined ? Number(body.expectedAmount) : undefined,
        vendorName: body.vendorName !== undefined ? String(body.vendorName) : undefined,
        dueDayOfMonth: body.dueDayOfMonth !== undefined ? Number(body.dueDayOfMonth) : undefined,
        paymentMethod: body.paymentMethod,
        reminderDaysBefore: body.reminderDaysBefore !== undefined ? Number(body.reminderDaysBefore) : undefined,
        notes: body.notes !== undefined ? String(body.notes) : undefined
      },
      String(reason || ''),
      req.user!,
      getAuditMeta(req)
    );
    res.json({ success: true, data: record, message: 'Recurring expense schedule updated.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update recurring expense' });
  }
});

apiRouter.patch('/admin/recurring-expenses/:id/toggle', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const record = await db.adminToggleRecurringExpense(req.params.id, Boolean(req.body?.isActive), req.user!, getAuditMeta(req));
    res.json({ success: true, data: record, message: record.isActive ? 'Recurring bill activated.' : 'Recurring bill paused.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update recurring bill status' });
  }
});

apiRouter.delete('/admin/recurring-expenses/:id', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const reason = req.body?.reason ? String(req.body.reason) : undefined;
    const result = await db.adminDeleteRecurringExpense(req.params.id, reason, req.user!, getAuditMeta(req));
    res.json({ success: true, data: result, message: 'Recurring bill schedule deleted.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to delete recurring bill' });
  }
});

apiRouter.post('/admin/recurring-expenses/:id/confirm-payment', requireAuth('CREATE_EXPENSE'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const body = req.body || {};
    const result = await db.adminConfirmRecurringExpensePayment(
      req.params.id,
      {
        month: String(body.month || ''),
        actualAmount: Number(body.actualAmount),
        paymentDate: String(body.paymentDate || ''),
        paymentTime: body.paymentTime ? String(body.paymentTime) : undefined,
        paymentMethod: body.paymentMethod || 'UPI',
        referenceNumber: body.referenceNumber ? String(body.referenceNumber) : undefined,
        invoiceNumber: body.invoiceNumber ? String(body.invoiceNumber) : undefined,
        invoiceUrl: body.invoiceUrl ? String(body.invoiceUrl) : undefined,
        notes: body.notes ? String(body.notes) : undefined
      },
      req.user!,
      getAuditMeta(req)
    );
    res.status(201).json({ success: true, data: result, message: 'Recurring bill payment confirmed and logged to expenses.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to confirm recurring bill payment' });
  }
});

// --- CA PROFIT & LOSS, FINANCIAL ANALYTICS & UNIFIED TRANSACTIONS ---
apiRouter.get('/admin/finance/pnl', requireAuth('VIEW_PNL'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const period = (req.query.period as any) || (req.query.preset as any) || 'this_month';
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const statement = db.adminGetProfitLossStatement(period, startDate, endDate);
    res.json({ success: true, data: statement });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to generate Profit & Loss statement' });
  }
});

apiRouter.get('/admin/finance/analytics', requireAuth('VIEW_PNL'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const preset = req.query.preset ? String(req.query.preset) : 'this_month';
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const payload = db.adminGetFinancialAnalytics(preset, startDate, endDate);
    res.json({ success: true, data: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to generate financial analytics' });
  }
});

apiRouter.get('/admin/finance/transactions', requireAuth('VIEW_PAYMENTS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const { preset, fromDate, toDate, type, category, paymentMethod, staff, status, search } = req.query;
    const records = db.adminGetUnifiedTransactions({
      preset: preset ? String(preset) : undefined,
      fromDate: fromDate ? String(fromDate) : undefined,
      toDate: toDate ? String(toDate) : undefined,
      type: type ? String(type) : undefined,
      category: category ? String(category) : undefined,
      paymentMethod: paymentMethod ? String(paymentMethod) : undefined,
      staff: staff ? String(staff) : undefined,
      status: status ? String(status) : undefined,
      search: search ? String(search) : undefined
    });
    res.json({ success: true, data: records });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load unified transactions' });
  }
});

// --- AUTOMATED BUSINESS FINANCIAL ANALYSIS & VERSIONED FINANCIAL HISTORY ---
apiRouter.get('/admin/finance/business-analysis', requireAuth('VIEW_PNL'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const preset = req.query.preset ? String(req.query.preset) : 'this_month';
    const startDate = req.query.startDate ? String(req.query.startDate) : undefined;
    const endDate = req.query.endDate ? String(req.query.endDate) : undefined;
    const actorName = req.user?.fullName || req.user?.name || req.user?.username || 'Administrator';
    const payload = db.adminGetBusinessFinancialAnalysis(preset, startDate, endDate, actorName);
    res.json({ success: true, data: payload });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to run business financial analysis' });
  }
});

apiRouter.get('/admin/finance/snapshots', requireAuth('VIEW_PNL'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const periodType = (req.query.periodType ? String(req.query.periodType) : 'all') as any;
    const includeSuperseded = String(req.query.includeSuperseded || 'false') === 'true';
    const snapshots = db.adminGetFinancialPeriodSnapshots(periodType, includeSuperseded);
    res.json({ success: true, data: snapshots });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load financial history snapshots' });
  }
});

apiRouter.post('/admin/finance/snapshots/recalculate', requireAuth('VIEW_PNL'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ success: false, message: 'Unauthorized' });
      return;
    }
    const { preset, startDate, endDate, periodType, periodKey, reason } = req.body || {};
    const snapshot = await db.adminRecalculateFinancialSnapshot(
      {
        preset,
        startDate,
        endDate,
        periodType,
        periodKey,
        reason: typeof reason === 'string' ? reason : ''
      },
      req.user,
      {
        ipAddress: req.ip || req.socket?.remoteAddress,
        deviceInfo: req.headers['user-agent'] ? String(req.headers['user-agent']).slice(0, 160) : undefined
      }
    );
    res.json({ success: true, data: snapshot });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to recalculate financial snapshot' });
  }
});

// --- INVENTORY & STOCK LEDGER ---
apiRouter.get('/admin/inventory', requireAuth('VIEW_INVENTORY'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    const dashboard = db.adminGetInventoryDashboard();
    res.json({ success: true, data: dashboard });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load inventory' });
  }
});

apiRouter.get('/admin/inventory/movements', requireAuth('VIEW_INVENTORY'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const productId = req.query.productId ? String(req.query.productId) : undefined;
    const movements = db.adminGetStockMovements(productId);
    res.json({ success: true, data: movements });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load stock movements' });
  }
});

apiRouter.post('/admin/inventory/adjust', requireAuth('ADJUST_STOCK'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const { productId, movementType, quantity, reason, logPurchaseExpense, purchaseAmount, paymentMethod } = req.body || {};
    if (!productId || !movementType || !quantity || !reason) {
      return res.status(400).json({ success: false, message: 'Product, movement type, quantity, and reason are required.' });
    }
    const movement = await db.adminAdjustStock(
      {
        productId: String(productId),
        movementType,
        quantity: Number(quantity),
        reason: String(reason)
      },
      req.user!
    );

    if (logPurchaseExpense && movementType === 'Stock Added' && Number(purchaseAmount) > 0) {
      await db.adminCreateExpense(
        {
          date: '',
          category: 'Snacks Purchase',
          description: `Inventory Restock: ${movement.productName} (+${movement.quantity})`,
          amount: Number(purchaseAmount),
          paymentMethod: paymentMethod || 'Cash',
          notes: `Linked to stock movement ${movement.id}`
        },
        req.user!
      );
    }

    res.status(201).json({ success: true, data: movement, message: 'Stock adjusted successfully.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to adjust stock' });
  }
});

// --- OFFERS & DISCOUNTS ---
apiRouter.get('/offers', (_req: Request, res: Response) => {
  try {
    res.json({ success: true, data: db.getPublicOffers() });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load offers' });
  }
});

apiRouter.post('/offers/validate', promoRateLimiter, (req: Request, res: Response) => {
  try {
    const { code, bookingAmount, experienceId } = req.body || {};
    if (!code) return res.status(400).json({ success: false, message: 'Enter an offer code.' });
    const result = db.validateOfferCodeInternal(
      String(code),
      Number(bookingAmount || 0),
      experienceId ? String(experienceId) : undefined
    );
    if (!result.valid) {
      return res.status(400).json({ success: false, message: result.message || 'Invalid offer code.' });
    }
    res.json({
      success: true,
      data: {
        code: result.offer!.code,
        title: result.offer!.title,
        discountType: result.offer!.discountType,
        discountValue: result.offer!.discountValue,
        discountAmount: result.discountAmount
      }
    });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to validate offer code' });
  }
});

apiRouter.get('/admin/offers', requireAuth('MANAGE_PRICING'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json({ success: true, data: db.adminGetOffers() });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load offers' });
  }
});

apiRouter.post('/admin/offers', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const offer = await db.adminCreateOffer(req.body || {}, req.user!);
    res.status(201).json({ success: true, data: offer, message: `Offer ${offer.code} created.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to create offer' });
  }
});

apiRouter.put('/admin/offers/:id', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const offer = await db.adminUpdateOffer(req.params.id, req.body || {}, req.user!);
    res.json({ success: true, data: offer, message: `Offer ${offer.code} updated.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to update offer' });
  }
});

apiRouter.patch('/admin/offers/:id/toggle', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const offer = await db.adminToggleOffer(req.params.id, Boolean(req.body?.isActive), req.user!);
    res.json({ success: true, data: offer, message: `Offer ${offer.code} ${offer.isActive ? 'activated' : 'paused'}.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to toggle offer' });
  }
});

apiRouter.delete('/admin/offers/:id', requireAuth('MANAGE_PRICING'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    await db.adminDeleteOffer(req.params.id, req.user!);
    res.json({ success: true, message: 'Offer archived and moved to history.' });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to archive offer' });
  }
});

// =========================================================================
// ADMIN SECURITY MONITORING, SESSION CONTROL & BACKUP API ROUTES
// =========================================================================

apiRouter.get('/admin/security/monitor', requireAuth('VIEW_AUDIT_LOG'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const overview = db.adminGetSecurityMonitoringOverview(req.adminToken);
    res.json({ success: true, data: overview });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to load security overview.' });
  }
});

apiRouter.post(
  '/admin/security/sessions/:sessionId/revoke',
  requireAuth('MANAGE_SECURITY_SETTINGS'),
  (req: AuthenticatedRequest, res: Response) => {
    try {
      const revoked = db.adminRevokeSessionById(req.params.sessionId, req.user!);
      if (!revoked) {
        return res.status(404).json({ success: false, message: 'Active session not found or already expired.' });
      }
      res.json({ success: true, message: 'Session terminated immediately.' });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Failed to revoke session.' });
    }
  }
);

apiRouter.get('/admin/security/backups', requireAuth('MANAGE_SECURITY_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  try {
    res.json({ success: true, data: db.adminListBackups() });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to list database backups.' });
  }
});

apiRouter.post('/admin/security/backups', requireAuth('MANAGE_SECURITY_SETTINGS'), async (req: AuthenticatedRequest, res: Response) => {
  try {
    const reason = req.body?.reason ? String(req.body.reason) : 'Manual Security Snapshot';
    const entry = await db.adminCreateBackup(reason, req.user!);
    res.status(201).json({ success: true, data: entry, message: `Verified backup ${entry.fileName} created.` });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Failed to create database backup.' });
  }
});

apiRouter.post('/admin/security/backups/:id/verify', requireAuth('MANAGE_SECURITY_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = db.adminVerifyBackup(req.params.id, req.user!);
    res.json({ success: true, data: result, message: result.message });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Backup integrity check failed.' });
  }
});

apiRouter.post('/admin/security/backups/:id/test-restore', requireAuth('MANAGE_SECURITY_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  try {
    const result = db.adminTestRestoreBackup(req.params.id, req.user!);
    res.json({ success: true, data: result, message: result.message });
  } catch (err: any) {
    res.status(400).json({ success: false, message: err.message || 'Restore dry-run failed.' });
  }
});

apiRouter.get('/supabase/health', requireAuth('MANAGE_SETTINGS'), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const status = await inspectSupabaseHealth();
    res.json({ success: true, data: status });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to inspect Supabase connection.' });
  }
});

// Read-only todos connection-check endpoint (always enforces RLS via publishable client)
apiRouter.get('/supabase/todos', async (_req: Request, res: Response) => {
  try {
    const client = getSupabasePublicClient();
    if (!client) {
      return res.status(503).json({
        success: false,
        message: 'Supabase public client is not configured.',
      });
    }
    const { data, error } = await client.from('todos').select('id, title, is_complete, created_at').limit(10);
    if (error) {
      return res.status(404).json({
        success: false,
        code: error.code,
        message: error.message || 'Table public.todos is not created yet.',
      });
    }
    res.json({ success: true, data: data || [] });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to query todos table.' });
  }
});

// Admin-only endpoint to initialize permanent lossless image Storage bucket on demand
apiRouter.post('/admin/supabase/storage/init', requireAuth('MANAGE_SETTINGS'), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const result = await ensureNitroSiteImagesBucket();
    res.status(result.ok ? 200 : 400).json({
      success: result.ok,
      data: result,
      message: result.message,
    });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to initialize Supabase Storage bucket.' });
  }
});

// Admin-only exact row counts across synced Supabase tables (prevents schema/metric enumeration)
apiRouter.get('/supabase/table-counts', requireAuth('MANAGE_SETTINGS'), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const counts = await getSupabaseTableCounts();
    res.json({ success: true, data: counts });
  } catch {
    res.status(500).json({ success: false, message: 'Failed to fetch table counts.' });
  }
});

// Admin-only manual full sync of app data into Supabase Postgres tables
apiRouter.post('/admin/supabase/sync', requireAuth('MANAGE_SETTINGS'), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const summary = await db.syncToSupabaseNow();
    res.status(summary.ok ? 200 : 500).json({
      success: summary.ok,
      data: summary,
      message: summary.ok
        ? 'All Nitro Station tables synced to Supabase successfully.'
        : 'Supabase sync completed with partial errors.',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to sync data to Supabase.' });
  }
});

// Admin-only manual restore of persisted app data from Supabase Postgres tables
apiRouter.post('/admin/supabase/restore', requireAuth('MANAGE_SETTINGS'), async (_req: AuthenticatedRequest, res: Response) => {
  try {
    const summary = await db.restoreFromSupabaseNow();
    res.status(summary.ok ? 200 : 500).json({
      success: summary.ok,
      data: summary,
      message: summary.ok
        ? 'App data restored from Supabase successfully.'
        : 'Supabase restore completed with partial errors.',
    });
  } catch (err: any) {
    res.status(500).json({ success: false, message: err.message || 'Failed to restore data from Supabase.' });
  }
});

// ==========================================
// STRICT SECURE FILE UPLOAD VAULT (JPG & PNG ONLY, <= 5 MB, OUTSIDE WEB ROOT)
// ==========================================

const strictSecureUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SECURE_UPLOAD_BYTES,
    files: 1,
    fields: 4,
  },
});

// POST /api/admin/secure-uploads
apiRouter.post(
  '/admin/secure-uploads',
  requireAuth('MANAGE_SETTINGS'),
  (req: AuthenticatedRequest, res: Response, next) => {
    strictSecureUpload.single('file')(req, res, (err: any) => {
      if (err) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(413).json({
            success: false,
            code: 'FILE_TOO_LARGE',
            message: 'File exceeds the 5 MB maximum upload limit and was rejected before saving.',
          });
        }
        return res.status(400).json({
          success: false,
          code: 'UPLOAD_ERROR',
          message: err.message || 'Unable to read uploaded file.',
        });
      }
      next();
    });
  },
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const file = req.file;
      if (!file || !file.buffer) {
        return res.status(400).json({
          success: false,
          code: 'MISSING_FILE',
          message: 'Please choose a JPG or PNG image file to upload.',
        });
      }

      const saved = await validateAndSaveSecureUpload(
        file.buffer,
        req.user?.username || req.user?.name || req.user?.id || 'admin'
      );

      res.status(201).json({
        success: true,
        data: {
          id: saved.id,
          format: saved.format,
          mimeType: saved.mimeType,
          sizeBytes: saved.sizeBytes,
          width: saved.width,
          height: saved.height,
          uploadedAt: saved.uploadedAt,
          uploadedBy: saved.uploadedBy,
        },
        message: `Uploaded securely as ${saved.format.toUpperCase()} (${Math.round(saved.sizeBytes / 1024)} KB) outside the web root.`,
      });
    } catch (err: any) {
      res.status(400).json({
        success: false,
        code: 'INVALID_IMAGE',
        message: err.message || 'Only genuine JPG and PNG files under 5 MB are allowed.',
      });
    }
  }
);

// GET /api/admin/secure-uploads — list stored private uploads (no disk paths exposed)
apiRouter.get('/admin/secure-uploads', requireAuth('MANAGE_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  const list = listSecureUploads().map((r) => ({
    id: r.id,
    format: r.format,
    mimeType: r.mimeType,
    sizeBytes: r.sizeBytes,
    width: r.width,
    height: r.height,
    uploadedAt: r.uploadedAt,
    uploadedBy: r.uploadedBy,
  }));
  res.json({ success: true, data: list });
});

// GET /api/admin/secure-uploads/:id — authenticated non-executing download/preview
apiRouter.get('/admin/secure-uploads/:id', requireAuth('MANAGE_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  const entry = readSecureUploadFile(String(req.params.id || ''));
  if (!entry) {
    return res.status(404).json({ success: false, message: 'Uploaded file not found.' });
  }
  res.setHeader('Content-Type', entry.record.mimeType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader(
    'Content-Disposition',
    `inline; filename="${entry.record.id}.${entry.record.format}"`
  );
  res.send(entry.buffer);
});

// DELETE /api/admin/secure-uploads/:id
apiRouter.delete('/admin/secure-uploads/:id', requireAuth('MANAGE_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  const removed = deleteSecureUpload(String(req.params.id || ''));
  if (!removed) {
    return res.status(404).json({ success: false, message: 'Uploaded file not found.' });
  }
  res.json({ success: true, message: 'Secure upload deleted permanently.' });
});

// ==========================================
// PRIVACY, CONTACT, DATA DELETION & UNSUBSCRIBE COMPLIANCE ROUTES
// ==========================================

const contactLimiter = createRateLimiter({
  bucket: 'public_contact',
  windowMs: 15 * 60 * 1000,
  maxRequests: 6,
  message: 'Too many contact messages sent. Please try again in a few minutes.',
});

const deletionLimiter = createRateLimiter({
  bucket: 'public_data_deletion',
  windowMs: 60 * 60 * 1000,
  maxRequests: 5,
  message: 'Too many deletion requests submitted. Please wait before submitting another request.',
});

const unsubscribeLimiter = createRateLimiter({
  bucket: 'public_unsubscribe',
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  message: 'Too many unsubscribe attempts. Please try again shortly.',
});

// POST /api/contact — minimal contact inquiry (Name, Phone/Email, Message, Age Consent)
apiRouter.post('/contact', contactLimiter, async (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const contact = String(req.body?.contact || '').trim();
  const message = String(req.body?.message || '').trim();
  const ageConsentConfirmed = req.body?.ageConsentConfirmed === true;

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ success: false, message: 'Please enter your name (2–100 characters).' });
  }
  if (contact.length < 5 || contact.length > 120) {
    return res.status(400).json({ success: false, message: 'Please enter a valid phone number or email address.' });
  }
  if (message.length < 5 || message.length > 1500) {
    return res.status(400).json({ success: false, message: 'Please enter a short message (5–1500 characters).' });
  }
  if (!ageConsentConfirmed) {
    return res.status(400).json({
      success: false,
      message: 'Please confirm you are 18+ or have parent/guardian consent before submitting.',
    });
  }

  const saved = addContactInquiry({ name, contact, message, ageConsentConfirmed });

  // Notify all admins immediately (bell badge + activity feed + live realtime alert)
  try {
    const snippet = message.length > 220 ? `${message.slice(0, 217)}…` : message;
    await db.createNotification({
      recipientUserId: 'ALL_ADMINS',
      type: 'customer_message',
      title: `New Customer Message from ${saved.name}`,
      message: `Contact: ${saved.contact}\n${snippet}`,
      relatedRecordId: saved.id,
      relatedRecordType: 'inquiry',
      channel: 'in_app',
      priority: 'important',
      idempotencyKey: `contact_msg_${saved.id}`,
      meta: {
        inquiryId: saved.id,
        senderName: saved.name,
        senderContact: saved.contact,
        preview: snippet,
      },
    });
  } catch (notifErr) {
    console.error('[Contact] Failed to create admin notification:', notifErr);
  }

  res.status(201).json({
    success: true,
    data: { id: saved.id, createdAt: saved.createdAt },
    message: 'Message received. Our Hubballi desk will reply shortly.',
  });
});

// POST /api/privacy/data-deletion-request — self-service data erasure ticket
apiRouter.post('/privacy/data-deletion-request', deletionLimiter, async (req: Request, res: Response) => {
  const name = String(req.body?.name || '').trim();
  const contact = String(req.body?.contact || '').trim();
  const reason = String(req.body?.reason || '').trim();
  const confirmErase = req.body?.confirmErase === true;

  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ success: false, message: 'Please enter your full name.' });
  }
  if (contact.length < 5 || contact.length > 120) {
    return res.status(400).json({
      success: false,
      message: 'Please enter the phone number or email associated with your data.',
    });
  }
  if (!confirmErase) {
    return res.status(400).json({
      success: false,
      message: 'Please tick the confirmation box to request permanent data deletion.',
    });
  }

  const saved = addDataDeletionRequest({
    name,
    contact,
    reason: reason || 'Customer requested erasure of personal data.',
  });

  // Notify all admins immediately for DPDP/privacy compliance SLA tracking
  try {
    await db.createNotification({
      recipientUserId: 'ALL_ADMINS',
      type: 'privacy_request',
      title: `Data Deletion Request (${saved.ticketCode})`,
      message: `From: ${saved.name} (${saved.contact})\nReason: ${saved.reason}`,
      relatedRecordId: saved.ticketCode,
      relatedRecordType: 'privacy',
      channel: 'in_app',
      priority: 'critical',
      idempotencyKey: `privacy_del_${saved.id}`,
      meta: {
        requestId: saved.id,
        ticketCode: saved.ticketCode,
        senderName: saved.name,
        senderContact: saved.contact,
      },
    });
  } catch (notifErr) {
    console.error('[Privacy] Failed to create admin notification:', notifErr);
  }

  res.status(201).json({
    success: true,
    data: { ticketCode: saved.ticketCode, requestedAt: saved.requestedAt, status: saved.status },
    message: `Data deletion request logged (${saved.ticketCode}). We process verified requests within 7 business days.`,
  });
});

// GET & POST /api/unsubscribe — RFC 8058 one-click & browser link unsubscribe
function renderUnsubscribePage(ok: boolean, message: string): string {
  const safeMsg = message
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Email preferences — The Nitro Station</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:#0a0f1d;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif}
    main{max-width:440px;width:100%;background:#111827;border:1px solid #263147;border-radius:16px;padding:28px}
    h1{margin:0 0 10px;font-size:20px;color:${ok ? '#facc15' : '#fda4af'}}
    p{margin:0 0 18px;font-size:14px;line-height:1.6;color:#cbd5e1}
    a{display:inline-block;padding:10px 18px;border-radius:999px;background:#facc15;color:#0a0f1d;text-decoration:none;font-weight:600;font-size:14px}
  </style>
</head>
<body>
  <main>
    <h1>${ok ? 'You have been unsubscribed' : 'Invalid unsubscribe link'}</h1>
    <p>${safeMsg}</p>
    <a href="/">Return to The Nitro Station</a>
  </main>
</body>
</html>`;
}

apiRouter.get('/unsubscribe', unsubscribeLimiter, (req: Request, res: Response) => {
  const token = String(req.query?.token || '');
  const email = verifyUnsubscribeToken(token);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'no-store');
  if (!email) {
    return res
      .status(400)
      .type('html')
      .send(renderUnsubscribePage(false, 'This unsubscribe link is invalid or expired. Please contact our desk for manual removal.'));
  }
  recordEmailUnsubscribe(email, 'link');
  return res
    .status(200)
    .type('html')
    .send(renderUnsubscribePage(true, 'Your email address has been removed from future promotional messages from The Nitro Station – Gaming Adda. Essential booking receipts are unaffected.'));
});

apiRouter.post('/unsubscribe', unsubscribeLimiter, (req: Request, res: Response) => {
  const token = String(req.query?.token || req.body?.token || '');
  const email = verifyUnsubscribeToken(token);
  if (!email) {
    return res.status(400).json({ success: false, message: 'Invalid or expired unsubscribe token.' });
  }
  recordEmailUnsubscribe(email, 'one_click');
  return res.status(200).json({ success: true, message: 'Unsubscribed successfully.' });
});

// Admin privacy & deletion request management (RBAC protected)
apiRouter.get('/admin/privacy-requests', requireAuth('MANAGE_SETTINGS'), (_req: AuthenticatedRequest, res: Response) => {
  res.json({ success: true, data: getPrivacyComplianceSnapshot() });
});

apiRouter.patch('/admin/privacy-requests/:id', requireAuth('MANAGE_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  const allowed = new Set(['pending', 'processing', 'completed', 'declined']);
  const nextStatus = String(req.body?.status || '').trim();
  if (!allowed.has(nextStatus)) {
    return res.status(400).json({ success: false, message: 'Invalid status value.' });
  }
  const updated = updateDeletionRequestStatus(
    String(req.params.id || ''),
    nextStatus as 'pending' | 'processing' | 'completed' | 'declined'
  );
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Deletion request not found.' });
  }
  res.json({ success: true, data: updated });
});

apiRouter.patch('/admin/contact-inquiries/:id', requireAuth('MANAGE_SETTINGS'), (req: AuthenticatedRequest, res: Response) => {
  const allowed = new Set(['open', 'resolved']);
  const nextStatus = String(req.body?.status || '').trim();
  if (!allowed.has(nextStatus)) {
    return res.status(400).json({ success: false, message: 'Invalid inquiry status value.' });
  }
  const updated = updateContactInquiryStatus(
    String(req.params.id || ''),
    nextStatus as 'open' | 'resolved'
  );
  if (!updated) {
    return res.status(404).json({ success: false, message: 'Contact inquiry not found.' });
  }
  res.json({ success: true, data: updated });
});




