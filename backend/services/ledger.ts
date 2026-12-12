import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import type { ServerBookFormat } from './catalog.ts';
import { emitPaymentUpdate } from './paymentEvents.ts';
import { getAudioSubscriptionPlan } from './pricingEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export type SupportedCurrency = 'KES' | 'USD' | 'GBP' | 'EUR';
export type PaymentProviderType = 'MPESA_DARAJA' | 'FLUTTERWAVE';
export type LedgerOrderStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED';
export type LedgerPaymentStatus =
  | 'INITIATED'
  | 'PENDING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'CANCELLED';
export type PaymentEventProcessingStatus =
  | 'RECEIVED'
  | 'VERIFIED'
  | 'IGNORED_DUPLICATE'
  | 'REJECTED_SIGNATURE'
  | 'FAILED';

export type BookAccessMode =
  | 'web_read'
  | 'web_read_plus_pdf'
  | 'pdf_export_upgrade'
  | 'audio_subscription';

export interface AudioSubscriptionStatus {
  active: boolean;
  planId: string | null;
  planName: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  daysRemaining: number;
}

export type NewsletterStatus = 'subscribed' | 'unsubscribed';
export type NewsletterSubscribeOutcome = 'subscribed' | 'resubscribed' | 'already-subscribed';

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  status: NewsletterStatus;
  source: string;
  userId: string;
  unsubscribeToken: string;
  ipAddress: string;
  userAgent: string;
  subscribedAt: string;
  unsubscribedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSnapshotItem {
  bookId: string;
  title: string;
  author: string;
  format: ServerBookFormat;
  quantity: number;
  baseKesPrice: number;
  originalBaseKesPrice?: number;
  unitAmount: number;
  originalUnitAmount?: number;
  coverImage: string;
  accessMode?: BookAccessMode;
  discountPercent?: number;
  discountReasons?: string[];
  pdfExportFeeKes?: number;
}

