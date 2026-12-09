import { Router } from 'express';
import { listUserOrders } from '../controllers/ordersController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createOrdersRouter(): Router {
  const router = Router();
  router.get('/', requireAuth('Authentication required.'), listUserOrders);
  return router;
}
