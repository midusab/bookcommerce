import crypto from 'node:crypto';
import process from 'node:process';
import { GatewayLoadBalancer } from '../balancer.mjs';
import { safeLog, timingSafeEqualStr } from '../security.mjs';

let mpesaBalancer = null;

function getMpesaConfig() {
  const env = process.env.MPESA_ENV?.trim() === 'production' ? 'production' : 'sandbox';
  const defaultBase =
    env === 'production' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke';
  const upstreamRaw = process.env.MPESA_UPSTREAM_URLS?.trim();
  const urls = upstreamRaw
    ? upstreamRaw.split(',').map((s) => s.trim()).filter(Boolean)
    : [defaultBase];

  const shortcode = process.env.MPESA_SHORTCODE?.trim() || '';
  const txType =
    process.env.MPESA_TRANSACTION_TYPE?.trim() === 'CustomerBuyGoodsOnline'
      ? 'CustomerBuyGoodsOnline'
      : 'CustomerPayBillOnline';

  return {
    env,
    urls,
    consumerKey: process.env.MPESA_CONSUMER_KEY?.trim() || '',
    consumerSecret: process.env.MPESA_CONSUMER_SECRET?.trim() || '',
    shortcode,
    passkey: process.env.MPESA_PASSKEY?.trim() || '',
    transactionType: txType,
    partyB: process.env.MPESA_PARTY_B?.trim() || shortcode,
    callbackUrl: process.env.MPESA_CALLBACK_URL?.trim() || '',
    callbackToken: process.env.MPESA_CALLBACK_TOKEN?.trim() || '',
  };
}

export function getMpesaMissingEnv() {
  const required = [
    'MPESA_CONSUMER_KEY',
    'MPESA_CONSUMER_SECRET',
    'MPESA_SHORTCODE',
    'MPESA_PASSKEY',
    'MPESA_CALLBACK_URL',
  ];
  return required.filter((k) => !process.env[k]?.trim());
}

export function getMpesaBalancer() {
  const cfg = getMpesaConfig();
  if (!mpesaBalancer) {
    mpesaBalancer = new GatewayLoadBalancer({
      name: 'mpesa-daraja',
      urls: cfg.urls,
      failureThreshold: 3,
      cooldownMs: 20_000,
      timeoutMs: 12_000,
    });
  }
  return mpesaBalancer;
}

export function normalizeKenyanMpesaPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^254[17]\d{8}$/.test(digits)) return digits;
  if (/^[17]\d{8}$/.test(digits)) return `254${digits}`;
  return null;
}

export function mapDarajaResultReason(resultCode, fallbackDesc = '') {
  switch (Number(resultCode)) {
    case 0:
      return 'Payment confirmed';
    case 1:
      return 'Insufficient M-Pesa balance to complete this payment.';
    case 1001:
      return 'Another M-Pesa transaction is currently in progress on your phone.';
    case 1019:
      return 'M-Pesa transaction expired before completion.';
    case 1025:
      return 'Unable to send M-Pesa prompt to this phone number.';
    case 1032:
      return 'You cancelled the M-Pesa prompt on your phone.';
    case 1037:
      return 'M-Pesa prompt timed out waiting for your PIN.';
    case 2001:
      return 'Incorrect M-Pesa PIN entered.';
    default:
      return fallbackDesc || `M-Pesa transaction failed (code ${resultCode}).`;
  }
}

function formatDarajaTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const eat = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return (
    String(eat.getUTCFullYear()) +
    pad(eat.getUTCMonth() + 1) +
    pad(eat.getUTCDate()) +
    pad(eat.getUTCHours()) +
    pad(eat.getUTCMinutes()) +
    pad(eat.getUTCSeconds())
  );
}

