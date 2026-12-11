import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import {
  fulfillOrderAtomically,
  getOrderById,
  getPaymentByProviderTransactionId,
  getPaymentByTransactionRef,
  markPaymentFailedOrCancelled,
  markPaymentProcessing,
  recordPaymentEventOnce,
} from './ledger.ts';

interface DarajaConfig {
  env: 'sandbox' | 'production';
  consumerKey: string;
  consumerSecret: string;
  shortcode: string;
  passkey: string;
  transactionType: 'CustomerPayBillOnline' | 'CustomerBuyGoodsOnline';
  partyB: string;
  callbackUrl: string;
  callbackToken: string;
}

let cachedDarajaToken: { token: string; expiresAtMs: number } | null = null;

const DARAJA_TIMEOUT_MS = 12_000;

async function fetchDarajaWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DARAJA_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function mapDarajaResultReason(resultCode: number, fallbackDesc: string): string {
  switch (resultCode) {
    case 1:
      return 'Insufficient M-Pesa balance to complete this payment.';
    case 1001:
      return 'Another M-Pesa transaction is currently in progress on your phone. Please wait and try again.';
    case 1019:
      return 'M-Pesa transaction expired before completion. Please try again.';
    case 1025:
      return 'Unable to send M-Pesa prompt to this phone number. Please check the number and try again.';
    case 1032:
      return 'You cancelled the M-Pesa prompt on your phone.';
    case 1037:
      return 'M-Pesa prompt timed out waiting for your PIN. Please try again.';
    case 2001:
      return 'Incorrect M-Pesa PIN entered. Please try again.';
    default:
      return fallbackDesc || `M-Pesa transaction failed (code ${resultCode}).`;
  }
}

let lastEnvReloadMs = 0;

function reloadBackendEnvIfNeeded(): void {
  const now = Date.now();
  if (now - lastEnvReloadMs < 5000) return;
  lastEnvReloadMs = now;
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) return;
  const parsed = dotenv.parse(fs.readFileSync(envPath, 'utf-8'));
  for (const [k, v] of Object.entries(parsed)) {
    if (v && (!process.env[k] || !process.env[k]!.trim())) {
      process.env[k] = v;
    }
  }
}

export function getMissingDarajaEnvVars(): string[] {
  const required = [
    'MPESA_CONSUMER_KEY',
    'MPESA_CONSUMER_SECRET',
    'MPESA_SHORTCODE',
    'MPESA_PASSKEY',
    'MPESA_CALLBACK_URL',
  ];
  let missing = required.filter((key) => !process.env[key]?.trim());
  if (missing.length > 0) {
    reloadBackendEnvIfNeeded();
    missing = required.filter((key) => !process.env[key]?.trim());
  }
  return missing;
}

export function isMpesaConfigured(): boolean {
  return getMissingDarajaEnvVars().length === 0;
}

function loadDarajaConfig(): DarajaConfig {
  const missing = getMissingDarajaEnvVars();
  if (missing.length > 0) {
    throw new Error(`M-Pesa Daraja is not configured (missing: ${missing.join(', ')}).`);
  }

  const env = process.env.MPESA_ENV?.trim() === 'production' ? 'production' : 'sandbox';
  const shortcode = process.env.MPESA_SHORTCODE!.trim();
  const txTypeRaw = process.env.MPESA_TRANSACTION_TYPE?.trim();
  const transactionType =
    txTypeRaw === 'CustomerBuyGoodsOnline'
      ? 'CustomerBuyGoodsOnline'
      : 'CustomerPayBillOnline';

  return {
    env,
    consumerKey: process.env.MPESA_CONSUMER_KEY!.trim(),
    consumerSecret: process.env.MPESA_CONSUMER_SECRET!.trim(),
    shortcode,
    passkey: process.env.MPESA_PASSKEY!.trim(),
    transactionType,
    partyB: process.env.MPESA_PARTY_B?.trim() || shortcode,
    callbackUrl: process.env.MPESA_CALLBACK_URL!.trim(),
    callbackToken: process.env.MPESA_CALLBACK_TOKEN?.trim() || '',
  };
}

function getDarajaBaseUrl(env: 'sandbox' | 'production'): string {
  return env === 'production'
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';
}

export function normalizeKenyanMpesaPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^[17]\d{8}$/.test(digits)) {
    return `254${digits}`;
  }
  return null;
}

function formatDarajaTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  // Daraja uses EAT (UTC+3) timestamps
  const eatMs = date.getTime() + 3 * 60 * 60 * 1000;
  const eat = new Date(eatMs);
  return (
    String(eat.getUTCFullYear()) +
    pad(eat.getUTCMonth() + 1) +
    pad(eat.getUTCDate()) +
    pad(eat.getUTCHours()) +
    pad(eat.getUTCMinutes()) +
    pad(eat.getUTCSeconds())
  );
}

