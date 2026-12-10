import type { CurrencyCode, PaymentMethod } from '../types/bookstore';

export interface VisitorLocation {
  countryCode: string;
  countryName: string;
  city?: string;
  region?: string;
  source: 'backend' | 'ip' | 'timezone' | 'manual';
  mpesaSupported: boolean;
  dialPrefix: string;
  defaultCurrency: CurrencyCode;
  merchantCurrencies: CurrencyCode[];
  currencyFallbackNotice: string | null;
  pricingMultiplier: number;
  pricingTier: string;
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

// Countries with M-Pesa / East African mobile money interoperability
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
  CA: 'Canada',
  GB: 'United Kingdom',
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

export function isMpesaRegion(countryCode: string): boolean {
  return MPESA_COUNTRY_CODES.has(countryCode.toUpperCase());
}

export function getDefaultCurrencyForCountry(countryCode: string): CurrencyCode {
  const code = (countryCode || 'US').toUpperCase();
  if (code === 'KE') return 'KES';
  if (code === 'GB') return 'GBP';
  if (EUROZONE_COUNTRIES.has(code)) return 'EUR';
  return 'USD';
}

function parseCurrencyList(raw: unknown): CurrencyCode[] {
  if (!Array.isArray(raw)) return ['KES', 'USD', 'GBP', 'EUR'];
  const list = raw.filter(
    (c): c is CurrencyCode => c === 'KES' || c === 'USD' || c === 'GBP' || c === 'EUR'
  );
  return list.length > 0 ? list : ['KES', 'USD'];
}

function parseCurrencyCode(raw: unknown): CurrencyCode | null {
  if (raw === 'KES' || raw === 'USD' || raw === 'GBP' || raw === 'EUR') {
    return raw;
  }
  return null;
}

export const SUPPORTED_COUNTRIES: { code: string; name: string }[] = Object.entries(
  COUNTRY_NAMES
).map(([code, name]) => ({ code, name }));

export function buildVisitorLocation(params: {
  countryCode: string;
  countryName?: string;
  city?: string;
  region?: string;
  source: VisitorLocation['source'];
  defaultCurrency?: CurrencyCode;
  merchantCurrencies?: CurrencyCode[];
  currencyFallbackNotice?: string | null;
  pricingMultiplier?: number;
  pricingTier?: string;
}): VisitorLocation {
  const code = (params.countryCode || 'US').toUpperCase();
  const merchantCurrencies = params.merchantCurrencies || ['KES', 'USD', 'GBP', 'EUR'];
  const preferred = params.defaultCurrency || getDefaultCurrencyForCountry(code);
  const resolvedDefault = merchantCurrencies.includes(preferred)
    ? preferred
    : merchantCurrencies.includes('USD')
      ? 'USD'
      : merchantCurrencies[0] || 'KES';
  const profile = getCountryPricingProfile(code);

  return {
    countryCode: code,
    countryName: params.countryName || COUNTRY_NAMES[code] || code,
    city: params.city,
    region: params.region,
    source: params.source,
    mpesaSupported: isMpesaRegion(code),
    dialPrefix: DIAL_PREFIX_BY_COUNTRY[code] || '+1',
    defaultCurrency: resolvedDefault,
    merchantCurrencies,
    currencyFallbackNotice:
      params.currencyFallbackNotice ??
      (resolvedDefault !== preferred
        ? `${preferred} is not enabled on the merchant account. Defaulted to ${resolvedDefault}.`
        : null),
    pricingMultiplier:
      typeof params.pricingMultiplier === 'number' && params.pricingMultiplier > 0
        ? params.pricingMultiplier
        : profile.multiplier,
    pricingTier: params.pricingTier || profile.tierLabel,
  };
}

export function getAvailablePaymentMethods(location: VisitorLocation): PaymentMethod[] {
  if (location.mpesaSupported) {
    return ['mpesa', 'flutterwave_card'];
  }
  return ['flutterwave_card', 'mpesa'];
}

export function getDefaultPaymentMethod(location: VisitorLocation): PaymentMethod {
  return location.countryCode === 'KE' ? 'mpesa' : 'flutterwave_card';
}

export function inferLocationFromBrowser(): VisitorLocation {
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      : '';
  const lang = typeof navigator !== 'undefined' ? navigator.language || '' : '';

  const tzMap: Record<string, { code: string; name: string; city?: string }> = {
    'Africa/Nairobi': { code: 'KE', name: 'Kenya', city: 'Nairobi' },
    'Africa/Dar_es_Salaam': { code: 'TZ', name: 'Tanzania', city: 'Dar es Salaam' },
    'Africa/Kampala': { code: 'UG', name: 'Uganda', city: 'Kampala' },
    'Africa/Kigali': { code: 'RW', name: 'Rwanda', city: 'Kigali' },
    'Africa/Addis_Ababa': { code: 'ET', name: 'Ethiopia', city: 'Addis Ababa' },
    'Africa/Maputo': { code: 'MZ', name: 'Mozambique', city: 'Maputo' },
    'Africa/Johannesburg': { code: 'ZA', name: 'South Africa', city: 'Johannesburg' },
    'Africa/Lagos': { code: 'NG', name: 'Nigeria', city: 'Lagos' },
    'Africa/Cairo': { code: 'EG', name: 'Egypt', city: 'Cairo' },
    'Africa/Accra': { code: 'GH', name: 'Ghana', city: 'Accra' },
    'Europe/London': { code: 'GB', name: 'United Kingdom', city: 'London' },
    'Europe/Berlin': { code: 'DE', name: 'Germany', city: 'Berlin' },
    'Europe/Paris': { code: 'FR', name: 'France', city: 'Paris' },
    'Europe/Madrid': { code: 'ES', name: 'Spain', city: 'Madrid' },
    'Europe/Rome': { code: 'IT', name: 'Italy', city: 'Rome' },
    'Europe/Amsterdam': { code: 'NL', name: 'Netherlands', city: 'Amsterdam' },
    'Europe/Dublin': { code: 'IE', name: 'Ireland', city: 'Dublin' },
    'Asia/Tokyo': { code: 'JP', name: 'Japan', city: 'Tokyo' },
    'Asia/Kolkata': { code: 'IN', name: 'India', city: 'Mumbai' },
    'Australia/Sydney': { code: 'AU', name: 'Australia', city: 'Sydney' },
    'America/Toronto': { code: 'CA', name: 'Canada', city: 'Toronto' },
    'America/New_York': { code: 'US', name: 'United States', city: 'New York' },
    'America/Los_Angeles': { code: 'US', name: 'United States', city: 'Los Angeles' },
    'America/Chicago': { code: 'US', name: 'United States', city: 'Chicago' },
  };

  if (tz && tzMap[tz]) {
    const match = tzMap[tz];
    return buildVisitorLocation({
      countryCode: match.code,
      countryName: match.name,
      city: match.city,
      source: 'timezone',
    });
  }

  if (tz.startsWith('America/')) {
    return buildVisitorLocation({
      countryCode: 'US',
      countryName: 'United States',
      source: 'timezone',
    });
  }
  if (tz.startsWith('Europe/')) {
    return buildVisitorLocation({
      countryCode: 'GB',
      countryName: 'United Kingdom',
      source: 'timezone',
    });
  }

  if (lang.toLowerCase().includes('-ke') || lang.toLowerCase().startsWith('sw')) {
    return buildVisitorLocation({
      countryCode: 'KE',
      countryName: 'Kenya',
      source: 'timezone',
    });
  }

  return buildVisitorLocation({
    countryCode: 'US',
    countryName: 'United States',
    source: 'timezone',
  });
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 3000): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as Record<string, unknown>;
  } finally {
    window.clearTimeout(timer);
  }
}

