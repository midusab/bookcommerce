import type { CurrencyCode, PaymentMethod } from '../types/bookstore';

export interface VisitorLocation {
  countryCode: string;
  countryName: string;
  city?: string;
  region?: string;
  source: 'backend' | 'ip' | 'timezone';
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

const regionDisplayNames =
  typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function'
    ? new Intl.DisplayNames(['en'], { type: 'region' })
    : null;

export function resolveCountryName(countryCode: string): string {
  const code = (countryCode || 'US').trim().toUpperCase();
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  if (regionDisplayNames && /^[A-Z]{2}$/.test(code)) {
    try {
      const resolved = regionDisplayNames.of(code);
      if (resolved && resolved !== code) return resolved;
    } catch {
      // Fall back to ISO code
    }
  }
  return code;
}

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
    countryName: params.countryName || resolveCountryName(code),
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

function extractRegionFromBrowserLocales(): string | null {
  if (typeof navigator === 'undefined') return null;
  const langs =
    Array.isArray(navigator.languages) && navigator.languages.length > 0
      ? navigator.languages
      : navigator.language
        ? [navigator.language]
        : [];
  for (const tag of langs) {
    const match = String(tag).match(/[-_]([A-Za-z]{2})(?:$|[-_])/);
    if (match && match[1]) {
      return match[1].toUpperCase();
    }
  }
  return null;
}

export function inferLocationFromBrowser(): VisitorLocation {
  const tz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || ''
      : '';
  const lang = typeof navigator !== 'undefined' ? navigator.language || '' : '';

  const tzMap: Record<string, { code: string; city?: string }> = {
    // Africa
    'Africa/Nairobi': { code: 'KE', city: 'Nairobi' },
    'Africa/Dar_es_Salaam': { code: 'TZ', city: 'Dar es Salaam' },
    'Africa/Kampala': { code: 'UG', city: 'Kampala' },
    'Africa/Kigali': { code: 'RW', city: 'Kigali' },
    'Africa/Addis_Ababa': { code: 'ET', city: 'Addis Ababa' },
    'Africa/Bujumbura': { code: 'BI', city: 'Bujumbura' },
    'Africa/Juba': { code: 'SS', city: 'Juba' },
    'Africa/Maputo': { code: 'MZ', city: 'Maputo' },
    'Africa/Johannesburg': { code: 'ZA', city: 'Johannesburg' },
    'Africa/Lagos': { code: 'NG', city: 'Lagos' },
    'Africa/Cairo': { code: 'EG', city: 'Cairo' },
    'Africa/Accra': { code: 'GH', city: 'Accra' },
    'Africa/Casablanca': { code: 'MA', city: 'Casablanca' },
    'Africa/Tunis': { code: 'TN', city: 'Tunis' },
    'Africa/Algiers': { code: 'DZ', city: 'Algiers' },
    'Africa/Kinshasa': { code: 'CD', city: 'Kinshasa' },
    'Africa/Lusaka': { code: 'ZM', city: 'Lusaka' },
    'Africa/Harare': { code: 'ZW', city: 'Harare' },
    'Africa/Dakar': { code: 'SN', city: 'Dakar' },
    'Africa/Abidjan': { code: 'CI', city: 'Abidjan' },
    'Africa/Maseru': { code: 'LS', city: 'Maseru' },
    // Europe
    'Europe/London': { code: 'GB', city: 'London' },
    'Europe/Dublin': { code: 'IE', city: 'Dublin' },
    'Europe/Berlin': { code: 'DE', city: 'Berlin' },
    'Europe/Paris': { code: 'FR', city: 'Paris' },
    'Europe/Madrid': { code: 'ES', city: 'Madrid' },
    'Europe/Rome': { code: 'IT', city: 'Rome' },
    'Europe/Amsterdam': { code: 'NL', city: 'Amsterdam' },
    'Europe/Brussels': { code: 'BE', city: 'Brussels' },
    'Europe/Lisbon': { code: 'PT', city: 'Lisbon' },
    'Europe/Vienna': { code: 'AT', city: 'Vienna' },
    'Europe/Zurich': { code: 'CH', city: 'Zurich' },
    'Europe/Stockholm': { code: 'SE', city: 'Stockholm' },
    'Europe/Oslo': { code: 'NO', city: 'Oslo' },
    'Europe/Copenhagen': { code: 'DK', city: 'Copenhagen' },
    'Europe/Helsinki': { code: 'FI', city: 'Helsinki' },
    'Europe/Warsaw': { code: 'PL', city: 'Warsaw' },
    'Europe/Prague': { code: 'CZ', city: 'Prague' },
    'Europe/Athens': { code: 'GR', city: 'Athens' },
    'Europe/Istanbul': { code: 'TR', city: 'Istanbul' },
    'Europe/Bucharest': { code: 'RO', city: 'Bucharest' },
    'Europe/Budapest': { code: 'HU', city: 'Budapest' },
    'Europe/Kyiv': { code: 'UA', city: 'Kyiv' },
    // Americas
    'America/New_York': { code: 'US', city: 'New York' },
    'America/Los_Angeles': { code: 'US', city: 'Los Angeles' },
    'America/Chicago': { code: 'US', city: 'Chicago' },
    'America/Denver': { code: 'US', city: 'Denver' },
    'America/Phoenix': { code: 'US', city: 'Phoenix' },
    'America/Toronto': { code: 'CA', city: 'Toronto' },
    'America/Vancouver': { code: 'CA', city: 'Vancouver' },
    'America/Montreal': { code: 'CA', city: 'Montreal' },
    'America/Mexico_City': { code: 'MX', city: 'Mexico City' },
    'America/Sao_Paulo': { code: 'BR', city: 'Sao Paulo' },
    'America/Argentina/Buenos_Aires': { code: 'AR', city: 'Buenos Aires' },
    'America/Bogota': { code: 'CO', city: 'Bogota' },
    'America/Lima': { code: 'PE', city: 'Lima' },
    'America/Santiago': { code: 'CL', city: 'Santiago' },
    'America/Jamaica': { code: 'JM', city: 'Kingston' },
    // Asia & Middle East
    'Asia/Dubai': { code: 'AE', city: 'Dubai' },
    'Asia/Riyadh': { code: 'SA', city: 'Riyadh' },
    'Asia/Qatar': { code: 'QA', city: 'Doha' },
    'Asia/Jerusalem': { code: 'IL', city: 'Jerusalem' },
    'Asia/Kolkata': { code: 'IN', city: 'Mumbai' },
    'Asia/Calcutta': { code: 'IN', city: 'Mumbai' },
    'Asia/Karachi': { code: 'PK', city: 'Karachi' },
    'Asia/Dhaka': { code: 'BD', city: 'Dhaka' },
    'Asia/Colombo': { code: 'LK', city: 'Colombo' },
    'Asia/Kathmandu': { code: 'NP', city: 'Kathmandu' },
    'Asia/Singapore': { code: 'SG', city: 'Singapore' },
    'Asia/Kuala_Lumpur': { code: 'MY', city: 'Kuala Lumpur' },
    'Asia/Bangkok': { code: 'TH', city: 'Bangkok' },
    'Asia/Jakarta': { code: 'ID', city: 'Jakarta' },
    'Asia/Manila': { code: 'PH', city: 'Manila' },
    'Asia/Ho_Chi_Minh': { code: 'VN', city: 'Ho Chi Minh City' },
    'Asia/Hong_Kong': { code: 'HK', city: 'Hong Kong' },
    'Asia/Taipei': { code: 'TW', city: 'Taipei' },
    'Asia/Shanghai': { code: 'CN', city: 'Shanghai' },
    'Asia/Tokyo': { code: 'JP', city: 'Tokyo' },
    'Asia/Seoul': { code: 'KR', city: 'Seoul' },
    // Oceania
    'Australia/Sydney': { code: 'AU', city: 'Sydney' },
    'Australia/Melbourne': { code: 'AU', city: 'Melbourne' },
    'Australia/Brisbane': { code: 'AU', city: 'Brisbane' },
    'Australia/Perth': { code: 'AU', city: 'Perth' },
    'Pacific/Auckland': { code: 'NZ', city: 'Auckland' },
  };

  if (tz && tzMap[tz]) {
    const match = tzMap[tz];
    return buildVisitorLocation({
      countryCode: match.code,
      city: match.city,
      source: 'timezone',
    });
  }

  const localeRegion = extractRegionFromBrowserLocales();
  if (localeRegion) {
    return buildVisitorLocation({
      countryCode: localeRegion,
      source: 'timezone',
    });
  }

  if (tz.startsWith('America/')) {
    return buildVisitorLocation({
      countryCode: 'US',
      source: 'timezone',
    });
  }
  if (tz.startsWith('Europe/')) {
    return buildVisitorLocation({
      countryCode: 'GB',
      source: 'timezone',
    });
  }
  if (tz.startsWith('Australia/')) {
    return buildVisitorLocation({
      countryCode: 'AU',
      source: 'timezone',
    });
  }

  if (lang.toLowerCase().includes('-ke') || lang.toLowerCase().startsWith('sw')) {
    return buildVisitorLocation({
      countryCode: 'KE',
      source: 'timezone',
    });
  }

  return buildVisitorLocation({
    countryCode: 'US',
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
    // Try tertiary worldwide IP provider
  }

  try {
    const data = await fetchJsonWithTimeout('https://get.geojs.io/v1/ip/geo.json');
    if (typeof data.country_code === 'string' && /^[A-Z]{2}$/i.test(data.country_code)) {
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
