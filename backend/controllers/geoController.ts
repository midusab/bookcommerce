import type { Request, Response } from 'express';
import {
  getCountryPricingProfile,
  getDefaultCurrencyForCountry,
  getMerchantSupportedCurrencies,
  resolveSupportedCurrency,
} from '../services/currency.ts';
import { cacheGetJson, cacheSetJson } from '../services/redisCache.ts';
import {
  extractClientIp,
  extractProxyCountry,
  fetchJsonWithTimeout,
  isPrivateOrLocalIp,
} from '../utils/network.ts';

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
  void cacheSetJson(`geo:ip:${ip}`, payload, 3600);
}

const regionDisplayNames = new Intl.DisplayNames(['en'], { type: 'region' });

function resolveCountryName(code: string): string {
  if (COUNTRY_NAMES[code]) return COUNTRY_NAMES[code];
  if (/^[A-Z]{2}$/.test(code)) {
    try {
      const resolved = regionDisplayNames.of(code);
      if (resolved && resolved !== code) return resolved;
    } catch {
      // Fallback to code
    }
  }
  return code;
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
  const pricingProfile = getCountryPricingProfile(code);
  return {
    detected: params.detected,
    countryCode: code,
    countryName: params.countryName || resolveCountryName(code),
    city: params.city,
    region: params.region,
    mpesaSupported: MPESA_COUNTRY_CODES.has(code),
    dialPrefix: DIAL_PREFIX_BY_COUNTRY[code] || '+1',
    defaultCurrency: defaultResolution.currency,
    preferredCountryCurrency: getDefaultCurrencyForCountry(code),
    merchantCurrencies: defaultResolution.merchantCurrencies,
    currencyFallbackNotice: defaultResolution.fallbackNotice,
    pricingMultiplier: pricingProfile.multiplier,
    pricingTier: pricingProfile.tierLabel,
    source: params.source,
  };
}

export async function getVisitorGeo(req: Request, res: Response): Promise<void> {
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
      const redisCached = await cacheGetJson<Record<string, unknown>>(`geo:ip:${clientIp}`);
      if (redisCached.data) {
        res.setHeader('X-Cache', redisCached.tier);
        res.json(redisCached.data);
        return;
      }

      const cached = getCachedGeoForIp(clientIp);
      if (cached) {
        res.setHeader('X-Cache', 'MEM-HIT');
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
            countryName: typeof data.country_name === 'string' ? data.country_name : undefined,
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
        // Try tertiary global IP provider
      }

      try {
        const data = await fetchJsonWithTimeout(
          `https://get.geojs.io/v1/ip/geo/${encodeURIComponent(clientIp)}.json`
        );
        const code = typeof data.country_code === 'string' ? data.country_code : '';
        if (code && /^[A-Z]{2}$/i.test(code)) {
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
}
