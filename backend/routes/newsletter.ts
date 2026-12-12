import { Router } from 'express';
import {
  getNewsletterStatus,
  subscribeNewsletter,
  unsubscribeNewsletterGet,
  unsubscribeNewsletterPost,
} from '../controllers/newsletterController.ts';

export function createNewsletterRouter(): Router {
  const router = Router();

  router.post('/subscribe', subscribeNewsletter);
  router.post('/unsubscribe', unsubscribeNewsletterPost);
  router.get('/unsubscribe', unsubscribeNewsletterGet);
  router.get('/status', getNewsletterStatus);

  return router;
}
