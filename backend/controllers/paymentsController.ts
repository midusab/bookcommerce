import crypto from 'node:crypto';
import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { getMerchantSupportedCurrencies } from '../services/currency.ts';
import {
  getFlutterwavePublicKey,
  getMissingFlutterwaveEnvVars,
  isFlutterwaveConfigured,
  verifyAndFulfillFlutterwaveTransaction,
  verifyFlutterwaveWebhookSignature,
} from '../services/flutterwave.ts';
import {
  createPendingOrderAndPayment,
  getCurrencyQuoteByIdForUser,
  getOrderById,
  getPaymentByTransactionRef,
  recordPaymentEventOnce,
} from '../services/ledger.ts';
import {
  getMissingDarajaEnvVars,
  initiateMpesaStkPush,
  isMpesaConfigured,
  normalizeKenyanMpesaPhone,
  processMpesaCallbackPayload,
  queryMpesaStkPushStatus,
  verifyDarajaCallbackToken,
} from '../services/mpesa.ts';
import { createOrderNumber, extractClientIp } from '../utils/network.ts';

export function getPaymentsConfig(_req: Request, res: Response): void {
  const merchantCurrencies = getMerchantSupportedCurrencies();
  res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
  res.json({
    mpesaConfigured: isMpesaConfigured(),
    flutterwaveConfigured: isFlutterwaveConfigured(),
    flwPublicKey: getFlutterwavePublicKey() || null,
    merchantCurrencies,
    settlementNote:
      'International card payments are processed securely in your selected currency.',
    missingMpesaConfig: [],
    missingFlutterwaveConfig: [],
  });
}

