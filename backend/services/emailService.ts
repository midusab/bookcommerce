import process from 'node:process';

export interface EmailSendResult {
  delivered: boolean;
  provider: 'resend' | 'console';
  messageId?: string;
  error?: string;
}

function getAppUrl(originOverride?: string): string {
  const configured = (originOverride || process.env.APP_URL || 'http://localhost:5173')
    .trim()
    .replace(/\/+$/, '');
  return configured || 'http://localhost:5173';
}

function getFromEmail(): string {
  return (
    process.env.NEWSLETTER_FROM_EMAIL ||
    process.env.EMAIL_FROM ||
    'MeLibrary Dispatch <dispatch@melibrary.com>'
  ).trim();
}

export function isEmailProviderConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY || '').trim());
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function sendEmail(params: {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
}): Promise<EmailSendResult> {
  const resendApiKey = (process.env.RESEND_API_KEY || '').trim();
  const from = getFromEmail();

  if (!resendApiKey) {
    console.info(
      `[emailService] RESEND_API_KEY not configured; logged email to=${params.to} subject="${params.subject}"`
    );
    return {
      delivered: false,
      provider: 'console',
    };
  }

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
        text: params.text,
        headers: params.headers,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: { message?: string };
    };

    if (!response.ok) {
      const errMsg = data?.message || data?.error?.message || `HTTP ${response.status}`;
      console.warn(`[emailService] Resend delivery failed for ${params.to}: ${errMsg}`);
      return {
        delivered: false,
        provider: 'resend',
        error: errMsg,
      };
    }

    return {
      delivered: true,
      provider: 'resend',
      messageId: data.id,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'Network error';
    console.warn(`[emailService] Email send error for ${params.to}: ${errMsg}`);
    return {
      delivered: false,
      provider: 'resend',
      error: errMsg,
    };
  }
}

export async function sendNewsletterWelcomeEmail(params: {
  email: string;
  unsubscribeToken: string;
  resubscribed?: boolean;
  appOrigin?: string;
}): Promise<EmailSendResult> {
  const baseUrl = getAppUrl(params.appOrigin);
  const unsubscribeUrl = `${baseUrl}/api/newsletter/unsubscribe?token=${encodeURIComponent(
    params.unsubscribeToken
  )}`;
  const catalogUrl = `${baseUrl}/`;
  const heading = params.resubscribed
    ? 'Welcome back to the MeLibrary Dispatch'
    : 'You are on the MeLibrary Dispatch';
  const subject = params.resubscribed
    ? 'Welcome back to the MeLibrary Seasonal Dispatch'
    : 'Welcome to the MeLibrary Seasonal Dispatch';

  const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1d1d1f;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:16px;padding:32px;border:1px solid rgba(0,0,0,0.08);">
            <tr>
              <td style="font-size:12px;font-weight:600;color:#1873cc;letter-spacing:0.04em;text-transform:uppercase;padding-bottom:8px;">
                Seasonal Dispatch
              </td>
            </tr>
            <tr>
              <td style="font-family:Georgia,'Times New Roman',serif;font-size:24px;font-weight:600;line-height:1.3;color:#1d1d1f;padding-bottom:16px;">
                ${escapeHtml(heading)}
              </td>
            </tr>
            <tr>
              <td style="font-size:15px;line-height:1.6;color:#515154;padding-bottom:24px;">
                Thank you for joining the MeLibrary editorial list. Four times a year, we share new EPUB and PDF releases, archival monographs, and long-form essays from our editors.
              </td>
            </tr>
            <tr>
              <td style="padding-bottom:28px;">
                <a href="${escapeHtml(catalogUrl)}" style="display:inline-block;background:#1873cc;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:12px 22px;border-radius:10px;">
                  Browse the Library
                </a>
              </td>
            </tr>
            <tr>
              <td style="border-top:1px solid rgba(0,0,0,0.08);padding-top:16px;font-size:12px;line-height:1.5;color:#6e6e73;">
                You received this email because <strong>${escapeHtml(params.email)}</strong> subscribed to the MeLibrary Dispatch.
                <br />
                <a href="${escapeHtml(unsubscribeUrl)}" style="color:#1873cc;text-decoration:underline;">Unsubscribe anytime</a>.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

  const text = [
    heading,
    '',
    'Thank you for joining the MeLibrary editorial list. Four times a year, we share new EPUB and PDF releases, archival monographs, and long-form essays from our editors.',
    '',
    `Browse the Library: ${catalogUrl}`,
    '',
    `Unsubscribe anytime: ${unsubscribeUrl}`,
  ].join('\n');

  return sendEmail({
    to: params.email,
    subject,
    html,
    text,
    headers: {
      'List-Unsubscribe': `<${unsubscribeUrl}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  });
}
