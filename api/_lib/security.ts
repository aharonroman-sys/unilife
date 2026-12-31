import type { IncomingMessage, ServerResponse } from 'node:http';

const ALLOWED_ORIGIN_PATTERNS = [
  /^https:\/\/unilife-[a-z0-9-]+\.vercel\.app$/i,
  /^https:\/\/unilife\.vercel\.app$/i,
  /^http:\/\/localhost(:\d+)?$/i,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/i,
];

function getConfiguredAppOrigin(): string | null {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

export function resolveAllowedCorsOrigin(req: IncomingMessage): string | null {
  const reqOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (!reqOrigin) return null;

  const configured = getConfiguredAppOrigin();
  if (configured && reqOrigin === configured) {
    return reqOrigin;
  }

  for (const pattern of ALLOWED_ORIGIN_PATTERNS) {
    if (pattern.test(reqOrigin)) {
      return reqOrigin;
    }
  }

  return null;
}

export function applyApiSecurityHeaders(
  req: IncomingMessage,
  res: ServerResponse,
  methods = 'POST, OPTIONS'
): void {
  const allowedOrigin = resolveAllowedCorsOrigin(req);
  if (allowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cache-Control', 'no-store');
}

/**
 * Authoritatively detects whether the server is running in live/production payment mode.
 * Fixes rk_live_ / pk_live_ / VERCEL_ENV=production mismatch so simulated test bypasses
 * can NEVER execute on production or live Stripe keys.
 */
export function isLivePaymentEnvironment(): boolean {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  const pubKey = process.env.VITE_STRIPE_PUBLISHABLE_KEY?.trim() || '';
  const gpayEnv = process.env.GOOGLE_PAY_ENVIRONMENT?.trim().toUpperCase() || '';
  const vercelEnv = process.env.VERCEL_ENV?.trim().toLowerCase() || '';

  return (
    /^(sk|rk)_live_/.test(secretKey) ||
    pubKey.startsWith('pk_live_') ||
    gpayEnv === 'PRODUCTION' ||
    vercelEnv === 'production'
  );
}

interface RateBucket {
  count: number;
  resetAt: number;
}

const rateBuckets = new Map<string, RateBucket>();

function extractClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket?.remoteAddress || 'unknown').slice(0, 64);
}

export function checkApiRateLimit(
  req: IncomingMessage,
  bucketName: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const key = `${bucketName}:${extractClientIp(req)}`;

  if (rateBuckets.size > 2000) {
    for (const [k, v] of rateBuckets.entries()) {
      if (v.resetAt <= now) rateBuckets.delete(k);
    }
  }

  const existing = rateBuckets.get(key);
  if (!existing || existing.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (existing.count >= maxRequests) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
