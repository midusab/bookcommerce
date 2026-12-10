import assert from 'node:assert/strict';
import process from 'node:process';
import test from 'node:test';
import { GatewayLoadBalancer } from './src/balancer.mjs';
import { BoundedTtlCache } from './src/cache.mjs';
import { mapDarajaResultReason, normalizeKenyanMpesaPhone, verifyDarajaCallback } from './src/gateways/mpesa.mjs';
import { maskPhone, signPaymentRequest, SlidingWindowRateLimiter, verifyHmacAuth } from './src/security.mjs';

test('BoundedTtlCache enforces maxEntries LRU eviction and singleFlight coalescing', async () => {
  const cache = new BoundedTtlCache({ maxEntries: 50, defaultTtlMs: 5000 });
  for (let i = 0; i < 60; i += 1) {
    cache.set(`k:${i}`, i);
  }
  assert.equal(cache.getMetrics().size, 50);
  assert.equal(cache.get('k:0'), undefined);
  assert.equal(cache.get('k:59'), 59);

  let loaderCalls = 0;
  const results = await Promise.all([
    cache.singleFlight('sf:key', 2000, async () => {
      loaderCalls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true };
    }),
    cache.singleFlight('sf:key', 2000, async () => {
      loaderCalls += 1;
      return { ok: false };
    }),
  ]);

  assert.equal(loaderCalls, 1);
  assert.equal(results[0].value.ok, true);
  assert.equal(results[1].coalesced, true);
});

test('HMAC signing and anti-replay verification', () => {
  process.env.PAYMENT_HMAC_SECRET = 'test-super-secret-key-123456';
  const nowSec = Math.floor(Date.now() / 1000);
  const bodyRaw = JSON.stringify({ amountKes: 1200 });
  const sig = signPaymentRequest({
    method: 'POST',
    path: '/v1/payments/mpesa/stk-push',
    timestampSec: nowSec,
    bodyRaw,
    secret: process.env.PAYMENT_HMAC_SECRET,
  });

  const valid = verifyHmacAuth({
    req: {
      method: 'POST',
      headers: {
        'x-payment-timestamp': String(nowSec),
        'x-payment-signature': sig,
      },
    },
    path: '/v1/payments/mpesa/stk-push',
    bodyRaw,
  });
  assert.equal(valid.ok, true);

  const expired = verifyHmacAuth({
    req: {
      method: 'POST',
      headers: {
        'x-payment-timestamp': String(nowSec - 600),
        'x-payment-signature': sig,
      },
    },
    path: '/v1/payments/mpesa/stk-push',
    bodyRaw,
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.status, 401);
});

test('SlidingWindowRateLimiter blocks after threshold', () => {
  const limiter = new SlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 2 });
  assert.equal(limiter.check('1.2.3.4:api').allowed, true);
  assert.equal(limiter.check('1.2.3.4:api').allowed, true);
  const blocked = limiter.check('1.2.3.4:api');
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSec >= 1);
});

test('GatewayLoadBalancer trips circuit breaker on repeated failures', () => {
  const lb = new GatewayLoadBalancer({
    name: 'test-gw',
    urls: ['https://node-a.example', 'https://node-b.example'],
    failureThreshold: 2,
    cooldownMs: 10_000,
  });
  const first = lb.selectNode();
  lb.recordFailure(first);
  lb.recordFailure(first);
  const health = lb.getHealth();
  const nodeA = health.find((n) => n.url === first.url);
  assert.equal(nodeA.status, 'circuit_open');
  const next = lb.selectNode();
  assert.notEqual(next.url, first.url);
});

test('M-Pesa phone normalization, result mapping, callback verification, and PII masking', () => {
  assert.equal(normalizeKenyanMpesaPhone('0712 345 678'), '254712345678');
  assert.equal(normalizeKenyanMpesaPhone('+254 112 345 678'), '254112345678');
  assert.equal(normalizeKenyanMpesaPhone('12345'), null);
  assert.equal(maskPhone('254712345678'), '254***678');
  assert.match(mapDarajaResultReason(1), /Insufficient/i);
  assert.match(mapDarajaResultReason(1032), /cancelled/i);

  process.env.MPESA_CALLBACK_TOKEN = 'cb-secret-token';
  const badCb = verifyDarajaCallback('wrong', {});
  assert.equal(badCb.ok, false);
  assert.equal(badCb.statusCode, 403);

  const goodCb = verifyDarajaCallback('cb-secret-token', {
    Body: {
      stkCallback: {
        CheckoutRequestID: 'ws_CO_123',
        ResultCode: 0,
        CallbackMetadata: {
          Item: [
            { Name: 'MpesaReceiptNumber', Value: 'QWE123RTY' },
            { Name: 'Amount', Value: 500 },
            { Name: 'PhoneNumber', Value: '254712345678' },
          ],
        },
      },
    },
  });
  assert.equal(goodCb.ok, true);
  assert.equal(goodCb.status, 'SUCCEEDED');
  assert.equal(goodCb.receipt, 'QWE123RTY');
  assert.equal(goodCb.phoneLast4, '5678');
});
