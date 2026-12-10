import process from 'node:process';
import { GatewayLoadBalancer } from '../balancer.mjs';
import { timingSafeEqualStr } from '../security.mjs';

let flwBalancer = null;

export function getFlutterwaveMissingEnv() {
  const required = ['FLW_SECRET_KEY', 'FLW_PUBLIC_KEY'];
  return required.filter((k) => !process.env[k]?.trim());
}

export function getFlutterwaveBalancer() {
  if (!flwBalancer) {
    const upstreamRaw = process.env.FLW_UPSTREAM_URLS?.trim();
    const urls = upstreamRaw
      ? upstreamRaw.split(',').map((s) => s.trim()).filter(Boolean)
      : ['https://api.flutterwave.com'];
    flwBalancer = new GatewayLoadBalancer({
      name: 'flutterwave',
      urls,
      failureThreshold: 3,
      cooldownMs: 20_000,
      timeoutMs: 12_000,
    });
  }
  return flwBalancer;
}

export async function verifyFlutterwaveTransaction({
  cache,
  flwTransactionId,
  expectedTxRef,
  expectedAmount,
  expectedCurrency,
}) {
  const secretKey = process.env.FLW_SECRET_KEY?.trim();
  if (!secretKey) {
    throw Object.assign(new Error('FLW_SECRET_KEY is not configured'), { statusCode: 503 });
  }

  const cacheKey = `flw:verify:${flwTransactionId}:${expectedTxRef}`;
  const statusTtl = Math.max(2000, Number(process.env.PAYMENT_STATUS_CACHE_TTL_MS || 2500));

  const { value, fromCache, coalesced } = await cache.singleFlight(
    cacheKey,
    statusTtl,
    async () => {
      const { res } = await getFlutterwaveBalancer().request(
        `/v3/transactions/${encodeURIComponent(String(flwTransactionId))}/verify`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${secretKey}`,
            'Content-Type': 'application/json',
          },
        },
        { retryable: true, maxAttempts: 2, timeoutMs: 10_000 }
      );

      if (!res.ok) {
        throw Object.assign(new Error(`Flutterwave verify failed (HTTP ${res.status})`), {
          statusCode: 502,
        });
      }

      const payload = await res.json().catch(() => ({}));
      const tx = payload?.data;
      if (!tx || payload.status !== 'success') {
        throw Object.assign(new Error('Flutterwave returned invalid verification payload'), {
          statusCode: 502,
        });
      }

      const txStatus = String(tx.status || '').toLowerCase();
      const verified =
        txStatus === 'successful' &&
        String(tx.tx_ref || '') === String(expectedTxRef) &&
        String(tx.currency || '').toUpperCase() === String(expectedCurrency).toUpperCase() &&
        Number(tx.amount || 0) >= Number(expectedAmount) - 0.01;

      return {
        verified,
        status: txStatus,
        flwTransactionId: String(tx.id || flwTransactionId),
        txRef: String(tx.tx_ref || expectedTxRef),
        amount: Number(tx.amount || 0),
        currency: String(tx.currency || expectedCurrency).toUpperCase(),
        cardLast4: tx.card?.last_4digits ? String(tx.card.last_4digits) : '',
      };
    }
  );

  return { ...value, cached: fromCache, coalesced };
}

export function verifyFlutterwaveWebhook(signatureHeader) {
  const configuredHash = process.env.FLW_WEBHOOK_HASH?.trim();
  if (!configuredHash) return false;
  return timingSafeEqualStr(configuredHash, String(signatureHeader || ''));
}
