import { Router } from 'express';
import { createQuote, getCurrencyRates, validatePrices } from '../controllers/currencyController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createCurrencyRouter(): Router {
  const router = Router();
  router.get('/rates', getCurrencyRates);
  router.post('/validate-prices', validatePrices);
  router.post('/quote', requireAuth('Authentication required to lock a currency quote.'), createQuote);
  return router;
}
