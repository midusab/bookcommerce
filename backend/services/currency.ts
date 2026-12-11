import crypto from 'node:crypto';
import process from 'node:process';
import {
  getServerBookById,
  getServerFlashDeal,
  normalizeServerFormat,
  SERVER_CATALOG,
  syncRuntimeServerCatalog,
  type ServerBook,
  type ServerBookFormat,
} from './catalog.ts';
import { listAdminBooks, listAdminOffers } from './supabase.ts';
import {
  findAnyActiveBookEntitlement,
  getUserOrders,
  insertCurrencyQuote,
  type BookAccessMode,
  type LedgerCurrencyQuote,
  type OrderSnapshotItem,
  type SupportedCurrency,
} from './ledger.ts';
import {
  computeAlgorithmicBookPrice,
  getAudioSubscriptionPlan,
  getPdfExportFeeKes,
  type BehaviorSignalsInput,
} from './pricingEngine.ts';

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

export interface CountryPricingProfile {
  multiplier: number;
  tierLabel: string;
}

const EAST_AFRICA_COUNTRIES = new Set(['TZ', 'UG', 'RW', 'ET', 'BI', 'SS']);
const AFRICA_REGIONAL_COUNTRIES = new Set(['NG', 'GH', 'ZA', 'ZM', 'MW', 'MZ', 'CD', 'LS', 'EG']);
const SOUTH_ASIA_COUNTRIES = new Set(['IN', 'PK', 'BD', 'LK', 'NP']);
const NORTH_AMERICA_OCEANIA = new Set(['US', 'CA', 'AU', 'NZ']);
const EUROPE_UK_COUNTRIES = new Set([
  'GB',
  'IE',
  'DE',
  'FR',
  'ES',
  'IT',
  'NL',
  'PT',
  'AT',
  'BE',
  'FI',
  'SE',
  'DK',
  'NO',
  'CH',
]);
const APAC_GULF_COUNTRIES = new Set(['JP', 'SG', 'KR', 'AE']);

export function getCountryPricingProfile(countryCode?: string): CountryPricingProfile {
  const code = (countryCode || 'US').trim().toUpperCase();
  if (code === 'KE') {
    return { multiplier: 1.0, tierLabel: 'Kenya Local' };
  }
  if (EAST_AFRICA_COUNTRIES.has(code)) {
    return { multiplier: 0.9, tierLabel: 'East Africa Regional' };
  }
  if (AFRICA_REGIONAL_COUNTRIES.has(code)) {
    return { multiplier: 0.85, tierLabel: 'Africa Regional' };
  }
  if (SOUTH_ASIA_COUNTRIES.has(code)) {
    return { multiplier: 0.75, tierLabel: 'South Asia Regional' };
  }
  if (NORTH_AMERICA_OCEANIA.has(code)) {
    return { multiplier: 1.2, tierLabel: 'North America & Oceania' };
  }
  if (EUROPE_UK_COUNTRIES.has(code)) {
    return { multiplier: 1.15, tierLabel: 'UK & Europe' };
  }
  if (APAC_GULF_COUNTRIES.has(code)) {
    return { multiplier: 1.15, tierLabel: 'Asia-Pacific & Gulf' };
  }
  return { multiplier: 1.0, tierLabel: 'Global Standard' };
}

export function applyCountryPricing(kesAmount: number, countryCode?: string): number {
  const { multiplier } = getCountryPricingProfile(countryCode);
  return Math.max(1, Math.round(kesAmount * multiplier));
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
  accessMode?: BookAccessMode;
  includePdfExport?: boolean;
}

export interface ValidatedBookPriceDto {
  bookId: string;
  format: ServerBookFormat;
  baseKesPrice: number;
  finalKesPrice: number;
  regionalBaseKesPrice: number;
  regionalFinalKesPrice: number;
  displayBaseAmount: number;
  displayFinalAmount: number;
  currency: SupportedCurrency;
  discountPercent: number;
  savingsKes: number;
  promoDiscountPercent: number;
  reasons: string[];
}

