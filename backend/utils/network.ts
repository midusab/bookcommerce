import crypto from 'node:crypto';
import type { Request } from 'express';

export function isPrivateOrLocalIp(ip: string): boolean {
  const cleaned = ip.replace(/^::ffff:/, '').trim();
  if (!cleaned) return true;
  if (cleaned === '127.0.0.1' || cleaned === '::1' || cleaned === 'localhost') return true;
  if (cleaned.startsWith('10.') || cleaned.startsWith('192.168.') || cleaned.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(cleaned)) return true;
  if (cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80:')) {
    return true;
  }
  return false;
}

export function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]
      : req.ip || req.socket.remoteAddress || '';
  return raw.replace(/^::ffff:/, '').trim();
}

export function extractProxyCountry(req: Request): string {
  const candidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['cloudfront-viewer-country'],
    req.headers['fastly-client-country'],
    req.headers['x-appengine-country'],
    req.headers['x-geo-country'],
    req.headers['x-country-code'],
  ];
  for (const val of candidates) {
    const code = (Array.isArray(val) ? val[0] : val || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== 'ZZ' && code !== 'XX') {
      return code;
    }
  }
  return '';
}

export async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 2600
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

export function createOrderNumber(): string {
  return `ML-${String(Math.floor(100000 + crypto.randomInt(900000)))}`;
}