export interface LedgerOrder {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  countryCode: string;
  baseCurrency: 'KES';
  baseSubtotalKes: number;
  paymentCurrency: SupportedCurrency;
  totalAmount: number;
  provider: PaymentProviderType;
  status: LedgerOrderStatus;
  quoteId: string;
  items: OrderSnapshotItem[];
  accessCode?: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerCurrencyQuote {
  id: string;
  quoteRef: string;
  userId: string;
  cartHash: string;
  baseCurrency: 'KES';
  paymentCurrency: SupportedCurrency;
  exchangeRate: number;
  roundingPolicy: string;
  baseAmountKes: number;
  convertedAmount: number;
  merchantSupported: boolean;
  fallbackNotice: string | null;
  items: OrderSnapshotItem[];
  expiresAtMs: number;
  consumedOrderId: string | null;
  createdAt: string;
}

export interface LedgerPayment {
  id: string;
  orderId: string;
  provider: PaymentProviderType;
  transactionRef: string;
  providerTransactionId: string | null;
  merchantRequestId: string | null;
  amount: number;
  currency: SupportedCurrency;
  paymentLast4: string;
  status: LedgerPaymentStatus;
  statusReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LedgerPurchaseEntitlement {
  id: string;
  orderId: string;
  userId: string;
  bookId: string;
  format: ServerBookFormat;
  status: 'ACTIVE' | 'REVOKED';
  pdfExportUnlocked: boolean;
  grantedAt: string;
}

export const CURRENT_POLICY_VERSION = '2026-12-v1';

export interface PolicyAcceptanceRecord {
  id: string;
  userId: string;
  policyVersion: string;
  acceptedAt: string;
}

function resolveDbPath(): string {
  const configured = process.env.LEDGER_DB_PATH?.trim();
  if (configured) {
    return path.resolve(configured);
  }
  return path.resolve(__dirname, '..', '.data', 'melibrary_payments.sqlite');
}

const dbPath = resolveDbPath();
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const ledgerDb = new DatabaseSync(dbPath);
ledgerDb.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS currency_quotes (
    id TEXT PRIMARY KEY,
    quote_ref TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    cart_hash TEXT NOT NULL,
    base_currency TEXT NOT NULL,
    payment_currency TEXT NOT NULL,
    exchange_rate REAL NOT NULL,
    rounding_policy TEXT NOT NULL,
    base_amount_kes INTEGER NOT NULL,
    converted_amount REAL NOT NULL,
    merchant_supported INTEGER NOT NULL DEFAULT 1,
    fallback_notice TEXT,
    items_json TEXT NOT NULL,
    expires_at_ms INTEGER NOT NULL,
    consumed_order_id TEXT,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_quotes_user_created ON currency_quotes(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    order_number TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    customer_name TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    country_code TEXT NOT NULL,
    base_currency TEXT NOT NULL,
    base_subtotal_kes INTEGER NOT NULL,
    payment_currency TEXT NOT NULL,
    total_amount REAL NOT NULL,
    provider TEXT NOT NULL,
    status TEXT NOT NULL,
    quote_id TEXT NOT NULL REFERENCES currency_quotes(id),
    items_json TEXT NOT NULL,
    paid_at TEXT,
    access_code TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at DESC);

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    provider TEXT NOT NULL,
    transaction_ref TEXT NOT NULL UNIQUE,
    provider_transaction_id TEXT UNIQUE,
    merchant_request_id TEXT,
    amount REAL NOT NULL,
    currency TEXT NOT NULL,
    payment_last4 TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    status_reason TEXT,
    verified_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_payments_order ON payments(order_id);

  CREATE TABLE IF NOT EXISTS payment_events (
    id TEXT PRIMARY KEY,
    provider TEXT NOT NULL,
    event_reference TEXT NOT NULL UNIQUE,
    transaction_ref TEXT,
    event_type TEXT NOT NULL,
    processing_status TEXT NOT NULL,
    metadata_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_payment_events_tx_ref ON payment_events(transaction_ref);`);
try {
  const cols = ledgerDb.prepare('PRAGMA table_info(orders)').all() as { name?: string }[];
  if (!cols.some((c) => c.name === 'access_code')) {
    ledgerDb.exec('ALTER TABLE orders ADD COLUMN access_code TEXT');
  }
} catch {
  // Ignore if already exists
}
ledgerDb.exec(`

  CREATE TABLE IF NOT EXISTS purchase_entitlements (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL REFERENCES orders(id),
    user_id TEXT NOT NULL,
    book_id TEXT NOT NULL,
    format TEXT NOT NULL,
    status TEXT NOT NULL,
    export_unlocked INTEGER NOT NULL DEFAULT 0,
    granted_at TEXT NOT NULL,
    UNIQUE(order_id, book_id, format)
  );

  CREATE INDEX IF NOT EXISTS idx_entitlements_user_book ON purchase_entitlements(user_id, book_id, format, status);

  CREATE TABLE IF NOT EXISTS policy_acceptances (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    policy_version TEXT NOT NULL,
    accepted_at TEXT NOT NULL,
    ip_address TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    UNIQUE(user_id, policy_version)
  );

  CREATE TABLE IF NOT EXISTS audio_subscriptions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    order_id TEXT NOT NULL REFERENCES orders(id),
    plan_id TEXT NOT NULL,
    plan_name TEXT NOT NULL,
    status TEXT NOT NULL,
    started_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_audio_subs_user_expires ON audio_subscriptions(user_id, expires_at DESC);

  CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'subscribed',
    source TEXT NOT NULL DEFAULT 'footer',
    user_id TEXT NOT NULL DEFAULT '',
    unsubscribe_token TEXT NOT NULL UNIQUE,
    ip_address TEXT NOT NULL DEFAULT '',
    user_agent TEXT NOT NULL DEFAULT '',
    subscribed_at TEXT NOT NULL,
    unsubscribed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_newsletter_status_created ON newsletter_subscribers(status, created_at DESC);
  CREATE INDEX IF NOT EXISTS idx_newsletter_token ON newsletter_subscribers(unsubscribe_token);
`);
try {
  const peCols = ledgerDb.prepare('PRAGMA table_info(purchase_entitlements)').all() as {
    name?: string;
  }[];
  if (!peCols.some((c) => c.name === 'export_unlocked')) {
    ledgerDb.exec(
      'ALTER TABLE purchase_entitlements ADD COLUMN export_unlocked INTEGER NOT NULL DEFAULT 0'
    );
  }
} catch {
  // Ignore if already exists
}

export function runInTransaction<T>(fn: () => T): T {
  ledgerDb.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    ledgerDb.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      ledgerDb.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors
    }
    throw err;
  }
}

function mapQuoteRow(row: Record<string, unknown>): LedgerCurrencyQuote {
  return {
    id: String(row.id),
    quoteRef: String(row.quote_ref),
    userId: String(row.user_id),
    cartHash: String(row.cart_hash),
    baseCurrency: 'KES',
    paymentCurrency: String(row.payment_currency) as SupportedCurrency,
    exchangeRate: Number(row.exchange_rate),
    roundingPolicy: String(row.rounding_policy),
    baseAmountKes: Number(row.base_amount_kes),
    convertedAmount: Number(row.converted_amount),
    merchantSupported: Boolean(row.merchant_supported),
    fallbackNotice: row.fallback_notice ? String(row.fallback_notice) : null,
    items: JSON.parse(String(row.items_json)) as OrderSnapshotItem[],
    expiresAtMs: Number(row.expires_at_ms),
    consumedOrderId: row.consumed_order_id ? String(row.consumed_order_id) : null,
    createdAt: String(row.created_at),
  };
}

function mapOrderRow(row: Record<string, unknown>): LedgerOrder {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    userId: String(row.user_id),
    customerName: String(row.customer_name),
    customerEmail: String(row.customer_email),
    countryCode: String(row.country_code),
    baseCurrency: 'KES',
    baseSubtotalKes: Number(row.base_subtotal_kes),
    paymentCurrency: String(row.payment_currency) as SupportedCurrency,
    totalAmount: Number(row.total_amount),
    provider: String(row.provider) as PaymentProviderType,
    status: String(row.status) as LedgerOrderStatus,
    quoteId: String(row.quote_id),
    items: JSON.parse(String(row.items_json)) as OrderSnapshotItem[],
    accessCode: row.access_code ? String(row.access_code) : null,
    paidAt: row.paid_at ? String(row.paid_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapPaymentRow(row: Record<string, unknown>): LedgerPayment {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    provider: String(row.provider) as PaymentProviderType,
    transactionRef: String(row.transaction_ref),
    providerTransactionId: row.provider_transaction_id
      ? String(row.provider_transaction_id)
      : null,
    merchantRequestId: row.merchant_request_id ? String(row.merchant_request_id) : null,
    amount: Number(row.amount),
    currency: String(row.currency) as SupportedCurrency,
    paymentLast4: String(row.payment_last4 || ''),
    status: String(row.status) as LedgerPaymentStatus,
    statusReason: row.status_reason ? String(row.status_reason) : null,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function insertCurrencyQuote(quote: Omit<LedgerCurrencyQuote, 'consumedOrderId'>): LedgerCurrencyQuote {
  ledgerDb
    .prepare(
      `INSERT INTO currency_quotes (
        id, quote_ref, user_id, cart_hash, base_currency, payment_currency,
        exchange_rate, rounding_policy, base_amount_kes, converted_amount,
        merchant_supported, fallback_notice, items_json, expires_at_ms, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      quote.id,
      quote.quoteRef,
      quote.userId,
      quote.cartHash,
      quote.baseCurrency,
      quote.paymentCurrency,
      quote.exchangeRate,
      quote.roundingPolicy,
      quote.baseAmountKes,
      quote.convertedAmount,
      quote.merchantSupported ? 1 : 0,
      quote.fallbackNotice,
      JSON.stringify(quote.items),
      quote.expiresAtMs,
      quote.createdAt
    );

  return { ...quote, consumedOrderId: null };
}

export function getCurrencyQuoteByIdForUser(
  quoteId: string,
  userId: string
): LedgerCurrencyQuote | null {
  const row = ledgerDb
    .prepare('SELECT * FROM currency_quotes WHERE (id = ? OR quote_ref = ?) AND user_id = ?')
    .get(quoteId, quoteId, userId) as Record<string, unknown> | undefined;
  return row ? mapQuoteRow(row) : null;
}

export function getCurrencyQuoteById(quoteId: string): LedgerCurrencyQuote | null {
  const row = ledgerDb
    .prepare('SELECT * FROM currency_quotes WHERE id = ? OR quote_ref = ?')
    .get(quoteId, quoteId) as Record<string, unknown> | undefined;
  return row ? mapQuoteRow(row) : null;
}

export function createPendingOrderAndPayment(params: {
  orderId: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  countryCode: string;
  provider: PaymentProviderType;
  quote: LedgerCurrencyQuote;
  transactionRef: string;
  paymentLast4?: string;
}): { order: LedgerOrder; payment: LedgerPayment } {
  return runInTransaction(() => {
    const freshQuote = getCurrencyQuoteByIdForUser(params.quote.id, params.userId);
    if (!freshQuote) {
      throw new Error('Quote not found.');
    }
    if (freshQuote.expiresAtMs <= Date.now()) {
      throw new Error('QUOTE_EXPIRED');
    }
    if (freshQuote.consumedOrderId) {
      throw new Error('QUOTE_ALREADY_USED');
    }

    const now = new Date().toISOString();
    ledgerDb
      .prepare(
        `INSERT INTO orders (
          id, order_number, user_id, customer_name, customer_email, country_code,
          base_currency, base_subtotal_kes, payment_currency, total_amount,
          provider, status, quote_id, items_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.orderId,
        params.orderNumber,
        params.userId,
        params.customerName,
        params.customerEmail,
        params.countryCode,
        'KES',
        freshQuote.baseAmountKes,
        freshQuote.paymentCurrency,
        freshQuote.convertedAmount,
        params.provider,
        'PENDING',
        freshQuote.id,
        JSON.stringify(freshQuote.items),
        now,
        now
      );

    ledgerDb
      .prepare('UPDATE currency_quotes SET consumed_order_id = ? WHERE id = ?')
      .run(params.orderId, freshQuote.id);

    const paymentId = `pay_${crypto.randomUUID()}`;
    ledgerDb
      .prepare(
        `INSERT INTO payments (
          id, order_id, provider, transaction_ref, amount, currency,
          payment_last4, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        paymentId,
        params.orderId,
        params.provider,
        params.transactionRef,
        freshQuote.convertedAmount,
        freshQuote.paymentCurrency,
        params.paymentLast4 || '',
        'INITIATED',
        now,
        now
      );

    const order = getOrderById(params.orderId)!;
    const payment = getPaymentByTransactionRef(params.transactionRef)!;
    return { order, payment };
  });
}

export function getOrderById(orderId: string): LedgerOrder | null {
  const row = ledgerDb
    .prepare('SELECT * FROM orders WHERE id = ? OR order_number = ?')
    .get(orderId, orderId) as Record<string, unknown> | undefined;
  return row ? mapOrderRow(row) : null;
}

export function getUserOrders(userId: string): {
  order: LedgerOrder;
  payment: LedgerPayment | null;
  quote: LedgerCurrencyQuote | null;
}[] {
  const rows = ledgerDb
    .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 50')
    .all(userId) as Record<string, unknown>[];

  return rows.map((row) => {
    const order = mapOrderRow(row);
    const paymentRow = ledgerDb
      .prepare('SELECT * FROM payments WHERE order_id = ? ORDER BY created_at DESC LIMIT 1')
      .get(order.id) as Record<string, unknown> | undefined;
    const quote = getCurrencyQuoteById(order.quoteId);
    return {
      order,
      payment: paymentRow ? mapPaymentRow(paymentRow) : null,
      quote,
    };
  });
}

export function getPaymentByTransactionRef(txRef: string): LedgerPayment | null {
  const row = ledgerDb
    .prepare('SELECT * FROM payments WHERE transaction_ref = ?')
    .get(txRef) as Record<string, unknown> | undefined;
  return row ? mapPaymentRow(row) : null;
}

export function getPaymentByProviderTransactionId(providerTxId: string): LedgerPayment | null {
  const row = ledgerDb
    .prepare('SELECT * FROM payments WHERE provider_transaction_id = ?')
    .get(providerTxId) as Record<string, unknown> | undefined;
  return row ? mapPaymentRow(row) : null;
}

export function markPaymentProcessing(params: {
  transactionRef: string;
  providerTransactionId?: string | null;
  merchantRequestId?: string | null;
  statusReason?: string | null;
}): void {
  const now = new Date().toISOString();
  runInTransaction(() => {
    const payment = getPaymentByTransactionRef(params.transactionRef);
    if (!payment || payment.status === 'SUCCEEDED') return;

    ledgerDb
      .prepare(
        `UPDATE payments
         SET status = 'PENDING',
             provider_transaction_id = COALESCE(?, provider_transaction_id),
             merchant_request_id = COALESCE(?, merchant_request_id),
             status_reason = COALESCE(?, status_reason),
             updated_at = ?
         WHERE transaction_ref = ?`
      )
      .run(
        params.providerTransactionId ?? null,
        params.merchantRequestId ?? null,
        params.statusReason ?? null,
        now,
        params.transactionRef
      );

    ledgerDb
      .prepare(
        `UPDATE orders SET status = 'PROCESSING', updated_at = ? WHERE id = ? AND status IN ('PENDING', 'PROCESSING')`
      )
      .run(now, payment.orderId);
  });
}

const cancelledTxNotices = new Map<
  string,
  { userId: string; orderNumber: string; reason: string; expiresAtMs: number }
>();

export function getCancelledNotice(
  transactionRef: string,
  userId: string
): { orderNumber: string; reason: string } | null {
  const entry = cancelledTxNotices.get(transactionRef);
  if (!entry) return null;
  if (Date.now() > entry.expiresAtMs) {
    cancelledTxNotices.delete(transactionRef);
    return null;
  }
  if (entry.userId !== userId) return null;
  return { orderNumber: entry.orderNumber, reason: entry.reason };
}

export function markPaymentFailedOrCancelled(params: {
  transactionRef: string;
  paymentStatus: 'FAILED' | 'CANCELLED';
  orderStatus: 'FAILED' | 'CANCELLED';
  reason: string;
}): void {
  const now = new Date().toISOString();
  runInTransaction(() => {
    const payment = getPaymentByTransactionRef(params.transactionRef);
    if (!payment || payment.status === 'SUCCEEDED') return;

    const order = getOrderById(payment.orderId);
    if (!order || order.status === 'PAID') return;

    if (params.paymentStatus === 'CANCELLED') {
      cancelledTxNotices.set(params.transactionRef, {
        userId: order.userId,
        orderNumber: order.orderNumber,
        reason: params.reason.slice(0, 300),
        expiresAtMs: Date.now() + 5 * 60_000,
      });
      ledgerDb
        .prepare('UPDATE currency_quotes SET consumed_order_id = NULL WHERE consumed_order_id = ?')
        .run(order.id);
      ledgerDb
        .prepare('DELETE FROM payment_events WHERE transaction_ref = ?')
        .run(params.transactionRef);
      ledgerDb.prepare('DELETE FROM payments WHERE order_id = ?').run(order.id);
      ledgerDb.prepare('DELETE FROM orders WHERE id = ?').run(order.id);
      emitPaymentUpdate(params.transactionRef, {
        order: { id: params.transactionRef, orderNumber: order.orderNumber, status: 'CANCELLED' },
        payment: {
          transactionRef: params.transactionRef,
          status: 'CANCELLED',
          statusReason: params.reason.slice(0, 300),
        },
      });
      return;
    }

    ledgerDb
      .prepare(
        `UPDATE payments SET status = ?, status_reason = ?, updated_at = ? WHERE id = ?`
      )
      .run(params.paymentStatus, params.reason.slice(0, 300), now, payment.id);

    ledgerDb
      .prepare(`UPDATE orders SET status = ?, updated_at = ? WHERE id = ? AND status != 'PAID'`)
      .run(params.orderStatus, now, order.id);

    emitPaymentUpdate(params.transactionRef, {
      order: getOrderById(order.id),
      payment: getPaymentByTransactionRef(params.transactionRef),
    });
  });
}

export function recordPaymentEventOnce(params: {
  provider: PaymentProviderType;
  eventReference: string;
  transactionRef?: string | null;
  eventType: string;
  processingStatus: PaymentEventProcessingStatus;
  metadata: Record<string, unknown>;
}): { inserted: boolean } {
  const existing = ledgerDb
    .prepare('SELECT id FROM payment_events WHERE event_reference = ?')
    .get(params.eventReference) as { id?: string } | undefined;

  if (existing?.id) {
    return { inserted: false };
  }

  ledgerDb
    .prepare(
      `INSERT INTO payment_events (
        id, provider, event_reference, transaction_ref, event_type,
        processing_status, metadata_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      `evt_${crypto.randomUUID()}`,
      params.provider,
      params.eventReference,
      params.transactionRef ?? null,
      params.eventType,
      params.processingStatus,
      JSON.stringify(params.metadata),
      new Date().toISOString()
    );

  return { inserted: true };
}

export function fulfillOrderAtomically(params: {
  transactionRef: string;
  providerTransactionId: string;
  paymentLast4?: string;
  eventReference: string;
  provider: PaymentProviderType;
  eventType: string;
  metadata: Record<string, unknown>;
}): { alreadyFulfilled: boolean; order: LedgerOrder; payment: LedgerPayment } {
  return runInTransaction(() => {
    const payment = getPaymentByTransactionRef(params.transactionRef);
    if (!payment) {
      throw new Error(`Payment reference not found: ${params.transactionRef}`);
    }
    const order = getOrderById(payment.orderId);
    if (!order) {
      throw new Error(`Order not found for payment: ${payment.orderId}`);
    }

    const evtCheck = ledgerDb
      .prepare('SELECT id FROM payment_events WHERE event_reference = ?')
      .get(params.eventReference) as { id?: string } | undefined;

    if (order.status === 'PAID' || payment.status === 'SUCCEEDED') {
      if (!evtCheck?.id) {
        ledgerDb
          .prepare(
            `INSERT INTO payment_events (
              id, provider, event_reference, transaction_ref, event_type,
              processing_status, metadata_json, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            `evt_${crypto.randomUUID()}`,
            params.provider,
            params.eventReference,
            params.transactionRef,
            params.eventType,
            'IGNORED_DUPLICATE',
            JSON.stringify(params.metadata),
            new Date().toISOString()
          );
      }
      return { alreadyFulfilled: true, order, payment };
    }

    const now = new Date().toISOString();
    const rawHex = crypto.randomBytes(4).toString('hex').toUpperCase();
    const generatedAccessCode = `ML-${rawHex.slice(0, 4)}-${rawHex.slice(4, 8)}`;

    ledgerDb
      .prepare(
        `UPDATE payments
         SET status = 'SUCCEEDED',
             provider_transaction_id = ?,
             payment_last4 = COALESCE(NULLIF(?, ''), payment_last4),
             status_reason = 'Verified by provider API/callback',
             verified_at = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        params.providerTransactionId,
        params.paymentLast4 || '',
        now,
        now,
        payment.id
      );

    ledgerDb
      .prepare(
        `UPDATE orders
         SET status = 'PAID',
             paid_at = ?,
             access_code = COALESCE(access_code, ?),
             updated_at = ?
         WHERE id = ?`
      )
      .run(now, generatedAccessCode, now, order.id);

    const insertEntStmt = ledgerDb.prepare(
      `INSERT INTO purchase_entitlements (
        id, order_id, user_id, book_id, format, status, export_unlocked, granted_at
      ) VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?)
      ON CONFLICT(order_id, book_id, format) DO UPDATE SET
        export_unlocked = MAX(export_unlocked, excluded.export_unlocked)`
    );
    const unlockExistingStmt = ledgerDb.prepare(
      `UPDATE purchase_entitlements
       SET export_unlocked = 1
       WHERE user_id = ? AND book_id = ? AND status = 'ACTIVE'`
    );

    const insertAudioSubStmt = ledgerDb.prepare(
      `INSERT INTO audio_subscriptions (
        id, user_id, order_id, plan_id, plan_name, status, started_at, expires_at, created_at
      ) VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`
    );

    for (const item of order.items) {
      if (item.accessMode === 'audio_subscription') {
        const plan = getAudioSubscriptionPlan(item.bookId);
        const durationDays = plan?.durationDays || 30;
        const currentSub = getActiveAudioSubscription(order.userId);
        const startBaseMs =
          currentSub.active && currentSub.expiresAt
            ? Math.max(Date.now(), Date.parse(currentSub.expiresAt))
            : Date.now();
        const startedAt = new Date(startBaseMs).toISOString();
        const expiresAt = new Date(startBaseMs + durationDays * 24 * 60 * 60 * 1000).toISOString();

        insertAudioSubStmt.run(
          `asub_${crypto.randomUUID()}`,
          order.userId,
          order.id,
          plan?.id || item.bookId,
          plan?.name || item.title,
          startedAt,
          expiresAt,
          now
        );
        continue;
      }

      const unlocksPdfExport =
        item.accessMode === 'web_read_plus_pdf' || item.accessMode === 'pdf_export_upgrade'
          ? 1
          : 0;
      insertEntStmt.run(
        `ent_${crypto.randomUUID()}`,
        order.id,
        order.userId,
        item.bookId,
        item.format,
        unlocksPdfExport,
        now
      );
      if (unlocksPdfExport === 1) {
        unlockExistingStmt.run(order.userId, item.bookId);
      }
    }

    if (!evtCheck?.id) {
      ledgerDb
        .prepare(
          `INSERT INTO payment_events (
            id, provider, event_reference, transaction_ref, event_type,
            processing_status, metadata_json, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          `evt_${crypto.randomUUID()}`,
          params.provider,
          params.eventReference,
          params.transactionRef,
          params.eventType,
          'VERIFIED',
          JSON.stringify(params.metadata),
          now
        );
    }

    const fulfilledOrder = getOrderById(order.id)!;
    const fulfilledPayment = getPaymentByTransactionRef(params.transactionRef)!;

    emitPaymentUpdate(params.transactionRef, {
      order: fulfilledOrder,
      payment: fulfilledPayment,
    });

    return {
      alreadyFulfilled: false,
      order: fulfilledOrder,
      payment: fulfilledPayment,
    };
  });
}

