import crypto from 'node:crypto';
import process from 'node:process';
import {
  getEffectiveServerKesPrice,
  getServerBookById,
  normalizeServerFormat,
  type ServerBookFormat,
} from './catalog.ts';
import {
  insertCurrencyQuote,
  type LedgerCurrencyQuote,
  type OrderSnapshotItem,
  type SupportedCurrency,
} from './ledger.ts';

export const ALL_CURRENCIES: SupportedCurrency[] = ['KES', 'USD', 'GBP', 'EUR'];
export const QUOTE_TTL_MS = 15 * 60 * 1000;

const EUROZONE_COUNTRIES = new Set([
  'AT',
  'BE',
  'CY',
  'DE',
  'EE',
  'ES',
  'FI',
  'FR',
  'GR',
  'HR',
  'IE',
  'IT',
  'LT',
  'LU',
  'LV',
  'MT',
  'NL',
  'PT',
  'SI',
  'SK',
]);

// Fallback rates per 1 KES used only when upstream FX endpoints are unreachable
const FALLBACK_RATES_FROM_KES: Record<SupportedCurrency, number> = {
  KES: 1,
  USD: 1 / 130,
  GBP: 1 / 165,
  EUR: 1 / 141,
};

let cachedRates: {
  rates: Record<SupportedCurrency, number>;
  fetchedAtMs: number;
  source: 'live' | 'fallback';
} | null = null;

const FX_CACHE_TTL_MS = 30 * 60 * 1000;

export function getMerchantSupportedCurrencies(): SupportedCurrency[] {
  const raw = process.env.MERCHANT_SUPPORTED_CURRENCIES?.trim();
  if (!raw) {
    return ['KES', 'USD', 'GBP', 'EUR'];
  }
  const parsed = raw
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter((c): c is SupportedCurrency =>
      c === 'KES' || c === 'USD' || c === 'GBP' || c === 'EUR'
    );
  return parsed.length > 0 ? Array.from(new Set(parsed)) : ['KES', 'USD'];
}

export function getDefaultCurrencyForCountry(countryCode: string): SupportedCurrency {
  const code = (countryCode || 'US').trim().toUpperCase();
  if (code === 'KE') return 'KES';
  if (code === 'GB') return 'GBP';
  if (EUROZONE_COUNTRIES.has(code)) return 'EUR';
  return 'USD';
}

export function resolveSupportedCurrency(requestedRaw?: string, countryCode = 'US'): {
  currency: SupportedCurrency;
  merchantSupported: boolean;
  fallbackNotice: string | null;
  merchantCurrencies: SupportedCurrency[];
} {
  const merchantCurrencies = getMerchantSupportedCurrencies();
  const normalizedRequested = (requestedRaw || '').trim().toUpperCase();
  const desired =
    normalizedRequested === 'KES' ||
    normalizedRequested === 'USD' ||
    normalizedRequested === 'GBP' ||
    normalizedRequested === 'EUR'
      ? (normalizedRequested as SupportedCurrency)
      : getDefaultCurrencyForCountry(countryCode);

  if (merchantCurrencies.includes(desired)) {
    return {
      currency: desired,
      merchantSupported: true,
      fallbackNotice: null,
      merchantCurrencies,
    };
  }

  const fallback: SupportedCurrency = merchantCurrencies.includes('USD')
    ? 'USD'
    : merchantCurrencies[0] || 'KES';

  return {
    currency: fallback,
    merchantSupported: false,
    fallbackNotice: `${desired} is not enabled on the active merchant account. Switched to ${fallback} (${merchantCurrencies.join(', ')} supported).`,
    merchantCurrencies,
  };
}

export async function getKesExchangeRates(): Promise<{
  rates: Record<SupportedCurrency, number>;
  fetchedAtMs: number;
  source: 'live' | 'fallback';
}> {
  const now = Date.now();
  if (cachedRates && now - cachedRates.fetchedAtMs < FX_CACHE_TTL_MS) {
    return cachedRates;
  }

  const apiKey = process.env.EXCHANGE_RATE_API_KEY?.trim();
  const url = apiKey
    ? `https://v6.exchangerate-api.com/v6/${encodeURIComponent(apiKey)}/latest/KES`
    : process.env.EXCHANGE_RATE_API_URL?.trim() || 'https://open.er-api.com/v6/latest/KES';

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`FX HTTP ${res.status}`);
    const data = (await res.json()) as {
      rates?: Record<string, number>;
      conversion_rates?: Record<string, number>;
    };
    const rateMap = data.conversion_rates || data.rates;
    if (
      rateMap &&
      typeof rateMap.USD === 'number' &&
      typeof rateMap.GBP === 'number' &&
      typeof rateMap.EUR === 'number'
    ) {
      cachedRates = {
        rates: {
          KES: 1,
          USD: rateMap.USD,
          GBP: rateMap.GBP,
          EUR: rateMap.EUR,
        },
        fetchedAtMs: now,
        source: 'live',
      };
      return cachedRates;
    }
  } catch {
    // Fall back to safe static FX estimates if external API fails
  } finally {
    clearTimeout(timer);
  }

  cachedRates = {
    rates: { ...FALLBACK_RATES_FROM_KES },
    fetchedAtMs: now,
    source: 'fallback',
  };
  return cachedRates;
}

