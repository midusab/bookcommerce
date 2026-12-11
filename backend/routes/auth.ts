import { Router } from 'express';
import {
  acceptLegalPolicy,
  getAudioSubscriptionStatus,
  getPolicyStatus,
  getSession,
  verifyAdminSession,
} from '../controllers/authController.ts';
import { requireAdmin, requireAuth } from '../middleware/auth.ts';

export function createAuthRouter(): Router {
  const router = Router();
  router.get('/session', requireAuth('Invalid or expired session.'), getSession);
  router.get('/policy', requireAuth('Sign in required.'), getPolicyStatus);
  router.post('/policy/accept', requireAuth('Sign in required.'), acceptLegalPolicy);
  router.get(
    '/audio-subscription',
    requireAuth('Sign in required.'),
    getAudioSubscriptionStatus
  );
  router.get('/admin/verify', requireAdmin(), verifyAdminSession);
  return router;
}
