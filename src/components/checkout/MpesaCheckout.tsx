import { AlertCircle, Lock, Smartphone } from 'lucide-react';
import { formatKES } from '../../data/books';
import type { PaymentGatewayConfig } from '../../types/bookstore';

interface MpesaCheckoutProps {
  phoneNumber: string;
  amountKes: number | null;
  gatewayConfig: PaymentGatewayConfig | null;
  quoteLoading: boolean;
  isQuoteExpired: boolean;
  disabled: boolean;
  onPhoneChange: (val: string) => void;
  onSubmit: () => void;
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

export function MpesaCheckout({
  phoneNumber,
  amountKes,
  gatewayConfig,
  quoteLoading,
  isQuoteExpired,
  disabled,
  onPhoneChange,
  onSubmit,
}: MpesaCheckoutProps) {
  const mpesaMissing = gatewayConfig && !gatewayConfig.mpesaConfigured;
  const normalizedPreview = normalizeKenyanPhone(phoneNumber);
  const canPay = !disabled && !quoteLoading && amountKes !== null;

  return (
    <div className="bg-[#F5F5F7] border border-black/[0.08] rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-4 h-4 text-[#15803D] shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#1D1D1F]">Pay with M-Pesa</h3>
        </div>
        <span className="text-xs font-semibold text-[#15803D] tabular-nums">
          {amountKes !== null ? formatKES(amountKes) : 'KES'}
        </span>
      </div>

      {mpesaMissing && (
        <div className="p-3.5 bg-white border border-black/10 rounded-xl text-xs text-[#515154] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#1873CC] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#1D1D1F]">Daraja API keys not configured</p>
            <p className="mt-0.5">
              Missing:{' '}
              <span className="font-mono">{gatewayConfig.missingMpesaConfig.join(', ')}</span>. Add
              them in Settings to initiate live Safaricom STK pushes.
            </p>
          </div>
        </div>
      )}

      <div>
        <label htmlFor="mpesa-phone-input" className="block text-xs font-medium text-[#515154] mb-1.5">
          Phone number
        </label>
        <input
          id="mpesa-phone-input"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          disabled={disabled}
          value={phoneNumber}
          onChange={(e) => onPhoneChange(formatKenyanPhoneInput(e.target.value))}
          placeholder="+254 7XX XXX XXX"
          aria-describedby="mpesa-phone-help"
          className="w-full min-h-[48px] px-4 py-2.5 bg-white border border-[#D2D2D7] rounded-xl text-sm font-mono tabular-nums text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:border-[#1E90FF] focus:ring-3 focus:ring-[#1E90FF]/15"
        />
        <p id="mpesa-phone-help" className="text-xs text-[#6E6E73] mt-1.5 tabular-nums">
          {normalizedPreview
            ? `STK Push will prompt +${normalizedPreview.slice(0, 3)} ${normalizedPreview.slice(3, 6)} ${normalizedPreview.slice(6, 9)} ${normalizedPreview.slice(9)}.`
            : 'Enter a valid Safaricom number (+254 7XX XXX XXX or 07XX XXX XXX).'}
        </p>
      </div>

      <button
        type="button"
        disabled={!canPay}
        onClick={onSubmit}
        className="w-full min-h-[48px] py-3 px-5 liquid-cta-blue text-sm font-semibold rounded-xl disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E90FF]"
      >
        <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>
          {isQuoteExpired
            ? 'Refresh expired quote'
            : amountKes !== null
              ? `Pay securely · ${formatKES(amountKes)}`
              : 'Pay securely'}
        </span>
      </button>
    </div>
  );
}