async function getDarajaAccessToken(config: DarajaConfig, forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedDarajaToken && Date.now() < cachedDarajaToken.expiresAtMs) {
    return cachedDarajaToken.token;
  }

  const credentials = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString(
    'base64'
  );
  const url = `${getDarajaBaseUrl(config.env)}/oauth/v1/generate?grant_type=client_credentials`;
  const res = await fetchDarajaWithTimeout(url, {
    method: 'GET',
    headers: { Authorization: `Basic ${credentials}` },
  });

  if (!res.ok) {
    throw new Error(`Daraja OAuth failed with HTTP ${res.status}`);
  }

  const payload = (await res.json()) as { access_token?: string; expires_in?: string };
  if (!payload.access_token) {
    throw new Error('Daraja OAuth did not return an access_token.');
  }

  const ttlSec = Math.max(120, Number(payload.expires_in || 3599) - 60);
  cachedDarajaToken = {
    token: payload.access_token,
    expiresAtMs: Date.now() + ttlSec * 1000,
  };
  return payload.access_token;
}

/**
 * Pre-warms the Safaricom Daraja OAuth token in the background so user STK Push
 * clicks skip the 1–2s OAuth roundtrip and fire immediately.
 */
export async function warmDarajaAccessToken(): Promise<void> {
  if (!isMpesaConfigured()) return;
  try {
    const config = loadDarajaConfig();
    await getDarajaAccessToken(config, false);
  } catch {
    // Non-fatal; initiateMpesaStkPush will fetch on demand if unavailable at boot
  }
}

export async function initiateMpesaStkPush(params: {
  orderNumber: string;
  transactionRef: string;
  amountKes: number;
  phoneNumber: string;
}): Promise<{
  checkoutRequestId: string;
  merchantRequestId: string;
  customerMessage: string;
}> {
  const config = loadDarajaConfig();
  const normalizedPhone = normalizeKenyanMpesaPhone(params.phoneNumber);
  if (!normalizedPhone) {
    throw new Error('Please enter a valid Safaricom M-Pesa phone number (e.g. 0712 345 678).');
  }

  const integerKes = Math.max(1, Math.round(params.amountKes));
  const accountRef =
    params.orderNumber.replace(/[^A-Za-z0-9]/g, '').slice(0, 12) || 'MeLibrary';
  const callbackUrl = config.callbackToken
    ? `${config.callbackUrl}${config.callbackUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(config.callbackToken)}`
    : config.callbackUrl;

  const sendStk = async (forceTokenRefresh: boolean) => {
    const accessToken = await getDarajaAccessToken(config, forceTokenRefresh);
    const timestamp = formatDarajaTimestamp();
    const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString(
      'base64'
    );

    const stkPayload = {
      BusinessShortCode: config.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: config.transactionType,
      Amount: integerKes,
      PartyA: normalizedPhone,
      PartyB: config.partyB,
      PhoneNumber: normalizedPhone,
      CallBackURL: callbackUrl,
      AccountReference: accountRef,
      TransactionDesc: `MeLibrary ${params.orderNumber}`.slice(0, 20),
    };

    return fetchDarajaWithTimeout(
      `${getDarajaBaseUrl(config.env)}/mpesa/stkpush/v1/processrequest`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(stkPayload),
      }
    );
  };

  let res = await sendStk(false);
  if (res.status === 401) {
    cachedDarajaToken = null;
    res = await sendStk(true);
  }

  const data = (await res.json().catch(() => ({}))) as {
    MerchantRequestID?: string;
    CheckoutRequestID?: string;
    ResponseCode?: string;
    ResponseDescription?: string;
    CustomerMessage?: string;
    errorMessage?: string;
  };

  if (!res.ok || data.ResponseCode !== '0' || !data.CheckoutRequestID) {
    const reason =
      data.errorMessage || data.ResponseDescription || `Daraja STK rejected (HTTP ${res.status})`;
    markPaymentFailedOrCancelled({
      transactionRef: params.transactionRef,
      paymentStatus: 'FAILED',
      orderStatus: 'FAILED',
      reason,
    });
    throw new Error(reason);
  }

  markPaymentProcessing({
    transactionRef: params.transactionRef,
    providerTransactionId: data.CheckoutRequestID,
    merchantRequestId: data.MerchantRequestID || null,
    statusReason: data.CustomerMessage || 'STK Push sent to phone',
  });

  return {
    checkoutRequestId: data.CheckoutRequestID,
    merchantRequestId: data.MerchantRequestID || '',
    customerMessage:
      data.CustomerMessage || 'Check your phone and enter your M-Pesa PIN to complete payment.',
  };
}