function mapEntitlementRow(row: Record<string, unknown>): LedgerPurchaseEntitlement {
  return {
    id: String(row.id),
    orderId: String(row.order_id),
    userId: String(row.user_id),
    bookId: String(row.book_id),
    format: String(row.format) as ServerBookFormat,
    status: String(row.status) as 'ACTIVE' | 'REVOKED',
    pdfExportUnlocked: Boolean(Number(row.export_unlocked || 0)),
    grantedAt: String(row.granted_at),
  };
}

export function findActiveEntitlement(
  userId: string,
  bookId: string,
  format: ServerBookFormat
): LedgerPurchaseEntitlement | null {
  const row = ledgerDb
    .prepare(
      `SELECT pe.* FROM purchase_entitlements pe
       JOIN orders o ON o.id = pe.order_id
       WHERE pe.user_id = ? AND pe.book_id = ? AND pe.format = ?
         AND pe.status = 'ACTIVE' AND o.status = 'PAID'
       ORDER BY pe.export_unlocked DESC, pe.granted_at DESC
       LIMIT 1`
    )
    .get(userId, bookId, format) as Record<string, unknown> | undefined;

  return row ? mapEntitlementRow(row) : null;
}

export function findAnyActiveBookEntitlement(
  userId: string,
  bookId: string
): LedgerPurchaseEntitlement | null {
  const row = ledgerDb
    .prepare(
      `SELECT pe.* FROM purchase_entitlements pe
       JOIN orders o ON o.id = pe.order_id
       WHERE pe.user_id = ? AND pe.book_id = ?
         AND pe.status = 'ACTIVE' AND o.status = 'PAID'
       ORDER BY pe.export_unlocked DESC, pe.granted_at DESC
       LIMIT 1`
    )
    .get(userId, bookId) as Record<string, unknown> | undefined;

  return row ? mapEntitlementRow(row) : null;
}

