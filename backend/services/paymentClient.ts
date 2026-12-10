import crypto from 'node:crypto';
import process from 'node:process';

let nodeCursor = 0;

function getPaymentServiceUrls(): string[] {
  const raw = process.env.PAYMENT_SERVICE_URL?.trim();
  if (!raw) return [];
  return raw
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export function isExternalPaymentServiceEnabled(): boolean {
  return getPaymentServiceUrls().length > 0 && Boolean(process.env.PAYMENT_HMAC_SECRET?.trim());
}

function signRequest(method: string, path: string, timestampSec: number, bodyRaw: string): string {
  const secret = process.env.PAYMENT_HMAC_SECRET?.trim() || '';
  return crypto
    .createHmac('sha256', secret)
    .update(`${method.toUpperCase()}:${path}:${timestampSec}:${bodyRaw}`)
    .digest('hex');
}

export async function callPaymentService<T>(params: {
  method: 'GET' | 'POST';
  path: string;
  body?: unknown;
  idempotencyKey?: string;
  timeoutMs?: number;
}): Promise<T> {
  const urls = getPaymentServiceUrls();
  if (urls.length === 0) {
    throw new Error('PAYMENT_SERVICE_URL is not configured');
  }

  const bodyRaw = params.body !== undefined ? JSON.stringify(params.body) : '';
  const timestampSec = Math.floor(Date.now() / 1000);
  const signature = signRequest(params.method, params.path, timestampSec, bodyRaw);

  let lastError: unknown = null;
  for (let attempt = 0; attempt < urls.length; attempt += 1) {
    const idx = (nodeCursor + attempt) % urls.length;
    const baseUrl = urls[idx];
    nodeCursor = (idx + 1) % urls.length;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), params.timeoutMs || 12_000);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Payment-Timestamp': String(timestampSec),
        'X-Payment-Signature': signature,
      };
      if (params.idempotencyKey) {
        headers['Idempotency-Key'] = params.idempotencyKey;
      }

      const res = await fetch(`${baseUrl}${params.path}`, {
        method: params.method,
        headers,
        body: params.method === 'POST' ? bodyRaw : undefined,
        signal: controller.signal,
      });

      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (!res.ok) {
        if (res.status >= 500 && attempt < urls.length - 1) {
          continue;
        }
        throw new Error(data.error || `Payment service HTTP ${res.status}`);
      }
      return data;
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Payment service unavailable');
}
