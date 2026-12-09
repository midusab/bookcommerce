import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { verifyBearerFirebaseUser } from './auth.ts';
import { normalizeServerFormat } from './catalog.ts';
import {
  createLockedCurrencyQuote,
  getDefaultCurrencyForCountry,
  getKesExchangeRates,
  getMerchantSupportedCurrencies,
  getRoundingPolicy,
  resolveSupportedCurrency,
} from './currency.ts';
import {
  buildVerifiedDownloadArtifact,
  issueSignedDownloadToken,
  verifySignedDownloadToken,
} from './downloads.ts';
import {
  getFlutterwavePublicKey,
  getMissingFlutterwaveEnvVars,
  isFlutterwaveConfigured,
  verifyAndFulfillFlutterwaveTransaction,
  verifyFlutterwaveWebhookSignature,
} from './flutterwave.ts';
import {
  createPendingOrderAndPayment,
  getCurrencyQuoteByIdForUser,
  getOrderById,
  getPaymentByTransactionRef,
  getUserEntitlements,
  getUserOrders,
  recordPaymentEventOnce,
} from './ledger.ts';
import {
  getMissingDarajaEnvVars,
  initiateMpesaStkPush,
  isMpesaConfigured,
  normalizeKenyanMpesaPhone,
  processMpesaCallbackPayload,
  queryMpesaStkPushStatus,
  verifyDarajaCallbackToken,
} from './mpesa.ts';
import {
  getOriginFromRequest,
  injectSeoIntoHtml,
  renderRobotsTxt,
  renderSitemapXml,
  resolveSeoPayloadForRequest,
} from './seo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);

const MPESA_COUNTRY_CODES = new Set([
  'KE',
  'TZ',
  'UG',
  'RW',
  'ET',
  'MZ',
  'CD',
  'LS',
  'GH',
  'EG',
]);

const COUNTRY_NAMES: Record<string, string> = {
  KE: 'Kenya',
  TZ: 'Tanzania',
  UG: 'Uganda',
  RW: 'Rwanda',
  ET: 'Ethiopia',
  MZ: 'Mozambique',
  CD: 'DR Congo',
  LS: 'Lesotho',
  GH: 'Ghana',
  EG: 'Egypt',
  US: 'United States',
  GB: 'United Kingdom',
  CA: 'Canada',
  DE: 'Germany',
  FR: 'France',
  ES: 'Spain',
  IT: 'Italy',
  NL: 'Netherlands',
  IE: 'Ireland',
  PT: 'Portugal',
  NG: 'Nigeria',
  ZA: 'South Africa',
  IN: 'India',
  JP: 'Japan',
  AU: 'Australia',
};

const DIAL_PREFIX_BY_COUNTRY: Record<string, string> = {
  KE: '+254',
  TZ: '+255',
  UG: '+256',
  RW: '+250',
  ET: '+251',
  MZ: '+258',
  CD: '+243',
  LS: '+266',
  GH: '+233',
  EG: '+20',
  US: '+1',
  CA: '+1',
  GB: '+44',
  DE: '+49',
  FR: '+33',
  ES: '+34',
  IT: '+39',
  NL: '+31',
  IE: '+353',
  PT: '+351',
  NG: '+234',
  ZA: '+27',
  IN: '+91',
  JP: '+81',
  AU: '+61',
};

function isPrivateOrLocalIp(ip: string): boolean {
  const cleaned = ip.replace(/^::ffff:/, '').trim();
  if (!cleaned) return true;
  if (cleaned === '127.0.0.1' || cleaned === '::1' || cleaned === 'localhost') return true;
  if (cleaned.startsWith('10.') || cleaned.startsWith('192.168.') || cleaned.startsWith('169.254.')) {
    return true;
  }
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(cleaned)) return true;
  if (cleaned.startsWith('fc') || cleaned.startsWith('fd') || cleaned.startsWith('fe80:')) {
    return true;
  }
  return false;
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  const raw = Array.isArray(forwarded)
    ? forwarded[0]
    : typeof forwarded === 'string'
      ? forwarded.split(',')[0]
      : req.ip || req.socket.remoteAddress || '';
  return raw.replace(/^::ffff:/, '').trim();
}

function extractProxyCountry(req: Request): string {
  const candidates = [
    req.headers['cf-ipcountry'],
    req.headers['x-vercel-ip-country'],
    req.headers['x-appengine-country'],
    req.headers['x-country-code'],
  ];
  for (const val of candidates) {
    const code = (Array.isArray(val) ? val[0] : val || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && code !== 'ZZ' && code !== 'XX') {
      return code;
    }
  }
  return '';
}