export function hasPdfExportEntitlement(userId: string, bookId: string): boolean {
  const row = ledgerDb
    .prepare(
      `SELECT pe.id FROM purchase_entitlements pe
       JOIN orders o ON o.id = pe.order_id
       WHERE pe.user_id = ? AND pe.book_id = ?
         AND pe.status = 'ACTIVE' AND pe.export_unlocked = 1 AND o.status = 'PAID'
       LIMIT 1`
    )
    .get(userId, bookId) as { id?: string } | undefined;
  return Boolean(row?.id);
}

export function getUserEntitlements(userId: string): LedgerPurchaseEntitlement[] {
  const rows = ledgerDb
    .prepare(
      `SELECT pe.* FROM purchase_entitlements pe
       JOIN orders o ON o.id = pe.order_id
       WHERE pe.user_id = ? AND pe.status = 'ACTIVE' AND o.status = 'PAID'
       ORDER BY pe.granted_at DESC`
    )
    .all(userId) as Record<string, unknown>[];

  return rows.map(mapEntitlementRow);
}

export function recordPolicyAcceptance(params: {
  userId: string;
  policyVersion?: string;
  ipAddress?: string;
  userAgent?: string;
}): PolicyAcceptanceRecord {
  const version = (params.policyVersion || CURRENT_POLICY_VERSION).trim();
  const now = new Date().toISOString();
  const id = `pol_${crypto.randomUUID()}`;

  ledgerDb
    .prepare(
      `INSERT INTO policy_acceptances (id, user_id, policy_version, accepted_at, ip_address, user_agent)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, policy_version) DO UPDATE SET
         accepted_at = excluded.accepted_at,
         ip_address = excluded.ip_address,
         user_agent = excluded.user_agent`
    )
    .run(
      id,
      params.userId,
      version,
      now,
      (params.ipAddress || '').slice(0, 100),
      (params.userAgent || '').slice(0, 240)
    );

  return getPolicyAcceptance(params.userId, version)!;
}

