import { Request, Response, NextFunction } from 'express';

export interface RateLimitOptions {
  bucket: string;
  windowMs: number;
  maxRequests: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
  onLimitExceeded?: (info: { bucket: string; key: string; ip: string; path: string; count: number }) => void;
}

interface BucketEntry {
  count: number;
  resetAt: number;
}

export interface RateLimitHitResult {
  count: number;
  resetAt: number;
}

/**
 * Shared rate-limit store interface so deployments running multiple server
 * instances can swap in a Redis-backed implementation without changing routes.
 */
export interface RateLimitStore {
  hit(fullKey: string, windowMs: number): RateLimitHitResult;
  getStats(): { activeKeys: number; maxKeys: number; backend: string };
}

const MAX_BUCKETS = 25_000;

class InMemoryRateLimiterStore implements RateLimitStore {
  private buckets: Map<string, BucketEntry> = new Map();
  private cleanupTimer: NodeJS.Timeout;

  constructor() {
    this.cleanupTimer = setInterval(() => {
      this.pruneExpired();
    }, 60_000);
    if (typeof this.cleanupTimer.unref === 'function') {
      this.cleanupTimer.unref();
    }
  }

  private pruneExpired(now = Date.now()): void {
    for (const [k, entry] of this.buckets.entries()) {
      if (entry.resetAt <= now) {
        this.buckets.delete(k);
      }
    }
  }

  public hit(fullKey: string, windowMs: number): RateLimitHitResult {
    const now = Date.now();
    const existing = this.buckets.get(fullKey);
    if (!existing || existing.resetAt <= now) {
      if (this.buckets.size >= MAX_BUCKETS) {
        this.pruneExpired(now);
        // If still full under a flood, evict oldest entries (Map preserves insertion order)
        if (this.buckets.size >= MAX_BUCKETS) {
          const toDrop = Math.max(1, Math.floor(MAX_BUCKETS * 0.05));
          let dropped = 0;
          for (const key of this.buckets.keys()) {
            this.buckets.delete(key);
            dropped += 1;
            if (dropped >= toDrop) break;
          }
        }
      }
      const fresh = { count: 1, resetAt: now + windowMs };
      this.buckets.set(fullKey, fresh);
      return fresh;
    }
    existing.count += 1;
    return existing;
  }

  public getStats(): { activeKeys: number; maxKeys: number; backend: string } {
    return {
      activeKeys: this.buckets.size,
      maxKeys: MAX_BUCKETS,
      backend: process.env.REDIS_URL ? 'memory-fallback (redis-ready)' : 'memory'
    };
  }
}

export const rateLimitStore: RateLimitStore = new InMemoryRateLimiterStore();

/**
 * Computes progressive backoff delay (in ms) for repeated failed auth attempts.
 * Caps at 2500ms so legitimate requests never hang the Node event loop or exceed HTTP timeouts.
 */
export function getProgressiveDelayMs(failureCount: number): number {
  if (failureCount <= 1) return 0;
  return Math.min(2500, (failureCount - 1) * 350);
}

/**
 * Uses Express's proxy-aware req.ip (respecting `app.set('trust proxy', 1)`)
 * instead of trusting a client-spoofable leftmost X-Forwarded-For value.
 */
export function extractClientIp(req: Request): string {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(ip).replace(/^::ffff:/, '');
}

export function createRateLimiter(options: RateLimitOptions) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = extractClientIp(req);
    const customKey = options.keyGenerator ? options.keyGenerator(req) : ip;
    const fullKey = `${options.bucket}:${customKey}`;
    const { count, resetAt } = rateLimitStore.hit(fullKey, options.windowMs);

    const remaining = Math.max(0, options.maxRequests - count);
    res.setHeader('X-RateLimit-Limit', String(options.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(resetAt / 1000)));

    if (count > options.maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((resetAt - Date.now()) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      options.onLimitExceeded?.({
        bucket: options.bucket,
        key: customKey,
        ip,
        path: req.originalUrl || req.path,
        count
      });
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMIT_EXCEEDED',
        message:
          options.message ||
          `Too many requests. Please wait ${retryAfterSec} seconds before trying again.`
      });
    }

    next();
  };
}
