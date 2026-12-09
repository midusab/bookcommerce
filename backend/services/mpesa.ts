import crypto from 'node:crypto';
import process from 'node:process';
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

export function getMissingDarajaEnvVars(): string[] {
  const required = [
    'MPESA_CONSUMER_KEY',
    'MPESA_CONSUMER_SECRET',
    'MPESA_SHORTCODE',
    'MPESA_PASSKEY',
    'MPESA_CALLBACK_URL',
  ];
  return required.filter((key) => !process.env[key]?.trim());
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

async function getDarajaAccessToken(config: DarajaConfig): Promise<string> {
  if (cachedDarajaToken && Date.now() < cachedDarajaToken.expiresAtMs) {
    return cachedDarajaToken.token;
  }

  const credentials = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString(
    'base64'
  );
  const url = `${getDarajaBaseUrl(config.env)}/oauth/v1/generate?grant_type=client_credentials`;
  const res = await fetch(url, {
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
  const accessToken = await getDarajaAccessToken(config);
  const timestamp = formatDarajaTimestamp();
  const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString(
    'base64'
  );

  const callbackUrl = config.callbackToken
    ? `${config.callbackUrl}${config.callbackUrl.includes('?') ? '&' : '?'}token=${encodeURIComponent(config.callbackToken)}`
    : config.callbackUrl;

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
    AccountReference: params.orderNumber.replace(/[^A-Za-z0-9]/g, '').slice(0, 12),
    TransactionDesc: `MeLibrary ${params.orderNumber}`.slice(0, 20),
  };

  const res = await fetch(`${getDarajaBaseUrl(config.env)}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(stkPayload),
  });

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

export async function queryMpesaStkPushStatus(transactionRef: string): Promise<void> {
  if (!isMpesaConfigured()) return;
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
  if (Number.isFinite(ageMs) && ageMs < 8000) {
    return;
  }

  const config = loadDarajaConfig();
  const accessToken = await getDarajaAccessToken(config);
  const timestamp = formatDarajaTimestamp();
  const password = Buffer.from(`${config.shortcode}${config.passkey}${timestamp}`).toString(
    'base64'
  );

  const res = await fetch(`${getDarajaBaseUrl(config.env)}/mpesa/stkpushquery/v1/query`, {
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
  });

  if (!res.ok) return;
  const data = (await res.json().catch(() => ({}))) as {
    ResultCode?: string | number;
    ResultDesc?: string;
    CheckoutRequestID?: string;
  };

  if (String(data.ResultCode) === '0') {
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
  } else if (String(data.ResultCode) === '1032') {
    markPaymentFailedOrCancelled({
      transactionRef: payment.transactionRef,
      paymentStatus: 'CANCELLED',
      orderStatus: 'CANCELLED',
      reason: data.ResultDesc || 'Request cancelled by user',
    });
  }
}

export function verifyDarajaCallbackToken(queryToken: unknown): boolean {
  const configuredToken = process.env.MPESA_CALLBACK_TOKEN?.trim();
  if (!configuredToken) return true;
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
    if (paidAmount < Number(order.baseSubtotalKes)) {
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

  recordPaymentEventOnce({
    provider: 'MPESA_DARAJA',
    eventReference,
    transactionRef: payment.transactionRef,
    eventType: resultCode === 1032 ? 'stkCallback.cancelled' : 'stkCallback.failed',
    processingStatus: 'VERIFIED',
    metadata: {
      checkoutRequestId,
      resultCode,
      resultDesc,
    },
  });

  markPaymentFailedOrCancelled({
    transactionRef: payment.transactionRef,
    paymentStatus: resultCode === 1032 ? 'CANCELLED' : 'FAILED',
    orderStatus: resultCode === 1032 ? 'CANCELLED' : 'FAILED',
    reason: resultDesc || `M-Pesa result code ${resultCode}`,
  });

  return { ok: true, message: 'M-Pesa non-success callback recorded' };
}