async function ensureServerCatalogSynced(): Promise<void> {
  if (SERVER_CATALOG.length > 0) return;
  try {
    const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
    syncRuntimeServerCatalog(books, offers);
  } catch {
    // Catalog remains empty if Supabase is unavailable
  }
}

function buildAuthoritativeBehaviorSignals(
  userId: string | null | undefined,
  rawSignals: BehaviorSignalsInput | undefined,
  cartSize: number
): BehaviorSignalsInput {
  const verifiedOrders = userId
    ? getUserOrders(userId).filter((o) => o.order.status === 'PAID')
    : [];
  const purchasedCategories = new Set<string>();
  for (const entry of verifiedOrders) {
    for (const it of entry.order.items) {
      const catBook = getServerBookById(it.bookId);
      if (catBook?.category) purchasedCategories.add(catBook.category);
    }
  }

  return {
    bookClicks: rawSignals?.bookClicks || {},
    categoryClicks: rawSignals?.categoryClicks || {},
    wishlistBookIds: Array.isArray(rawSignals?.wishlistBookIds)
      ? rawSignals.wishlistBookIds.slice(0, 50)
      : [],
    purchasedOrderCount: verifiedOrders.length,
    purchasedCategories: Array.from(purchasedCategories),
    cartSize: Math.max(0, Math.min(20, Math.round(cartSize))),
  };
}

/**
 * Single source of truth for pricing a book on the server.
 * Used identically by both storefront price validation AND checkout quote locking.
 */
function computeAuthoritativeBookLine(params: {
  book: ServerBook;
  format: ServerBookFormat;
  signals: BehaviorSignalsInput;
  countryCode?: string;
  currency: SupportedCurrency;
  rates: Record<SupportedCurrency, number>;
  roundingStep: number;
  appliedExportFeeKes?: number;
}): {
  baseKesPrice: number;
  finalKesPrice: number;
  regionalBaseKesPrice: number;
  regionalFinalKesPrice: number;
  effectiveKesWithFee: number;
  unitConverted: number;
  displayBaseAmount: number;
  discountPercent: number;
  savingsKes: number;
  promoDiscountPercent: number;
  reasons: string[];
} {
  const flash = getServerFlashDeal(params.book.id, params.format);
  const promoDiscountPercent = flash?.discountPercent || 0;
  const pricing = computeAlgorithmicBookPrice({
    bookId: params.book.id,
    category: params.book.category,
    rawBaseKesPrice: params.book.editions[params.format].kesPrice,
    promoDiscountPercent,
    signals: params.signals,
  });

  const exportFee = Math.max(0, Number(params.appliedExportFeeKes || 0));
  const regionalBaseKesPrice = applyCountryPricing(pricing.baseKesPrice, params.countryCode);
  const regionalFinalKesPrice = applyCountryPricing(pricing.finalKesPrice, params.countryCode);
  const effectiveKesWithFee = applyCountryPricing(
    pricing.finalKesPrice + exportFee,
    params.countryCode
  );

  const unitConverted = convertKesAmount(
    effectiveKesWithFee,
    params.currency,
    params.rates,
    params.roundingStep
  );
  const displayBaseAmount = convertKesAmount(
    regionalBaseKesPrice,
    params.currency,
    params.rates,
    params.roundingStep
  );

  return {
    baseKesPrice: pricing.baseKesPrice,
    finalKesPrice: pricing.finalKesPrice,
    regionalBaseKesPrice,
    regionalFinalKesPrice,
    effectiveKesWithFee,
    unitConverted,
    displayBaseAmount,
    discountPercent: pricing.discountPercent,
    savingsKes: pricing.savingsKes,
    promoDiscountPercent,
    reasons: pricing.reasons,
  };
}

