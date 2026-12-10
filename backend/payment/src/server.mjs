import http from 'node:http';
import process from 'node:process';
import { URL } from 'node:url';
import { BoundedTtlCache } from './cache.mjs';
import { loadPaymentEnv } from './env.mjs';
import {
  getFlutterwaveBalancer,
  getFlutterwaveMissingEnv,
  verifyFlutterwaveTransaction,
  verifyFlutterwaveWebhook,
} from './gateways/flutterwave.mjs';
import {
  getMpesaBalancer,
  getMpesaMissingEnv,
  initiateStkPush,
  queryStkStatus,
  verifyDarajaCallback,
} from './gateways/mpesa.mjs';
import {
  applySecurityHeaders,
  extractClientIp,
  readJsonBody,
  safeLog,
  SlidingWindowRateLimiter,
  verifyHmacAuth,
} from './security.mjs';

loadPaymentEnv();

const PORT = Number(process.env.PAYMENT_PORT || 4001);
const HOST = process.env.PAYMENT_HOST || '0.0.0.0';
const ALLOWED_ORIGINS = (process.env.PAYMENT_ALLOWED_ORIGINS || 'http://localhost:5173,http://localhost:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const cache = new BoundedTtlCache({
  maxEntries: Number(process.env.PAYMENT_CACHE_MAX_ENTRIES || 2000),
  defaultTtlMs: 60_000,
});

const rateLimiter = new SlidingWindowRateLimiter({
  windowMs: Number(process.env.PAYMENT_RATE_LIMIT_WINDOW_MS || 60_000),
  maxRequests: Number(process.env.PAYMENT_RATE_LIMIT_MAX_REQUESTS || 60),
});

