import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';

export function getSession(_req: Request, res: Response): void {
  const user = getAuthenticatedUser(res);
  res.setHeader('Cache-Control', 'no-store, private');
  res.json({
    authenticated: true,
    user,
  });
}

export function verifyAdminSession(_req: Request, res: Response): void {
  const user = getAuthenticatedUser(res);
  res.setHeader('Cache-Control', 'no-store, private');
  res.json({
    authorized: true,
    admin: {
      uid: user.uid,
      email: user.email,
    },
  });
}