export async function validateStorefrontPrices(params: {
  userId?: string | null;
  requestedCurrency?: string;
  countryCode?: string;
  cartSize?: number;
  behaviorSignals?: BehaviorSignalsInput;
}): Promise<{
  currency: SupportedCurrency;
  countryCode: string;
  pricingMultiplier: number;
  exchangeRate: number;
  rates: Record<SupportedCurrency, number>;
  roundingStep: number;
  verifiedPaidOrderCount: number;
  verifiedPurchasedCategories: string[];
  prices: Record<string, ValidatedBookPriceDto>;
}> {
  await ensureServerCatalogSynced();
  const countryCode = (params.countryCode || 'US').trim().toUpperCase();
  const resolution = resolveSupportedCurrency(params.requestedCurrency, countryCode);
  const fx = await getKesExchangeRates();
  const rounding = getRoundingPolicy();
  const rate = fx.rates[resolution.currency] || FALLBACK_RATES_FROM_KES[resolution.currency];
  const { multiplier } = getCountryPricingProfile(countryCode);

  const authoritativeSignals = buildAuthoritativeBehaviorSignals(
    params.userId,
    params.behaviorSignals,
    params.cartSize ?? 0
  );

  const prices: Record<string, ValidatedBookPriceDto> = {};
  for (const book of SERVER_CATALOG) {
    for (const format of ['epub', 'pdf'] as const) {
      const computed = computeAuthoritativeBookLine({
        book,
        format,
        signals: authoritativeSignals,
        countryCode,
        currency: resolution.currency,
        rates: fx.rates,
        roundingStep: rounding.step,
        appliedExportFeeKes: 0,
      });

      prices[`${book.id}:${format}`] = {
        bookId: book.id,
        format,
        baseKesPrice: computed.baseKesPrice,
        finalKesPrice: computed.finalKesPrice,
        regionalBaseKesPrice: computed.regionalBaseKesPrice,
        regionalFinalKesPrice: computed.regionalFinalKesPrice,
        displayBaseAmount: computed.displayBaseAmount,
        displayFinalAmount: computed.unitConverted,
        currency: resolution.currency,
        discountPercent: computed.discountPercent,
        savingsKes: computed.savingsKes,
        promoDiscountPercent: computed.promoDiscountPercent,
        reasons: computed.reasons,
      };
    }
  }

  return {
    currency: resolution.currency,
    countryCode,
    pricingMultiplier: multiplier,
    exchangeRate: rate,
    rates: fx.rates,
    roundingStep: rounding.step,
    verifiedPaidOrderCount: authoritativeSignals.purchasedOrderCount || 0,
    verifiedPurchasedCategories: authoritativeSignals.purchasedCategories || [],
    prices,
  };
}

