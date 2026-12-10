import crypto from 'node:crypto';
import process from 'node:process';

const MAX_BODY_BYTES = 64 * 1024;
const HMAC_REPLAY_WINDOW_SEC = 300;

export function applySecurityHeaders(res, origin, allowedOrigins) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

  if (origin && allowedOrigins.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, Idempotency-Key, X-Payment-Timestamp, X-Payment-Signature'
    );
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  }
}

export function extractClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

/**
 * Bounded sliding-window rate limiter to protect payment endpoints from abuse.
 */
export class SlidingWindowRateLimiter {
  constructor({ windowMs = 60_000, maxRequests = 60, maxBuckets = 5000 } = {}) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.maxBuckets = maxBuckets;
    this.buckets = new Map();
  }

  check(key) {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    let timestamps = this.buckets.get(key) || [];
    timestamps = timestamps.filter((ts) => ts > cutoff);

    if (timestamps.length >= this.maxRequests) {
      this.buckets.set(key, timestamps);
      const retryAfterSec = Math.max(1, Math.ceil((timestamps[0] + this.windowMs - now) / 1000));
      return { allowed: false, remaining: 0, retryAfterSec };
    }

    timestamps.push(now);
    if (!this.buckets.has(key) && this.buckets.size >= this.maxBuckets) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey !== undefined) this.buckets.delete(oldestKey);
    }
    this.buckets.set(key, timestamps);
    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterSec: 0,
    };
  }
}

export function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const digestA = crypto.createHash('sha256').update(a).digest();
  const digestB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

export function signPaymentRequest({ method, path, timestampSec, bodyRaw, secret }) {
  const payload = `${method.toUpperCase()}:${path}:${timestampSec}:${bodyRaw}`;
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyHmacAuth({ req, path, bodyRaw }) {
  const secret = process.env.PAYMENT_HMAC_SECRET?.trim();
  if (!secret) {
    return { ok: false, status: 503, error: 'PAYMENT_HMAC_SECRET is not configured.' };
  }

  const tsHeader = req.headers['x-payment-timestamp'];
  const sigHeader = req.headers['x-payment-signature'];
  const timestampSec = Number(typeof tsHeader === 'string' ? tsHeader : '');
  const signature = typeof sigHeader === 'string' ? sigHeader.trim() : '';

  if (!Number.isFinite(timestampSec) || !signature) {
    return { ok: false, status: 401, error: 'Missing HMAC authentication headers.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - timestampSec) > HMAC_REPLAY_WINDOW_SEC) {
    return { ok: false, status: 401, error: 'HMAC timestamp outside replay window.' };
  }

  const expected = signPaymentRequest({
    method: req.method || 'GET',
    path,
    timestampSec,
    bodyRaw,
    secret,
  });

  if (!timingSafeEqualStr(expected, signature)) {
    return { ok: false, status: 401, error: 'Invalid HMAC signature.' };
  }

  return { ok: true };
}

export async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        req.destroy();
        reject(Object.assign(new Error('Request payload too large'), { statusCode: 413 }));
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8');
      if (!raw.trim()) {
        resolve({ raw: '', json: {} });
        return;
      }
      try {
        resolve({ raw, json: JSON.parse(raw) });
      } catch {
        reject(Object.assign(new Error('Invalid JSON payload'), { statusCode: 400 }));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

export function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 6) return '***';
  return `${digits.slice(0, 3)}***${digits.slice(-3)}`;
}

export function safeLog(level, event, meta = {}) {
  const sanitized = {};
  for (const [k, v] of Object.entries(meta)) {
    if (/secret|token|passkey|password|key|signature|authorization/i.test(k)) {
      sanitized[k] = '[REDACTED]';
    } else if (/phone/i.test(k) && typeof v === 'string') {
      sanitized[k] = maskPhone(v);
    } else {
      sanitized[k] = v;
    }
  }
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    event,
    ...sanitized,
  });
  if (level === 'error') {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }
}