export function getPolicyAcceptance(
  userId: string,
  policyVersion = CURRENT_POLICY_VERSION
): PolicyAcceptanceRecord | null {
  const row = ledgerDb
    .prepare(
      `SELECT id, user_id, policy_version, accepted_at
       FROM policy_acceptances
       WHERE user_id = ? AND policy_version = ?
       LIMIT 1`
    )
    .get(userId, policyVersion) as Record<string, unknown> | undefined;
  if (!row) return null;
  return {
    id: String(row.id),
    userId: String(row.user_id),
    policyVersion: String(row.policy_version),
    acceptedAt: String(row.accepted_at),
  };
}

export function getActiveAudioSubscription(userId: string): AudioSubscriptionStatus {
  const row = ledgerDb
    .prepare(
      `SELECT a.plan_id, a.plan_name, a.started_at, a.expires_at
       FROM audio_subscriptions a
       JOIN orders o ON o.id = a.order_id
       WHERE a.user_id = ? AND a.status = 'ACTIVE' AND o.status = 'PAID'
       ORDER BY a.expires_at DESC
       LIMIT 1`
    )
    .get(userId) as Record<string, unknown> | undefined;

  if (!row || !row.expires_at) {
    return {
      active: false,
      planId: null,
      planName: null,
      startedAt: null,
      expiresAt: null,
      daysRemaining: 0,
    };
  }

  const expiresMs = Date.parse(String(row.expires_at));
  const remainingMs = Number.isFinite(expiresMs) ? expiresMs - Date.now() : 0;
  if (remainingMs <= 0) {
    return {
      active: false,
      planId: String(row.plan_id),
      planName: String(row.plan_name),
      startedAt: String(row.started_at),
      expiresAt: String(row.expires_at),
      daysRemaining: 0,
    };
  }

  return {
    active: true,
    planId: String(row.plan_id),
    planName: String(row.plan_name),
    startedAt: String(row.started_at),
    expiresAt: String(row.expires_at),
    daysRemaining: Math.max(1, Math.ceil(remainingMs / (24 * 60 * 60 * 1000))),
  };
}

