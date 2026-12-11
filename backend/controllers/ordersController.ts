import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import {
  getActiveAudioSubscription,
  getUserEntitlements,
  getUserOrders,
} from '../services/ledger.ts';

export function listUserOrders(_req: Request, res: Response): void {
  const authUser = getAuthenticatedUser(res);
  const orders = getUserOrders(authUser.uid);
  const entitlements = getUserEntitlements(authUser.uid);
  const audioSubscription = getActiveAudioSubscription(authUser.uid);
  res.json({ orders, entitlements, audioSubscription });
}
