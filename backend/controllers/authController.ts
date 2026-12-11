import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import {
  CURRENT_POLICY_VERSION,
  getActiveAudioSubscription,
  getPolicyAcceptance,
  recordPolicyAcceptance,
} from '../services/ledger.ts';
import { AUDIO_SUBSCRIPTION_PLANS } from '../services/pricingEngine.ts';
import { extractClientIp } from '../utils/network.ts';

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

export function getPolicyStatus(_req: Request, res: Response): void {
  const user = getAuthenticatedUser(res);
  const record = getPolicyAcceptance(user.uid, CURRENT_POLICY_VERSION);
  res.setHeader('Cache-Control', 'no-store, private');
  res.json({
    currentVersion: CURRENT_POLICY_VERSION,
    accepted: Boolean(record),
    acceptedAt: record?.acceptedAt || null,
  });
}

export function acceptLegalPolicy(req: Request, res: Response): void {
  const user = getAuthenticatedUser(res);
  const body = req.body as { version?: string; accepted?: boolean };
  if (body?.accepted === false) {
    res.status(400).json({ error: 'Explicit policy acceptance is required.' });
    return;
  }
  const version =
    typeof body?.version === 'string' && body.version.trim()
      ? body.version.trim()
      : CURRENT_POLICY_VERSION;
  const saved = recordPolicyAcceptance({
    userId: user.uid,
    policyVersion: version,
    ipAddress: extractClientIp(req),
    userAgent: String(req.headers['user-agent'] || ''),
  });
  res.status(201).json({
    accepted: true,
    policyVersion: saved.policyVersion,
    acceptedAt: saved.acceptedAt,
  });
}

export function getAudioSubscriptionStatus(_req: Request, res: Response): void {
  const user = getAuthenticatedUser(res);
  res.setHeader('Cache-Control', 'no-store, private');
  res.json({
    plans: AUDIO_SUBSCRIPTION_PLANS,
    subscription: getActiveAudioSubscription(user.uid),
  });
}