export async function createLockedCurrencyQuote(params: {
  userId: string;
  items: QuoteCartItemInput[];
  requestedCurrency?: string;
  countryCode?: string;
  behaviorSignals?: BehaviorSignalsInput;
}): Promise<LedgerCurrencyQuote> {
  await ensureServerCatalogSynced();
  if (!Array.isArray(params.items) || params.items.length === 0 || params.items.length > 20) {
    throw new Error('Cart must contain between 1 and 20 valid digital editions.');
  }

  const deduped = new Map<
    string,
    { bookId: string; format: ServerBookFormat; accessMode: BookAccessMode }
  >();
  for (const raw of params.items) {
    if (!raw || typeof raw.bookId !== 'string') continue;
    const rawId = raw.bookId.trim();
    if (raw.accessMode === 'audio_subscription') {
      const plan = getAudioSubscriptionPlan(rawId);
      if (!plan) continue;
      deduped.set(`audio:${plan.id}`, {
        bookId: plan.id,
        format: 'epub',
        accessMode: 'audio_subscription',
      });
      continue;
    }
    const book = getServerBookById(rawId);
    if (!book) continue;
    const format = normalizeServerFormat(raw.format);
    const accessMode: BookAccessMode =
      raw.accessMode === 'pdf_export_upgrade'
        ? 'pdf_export_upgrade'
        : raw.accessMode === 'web_read_plus_pdf' || raw.includePdfExport
          ? 'web_read_plus_pdf'
          : 'web_read';
    deduped.set(`${book.id}:${format}:${accessMode}`, {
      bookId: book.id,
      format,
      accessMode,
    });
  }

  if (deduped.size === 0) {
    throw new Error('No valid books were supplied for pricing.');
  }

  // Derive authoritative loyalty & purchased categories from verified PAID orders in SQLite
  const authoritativeSignals = buildAuthoritativeBehaviorSignals(
    params.userId,
    params.behaviorSignals,
    deduped.size
  );

  const resolution = resolveSupportedCurrency(params.requestedCurrency, params.countryCode);
  const fx = await getKesExchangeRates();
  const rounding = getRoundingPolicy();
  const rate = fx.rates[resolution.currency] || FALLBACK_RATES_FROM_KES[resolution.currency];
  const pdfExportFeeKes = getPdfExportFeeKes();

  const snapshotItems: OrderSnapshotItem[] = [];
  let baseAmountKes = 0;
  let convertedTotal = 0;

  for (const entry of deduped.values()) {
    if (entry.accessMode === 'audio_subscription') {
      const plan = getAudioSubscriptionPlan(entry.bookId)!;
      const effectiveKesPrice = applyCountryPricing(plan.kesPrice, params.countryCode);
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
        bookId: plan.id,
        title: `${plan.name} (${plan.durationDays} Days)`,
        author: 'MeLibrary Audio Listener',
        format: 'epub',
        quantity: 1,
        baseKesPrice: effectiveKesPrice,
        originalBaseKesPrice: effectiveKesPrice,
        unitAmount: unitConverted,
        originalUnitAmount: unitConverted,
        coverImage: '/src/assets/images/melibrary-logo.webp',
        accessMode: 'audio_subscription',
        discountPercent: 0,
        discountReasons: [],
        pdfExportFeeKes: 0,
      });
      continue;
    }

    const book = getServerBookById(entry.bookId)!;
    let effectiveKesPrice: number;
    let originalBaseKesPrice: number;
    let originalUnitAmount: number;
    let discountPercent = 0;
    let discountReasons: string[] = [];
    let appliedExportFee = 0;

    if (entry.accessMode === 'pdf_export_upgrade') {
      const ownsBook = findAnyActiveBookEntitlement(params.userId, book.id);
      if (!ownsBook) {
        throw new Error(`Purchase "${book.title}" to read in MeLibrary before adding PDF Export.`);
      }
      appliedExportFee = pdfExportFeeKes;
      effectiveKesPrice = applyCountryPricing(pdfExportFeeKes, params.countryCode);
      originalBaseKesPrice = effectiveKesPrice;
      originalUnitAmount = convertKesAmount(
        effectiveKesPrice,
        resolution.currency,
        fx.rates,
        rounding.step
      );
    } else {
      appliedExportFee = entry.accessMode === 'web_read_plus_pdf' ? pdfExportFeeKes : 0;
      const computed = computeAuthoritativeBookLine({
        book,
        format: entry.format,
        signals: authoritativeSignals,
        countryCode: params.countryCode,
        currency: resolution.currency,
        rates: fx.rates,
        roundingStep: rounding.step,
        appliedExportFeeKes: appliedExportFee,
      });
      discountPercent = computed.discountPercent;
      discountReasons = computed.reasons;
      effectiveKesPrice = computed.effectiveKesWithFee;
      originalBaseKesPrice = applyCountryPricing(
        computed.baseKesPrice + appliedExportFee,
        params.countryCode
      );
      originalUnitAmount = convertKesAmount(
        originalBaseKesPrice,
        resolution.currency,
        fx.rates,
        rounding.step
      );
    }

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
      title:
        entry.accessMode === 'pdf_export_upgrade'
          ? `${book.title} (External PDF Export License)`
          : book.title,
      author: book.author,
      format: entry.accessMode === 'pdf_export_upgrade' ? 'pdf' : entry.format,
      quantity: 1,
      baseKesPrice: effectiveKesPrice,
      originalBaseKesPrice,
      unitAmount: unitConverted,
      originalUnitAmount,
      coverImage: book.coverImage,
      accessMode: entry.accessMode,
      discountPercent,
      discountReasons,
      pdfExportFeeKes: appliedExportFee,
    });
  }

  const cartHash = crypto
    .createHash('sha256')
    .update(
      snapshotItems
        .map((i) => `${i.bookId}:${i.format}:${i.accessMode || 'web_read'}:${i.baseKesPrice}`)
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
