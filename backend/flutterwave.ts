import crypto from 'node:crypto';
import process from 'node:process';
import {
  fulfillOrderAtomically,
  getOrderById,
  getPaymentByTransactionRef,
  markPaymentFailedOrCancelled,
  recordPaymentEventOnce,
} from './ledger.ts';

export function getFlutterwavePublicKey(): string {
  return process.env.FLW_PUBLIC_KEY?.trim() || process.env.VITE_FLW_PUBLIC_KEY?.trim() || '';
}

export function getMissingFlutterwaveEnvVars(): string[] {
  const missing: string[] = [];
  if (!getFlutterwavePublicKey()) missing.push('FLW_PUBLIC_KEY');
  if (!process.env.FLW_SECRET_KEY?.trim()) missing.push('FLW_SECRET_KEY');
  if (!process.env.FLW_SECRET_HASH?.trim()) missing.push('FLW_SECRET_HASH');
  return missing;
}

export function isFlutterwaveConfigured(): boolean {
  return Boolean(getFlutterwavePublicKey() && process.env.FLW_SECRET_KEY?.trim());
}

function getFlutterwaveBaseUrl(): string {
  return (process.env.FLW_BASE_URL?.trim() || 'https://api.flutterwave.com/v3').replace(/\/$/, '');
}

export function verifyFlutterwaveWebhookSignature(headerValue: unknown): boolean {
  const secretHash = process.env.FLW_SECRET_HASH?.trim();
  if (!secretHash || typeof headerValue !== 'string' || !headerValue) {
    return false;
  }
  const expectedDigest = crypto.createHash('sha256').update(secretHash).digest();
  const actualDigest = crypto.createHash('sha256').update(headerValue).digest();
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}

export interface FlutterwaveVerifyResponse {
  status?: string;
  message?: string;
  data?: {
    id?: number | string;
    tx_ref?: string;
    flw_ref?: string;
    amount?: number | string;
    charged_amount?: number | string;
    currency?: string;
    status?: string;
    payment_type?: string;
    card?: {
      last_4digits?: string;
      type?: string;
    };
  };
}

