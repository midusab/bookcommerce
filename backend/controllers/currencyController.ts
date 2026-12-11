import type { Request, Response } from 'express';
import { verifyBearerFirebaseUser } from '../auth/firebaseAdmin.ts';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { cacheGetJson, cacheSetJson } from '../services/redisCache.ts';
import {
  createLockedCurrencyQuote,
  getKesExchangeRates,
  getMerchantSupportedCurrencies,
  getRoundingPolicy,
  validateStorefrontPrices,
} from '../services/currency.ts';
import { extractProxyCountry } from '../utils/network.ts';

export async function getCurrencyRates(_req: Request, res: Response): Promise<void> {
  try {
    const cached = await cacheGetJson<Record<string, unknown>>('currency:rates:kes:v1');
    if (cached.data) {
      res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
      res.setHeader('X-Cache', cached.tier);
      res.json(cached.data);
      return;
    }

    const fx = await getKesExchangeRates();
    const rounding = getRoundingPolicy();
    const payload = {
      baseCurrency: 'KES',
      rates: fx.rates,
      source: fx.source,
      fetchedAtMs: fx.fetchedAtMs,
      roundingPolicy: rounding.label,
      roundingStep: rounding.step,
      merchantCurrencies: getMerchantSupportedCurrencies(),
    };
    await cacheSetJson('currency:rates:kes:v1', payload, 900);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=600');
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch {
    res.status(500).json({ error: 'Unable to retrieve currency exchange rates.' });
  }
}

export async function createQuote(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);
  try {
    const body = req.body as {
      items?: {
        bookId: string;
        format: string;
        accessMode?:
          | 'web_read'
          | 'web_read_plus_pdf'
          | 'pdf_export_upgrade'
          | 'audio_subscription';
        includePdfExport?: boolean;
      }[];
      currency?: string;
      countryCode?: string;
      behaviorSignals?: {
        bookClicks?: Record<string, number>;
        categoryClicks?: Record<string, number>;
        wishlistBookIds?: string[];
      };
    };
    const serverProxyCountry = extractProxyCountry(req);
    const quote = await createLockedCurrencyQuote({
      userId: authUser.uid,
      items: Array.isArray(body?.items) ? body.items : [],
      requestedCurrency: typeof body?.currency === 'string' ? body.currency : undefined,
      countryCode:
        serverProxyCountry ||
        (typeof body?.countryCode === 'string' ? body.countryCode : undefined),
      behaviorSignals: body?.behaviorSignals,
    });
    res.status(201).json({ quote });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Invalid checkout quote request.',
    });
  }
}

export async function validatePrices(req: Request, res: Response): Promise<void> {
  try {
    const authUser = await verifyBearerFirebaseUser(req);
    const body = req.body as {
      currency?: string;
      countryCode?: string;
      cartSize?: number;
      behaviorSignals?: {
        bookClicks?: Record<string, number>;
        categoryClicks?: Record<string, number>;
        wishlistBookIds?: string[];
      };
    };
    const serverProxyCountry = extractProxyCountry(req);
    const result = await validateStorefrontPrices({
      userId: authUser?.uid || null,
      requestedCurrency: typeof body?.currency === 'string' ? body.currency : undefined,
      countryCode:
        serverProxyCountry ||
        (typeof body?.countryCode === 'string' ? body.countryCode : undefined),
      cartSize: typeof body?.cartSize === 'number' ? body.cartSize : 0,
      behaviorSignals: body?.behaviorSignals,
    });
    res.setHeader('Cache-Control', 'no-store');
    res.json(result);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to validate storefront prices.',
    });
  }
}