export function getAllOrdersForAdmin(limit = 200): LedgerOrder[] {
  const safeLimit = Math.min(500, Math.max(1, Math.round(limit)));
  const rows = ledgerDb
    .prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT ?`)
    .all(safeLimit) as Record<string, unknown>[];
  return rows.map(mapOrderRow);
}

function mapNewsletterRow(row: Record<string, unknown>): NewsletterSubscriberRecord {
  return {
    id: String(row.id),
    email: String(row.email),
    status: String(row.status) === 'unsubscribed' ? 'unsubscribed' : 'subscribed',
    source: String(row.source || 'footer'),
    userId: String(row.user_id || ''),
    unsubscribeToken: String(row.unsubscribe_token || ''),
    ipAddress: String(row.ip_address || ''),
    userAgent: String(row.user_agent || ''),
    subscribedAt: String(row.subscribed_at || row.created_at),
    unsubscribedAt: row.unsubscribed_at ? String(row.unsubscribed_at) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getNewsletterSubscriberByEmail(email: string): NewsletterSubscriberRecord | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const row = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE email = ? LIMIT 1`)
    .get(normalized) as Record<string, unknown> | undefined;
  return row ? mapNewsletterRow(row) : null;
}

export function upsertNewsletterSubscriber(params: {
  email: string;
  source?: string;
  userId?: string;
  ipAddress?: string;
  userAgent?: string;
}): { outcome: NewsletterSubscribeOutcome; subscriber: NewsletterSubscriberRecord } {
  const email = params.email.trim().toLowerCase();
  const source = (params.source || 'footer').trim().slice(0, 64) || 'footer';
  const userId = (params.userId || '').trim().slice(0, 128);
  const ipAddress = (params.ipAddress || '').trim().slice(0, 128);
  const userAgent = (params.userAgent || '').trim().slice(0, 300);
  const now = new Date().toISOString();

  return runInTransaction(() => {
    const existingRow = ledgerDb
      .prepare(`SELECT * FROM newsletter_subscribers WHERE email = ? LIMIT 1`)
      .get(email) as Record<string, unknown> | undefined;

    if (existingRow) {
      const existing = mapNewsletterRow(existingRow);
      if (existing.status === 'subscribed') {
        if (userId && !existing.userId) {
          ledgerDb
            .prepare(`UPDATE newsletter_subscribers SET user_id = ?, updated_at = ? WHERE id = ?`)
            .run(userId, now, existing.id);
          return {
            outcome: 'already-subscribed' as const,
            subscriber: { ...existing, userId, updatedAt: now },
          };
        }
        return { outcome: 'already-subscribed' as const, subscriber: existing };
      }

      // Re-subscribing a previously unsubscribed email
      const nextUserId = userId || existing.userId;
      ledgerDb
        .prepare(
          `UPDATE newsletter_subscribers
           SET status = 'subscribed',
               source = ?,
               user_id = ?,
               ip_address = ?,
               user_agent = ?,
               subscribed_at = ?,
               unsubscribed_at = NULL,
               updated_at = ?
           WHERE id = ?`
        )
        .run(source, nextUserId, ipAddress, userAgent, now, now, existing.id);

      const updated = ledgerDb
        .prepare(`SELECT * FROM newsletter_subscribers WHERE id = ? LIMIT 1`)
        .get(existing.id) as Record<string, unknown>;
      return {
        outcome: 'resubscribed' as const,
        subscriber: mapNewsletterRow(updated),
      };
    }

    const id = `sub_${crypto.randomBytes(10).toString('hex')}`;
    const unsubscribeToken = crypto.randomBytes(24).toString('hex');
    ledgerDb
      .prepare(
        `INSERT INTO newsletter_subscribers (
          id, email, status, source, user_id, unsubscribe_token,
          ip_address, user_agent, subscribed_at, unsubscribed_at, created_at, updated_at
        ) VALUES (?, ?, 'subscribed', ?, ?, ?, ?, ?, ?, NULL, ?, ?)`
      )
      .run(id, email, source, userId, unsubscribeToken, ipAddress, userAgent, now, now, now);

    const inserted = ledgerDb
      .prepare(`SELECT * FROM newsletter_subscribers WHERE id = ? LIMIT 1`)
      .get(id) as Record<string, unknown>;
    return {
      outcome: 'subscribed' as const,
      subscriber: mapNewsletterRow(inserted),
    };
  });
}