async function getDarajaAccessToken(cache, forceRefresh = false) {
  const cfg = getMpesaConfig();
  const cacheKey = `mpesa:oauth:${cfg.env}:${cfg.shortcode}`;
  if (forceRefresh) {
    cache.delete(cacheKey);
  }

  const { value } = await cache.singleFlight(cacheKey, 50 * 60 * 1000, async () => {
    const credentials = Buffer.from(`${cfg.consumerKey}:${cfg.consumerSecret}`).toString('base64');
    const balancer = getMpesaBalancer();
    const { res } = await balancer.request(
      '/oauth/v1/generate?grant_type=client_credentials',
      {
        method: 'GET',
        headers: { Authorization: `Basic ${credentials}` },
      },
      { retryable: true, maxAttempts: 2, timeoutMs: 8000 }
    );

    if (!res.ok) {
      throw new Error(`Daraja OAuth failed with HTTP ${res.status}`);
    }
    const payload = await res.json();
    if (!payload?.access_token) {
      throw new Error('Daraja OAuth did not return an access_token');
    }
    return payload.access_token;
  });

  return value;
}

export async function initiateStkPush({ cache, orderNumber, amountKes, phoneNumber }) {
  const missing = getMpesaMissingEnv();
  if (missing.length > 0) {
    throw Object.assign(new Error(`M-Pesa not configured (${missing.join(', ')})`), {
      statusCode: 503,
    });
  }

  const normalizedPhone = normalizeKenyanMpesaPhone(phoneNumber);
  if (!normalizedPhone) {
    throw Object.assign(new Error('Invalid Kenyan Safaricom phone number.'), { statusCode: 400 });
  }

  const cfg = getMpesaConfig();
  const integerKes = Math.max(1, Math.round(Number(amountKes)));
  const accountRef =
    String(orderNumber || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'MeLibrary';
  const callbackUrl = cfg.callbackToken
    ? `${cfg.callbackUrl}${cfg.callbackUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(cfg.callbackToken)}`
    : cfg.callbackUrl;

  const sendOnce = async (forceRefresh) => {
    const token = await getDarajaAccessToken(cache, forceRefresh);
    const timestamp = formatDarajaTimestamp();
    const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

    const stkPayload = {
      BusinessShortCode: cfg.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: cfg.transactionType,
      Amount: integerKes,
      PartyA: normalizedPhone,
      PartyB: cfg.partyB,
      PhoneNumber: normalizedPhone,
      CallBackURL: callbackUrl,
      AccountReference: accountRef,
      TransactionDesc: `MeLibrary ${orderNumber}`.slice(0, 20),
    };

    return getMpesaBalancer().request(
      '/mpesa/stkpush/v1/processrequest',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(stkPayload),
      },
      { retryable: false, timeoutMs: 12_000 }
    );
  };

  let { res, upstreamUrl, latencyMs } = await sendOnce(false);
  if (res.status === 401) {
    ({ res, upstreamUrl, latencyMs } = await sendOnce(true));
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.ResponseCode !== '0' || !data.CheckoutRequestID) {
    const reason =
      data.errorMessage || data.ResponseDescription || `Daraja STK rejected (HTTP ${res.status})`;
    safeLog('warn', 'mpesa.stk_rejected', { orderNumber, phone: normalizedPhone, reason, upstreamUrl });
    throw Object.assign(new Error(reason), { statusCode: 502 });
  }

  safeLog('info', 'mpesa.stk_initiated', {
    orderNumber,
    phone: normalizedPhone,
    checkoutRequestId: data.CheckoutRequestID,
    latencyMs,
  });

  return {
    checkoutRequestId: data.CheckoutRequestID,
    merchantRequestId: data.MerchantRequestID || '',
    customerMessage:
      data.CustomerMessage || 'Check your phone and enter your M-Pesa PIN to complete payment.',
  };
}