const GEO_CLIENT_CACHE_KEY = 'melibrary_geo_cache_v1';
const GEO_CLIENT_CACHE_TTL_MS = 15 * 60 * 1000;
let memoryGeoCache: { location: VisitorLocation; expiresAtMs: number } | null = null;

function readCachedVisitorLocation(): VisitorLocation | null {
  const now = Date.now();
  if (memoryGeoCache && now < memoryGeoCache.expiresAtMs) {
    return memoryGeoCache.location;
  }
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return null;
    const raw = window.sessionStorage.getItem(GEO_CLIENT_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { location?: VisitorLocation; expiresAtMs?: number };
    if (parsed.location && typeof parsed.expiresAtMs === 'number' && now < parsed.expiresAtMs) {
      memoryGeoCache = { location: parsed.location, expiresAtMs: parsed.expiresAtMs };
      return parsed.location;
    }
    window.sessionStorage.removeItem(GEO_CLIENT_CACHE_KEY);
  } catch {
    // Ignore storage access errors
  }
  return null;
}

function writeCachedVisitorLocation(location: VisitorLocation): VisitorLocation {
  const expiresAtMs = Date.now() + GEO_CLIENT_CACHE_TTL_MS;
  memoryGeoCache = { location, expiresAtMs };
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(
        GEO_CLIENT_CACHE_KEY,
        JSON.stringify({ location, expiresAtMs })
      );
    }
  } catch {
    // Ignore storage quota/access errors
  }
  return location;
}