export function unsubscribeNewsletterByEmail(email: string): {
  unsubscribed: boolean;
  alreadyUnsubscribed: boolean;
  subscriber: NewsletterSubscriberRecord | null;
} {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return { unsubscribed: false, alreadyUnsubscribed: false, subscriber: null };
  const existingRow = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE email = ? LIMIT 1`)
    .get(normalized) as Record<string, unknown> | undefined;
  if (!existingRow) {
    return { unsubscribed: false, alreadyUnsubscribed: false, subscriber: null };
  }
  const existing = mapNewsletterRow(existingRow);
  if (existing.status === 'unsubscribed') {
    return { unsubscribed: false, alreadyUnsubscribed: true, subscriber: existing };
  }
  const now = new Date().toISOString();
  ledgerDb
    .prepare(
      `UPDATE newsletter_subscribers
       SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(now, now, existing.id);
  const updated = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE id = ? LIMIT 1`)
    .get(existing.id) as Record<string, unknown>;
  return { unsubscribed: true, alreadyUnsubscribed: false, subscriber: mapNewsletterRow(updated) };
}

export function unsubscribeNewsletterByToken(token: string): {
  unsubscribed: boolean;
  alreadyUnsubscribed: boolean;
  subscriber: NewsletterSubscriberRecord | null;
} {
  const cleaned = token.trim();
  if (!cleaned || cleaned.length < 16) {
    return { unsubscribed: false, alreadyUnsubscribed: false, subscriber: null };
  }
  const existingRow = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE unsubscribe_token = ? LIMIT 1`)
    .get(cleaned) as Record<string, unknown> | undefined;
  if (!existingRow) {
    return { unsubscribed: false, alreadyUnsubscribed: false, subscriber: null };
  }
  const existing = mapNewsletterRow(existingRow);
  if (existing.status === 'unsubscribed') {
    return { unsubscribed: false, alreadyUnsubscribed: true, subscriber: existing };
  }
  const now = new Date().toISOString();
  ledgerDb
    .prepare(
      `UPDATE newsletter_subscribers
       SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(now, now, existing.id);
  const updated = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE id = ? LIMIT 1`)
    .get(existing.id) as Record<string, unknown>;
  return { unsubscribed: true, alreadyUnsubscribed: false, subscriber: mapNewsletterRow(updated) };
}

