import type { NextFunction, Request, Response } from 'express';
import { verifyBearerFirebaseUser, type AuthenticatedUser } from '../auth/firebaseAdmin.ts';

export function getAuthenticatedUser(res: Response): AuthenticatedUser {
  return res.locals.authUser as AuthenticatedUser;
}

export function requireAuth(errorMessage = 'Authentication required.') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: errorMessage });
      return;
    }
    res.locals.authUser = authUser;
    next();
  };
}

export function requireAdmin(errorMessage = 'Forbidden: Admin access required.') {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const authUser = await verifyBearerFirebaseUser(req);
    if (!authUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!authUser.isAdmin) {
      res.status(403).json({ error: errorMessage });
      return;
    }
    res.locals.authUser = authUser;
    next();
  };
}