const inFlightStkQueries = new Map<string, Promise<void>>();
const lastStkQueryAtMs = new Map<string, number>();
const STK_QUERY_MIN_INTERVAL_MS = 1_200;

export async function queryMpesaStkPushStatus(transactionRef: string): Promise<void> {
  if (!isMpesaConfigured()) return;

  const existing = inFlightStkQueries.get(transactionRef);
  if (existing) {
    return existing;
  }

  const lastAt = lastStkQueryAtMs.get(transactionRef) || 0;
  if (Date.now() - lastAt < STK_QUERY_MIN_INTERVAL_MS) {
    return;
  }

  const run = (async () => {
    const payment = getPaymentByTransactionRef(transactionRef);
    if (
      !payment ||
      payment.provider !== 'MPESA_DARAJA' ||
      !payment.providerTransactionId ||
      payment.status === 'SUCCEEDED'
    ) {
      return;
    }

    const ageMs = Date.now() - Date.parse(payment.createdAt);
    if (Number.isFinite(ageMs) && ageMs < 1_200) {
      return;
    }

    lastStkQueryAtMs.set(transactionRef, Date.now());
    const config = loadDarajaConfig();

    const sendQuery = async (forceRefresh: boolean) => {
      const accessToken = await getDarajaAccessToken(config, forceRefresh);
      const timestamp = formatDarajaTimestamp();
      const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString(
        'base64'
      );

      return fetchDarajaWithTimeout(
        `${getDarajaBaseUrl(config.env)}/mpesa/stkpushquery/v1/query`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            BusinessShortCode: config.shortcode,
            Password: password,
            Timestamp: timestamp,
            CheckoutRequestID: payment.providerTransactionId,
          }),
        },
        8_000
      );
    };

    let res = await sendQuery(false);
    if (res.status === 401) {
      cachedDarajaToken = null;
      res = await sendQuery(true);
    }

    if (!res.ok) return;
    const data = (await res.json().catch(() => ({}))) as {
      ResultCode?: string | number;
      ResultDesc?: string;
      CheckoutRequestID?: string;
      errorCode?: string;
      errorMessage?: string;
    };

    if (data.ResultCode === undefined || data.ResultCode === null || data.ResultCode === '') {
      return;
    }

    const resultCode = Number(data.ResultCode);
    if (!Number.isFinite(resultCode)) return;

    const rawDesc = String(data.ResultDesc || data.errorMessage || '');
    const isStillProcessing =
      resultCode === 4999 ||
      data.errorCode === '500.001.1001' ||
      /still under processing|being processed|transaction is in progress/i.test(rawDesc);

    if (isStillProcessing) {
      return;
    }

    if (resultCode === 0) {
      fulfillOrderAtomically({
        transactionRef: payment.transactionRef,
        providerTransactionId: payment.providerTransactionId,
        eventReference: `mpesa_query:${payment.providerTransactionId}`,
        provider: 'MPESA_DARAJA',
        eventType: 'stkpush.query.confirmed',
        metadata: {
          resultCode: 0,
          resultDesc: data.ResultDesc || 'Confirmed via stkpushquery',
        },
      });
    } else {
      const isCancelled = resultCode === 1032;
      const reason = mapDarajaResultReason(resultCode, String(data.ResultDesc || ''));
      if (!isCancelled) {
        recordPaymentEventOnce({
          provider: 'MPESA_DARAJA',
          eventReference: `mpesa_query:${payment.providerTransactionId}:${resultCode}`,
          transactionRef: payment.transactionRef,
          eventType: 'stkpush.query.failed',
          processingStatus: 'VERIFIED',
          metadata: {
            resultCode,
            resultDesc: data.ResultDesc || reason,
          },
        });
      }
      markPaymentFailedOrCancelled({
        transactionRef: payment.transactionRef,
        paymentStatus: isCancelled ? 'CANCELLED' : 'FAILED',
        orderStatus: isCancelled ? 'CANCELLED' : 'FAILED',
        reason,
      });
    }
  })();

  inFlightStkQueries.set(transactionRef, run);
  try {
    await run;
  } finally {
    inFlightStkQueries.delete(transactionRef);
  }
}