async function fetchJsonWithTimeout(
  url: string,
  timeoutMs = 2600
): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

function formatGeoPayload(params: {
  detected: boolean;
  countryCode: string;
  countryName?: string;
  city?: string;
  region?: string;
  source: string;
}) {
  const code = (params.countryCode || 'US').toUpperCase();
  const defaultResolution = resolveSupportedCurrency(undefined, code);
  return {
    detected: params.detected,
    countryCode: code,
    countryName: params.countryName || COUNTRY_NAMES[code] || code,
    city: params.city,
    region: params.region,
    mpesaSupported: MPESA_COUNTRY_CODES.has(code),
    dialPrefix: DIAL_PREFIX_BY_COUNTRY[code] || '+1',
    defaultCurrency: defaultResolution.currency,
    preferredCountryCurrency: getDefaultCurrencyForCountry(code),
    merchantCurrencies: defaultResolution.merchantCurrencies,
    currencyFallbackNotice: defaultResolution.fallbackNotice,
    source: params.source,
  };
}

function createOrderNumber(): string {
  return `ML-${String(Math.floor(100000 + crypto.randomInt(900000)))}`;
}

const GEO_CACHE_TTL_MS = 15 * 60 * 1000;
const GEO_CACHE_MAX_ENTRIES = 1000;
const geoIpCache = new Map<string, { payload: Record<string, unknown>; expiresAtMs: number }>();

function getCachedGeoForIp(ip: string): Record<string, unknown> | null {
  const entry = geoIpCache.get(ip);
  if (!entry) return null;
  if (Date.now() > entry.expiresAtMs) {
    geoIpCache.delete(ip);
    return null;
  }
  return entry.payload;
}

function setCachedGeoForIp(ip: string, payload: Record<string, unknown>): void {
  if (geoIpCache.size >= GEO_CACHE_MAX_ENTRIES) {
    const oldestKey = geoIpCache.keys().next().value;
    if (oldestKey) geoIpCache.delete(oldestKey);
  }
  geoIpCache.set(ip, { payload, expiresAtMs: Date.now() + GEO_CACHE_TTL_MS });
}

let cachedIndexTemplate: { path: string; mtimeMs: number; html: string } | null = null;

