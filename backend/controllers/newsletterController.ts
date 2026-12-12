import type { Request, Response } from 'express';
import { verifyBearerFirebaseUser } from '../auth/firebaseAdmin.ts';
import { sendNewsletterWelcomeEmail } from '../services/emailService.ts';
import {
  getNewsletterSubscriberByEmail,
  unsubscribeNewsletterByEmail,
  unsubscribeNewsletterByToken,
  upsertNewsletterSubscriber,
} from '../services/ledger.ts';
import { getOriginFromRequest } from '../services/seo.ts';
import { extractClientIp } from '../utils/network.ts';

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;

function validateAndNormalizeEmail(raw: unknown): {
  valid: boolean;
  email: string;
  error?: string;
} {
  if (typeof raw !== 'string') {
    return { valid: false, email: '', error: 'Please enter a valid email address.' };
  }
  const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim().toLowerCase();
  if (!cleaned) {
    return { valid: false, email: '', error: 'Please enter your email address.' };
  }
  if (cleaned.length < 5 || cleaned.length > 254) {
    return { valid: false, email: cleaned, error: 'Email address must be between 5 and 254 characters.' };
  }
  if (/\s/.test(cleaned) || cleaned.includes('..') || !EMAIL_RE.test(cleaned)) {
    return { valid: false, email: cleaned, error: 'Please enter a valid email address (e.g. reader@domain.com).' };
  }
  return { valid: true, email: cleaned };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderUnsubscribeHtml(params: {
  title: string;
  message: string;
  homeUrl: string;
  isError?: boolean;
}): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(params.title)} — MeLibrary</title>
  </head>
  <body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1d1d1f;padding:24px;">
    <main style="max-width:460px;width:100%;background:#ffffff;border:1px solid rgba(0,0,0,0.08);border-radius:16px;padding:32px;box-sizing:border-box;">
      <p style="margin:0 0 8px;font-size:12px;font-weight:600;color:${params.isError ? '#dc2626' : '#1873cc'};letter-spacing:0.04em;text-transform:uppercase;">
        MeLibrary Dispatch
      </p>
      <h1 style="margin:0 0 12px;font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;line-height:1.3;">
        ${escapeHtml(params.title)}
      </h1>
      <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#515154;">
        ${escapeHtml(params.message)}
      </p>
      <a href="${escapeHtml(params.homeUrl)}" style="display:inline-block;background:#1873cc;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 20px;border-radius:10px;">
        Return to MeLibrary
      </a>
    </main>
  </body>
