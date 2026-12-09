import { Router } from 'express';
import { getVisitorGeo } from '../controllers/geoController.ts';

export function createGeoRouter(): Router {
  const router = Router();
  router.get('/', getVisitorGeo);
  return router;
}