export async function queryStkStatus({ cache, checkoutRequestId }) {
  const missing = getMpesaMissingEnv();
  if (missing.length > 0) {
    throw Object.assign(new Error(`M-Pesa not configured (${missing.join(', ')})`), {
      statusCode: 503,
    });
  }

  const statusTtl = Math.max(1000, Number(process.env.PAYMENT_STATUS_CACHE_TTL_MS || 2500));
  const cacheKey = `mpesa:query:${checkoutRequestId}`;

  const { value, fromCache, coalesced } = await cache.singleFlight(
    cacheKey,
    statusTtl,
    async () => {
      const cfg = getMpesaConfig();
      const token = await getDarajaAccessToken(cache, false);
      const timestamp = formatDarajaTimestamp();
      const password = Buffer.from(`${cfg.shortcode}${cfg.passkey}${timestamp}`).toString('base64');

      const { res } = await getMpesaBalancer().request(
        '/mpesa/stkpushquery/v1/query',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            BusinessShortCode: cfg.shortcode,
            Password: password,
            Timestamp: timestamp,
            CheckoutRequestID: checkoutRequestId,
          }),
        },
        { retryable: true, maxAttempts: 2, timeoutMs: 8000 }
      );

      if (!res.ok) {
        return { state: 'PENDING', resultCode: null, reason: 'Awaiting M-Pesa confirmation' };
      }

      const data = await res.json().catch(() => ({}));
      if (data.ResultCode === undefined || data.ResultCode === null || data.ResultCode === '') {
        return { state: 'PENDING', resultCode: null, reason: 'Awaiting M-Pesa confirmation' };
      }

      const resultCode = Number(data.ResultCode);
      const rawDesc = String(data.ResultDesc || data.errorMessage || '');
      if (
        !Number.isFinite(resultCode) ||
        resultCode === 4999 ||
        data.errorCode === '500.001.1001' ||
        /still under processing|being processed|transaction is in progress/i.test(rawDesc)
      ) {
        return { state: 'PENDING', resultCode: null, reason: 'Awaiting M-Pesa confirmation' };
      }

      if (resultCode === 0) {
        return { state: 'SUCCEEDED', resultCode: 0, reason: 'Confirmed via STK query' };
      }

      return {
        state: resultCode === 1032 ? 'CANCELLED' : 'FAILED',
        resultCode,
        reason: mapDarajaResultReason(resultCode, String(data.ResultDesc || '')),
      };
    }
  );

  return { ...value, cached: fromCache, coalesced };
}

export function verifyDarajaCallback(queryToken, body) {
  const configuredToken = process.env.MPESA_CALLBACK_TOKEN?.trim();
  if (configuredToken && !timingSafeEqualStr(configuredToken, String(queryToken || ''))) {
    return { ok: false, statusCode: 403, error: 'Invalid callback token' };
  }

  const cb = body?.Body?.stkCallback;
  if (!cb?.CheckoutRequestID) {
    return { ok: false, statusCode: 400, error: 'Missing stkCallback.CheckoutRequestID' };
  }

  const resultCode = Number(cb.ResultCode);
  const metaItems = Array.isArray(cb.CallbackMetadata?.Item) ? cb.CallbackMetadata.Item : [];
  const getMeta = (name) => metaItems.find((i) => i.Name === name)?.Value;

  return {
    ok: true,
    checkoutRequestId: String(cb.CheckoutRequestID),
    merchantRequestId: cb.MerchantRequestID ? String(cb.MerchantRequestID) : null,
    resultCode,
    status: resultCode === 0 ? 'SUCCEEDED' : resultCode === 1032 ? 'CANCELLED' : 'FAILED',
    reason: mapDarajaResultReason(resultCode, String(cb.ResultDesc || '')),
    receipt: getMeta('MpesaReceiptNumber')
      ? String(getMeta('MpesaReceiptNumber'))
      : String(cb.CheckoutRequestID),
    amountKes: Number(getMeta('Amount') ?? 0),
    phoneLast4: getMeta('PhoneNumber') ? String(getMeta('PhoneNumber')).slice(-4) : '',
  };
}
