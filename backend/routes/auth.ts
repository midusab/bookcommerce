import { Router } from 'express';
import { getSession } from '../controllers/authController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createAuthRouter(): Router {
  const router = Router();
  router.get('/session', requireAuth('Invalid or expired session.'), getSession);
  return router;
}
