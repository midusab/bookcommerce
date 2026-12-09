import { Router } from 'express';
import { getSession, verifyAdminSession } from '../controllers/authController.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';

export function createAuthRouter(): Router {
  const router = Router();
  router.get('/session', requireAuth('Invalid or expired session.'), getSession);
  router.get('/admin/verify', requireAdmin(), verifyAdminSession);
  return router;
}