const IDEMPOTENCY_TTL_MS = Math.max(60_000, Number(process.env.PAYMENT_IDEMPOTENCY_TTL_MS || 900_000));

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  applySecurityHeaders(res, origin, ALLOWED_ORIGINS);

  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  const parsedUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = parsedUrl.pathname;
  const clientIp = extractClientIp(req);

  const rl = rateLimiter.check(`${clientIp}:${pathname.startsWith('/v1/payments/mpesa/callback') || pathname.startsWith('/v1/payments/flutterwave/webhook') ? 'webhook' : 'api'}`);
  res.setHeader('X-RateLimit-Remaining', String(rl.remaining));
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    sendJson(res, 429, { error: 'Too many requests. Please slow down.' });
    return;
  }

  try {
    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, {
        status: 'ok',
        service: 'melibrary-payment-gateway',
        uptimeSec: Math.round(process.uptime()),
        rssMb: Math.round((process.memoryUsage().rss / (1024 * 1024)) * 10) / 10,
        gateways: {
          mpesa: {
            configured: getMpesaMissingEnv().length === 0,
            missing: getMpesaMissingEnv(),
            nodes: getMpesaBalancer().getHealth(),
          },
          flutterwave: {
            configured: getFlutterwaveMissingEnv().length === 0,
            missing: getFlutterwaveMissingEnv(),
            nodes: getFlutterwaveBalancer().getHealth(),
          },
        },
      });
      return;
    }

    if (req.method === 'GET' && pathname === '/metrics') {
      const auth = verifyHmacAuth({ req, path: pathname, bodyRaw: '' });
      if (!auth.ok) {
        sendJson(res, auth.status, { error: auth.error });
        return;
      }
      sendJson(res, 200, {
        memory: process.memoryUsage(),
        cache: cache.getMetrics(),
        balancers: {
          mpesa: getMpesaBalancer().getHealth(),
          flutterwave: getFlutterwaveBalancer().getHealth(),
        },
      });
      return;
    }

    const { raw: bodyRaw, json: body } = await readJsonBody(req);

    // Public gateway webhooks (verified by gateway token / verif-hash)
    if (req.method === 'POST' && pathname === '/v1/payments/mpesa/callback') {
      const token = parsedUrl.searchParams.get('token') || '';
      const result = verifyDarajaCallback(token, body);
      if (!result.ok) {
        sendJson(res, result.statusCode || 400, { error: result.error });
        return;
      }
      safeLog('info', 'mpesa.callback_verified', {
        checkoutRequestId: result.checkoutRequestId,
        status: result.status,
      });
      sendJson(res, 200, { ResultCode: 0, ResultDesc: 'Accepted', parsed: result });
      return;
    }

    if (req.method === 'POST' && pathname === '/v1/payments/flutterwave/webhook') {
      const sig = req.headers['verif-hash'];
      if (!verifyFlutterwaveWebhook(sig)) {
        sendJson(res, 401, { error: 'Invalid Flutterwave webhook signature' });
        return;
      }
      sendJson(res, 200, { received: true });
      return;
    }

    // All internal /v1/payments/* endpoints require HMAC-SHA256 authentication
    if (pathname.startsWith('/v1/payments/')) {
      const auth = verifyHmacAuth({ req, path: pathname, bodyRaw });
      if (!auth.ok) {
        sendJson(res, auth.status, { error: auth.error });
        return;
      }

      if (req.method === 'GET' && pathname === '/v1/payments/config') {
        const configResult = await cache.singleFlight('gateway:config', 30_000, async () => ({
          mpesaConfigured: getMpesaMissingEnv().length === 0,
          flutterwaveConfigured: getFlutterwaveMissingEnv().length === 0,
          missingMpesaConfig: getMpesaMissingEnv(),
          missingFlutterwaveConfig: getFlutterwaveMissingEnv(),
        }));
        sendJson(res, 200, configResult.value);
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/payments/mpesa/stk-push') {
        const idempotencyKey =
          typeof req.headers['idempotency-key'] === 'string'
            ? req.headers['idempotency-key'].trim()
            : '';
        if (idempotencyKey) {
          const cached = cache.get(`idem:stk:${idempotencyKey}`);
          if (cached) {
            res.setHeader('X-Idempotent-Replay', 'true');
            sendJson(res, 200, cached);
            return;
          }
        }

        const stk = await initiateStkPush({
          cache,
          orderNumber: body.orderNumber,
          amountKes: body.amountKes,
          phoneNumber: body.phoneNumber,
        });

        if (idempotencyKey) {
          cache.set(`idem:stk:${idempotencyKey}`, stk, IDEMPOTENCY_TTL_MS);
        }
        sendJson(res, 200, stk);
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/payments/mpesa/stk-query') {
        const checkoutRequestId = String(body.checkoutRequestId || '').trim();
        if (!checkoutRequestId) {
          sendJson(res, 400, { error: 'checkoutRequestId is required' });
          return;
        }
        const status = await queryStkStatus({ cache, checkoutRequestId });
        sendJson(res, 200, status);
        return;
      }

      if (req.method === 'POST' && pathname === '/v1/payments/flutterwave/verify') {
        const result = await verifyFlutterwaveTransaction({
          cache,
          flwTransactionId: body.flwTransactionId,
          expectedTxRef: body.expectedTxRef,
          expectedAmount: body.expectedAmount,
          expectedCurrency: body.expectedCurrency,
        });
        sendJson(res, 200, result);
        return;
      }
    }

    sendJson(res, 404, { error: 'Not found' });
  } catch (err) {
    const statusCode = err?.statusCode || 500;
    const message = err instanceof Error ? err.message : 'Internal payment gateway error';
    safeLog('error', 'payment.request_error', { pathname, statusCode, message });
    sendJson(res, statusCode, { error: message });
  }
});

// Strict timeouts to prevent slowloris / hung sockets
server.requestTimeout = 15_000;
server.headersTimeout = 10_000;
server.keepAliveTimeout = 5_000;

const sweepTimer = setInterval(() => {
  cache.pruneExpired();
}, 60_000);
sweepTimer.unref();

function shutdown(signal) {
  safeLog('info', 'payment.shutdown', { signal });
  server.close(() => {
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

server.listen(PORT, HOST, () => {
  safeLog('info', 'payment.started', { host: HOST, port: PORT, zeroDependencies: true });
});