export function updateNewsletterSubscriberStatus(
  id: string,
  status: NewsletterStatus
): NewsletterSubscriberRecord | null {
  const existingRow = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE id = ? LIMIT 1`)
    .get(id) as Record<string, unknown> | undefined;
  if (!existingRow) return null;
  const now = new Date().toISOString();
  if (status === 'unsubscribed') {
    ledgerDb
      .prepare(
        `UPDATE newsletter_subscribers
         SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ?
         WHERE id = ?`
      )
      .run(now, now, id);
  } else {
    ledgerDb
      .prepare(
        `UPDATE newsletter_subscribers
         SET status = 'subscribed', subscribed_at = ?, unsubscribed_at = NULL, updated_at = ?
         WHERE id = ?`
      )
      .run(now, now, id);
  }
  const updated = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers WHERE id = ? LIMIT 1`)
    .get(id) as Record<string, unknown>;
  return mapNewsletterRow(updated);
}

export function deleteNewsletterSubscriber(id: string): boolean {
  const result = ledgerDb.prepare(`DELETE FROM newsletter_subscribers WHERE id = ?`).run(id);
  return Number(result.changes || 0) > 0;
}

export function listNewsletterSubscribers(
  limit = 500,
  statusFilter?: NewsletterStatus
): NewsletterSubscriberRecord[] {
  const safeLimit = Math.min(2000, Math.max(1, Math.round(limit)));
  if (statusFilter === 'subscribed' || statusFilter === 'unsubscribed') {
    const rows = ledgerDb
      .prepare(
        `SELECT * FROM newsletter_subscribers WHERE status = ? ORDER BY created_at DESC LIMIT ?`
      )
      .all(statusFilter, safeLimit) as Record<string, unknown>[];
    return rows.map(mapNewsletterRow);
  }
  const rows = ledgerDb
    .prepare(`SELECT * FROM newsletter_subscribers ORDER BY created_at DESC LIMIT ?`)
    .all(safeLimit) as Record<string, unknown>[];
  return rows.map(mapNewsletterRow);
}

export function getNewsletterStats(): { total: number; subscribed: number; unsubscribed: number } {
  const row = ledgerDb
    .prepare(
      `SELECT
        COUNT(*) AS total,
        SUM(CASE WHEN status = 'subscribed' THEN 1 ELSE 0 END) AS subscribed,
        SUM(CASE WHEN status = 'unsubscribed' THEN 1 ELSE 0 END) AS unsubscribed
       FROM newsletter_subscribers`
    )
    .get() as Record<string, unknown> | undefined;
  return {
    total: Number(row?.total || 0),
    subscribed: Number(row?.subscribed || 0),
    unsubscribed: Number(row?.unsubscribed || 0),
  };
}
