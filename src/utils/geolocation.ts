import type { PaymentMethod } from '../types/bookstore';

export interface VisitorLocation {
  countryCode: string;
  countryName: string;
  city?: string;
  region?: string;
  source: 'backend' | 'ip' | 'timezone';
  mpesaSupported: boolean;
  dialPrefix: string;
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
  NG: '+234',
  ZA: '+27',
  IN: '+91',
  JP: '+81',
  AU: '+61',
};

export function isMpesaRegion(countryCode: string): boolean {
  return MPESA_COUNTRY_CODES.has(countryCode.toUpperCase());
}

export function buildVisitorLocation(params: {
  countryCode: string;
  countryName?: string;
  city?: string;
  region?: string;
  source: VisitorLocation['source'];
}): VisitorLocation {
  const code = (params.countryCode || 'US').toUpperCase();
  return {
    countryCode: code,
    countryName: params.countryName || COUNTRY_NAMES[code] || code,
    city: params.city,
    region: params.region,
    source: params.source,
    mpesaSupported: isMpesaRegion(code),
    dialPrefix: DIAL_PREFIX_BY_COUNTRY[code] || '+1',
  };
}

export function getAvailablePaymentMethods(location: VisitorLocation): PaymentMethod[] {
  if (location.mpesaSupported) {
    return ['mpesa', 'card', 'paypal', 'express_wallet'];
  }
  return ['card', 'paypal', 'express_wallet'];
}

export function getDefaultPaymentMethod(location: VisitorLocation): PaymentMethod {
  return location.mpesaSupported ? 'mpesa' : 'card';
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

export async function detectVisitorLocation(): Promise<VisitorLocation> {
  // 1. Backend server-side geolocation (abstracted from the user)
  try {
    const geo = await fetchJsonWithTimeout('/api/geo', 2800);
    if (geo.detected === true && typeof geo.countryCode === 'string' && geo.countryCode) {
      return buildVisitorLocation({
        countryCode: geo.countryCode,
        countryName: typeof geo.countryName === 'string' ? geo.countryName : undefined,
        city: typeof geo.city === 'string' ? geo.city : undefined,
        region: typeof geo.region === 'string' ? geo.region : undefined,
        source: 'backend',
      });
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
      return buildVisitorLocation({
        countryCode: code,
        countryName: name || undefined,
        city: typeof data.city === 'string' ? data.city : undefined,
        region: typeof data.region === 'string' ? data.region : undefined,
        source: 'ip',
      });
    }
  } catch {
    // Try secondary provider
  }

  try {
    const data = await fetchJsonWithTimeout('https://ipwho.is/');
    if (data.success !== false && typeof data.country_code === 'string' && data.country_code) {
      return buildVisitorLocation({
        countryCode: data.country_code,
        countryName: typeof data.country === 'string' ? data.country : undefined,
        city: typeof data.city === 'string' ? data.city : undefined,
        region: typeof data.region === 'string' ? data.region : undefined,
        source: 'ip',
      });
    }
  } catch {
    // Fallback to browser timezone/locale
  }

  return inferLocationFromBrowser();
}