export async function detectVisitorLocation(): Promise<VisitorLocation> {
  const cached = readCachedVisitorLocation();
  if (cached) {
    return cached;
  }

  let merchantCurrencies: CurrencyCode[] | undefined;

  // 1. Backend server-side geolocation (abstracted from the user)
  try {
    const geo = await fetchJsonWithTimeout('/api/geo', 2800);
    if (Array.isArray(geo.merchantCurrencies)) {
      merchantCurrencies = parseCurrencyList(geo.merchantCurrencies);
    }
    if (geo.detected === true && typeof geo.countryCode === 'string' && geo.countryCode) {
      return writeCachedVisitorLocation(
        buildVisitorLocation({
          countryCode: geo.countryCode,
          countryName: typeof geo.countryName === 'string' ? geo.countryName : undefined,
          city: typeof geo.city === 'string' ? geo.city : undefined,
          region: typeof geo.region === 'string' ? geo.region : undefined,
          defaultCurrency: parseCurrencyCode(geo.defaultCurrency) || undefined,
          merchantCurrencies,
          currencyFallbackNotice:
            typeof geo.currencyFallbackNotice === 'string' ? geo.currencyFallbackNotice : null,
          pricingMultiplier:
            typeof geo.pricingMultiplier === 'number' ? geo.pricingMultiplier : undefined,
          pricingTier: typeof geo.pricingTier === 'string' ? geo.pricingTier : undefined,
          source: 'backend',
        })
      );
    }
  } catch {
    // Fall back transparently if backend endpoint is unavailable
  }

  // 2. Fallback IP lookup when local proxy headers aren't present
  try {
    const data = await fetchJsonWithTimeout('https://ipapi.co/json/');
    const code = typeof data.country_code === 'string' ? data.country_code : '';
    const name = typeof data.country_name === 'string' ? data.country_name : '';
    if (code) {
      return writeCachedVisitorLocation(
        buildVisitorLocation({
          countryCode: code,
          countryName: name || undefined,
          city: typeof data.city === 'string' ? data.city : undefined,
          region: typeof data.region === 'string' ? data.region : undefined,
          merchantCurrencies,
          source: 'ip',
        })
      );
    }
  } catch {
    // Try secondary provider
  }

  try {
    const data = await fetchJsonWithTimeout('https://ipwho.is/');
    if (data.success !== false && typeof data.country_code === 'string' && data.country_code) {
      return writeCachedVisitorLocation(
        buildVisitorLocation({
          countryCode: data.country_code,
          countryName: typeof data.country === 'string' ? data.country : undefined,
          city: typeof data.city === 'string' ? data.city : undefined,
          region: typeof data.region === 'string' ? data.region : undefined,
          merchantCurrencies,
          source: 'ip',
        })
      );
    }
  } catch {
    // Fallback to browser timezone/locale
  }

  const fallback = inferLocationFromBrowser();
  if (merchantCurrencies) {
    return writeCachedVisitorLocation(
      buildVisitorLocation({
        countryCode: fallback.countryCode,
        countryName: fallback.countryName,
        city: fallback.city,
        region: fallback.region,
        merchantCurrencies,
        source: 'timezone',
      })
    );
  }
  return writeCachedVisitorLocation(fallback);
}