export async function verifyAndFulfillFlutterwaveTransaction(params: {
  transactionId: string;
  expectedTxRef?: string;
  sourceEventType: string;
}): Promise<{
  verified: boolean;
  alreadyFulfilled?: boolean;
  reason?: string;
}> {
  const secretKey = process.env.FLW_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new Error('Flutterwave secret key (FLW_SECRET_KEY) is not configured on the backend.');
  }

  const txId = String(params.transactionId).replace(/[^a-zA-Z0-9_-]/g, '');
  if (!txId) {
    return { verified: false, reason: 'Invalid Flutterwave transaction ID.' };
  }

  const verifyUrl = `${getFlutterwaveBaseUrl()}/transactions/${encodeURIComponent(txId)}/verify`;
  const res = await fetch(verifyUrl, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
  });

  const payload = (await res.json().catch(() => ({}))) as FlutterwaveVerifyResponse;
  const tx = payload.data;

  if (!res.ok || payload.status !== 'success' || !tx) {
    return {
      verified: false,
      reason: payload.message || `Flutterwave verification failed (HTTP ${res.status}).`,
    };
  }

  const txRef = String(tx.tx_ref || '');
  if (!txRef || (params.expectedTxRef && txRef !== params.expectedTxRef)) {
    recordPaymentEventOnce({
      provider: 'FLUTTERWAVE',
      eventReference: `flw_ref_mismatch:${txId}:${txRef}`,
      transactionRef: params.expectedTxRef || txRef,
      eventType: `${params.sourceEventType}.ref_mismatch`,
      processingStatus: 'FAILED',
      metadata: { transactionId: txId, expectedTxRef: params.expectedTxRef, gotTxRef: txRef },
    });
    return { verified: false, reason: 'Transaction reference mismatch.' };
  }

  const payment = getPaymentByTransactionRef(txRef);
  if (!payment || payment.provider !== 'FLUTTERWAVE') {
    return { verified: false, reason: 'Unknown payment transaction reference.' };
  }

  const order = getOrderById(payment.orderId);
  if (!order) {
    return { verified: false, reason: 'Associated order not found.' };
  }

  const txStatus = String(tx.status || '').toLowerCase();
  const txCurrency = String(tx.currency || '').toUpperCase();
  const txAmount = Number(tx.amount ?? 0);

  if (txStatus !== 'successful') {
    recordPaymentEventOnce({
      provider: 'FLUTTERWAVE',
      eventReference: `flw_status:${txId}:${txStatus}`,
      transactionRef: txRef,
      eventType: `${params.sourceEventType}.${txStatus || 'failed'}`,
      processingStatus: 'VERIFIED',
      metadata: { transactionId: txId, status: txStatus, currency: txCurrency, amount: txAmount },
    });
    markPaymentFailedOrCancelled({
      transactionRef: txRef,
      paymentStatus: txStatus === 'cancelled' ? 'CANCELLED' : 'FAILED',
      orderStatus: txStatus === 'cancelled' ? 'CANCELLED' : 'FAILED',
      reason: `Flutterwave status: ${txStatus || 'unsuccessful'}`,
    });
    return { verified: false, reason: `Transaction status is "${txStatus}".` };
  }

  if (txCurrency !== payment.currency) {
    recordPaymentEventOnce({
      provider: 'FLUTTERWAVE',
      eventReference: `flw_currency_mismatch:${txId}:${txCurrency}`,
      transactionRef: txRef,
      eventType: `${params.sourceEventType}.currency_mismatch`,
      processingStatus: 'FAILED',
      metadata: { expectedCurrency: payment.currency, gotCurrency: txCurrency, transactionId: txId },
    });
    markPaymentFailedOrCancelled({
      transactionRef: txRef,
      paymentStatus: 'FAILED',
      orderStatus: 'FAILED',
      reason: `Currency mismatch: expected ${payment.currency}, received ${txCurrency}`,
    });
    return {
      verified: false,
      reason: `Currency mismatch (expected ${payment.currency}, got ${txCurrency}).`,
    };
  }

  if (txAmount + 0.01 < Number(payment.amount)) {
    recordPaymentEventOnce({
      provider: 'FLUTTERWAVE',
      eventReference: `flw_amount_mismatch:${txId}:${txAmount}`,
      transactionRef: txRef,
      eventType: `${params.sourceEventType}.amount_mismatch`,
      processingStatus: 'FAILED',
      metadata: { expectedAmount: payment.amount, gotAmount: txAmount, transactionId: txId },
    });
    markPaymentFailedOrCancelled({
      transactionRef: txRef,
      paymentStatus: 'FAILED',
      orderStatus: 'FAILED',
      reason: `Paid ${txAmount} ${txCurrency} is less than required ${payment.amount} ${payment.currency}`,
    });
    return {
      verified: false,
      reason: `Paid amount (${txAmount} ${txCurrency}) does not match order total.`,
    };
  }

  const last4 = tx.card?.last_4digits ? String(tx.card.last_4digits).slice(-4) : 'CARD';
  const result = fulfillOrderAtomically({
    transactionRef: txRef,
    providerTransactionId: String(tx.id ?? txId),
    paymentLast4: last4,
    eventReference: `flw_verified:${txId}:${txRef}`,
    provider: 'FLUTTERWAVE',
    eventType: params.sourceEventType,
    metadata: {
      transactionId: tx.id ?? txId,
      flwRef: tx.flw_ref || null,
      currency: txCurrency,
      amount: txAmount,
      paymentType: tx.payment_type || 'card',
      cardType: tx.card?.type || null,
    },
  });

  return { verified: true, alreadyFulfilled: result.alreadyFulfilled };
}
