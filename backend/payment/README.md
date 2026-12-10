# MeLibrary Standalone Payment Gateway (`payment/`)

A **zero-dependency, low-memory, security-hardened** payment gateway service built purely on Node.js built-in modules (`node:http`, `node:crypto`, `node:fs`, `node:url`, native `fetch`).  
**No `node_modules` or external npm packages are required or deployed**, keeping container/process memory minimal.

## Key Capabilities

1. **Zero-Dependency Low Memory Footprint**
   - `dependencies: {}` in `package.json`.
   - Bounded `BoundedTtlCache` (`PAYMENT_CACHE_MAX_ENTRIES`, default `2000`) with LRU eviction and 60s background expiry sweep.
   - Strict `64KB` JSON payload cap and socket/header timeouts (`requestTimeout=15s`, `headersTimeout=10s`, `keepAliveTimeout=5s`).

2. **Caching & Request Coalescing**
   - **OAuth Token Cache**: Caches Safaricom Daraja OAuth tokens with single-flight coalescing and automatic `401` invalidation/retry.
   - **Idempotency-Key Cache**: Replays identical `Idempotency-Key` STK Push requests without double-charging.
   - **Status Single-Flight**: Coalesces concurrent polling requests (`stk-query` / `flutterwave/verify`) within `PAYMENT_STATUS_CACHE_TTL_MS`.

3. **Load Balancing & Circuit Breaker**
   - `GatewayLoadBalancer` performs health-aware round-robin across configured upstream URLs (`MPESA_UPSTREAM_URLS`, `FLW_UPSTREAM_URLS`).
   - Automatically trips a circuit breaker after 3 consecutive `5xx`/network failures (20s cooldown) and retries safe idempotent requests with jittered backoff.

4. **Security**
   - **HMAC-SHA256 Service Auth**: All `/v1/payments/*` internal endpoints and `/metrics` require `X-Payment-Timestamp` + `X-Payment-Signature` with `crypto.timingSafeEqual` and a 300s anti-replay window.
   - **Webhook Verification**: Timing-safe Daraja callback token & Flutterwave `verif-hash` checks.
   - **Sliding-Window Rate Limiter**: Bounded per-IP rate limiting (`PAYMENT_RATE_LIMIT_MAX_REQUESTS` per `PAYMENT_RATE_LIMIT_WINDOW_MS`).
   - **PII-Redacted Logging**: Automatically masks phone numbers and redacts secrets/tokens/keys in structured JSON logs.

## Running Standalone

```bash
cd payment
cp .env.example .env
npm start
```

Or run the built-in test suite (zero dependencies):

```bash
cd payment
npm test
```
