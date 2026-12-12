import { Router } from 'express';
import {
  addBook,
  addCategory,
  addOffer,
  editBook,
  editOffer,
  getAdminOverview,
  listAdminNewsletterSubscribers,
  patchAdminNewsletterSubscriber,
  removeAdminNewsletterSubscriber,
  removeBook,
  removeCategory,
  removeOffer,
  uploadBookAsset,
} from '../controllers/adminController.ts';
import { requireAdmin } from '../middleware/auth.ts';

export function createAdminRouter(): Router {
  const router = Router();
  router.use(requireAdmin('Forbidden: Admin access restricted to authorized administrator.'));

  router.get('/overview', getAdminOverview);

  router.post('/upload', uploadBookAsset);

  router.post('/books', addBook);
  router.put('/books/:id', editBook);
  router.delete('/books/:id', removeBook);

  router.post('/categories', addCategory);
  router.delete('/categories/:id', removeCategory);

  router.post('/offers', addOffer);
  router.patch('/offers/:id', editOffer);
  router.delete('/offers/:id', removeOffer);

  router.get('/newsletter', listAdminNewsletterSubscribers);
  router.patch('/newsletter/:id', patchAdminNewsletterSubscriber);
  router.delete('/newsletter/:id', removeAdminNewsletterSubscriber);

  return router;
}
