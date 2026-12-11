import { Router } from 'express';
import {
  getPaymentsConfig,
  getPaymentStatus,
  handleFlutterwaveWebhook,
  handleMpesaWebhook,
  initiateFlutterwavePayment,
  initiateMpesaPayment,
  streamPaymentStatus,
  verifyFlutterwavePayment,
} from '../controllers/paymentsController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createPaymentsRouter(): Router {
  const router = Router();

  router.get('/payments/config', getPaymentsConfig);
  router.post(
    '/payments/mpesa/initiate',
    requireAuth('Sign in with Google before initiating M-Pesa payment.'),
    initiateMpesaPayment
  );
  router.post(
    '/payments/flutterwave/initiate',
    requireAuth('Sign in with Google before initiating card payment.'),
    initiateFlutterwavePayment
  );
  router.post('/payments/flutterwave/verify', requireAuth('Authentication required.'), verifyFlutterwavePayment);
  router.get('/payments/:txRef/status', requireAuth('Authentication required.'), getPaymentStatus);
  router.get('/payments/:txRef/stream', streamPaymentStatus);
  router.post('/webhooks/mpesa/callback', handleMpesaWebhook);
  router.post('/webhooks/flutterwave', handleFlutterwaveWebhook);

  return router;
}