export function getRoundingPolicy(): { label: string; step: number } {
  const rawStep = Number(process.env.CURRENCY_ROUNDING_STEP || '0.01');
  if (rawStep === 0.05) {
    return { label: 'nearest-0.05', step: 0.05 };
  }
  return { label: 'nearest-0.01', step: 0.01 };
}

export function convertKesAmount(
  kesAmount: number,
  targetCurrency: SupportedCurrency,
  rates: Record<SupportedCurrency, number>,
  roundingStep = 0.01
): number {
  if (targetCurrency === 'KES') {
    return Math.round(kesAmount);
  }
  const rate = rates[targetCurrency] || FALLBACK_RATES_FROM_KES[targetCurrency];
  const raw = kesAmount * rate;
  const rounded = Math.round(raw / roundingStep) * roundingStep;
  return Math.max(roundingStep, Math.round(rounded * 100) / 100);
}

export interface QuoteCartItemInput {
  bookId: string;
  format: string;
}

export async function createLockedCurrencyQuote(params: {
  userId: string;
  items: QuoteCartItemInput[];
  requestedCurrency?: string;
  countryCode?: string;
}): Promise<LedgerCurrencyQuote> {
  if (!Array.isArray(params.items) || params.items.length === 0 || params.items.length > 20) {
    throw new Error('Cart must contain between 1 and 20 valid digital editions.');
  }

  const deduped = new Map<string, { bookId: string; format: ServerBookFormat }>();
  for (const raw of params.items) {
    if (!raw || typeof raw.bookId !== 'string') continue;
    const book = getServerBookById(raw.bookId.trim());
    if (!book) continue;
    const format = normalizeServerFormat(raw.format);
    deduped.set(`${book.id}:${format}`, { bookId: book.id, format });
  }

  if (deduped.size === 0) {
    throw new Error('No valid books were supplied for pricing.');
  }

  const resolution = resolveSupportedCurrency(params.requestedCurrency, params.countryCode);
  const fx = await getKesExchangeRates();
  const rounding = getRoundingPolicy();
  const rate = fx.rates[resolution.currency] || FALLBACK_RATES_FROM_KES[resolution.currency];

  const snapshotItems: OrderSnapshotItem[] = [];
  let baseAmountKes = 0;
  let convertedTotal = 0;

  for (const entry of deduped.values()) {
    const book = getServerBookById(entry.bookId)!;
    const effectiveKesPrice = getEffectiveServerKesPrice(book.id, entry.format);
    const unitConverted = convertKesAmount(
      effectiveKesPrice,
      resolution.currency,
      fx.rates,
      rounding.step
    );
    baseAmountKes += effectiveKesPrice;
    convertedTotal =
      resolution.currency === 'KES'
        ? baseAmountKes
        : Math.round((convertedTotal + unitConverted) * 100) / 100;

    snapshotItems.push({
      bookId: book.id,
      title: book.title,
      author: book.author,
      format: entry.format,
      quantity: 1,
      baseKesPrice: effectiveKesPrice,
      unitAmount: unitConverted,
      coverImage: book.coverImage,
    });
  }

  const cartHash = crypto
    .createHash('sha256')
    .update(
      snapshotItems
        .map((i) => `${i.bookId}:${i.format}:${i.baseKesPrice}`)
        .sort()
        .join('|')
    )
    .digest('hex')
    .slice(0, 24);

  const now = Date.now();
  const quote = insertCurrencyQuote({
    id: `qt_${crypto.randomUUID()}`,
    quoteRef: `Q-${crypto.randomBytes(5).toString('hex').toUpperCase()}`,
    userId: params.userId,
    cartHash,
    baseCurrency: 'KES',
    paymentCurrency: resolution.currency,
    exchangeRate: rate,
    roundingPolicy: `${rounding.label}:${fx.source}`,
    baseAmountKes,
    convertedAmount: convertedTotal,
    merchantSupported: resolution.merchantSupported,
    fallbackNotice: resolution.fallbackNotice,
    items: snapshotItems,
    expiresAtMs: now + QUOTE_TTL_MS,
    createdAt: new Date(now).toISOString(),
  });

  return quote;
}
