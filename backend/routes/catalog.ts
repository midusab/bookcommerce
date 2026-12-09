import { Router } from 'express';
import { getPublicCatalog, trackBehaviorEvent } from '../controllers/adminController.ts';

export function createCatalogRouter(): Router {
  const router = Router();
  router.get('/', getPublicCatalog);
  return router;
}

export function createAnalyticsRouter(): Router {
  const router = Router();
  router.post('/event', trackBehaviorEvent);
  return router;
}
