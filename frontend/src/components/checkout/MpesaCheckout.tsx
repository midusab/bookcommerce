import { Lock, Smartphone } from 'lucide-react';
import { formatKES } from '../../data/books';
import type { PaymentGatewayConfig } from '../../types/bookstore';
import {
  formatKenyanPhoneInput,
  normalizeKenyanPhone,
  validateKenyanPhone,
} from '../../utils/validation';

export { formatKenyanPhoneInput, normalizeKenyanPhone };

interface MpesaCheckoutProps {
  phoneNumber: string;
  amountKes: number | null;
  gatewayConfig: PaymentGatewayConfig | null;
  quoteLoading: boolean;
  isQuoteExpired: boolean;
  disabled: boolean;
  phoneError?: string | null;
  onPhoneChange: (val: string) => void;
  onPhoneBlur?: () => void;
  onSubmit: () => void;
}

export function MpesaCheckout({
  phoneNumber,
  amountKes,
  quoteLoading,
  isQuoteExpired,
  disabled,
  phoneError,
  onPhoneChange,
  onPhoneBlur,
  onSubmit,
}: MpesaCheckoutProps) {
  const normalizedPreview = normalizeKenyanPhone(phoneNumber);
  const phoneCheck = phoneNumber.trim() ? validateKenyanPhone(phoneNumber) : null;
  const visibleError = phoneError || (phoneCheck && !phoneCheck.valid && phoneNumber.replace(/\D/g, '').length >= 10 ? phoneCheck.error : null);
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
          onBlur={onPhoneBlur}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && canPay) {
              e.preventDefault();
              onSubmit();
            }
          }}
          placeholder="+254 7XX XXX XXX"
          aria-invalid={Boolean(visibleError)}
          aria-describedby={visibleError ? 'mpesa-phone-error' : 'mpesa-phone-help'}
          className={`w-full min-h-[48px] px-4 py-2.5 bg-white border rounded-xl text-sm font-mono tabular-nums text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:ring-3 ${
            visibleError
              ? 'border-[#DC2626] focus:border-[#DC2626] focus:ring-[#DC2626]/15'
              : 'border-[#D2D2D7] focus:border-[#F40009] focus:ring-[#F40009]/15'
          }`}
        />
        {visibleError ? (
          <p id="mpesa-phone-error" role="alert" className="text-xs font-medium text-[#DC2626] mt-1.5">
            {visibleError}
          </p>
        ) : (
          <p id="mpesa-phone-help" className="text-xs text-[#6E6E73] mt-1.5 tabular-nums">
            {normalizedPreview
              ? `STK Push will prompt +${normalizedPreview.slice(0, 3)} ${normalizedPreview.slice(3, 6)} ${normalizedPreview.slice(6, 9)} ${normalizedPreview.slice(9)}.`
              : 'Enter a valid Safaricom number (+254 7XX XXX XXX or 07XX XXX XXX).'}
          </p>
        )}
      </div>

      <button
        type="button"
        disabled={!canPay}
        onClick={onSubmit}
        className="w-full min-h-[48px] py-3 px-5 liquid-cta-blue text-sm font-semibold rounded-xl disabled:opacity-55 disabled:cursor-not-allowed cursor-pointer inline-flex items-center justify-center gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009]"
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