export function verifyDarajaCallbackToken(queryToken: unknown): boolean {
  const configuredToken = process.env.MPESA_CALLBACK_TOKEN?.trim();
  if (!configuredToken) {
    // Fail closed in production so forged callbacks can never be accepted
    if (process.env.MPESA_ENV?.trim() === 'production') {
      console.error('[payments] MPESA_CALLBACK_TOKEN is required in production mode.');
      return false;
    }
    return true;
  }
  if (typeof queryToken !== 'string' || !queryToken) return false;
  const expectedDigest = crypto.createHash('sha256').update(configuredToken).digest();
  const actualDigest = crypto.createHash('sha256').update(queryToken).digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

export function processMpesaCallbackPayload(body: unknown): {
  ok: boolean;
  message: string;
} {
  const root = body as {
    Body?: {
      stkCallback?: {
        MerchantRequestID?: string;
        CheckoutRequestID?: string;
        ResultCode?: number | string;
        ResultDesc?: string;
        CallbackMetadata?: {
          Item?: { Name?: string; Value?: unknown }[];
        };
      };
    };
  };

  const cb = root?.Body?.stkCallback;
  if (!cb?.CheckoutRequestID) {
    return { ok: false, message: 'Missing stkCallback.CheckoutRequestID' };
  }

  const checkoutRequestId = String(cb.CheckoutRequestID);
  const payment = getPaymentByProviderTransactionId(checkoutRequestId);
  if (!payment || payment.provider !== 'MPESA_DARAJA') {
    recordPaymentEventOnce({
      provider: 'MPESA_DARAJA',
      eventReference: `mpesa_orphan:${checkoutRequestId}:${String(cb.ResultCode ?? '')}`,
      transactionRef: null,
      eventType: 'stkCallback.unmatched',
      processingStatus: 'FAILED',
      metadata: {
        checkoutRequestId,
        resultCode: cb.ResultCode ?? null,
      },
    });
    return { ok: false, message: 'Unknown CheckoutRequestID' };
  }

  const order = getOrderById(payment.orderId);
  if (!order) {
    return { ok: false, message: 'Order missing' };
  }

  const resultCode = Number(cb.ResultCode);
  const resultDesc = String(cb.ResultDesc || '');
  const metaItems = Array.isArray(cb.CallbackMetadata?.Item) ? cb.CallbackMetadata.Item : [];

  const getMeta = (name: string): unknown =>
    metaItems.find((item) => item.Name === name)?.Value;

  const receipt = getMeta('MpesaReceiptNumber')
    ? String(getMeta('MpesaReceiptNumber'))
    : checkoutRequestId;
  const paidAmount = Number(getMeta('Amount') ?? 0);
  const phoneVal = getMeta('PhoneNumber') ? String(getMeta('PhoneNumber')) : '';
  const phoneLast4 = phoneVal.slice(-4);
  const eventReference = `mpesa_cb:${checkoutRequestId}:${resultCode}:${receipt}`;

  if (resultCode === 0) {
    const expectedKes = Math.max(1, Math.round(Number(order.baseSubtotalKes)));
    if (paidAmount < expectedKes) {
      recordPaymentEventOnce({
        provider: 'MPESA_DARAJA',
        eventReference: `${eventReference}:underpaid`,
        transactionRef: payment.transactionRef,
        eventType: 'stkCallback.amount_mismatch',
        processingStatus: 'FAILED',
        metadata: {
          expectedKes: order.baseSubtotalKes,
          paidAmount,
          receipt,
        },
      });
      markPaymentFailedOrCancelled({
        transactionRef: payment.transactionRef,
        paymentStatus: 'FAILED',
        orderStatus: 'FAILED',
        reason: `M-Pesa paid amount KES ${paidAmount} is less than required KES ${order.baseSubtotalKes}`,
      });
      return { ok: false, message: 'Paid amount mismatch' };
    }

    fulfillOrderAtomically({
      transactionRef: payment.transactionRef,
      providerTransactionId: receipt,
      paymentLast4: phoneLast4,
      eventReference,
      provider: 'MPESA_DARAJA',
      eventType: 'stkCallback.completed',
      metadata: {
        checkoutRequestId,
        merchantRequestId: cb.MerchantRequestID || null,
        receipt,
        amountKes: paidAmount,
      },
    });

    return { ok: true, message: 'M-Pesa payment verified and fulfilled' };
  }

  const friendlyReason = mapDarajaResultReason(resultCode, resultDesc);

  if (resultCode !== 1032) {
    recordPaymentEventOnce({
      provider: 'MPESA_DARAJA',
      eventReference,
      transactionRef: payment.transactionRef,
      eventType: 'stkCallback.failed',
      processingStatus: 'VERIFIED',
      metadata: {
        checkoutRequestId,
        resultCode,
        resultDesc,
      },
    });
  }

  markPaymentFailedOrCancelled({
    transactionRef: payment.transactionRef,
    paymentStatus: resultCode === 1032 ? 'CANCELLED' : 'FAILED',
    orderStatus: resultCode === 1032 ? 'CANCELLED' : 'FAILED',
    reason: friendlyReason,
  });

  return { ok: true, message: 'M-Pesa non-success callback recorded' };
}
