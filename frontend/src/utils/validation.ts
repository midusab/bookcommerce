export interface ValidationResult<T = string> {
  valid: boolean;
  value: T;
  error: string | null;
}

const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/g;

export function sanitizeSingleLine(raw: string, maxLen = 200): string {
  return raw.replace(CONTROL_CHARS_RE, '').replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function validateEmail(raw: string): ValidationResult<string> {
  const cleaned = raw.replace(CONTROL_CHARS_RE, '').trim().toLowerCase();
  if (!cleaned) {
    return { valid: false, value: '', error: 'Please enter your email address.' };
  }
  if (cleaned.length > 254) {
    return { valid: false, value: cleaned, error: 'Email address is too long (max 254 characters).' };
  }
  if (/\s/.test(cleaned) || cleaned.includes('..')) {
    return { valid: false, value: cleaned, error: 'Please enter a valid email address without spaces.' };
  }
  const emailRe = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
  if (!emailRe.test(cleaned)) {
    return {
      valid: false,
      value: cleaned,
      error: 'Please enter a valid email address (e.g. reader@domain.com).',
    };
  }
  return { valid: true, value: cleaned, error: null };
}

export function validateCustomerName(raw: string): ValidationResult<string> {
  const cleaned = sanitizeSingleLine(raw, 120);
  if (!cleaned) {
    return { valid: false, value: '', error: 'Please enter your full name for your receipt.' };
  }
  if (cleaned.length < 2) {
    return { valid: false, value: cleaned, error: 'Name must be at least 2 characters.' };
  }
  if (/[<>]/.test(cleaned)) {
    return { valid: false, value: cleaned, error: 'Name cannot contain < or > characters.' };
  }
  return { valid: true, value: cleaned, error: null };
}

export function formatKenyanPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('254')) {
    const rest = digits.slice(3, 12);
    const p1 = rest.slice(0, 3);
    const p2 = rest.slice(3, 6);
    const p3 = rest.slice(6, 9);
    return ['+254', p1, p2, p3].filter(Boolean).join(' ');
  }
  if (digits.startsWith('0')) {
    const rest = digits.slice(0, 10);
    const p1 = rest.slice(0, 4);
    const p2 = rest.slice(4, 7);
    const p3 = rest.slice(7, 10);
    return [p1, p2, p3].filter(Boolean).join(' ');
  }
  if (digits.startsWith('7') || digits.startsWith('1')) {
    const rest = digits.slice(0, 9);
    const p1 = rest.slice(0, 3);
    const p2 = rest.slice(3, 6);
    const p3 = rest.slice(6, 9);
    return ['+254', p1, p2, p3].filter(Boolean).join(' ');
  }
  return raw;
}

export function normalizeKenyanPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(digits)) {
    return `254${digits.slice(1)}`;
  }
  if (/^254[17]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^[17]\d{8}$/.test(digits)) {
    return `254${digits}`;
  }
  return null;
}

export function validateKenyanPhone(raw: string): ValidationResult<string | null> {
  const digits = raw.replace(/\D/g, '');
  if (!digits) {
    return {
      valid: false,
      value: null,
      error: 'Please enter your Safaricom M-Pesa phone number.',
    };
  }
  const normalized = normalizeKenyanPhone(raw);
  if (!normalized) {
    if (digits.length < 9) {
      return {
        valid: false,
        value: null,
        error: 'Phone number is too short. Enter 10 digits (e.g. 0712 345 678).',
      };
    }
    return {
      valid: false,
      value: null,
      error: 'Enter a valid Kenyan M-Pesa number starting with 07, 01, or +254.',
    };
  }
  return { valid: true, value: normalized, error: null };
}

export function validateReviewInput(input: {
  rating: number;
  title: string;
  comment: string;
}): {
  valid: boolean;
  title: string;
  comment: string;
  rating: number;
  fieldErrors: { title?: string; comment?: string; rating?: string };
} {
  const title = sanitizeSingleLine(input.title, 120);
  const comment = input.comment.replace(CONTROL_CHARS_RE, '').trim().slice(0, 2000);
  const rating = Math.round(Number(input.rating));
  const fieldErrors: { title?: string; comment?: string; rating?: string } = {};

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    fieldErrors.rating = 'Please select a star rating between 1 and 5.';
  }
  if (title.length < 2) {
    fieldErrors.title = 'Please add a brief headline (at least 2 characters).';
  }
  if (comment.length < 10) {
    fieldErrors.comment = `Please share at least 10 characters (${comment.length}/10).`;
  }

  return {
    valid: Object.keys(fieldErrors).length === 0,
    title,
    comment,
    rating: Number.isFinite(rating) ? Math.min(5, Math.max(1, rating)) : 5,
    fieldErrors,
  };
}