</html>`;
}

export async function subscribeNewsletter(req: Request, res: Response): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const check = validateAndNormalizeEmail(body.email);
    if (!check.valid) {
      res.status(400).json({ error: check.error || 'Please enter a valid email address.' });
      return;
    }

    const rawSource = typeof body.source === 'string' ? body.source.trim().toLowerCase() : 'footer';
    const source = ['footer', 'account', 'checkout', 'modal'].includes(rawSource)
      ? rawSource
      : 'footer';

    // Optional auth: link to Firebase UID if the caller sent a valid bearer token
    const authUser = await verifyBearerFirebaseUser(req).catch(() => null);
    const ipAddress = extractClientIp(req);
    const userAgent = String(req.headers['user-agent'] || '').slice(0, 300);

    const { outcome, subscriber } = upsertNewsletterSubscriber({
      email: check.email,
      source,
      userId: authUser?.uid || '',
      ipAddress,
      userAgent,
    });

    if (outcome === 'subscribed' || outcome === 'resubscribed') {
      const origin = getOriginFromRequest(req);
      void sendNewsletterWelcomeEmail({
        email: subscriber.email,
        unsubscribeToken: subscriber.unsubscribeToken,
        resubscribed: outcome === 'resubscribed',
        appOrigin: origin,
      }).catch((err) => {
        console.warn('[newsletter] Welcome email error:', err);
      });
    }

    const message =
      outcome === 'already-subscribed'
        ? 'This email is already subscribed to the MeLibrary Dispatch.'
        : outcome === 'resubscribed'
          ? 'Welcome back! You have been re-subscribed to the MeLibrary Dispatch.'
          : 'Subscribed to the MeLibrary Dispatch.';

    res.status(outcome === 'already-subscribed' ? 200 : 201).json({
      status: outcome,
      email: subscriber.email,
      subscribedAt: subscriber.subscribedAt,
      message,
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to complete subscription right now.',
    });
  }
}

export function unsubscribeNewsletterPost(req: Request, res: Response): void {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const token = typeof body.token === 'string' ? body.token.trim() : '';

    if (token) {
      const result = unsubscribeNewsletterByToken(token);
      if (!result.subscriber) {
        res.status(404).json({ status: 'not-found', error: 'Invalid or expired unsubscribe link.' });
        return;
      }
      res.status(200).json({
        status: result.alreadyUnsubscribed ? 'already-unsubscribed' : 'unsubscribed',
        email: result.subscriber.email,
        message: result.alreadyUnsubscribed
          ? 'This email is already unsubscribed from the MeLibrary Dispatch.'
          : 'You have been unsubscribed from the MeLibrary Dispatch.',
      });
      return;
    }

    const check = validateAndNormalizeEmail(body.email);
    if (!check.valid) {
      res.status(400).json({ error: check.error || 'Please enter a valid email address.' });
      return;
    }

    const result = unsubscribeNewsletterByEmail(check.email);
    if (!result.subscriber) {
      res.status(200).json({
        status: 'not-found',
        email: check.email,
        message: 'No active subscription was found for that email address.',
      });
      return;
    }

    res.status(200).json({
      status: result.alreadyUnsubscribed ? 'already-unsubscribed' : 'unsubscribed',
      email: result.subscriber.email,
      message: result.alreadyUnsubscribed
        ? 'This email is already unsubscribed from the MeLibrary Dispatch.'
        : 'You have been unsubscribed from the MeLibrary Dispatch.',
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to process unsubscribe request.',
    });
  }
}

export function unsubscribeNewsletterGet(req: Request, res: Response): void {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const homeUrl = `${getOriginFromRequest(req)}/`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');

  if (!token) {
    res.status(400).send(
      renderUnsubscribeHtml({
        title: 'Invalid unsubscribe link',
        message: 'This unsubscribe link is missing a valid token. You can also unsubscribe anytime from the MeLibrary footer.',
        homeUrl,
        isError: true,
      })
    );
    return;
  }

  const result = unsubscribeNewsletterByToken(token);
  if (!result.subscriber) {
    res.status(404).send(
      renderUnsubscribeHtml({
        title: 'Link not found',
        message: 'We could not find a subscription matching this link. It may have already been removed.',
        homeUrl,
        isError: true,
      })
    );
    return;
  }

  const title = result.alreadyUnsubscribed
    ? 'Already unsubscribed'
    : 'You have been unsubscribed';
  const message = result.alreadyUnsubscribed
    ? `${result.subscriber.email} is already unsubscribed from the MeLibrary Seasonal Dispatch.`
    : `${result.subscriber.email} has been removed from the MeLibrary Seasonal Dispatch. You can rejoin anytime from our footer.`;

  res.status(200).send(
    renderUnsubscribeHtml({
      title,
      message,
      homeUrl,
    })
  );
}

export async function getNewsletterStatus(req: Request, res: Response): Promise<void> {
  const authUser = await verifyBearerFirebaseUser(req).catch(() => null);
  if (!authUser || !authUser.email) {
    res.status(401).json({ error: 'Authentication required to check subscription status.' });
    return;
  }
  const subscriber = getNewsletterSubscriberByEmail(authUser.email);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    email: authUser.email.toLowerCase(),
    subscribed: subscriber?.status === 'subscribed',
    status: subscriber?.status || 'unsubscribed',
    subscribedAt: subscriber?.subscribedAt || null,
    unsubscribedAt: subscriber?.unsubscribedAt || null,
  });
}