export async function initiateMpesaPayment(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);

  if (!isMpesaConfigured()) {
    const missing = getMissingDarajaEnvVars();
    console.warn('[payments] M-Pesa unavailable; missing env vars:', missing.join(', '));
    res.status(503).json({
      code: 'GATEWAY_NOT_CONFIGURED',
      error: 'M-Pesa is temporarily unavailable. Please try again shortly or pay with card.',
    });
    return;
  }

  const body = req.body as {
    quoteId?: string;
    customerName?: string;
    customerEmail?: string;
    countryCode?: string;
    phoneNumber?: string;
  };

  const quoteId = String(body?.quoteId || '').trim();
  const customerName = String(body?.customerName || authUser.name || 'Reader')
    .trim()
    .slice(0, 120);
  const customerEmail = String(body?.customerEmail || authUser.email || '')
    .trim()
    .slice(0, 254);
  const countryCode = String(body?.countryCode || 'KE')
    .trim()
    .toUpperCase()
    .slice(0, 8);
  const phoneNumber = String(body?.phoneNumber || '').trim();

  if (!quoteId || !customerEmail.includes('@')) {
    res.status(400).json({ error: 'Please enter a valid email address and try again.' });
    return;
  }

  const normalizedPhone = normalizeKenyanMpesaPhone(phoneNumber);
  if (!normalizedPhone) {
    res.status(400).json({
      error: 'Please enter a valid Safaricom M-Pesa number (e.g. 0712 345 678).',
    });
    return;
  }

  const quote = getCurrencyQuoteByIdForUser(quoteId, authUser.uid);
  if (!quote) {
    res.status(404).json({ error: 'Your checkout session was not found. Please refresh and try again.' });
    return;
  }
  if (quote.expiresAtMs <= Date.now()) {
    res.status(409).json({
      code: 'QUOTE_EXPIRED',
      error: 'Your price quote expired. Please refresh your quote before paying.',
    });
    return;
  }
  if (quote.paymentCurrency !== 'KES') {
    res.status(400).json({
      error: 'Please switch your currency to KES to pay with M-Pesa.',
    });
    return;
  }

  const orderId = `ord_${crypto.randomUUID()}`;
  const orderNumber = createOrderNumber();
  const transactionRef = `ML-MP-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  try {
    const { order, payment } = createPendingOrderAndPayment({
      orderId,
      orderNumber,
      userId: authUser.uid,
      customerName,
      customerEmail,
      countryCode,
      provider: 'MPESA_DARAJA',
      quote,
      transactionRef,
      paymentLast4: normalizedPhone.slice(-4),
    });

    const stk = await initiateMpesaStkPush({
      orderNumber: order.orderNumber,
      transactionRef,
      amountKes: quote.baseAmountKes,
      phoneNumber: normalizedPhone,
    });

    res.status(201).json({
      order: getOrderById(order.id),
      payment: getPaymentByTransactionRef(payment.transactionRef),
      stkPrompt: stk,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to initiate M-Pesa payment.';
    console.error('[payments] M-Pesa initiation failed:', message);
    if (message === 'QUOTE_EXPIRED') {
      res.status(409).json({
        code: 'QUOTE_EXPIRED',
        error: 'Your price quote expired. Please refresh your quote and try again.',
      });
      return;
    }
    res.status(502).json({
      error: 'We could not send the M-Pesa prompt to your phone. Please check your number and try again.',
    });
  }
}

export async function initiateFlutterwavePayment(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);

  if (!isFlutterwaveConfigured()) {
    const missing = getMissingFlutterwaveEnvVars();
    console.warn('[payments] Card payments unavailable; missing env vars:', missing.join(', '));
    res.status(503).json({
      code: 'GATEWAY_NOT_CONFIGURED',
      error: 'Card payment is temporarily unavailable. Please try again shortly or use M-Pesa.',
    });
    return;
  }

  const body = req.body as {
    quoteId?: string;
    customerName?: string;
    customerEmail?: string;
    countryCode?: string;
  };

  const quoteId = String(body?.quoteId || '').trim();
  const customerName = String(body?.customerName || authUser.name || 'Reader')
    .trim()
    .slice(0, 120);
  const customerEmail = String(body?.customerEmail || authUser.email || '')
    .trim()
    .slice(0, 254);
  const countryCode = String(body?.countryCode || 'US')
    .trim()
    .toUpperCase()
    .slice(0, 8);

  if (!quoteId || !customerEmail.includes('@')) {
    res.status(400).json({ error: 'Valid quoteId and customerEmail are required.' });
    return;
  }

  const quote = getCurrencyQuoteByIdForUser(quoteId, authUser.uid);
  if (!quote) {
    res.status(404).json({ error: 'Currency quote not found for this account.' });
    return;
  }
  if (quote.expiresAtMs <= Date.now()) {
    res.status(409).json({
      code: 'QUOTE_EXPIRED',
      error: 'Your 15-minute price quote expired. Please refresh the quote before paying.',
    });
    return;
  }

  const merchantCurrencies = getMerchantSupportedCurrencies();
  if (!merchantCurrencies.includes(quote.paymentCurrency)) {
    res.status(400).json({
      error: `${quote.paymentCurrency} is not enabled on the merchant account (${merchantCurrencies.join(', ')} supported).`,
    });
    return;
  }

  const orderId = `ord_${crypto.randomUUID()}`;
  const orderNumber = createOrderNumber();
  const transactionRef = `ML-FLW-${Date.now()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  try {
    const { order, payment } = createPendingOrderAndPayment({
      orderId,
      orderNumber,
      userId: authUser.uid,
      customerName,
      customerEmail,
      countryCode,
      provider: 'FLUTTERWAVE',
      quote,
      transactionRef,
    });

    res.status(201).json({
      order,
      payment,
      flutterwaveConfig: {
        public_key: getFlutterwavePublicKey(),
        tx_ref: payment.transactionRef,
        amount: order.totalAmount,
        currency: order.paymentCurrency,
        payment_options: 'card',
        customer: {
          email: order.customerEmail,
          name: order.customerName,
        },
        meta: {
          orderId: order.id,
          orderNumber: order.orderNumber,
          quoteId: quote.id,
          userId: order.userId,
        },
        customizations: {
          title: 'MeLibrary',
          description: `${order.items.length} Digital ${order.items.length === 1 ? 'Edition' : 'Editions'} (${order.orderNumber})`,
        },
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to initiate Flutterwave checkout.';
    if (message === 'QUOTE_EXPIRED') {
      res.status(409).json({
        code: 'QUOTE_EXPIRED',
        error: 'Your 15-minute checkout quote expired. Please refresh your quote.',
      });
      return;
    }
    res.status(400).json({ error: message });
  }
}

export async function verifyFlutterwavePayment(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);
  const body = req.body as { transactionId?: string | number; txRef?: string };
  const transactionId = String(body?.transactionId ?? '').trim();
  const txRef = String(body?.txRef || '').trim();
  if (!transactionId || !txRef) {
    res.status(400).json({ error: 'transactionId and txRef are required.' });
    return;
  }

  const existingPayment = getPaymentByTransactionRef(txRef);
  if (!existingPayment) {
    res.status(404).json({ error: 'Payment transaction reference not found.' });
    return;
  }
  const existingOrder = getOrderById(existingPayment.orderId);
  if (!existingOrder || existingOrder.userId !== authUser.uid) {
    res.status(403).json({ error: 'Access denied for this payment reference.' });
    return;
  }

  try {
    const result = await verifyAndFulfillFlutterwaveTransaction({
      transactionId,
      expectedTxRef: txRef,
      sourceEventType: 'client_callback_verify',
    });

    const updatedOrder = getOrderById(existingOrder.id);
    const updatedPayment = getPaymentByTransactionRef(txRef);
    if (!result.verified) {
      res.status(400).json({
        verified: false,
        error: result.reason || 'Payment could not be verified with Flutterwave.',
        order: updatedOrder,
        payment: updatedPayment,
      });
      return;
    }

    res.json({
      verified: true,
      alreadyFulfilled: Boolean(result.alreadyFulfilled),
      order: updatedOrder,
      payment: updatedPayment,
    });
  } catch (err) {
    res.status(502).json({
      verified: false,
      error: err instanceof Error ? err.message : 'Verification request failed.',
    });
  }
}

export async function getPaymentStatus(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);
  const txRef = String(req.params.txRef || '').trim();
  const payment = getPaymentByTransactionRef(txRef);
  if (!payment) {
    res.status(404).json({ error: 'Payment reference not found.' });
    return;
  }
  const order = getOrderById(payment.orderId);
  if (!order || order.userId !== authUser.uid) {
    res.status(403).json({ error: 'Access denied.' });
    return;
  }

  if (
    payment.provider === 'MPESA_DARAJA' &&
    (payment.status === 'INITIATED' || payment.status === 'PENDING')
  ) {
    try {
      await queryMpesaStkPushStatus(txRef);
    } catch {
      // Ignore transient Daraja query failures while awaiting callback
    }
  }

  res.json({
    order: getOrderById(order.id),
    payment: getPaymentByTransactionRef(txRef),
  });
}

export function handleMpesaWebhook(req: Request, res: Response): void {
  if (!verifyDarajaCallbackToken(req.query.token)) {
    recordPaymentEventOnce({
      provider: 'MPESA_DARAJA',
      eventReference: `mpesa_bad_token:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`,
      eventType: 'stkCallback.rejected_token',
      processingStatus: 'REJECTED_SIGNATURE',
      metadata: { remoteIp: extractClientIp(req) },
    });
    res.status(401).json({ ResultCode: 1, ResultDesc: 'Unauthorized' });
    return;
  }

  try {
    processMpesaCallbackPayload(req.body);
  } catch (err) {
    console.error('M-Pesa callback processing error:', err);
  }

  res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
}

export function handleFlutterwaveWebhook(req: Request, res: Response): void {
  const signature = req.headers['verif-hash'];
  if (!verifyFlutterwaveWebhookSignature(signature)) {
    recordPaymentEventOnce({
      provider: 'FLUTTERWAVE',
      eventReference: `flw_bad_sig:${Date.now()}:${crypto.randomBytes(4).toString('hex')}`,
      eventType: 'webhook.rejected_signature',
      processingStatus: 'REJECTED_SIGNATURE',
      metadata: { remoteIp: extractClientIp(req) },
    });
    res.status(401).send('Unauthorized');
    return;
  }

  res.status(200).end();

  const payload = req.body as {
    event?: string;
    data?: {
      id?: number | string;
      tx_ref?: string;
      status?: string;
    };
  };

  if (payload?.event === 'charge.completed' && payload?.data?.id) {
    const txId = String(payload.data.id);
    const txRef = payload.data.tx_ref ? String(payload.data.tx_ref) : undefined;
    void verifyAndFulfillFlutterwaveTransaction({
      transactionId: txId,
      expectedTxRef: txRef,
      sourceEventType: 'webhook.charge.completed',
    }).catch((err) => {
      console.error('Async Flutterwave webhook verification error:', err);
    });
  }
}