function readIndexHtmlTemplate(indexPath: string): string | null {
  if (!fs.existsSync(indexPath)) return null;
  const stat = fs.statSync(indexPath);
  if (
    cachedIndexTemplate &&
    cachedIndexTemplate.path === indexPath &&
    cachedIndexTemplate.mtimeMs === stat.mtimeMs
  ) {
    return cachedIndexTemplate.html;
  }
  const html = fs.readFileSync(indexPath, 'utf-8');
  cachedIndexTemplate = { path: indexPath, mtimeMs: stat.mtimeMs, html };
  return html;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store, private');
    next();
  });
  app.use('/api', express.json({ limit: '512kb' }));

  app.get('/robots.txt', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderRobotsTxt(getOriginFromRequest(req)));
  });

  app.get('/sitemap.xml', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(renderSitemapXml(getOriginFromRequest(req)));
  });

  app.get('/api/geo', async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'private, max-age=300');
    try {
      const headerCountry = extractProxyCountry(req);
      if (headerCountry) {
        res.json(
          formatGeoPayload({
            detected: true,
            countryCode: headerCountry,
            source: 'backend-header',
          })
        );
        return;
      }

      const clientIp = extractClientIp(req);
      if (clientIp && !isPrivateOrLocalIp(clientIp)) {
        const cached = getCachedGeoForIp(clientIp);
        if (cached) {
          res.json(cached);
          return;
        }

        try {
          const data = await fetchJsonWithTimeout(
            `https://ipapi.co/${encodeURIComponent(clientIp)}/json/`
          );
          const code = typeof data.country_code === 'string' ? data.country_code : '';
          if (code && /^[A-Z]{2}$/i.test(code)) {
            const payload = formatGeoPayload({
              detected: true,
              countryCode: code,
              countryName:
                typeof data.country_name === 'string' ? data.country_name : undefined,
              city: typeof data.city === 'string' ? data.city : undefined,
              region: typeof data.region === 'string' ? data.region : undefined,
              source: 'backend-ip',
            });
            setCachedGeoForIp(clientIp, payload);
            res.json(payload);
            return;
          }
        } catch {
          // Try secondary IP geolocation provider
        }

        try {
          const data = await fetchJsonWithTimeout(
            `https://ipwho.is/${encodeURIComponent(clientIp)}`
          );
          const code = typeof data.country_code === 'string' ? data.country_code : '';
          if (data.success !== false && code && /^[A-Z]{2}$/i.test(code)) {
            const payload = formatGeoPayload({
              detected: true,
              countryCode: code,
              countryName: typeof data.country === 'string' ? data.country : undefined,
              city: typeof data.city === 'string' ? data.city : undefined,
              region: typeof data.region === 'string' ? data.region : undefined,
              source: 'backend-ip',
            });
            setCachedGeoForIp(clientIp, payload);
            res.json(payload);
            return;
          }
        } catch {
          // Fall through to browser timezone fallback
        }
      }

      res.json({
        detected: false,
        source: 'unresolvable',
        merchantCurrencies: getMerchantSupportedCurrencies(),
      });
    } catch {
      res.json({
        detected: false,
        source: 'error',
        merchantCurrencies: getMerchantSupportedCurrencies(),
      });
    }
  });

  app.get('/api/currency/rates', async (_req: Request, res: Response) => {
    try {
      const fx = await getKesExchangeRates();
      const rounding = getRoundingPolicy();
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
      res.json({
        baseCurrency: 'KES',
        rates: fx.rates,
        source: fx.source,
        fetchedAtMs: fx.fetchedAtMs,
        roundingPolicy: rounding.label,
        roundingStep: rounding.step,
        merchantCurrencies: getMerchantSupportedCurrencies(),
      });
    } catch {
      res.status(500).json({ error: 'Unable to retrieve currency exchange rates.' });
    }
  });

  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const merchantCurrencies = getMerchantSupportedCurrencies();
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.json({
      mpesaConfigured: isMpesaConfigured(),
      flutterwaveConfigured: isFlutterwaveConfigured(),
      flwPublicKey: getFlutterwavePublicKey() || null,
      merchantCurrencies,
      settlementNote:
        'International USD, GBP, and EUR collections settle into the Kenyan merchant account in KES per Flutterwave settlement settings.',
      missingMpesaConfig: getMissingDarajaEnvVars(),
      missingFlutterwaveConfig: getMissingFlutterwaveEnvVars(),
    });
  });

  app.post('/api/currency/quote', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required to lock a currency quote.' });
      return;
    }

    try {
      const body = req.body as {
        items?: { bookId: string; format: string }[];
        currency?: string;
        countryCode?: string;
      };
      const quote = await createLockedCurrencyQuote({
        userId: authUser.uid,
        items: Array.isArray(body?.items) ? body.items : [],
        requestedCurrency: typeof body?.currency === 'string' ? body.currency : undefined,
        countryCode: typeof body?.countryCode === 'string' ? body.countryCode : undefined,
      });
      res.status(201).json({ quote });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid checkout quote request.',
      });
    }
  });

  app.get('/api/orders', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const orders = getUserOrders(authUser.uid);
    const entitlements = getUserEntitlements(authUser.uid);
    res.json({ orders, entitlements });
  });

  app.post('/api/payments/mpesa/initiate', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Sign in with Google before initiating M-Pesa payment.' });
      return;
    }

    if (!isMpesaConfigured()) {
      const missing = getMissingDarajaEnvVars();
      res.status(503).json({
        code: 'GATEWAY_NOT_CONFIGURED',
        error: `M-Pesa Daraja credentials are not configured yet (${missing.join(', ')}). Add your Daraja secrets in Settings -> Secrets to send live STK pushes.`,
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
      res.status(400).json({ error: 'Valid quoteId and customerEmail are required.' });
      return;
    }

    const normalizedPhone = normalizeKenyanMpesaPhone(phoneNumber);
    if (!normalizedPhone) {
      res.status(400).json({
        error: 'Please enter a valid Safaricom M-Pesa number (e.g. 0712 345 678 or 254712345678).',
      });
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
        error: 'Your 15-minute checkout quote expired. Please refresh your quote before paying.',
      });
      return;
    }
    if (quote.paymentCurrency !== 'KES') {
      res.status(400).json({
        error: 'M-Pesa Daraja settles in KES. Please refresh your quote in KES before initiating STK Push.',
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
      const message = err instanceof Error ? err.message : 'Unable to initiate M-Pesa STK Push.';
      if (message === 'QUOTE_EXPIRED') {
        res.status(409).json({
          code: 'QUOTE_EXPIRED',
          error: 'Your 15-minute checkout quote expired. Please refresh your quote.',
        });
        return;
      }
      res.status(502).json({ error: message });
    }
  });

  app.post('/api/payments/flutterwave/initiate', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Sign in with Google before initiating card payment.' });
      return;
    }

    if (!isFlutterwaveConfigured()) {
      const missing = getMissingFlutterwaveEnvVars();
      res.status(503).json({
        code: 'GATEWAY_NOT_CONFIGURED',
        error: `Flutterwave credentials are not configured yet (${missing.join(', ')}). Add your Flutterwave keys in Settings -> Secrets to process card payments.`,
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
  });

  app.post('/api/payments/flutterwave/verify', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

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
  });

  app.get('/api/payments/:txRef/status', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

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
  });

  app.post('/api/webhooks/mpesa/callback', (req: Request, res: Response) => {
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

    // Daraja expects fast 200 acknowledgment
    res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
  });

  app.post('/api/webhooks/flutterwave', (req: Request, res: Response) => {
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

    // Acknowledge immediately per official Flutterwave webhook guidance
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
  });

  app.post('/api/downloads/token', async (req: Request, res: Response) => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Sign in with Google to download your books.' });
      return;
    }

    const body = req.body as { bookId?: string; format?: string };
    const bookId = String(body?.bookId || '').trim();
    const format = normalizeServerFormat(body?.format);

    if (!bookId) {
      res.status(400).json({ error: 'bookId is required.' });
      return;
    }

    try {
      const issued = issueSignedDownloadToken({
        uid: authUser.uid,
        bookId,
        format,
      });
      res.json({
        downloadUrl: `/api/downloads/file?token=${encodeURIComponent(issued.token)}`,
        expiresAtMs: issued.expiresAtMs,
        orderId: issued.entitlementOrderId,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'NO_ENTITLEMENT') {
        res.status(403).json({
          error: 'No verified paid purchase found for this digital edition.',
        });
        return;
      }
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to authorize download.',
      });
    }
  });

  app.get('/api/downloads/file', (req: Request, res: Response) => {
    const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    if (!token) {
      res.status(401).json({ error: 'Download token missing.' });
      return;
    }

    try {
      const payload = verifySignedDownloadToken(token);
      const artifact = buildVerifiedDownloadArtifact(payload);
      res.setHeader('Content-Type', artifact.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${artifact.filename}"`);
      res.setHeader('Cache-Control', 'no-store, private');
      res.send(artifact.buffer);
    } catch (err) {
      res.status(403).json({
        error: err instanceof Error ? err.message : 'Unauthorized digital download.',
      });
    }
  });

  const isHtmlNavigationPath = (pathname: string): boolean => {
    if (
      pathname.startsWith('/api/') ||
      pathname === '/api' ||
      pathname.startsWith('/src/') ||
      pathname.startsWith('/assets/') ||
      pathname.startsWith('/@') ||
      pathname.startsWith('/node_modules/')
    ) {
      return false;
    }
    return !/\.[a-z0-9]{1,8}$/i.test(pathname);
  };

  const distDir = path.resolve(__dirname, '../frontend/dist');
  if (process.env.NODE_ENV === 'production' || fs.existsSync(distDir)) {
    app.use(
      express.static(distDir, {
        index: false,
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.includes('/assets/') && !normalized.includes('/src/assets/')) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader(
              'Cache-Control',
              'public, max-age=86400, stale-while-revalidate=604800'
            );
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (!isHtmlNavigationPath(req.path)) {
        res.status(404).end();
        return;
      }
      const indexPath = path.join(distDir, 'index.html');
      const rawHtml = readIndexHtmlTemplate(indexPath);
      if (!rawHtml) {
        res.status(404).send('Not Found');
        return;
      }
      const seo = resolveSeoPayloadForRequest(req);
      const finalHtml = injectSeoIntoHtml(rawHtml, seo);
      res.status(200);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', seo.xRobotsTag);
      res.setHeader(
        'Cache-Control',
        seo.indexable ? 'public, max-age=60, stale-while-revalidate=300' : 'no-store, private'
      );
      res.send(finalHtml);
    });
  } else {
    app.get('*', (req, res) => {
      if (!isHtmlNavigationPath(req.path)) {
        res.status(404).end();
        return;
      }
      res.status(200).json({
        status: 'ok',
        message: 'Backend API is running. Start the frontend dev server with: cd frontend && npm run dev',
      });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MeLibrary server running on port ${PORT}`);
  });
}

void startServer();
