import { AlertCircle, CreditCard, Lock } from 'lucide-react';
import { formatCurrency } from '../../data/books';
import type { CurrencyCode, PaymentGatewayConfig } from '../../types/bookstore';

interface FlutterwaveCheckoutProps {
  currency: CurrencyCode;
  amount: number | null;
  gatewayConfig: PaymentGatewayConfig | null;
  quoteLoading: boolean;
  isQuoteExpired: boolean;
  disabled: boolean;
  onSubmit: () => void;
}

export function FlutterwaveCheckout({
  currency,
  amount,
  gatewayConfig,
  quoteLoading,
  isQuoteExpired,
  disabled,
  onSubmit,
}: FlutterwaveCheckoutProps) {
  const flwMissing = gatewayConfig && !gatewayConfig.flutterwaveConfigured;
  const canPay = !disabled && !quoteLoading && amount !== null;

  return (
    <div className="bg-[#F5F5F7] border border-black/[0.08] rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <CreditCard className="w-4 h-4 text-[#C40007] shrink-0" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-[#1D1D1F]">Debit or Credit Card</h3>
        </div>
        <span className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
          {amount !== null ? formatCurrency(amount, currency) : currency}
        </span>
      </div>

      {flwMissing && (
        <div className="p-3.5 bg-white border border-black/10 rounded-xl text-xs text-[#515154] flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#C40007] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold text-[#1D1D1F]">Flutterwave keys not configured</p>
            <p className="mt-0.5">
              Missing:{' '}
              <span className="font-mono">
                {gatewayConfig.missingFlutterwaveConfig.join(', ')}
              </span>
              . Add your keys in Settings to accept live card payments.
            </p>
          </div>
        </div>
      )}

      <p className="text-xs text-[#515154] leading-relaxed">
        Complete your Visa or Mastercard payment securely in Flutterwave Inline without leaving
        MeLibrary. Your card details are encrypted and handled directly by Flutterwave.
      </p>

      <p className="text-[11px] text-[#6E6E73]">
        {gatewayConfig?.settlementNote ||
          'International card payments settle into the Kenyan merchant account in KES per Flutterwave settlement terms.'}
      </p>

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
            : amount !== null
              ? `Pay securely · ${formatCurrency(amount, currency)}`
              : 'Pay securely'}
        </span>
      </button>
    </div>
  );
}
