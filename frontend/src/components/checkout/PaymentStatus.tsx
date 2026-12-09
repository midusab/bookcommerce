import { Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { formatCurrency } from '../../data/books';
import type { CurrencyCode } from '../../types/bookstore';

interface PaymentStatusProps {
  mode: 'processing' | 'awaiting_mpesa';
  orderNumber?: string;
  txRef?: string | null;
  maskedPhone?: string;
  amount: number;
  currency: CurrencyCode;
  statusDetail?: string | null;
  checkingStatus?: boolean;
  onCheckStatus?: () => void;
}

export function PaymentStatus({
  mode,
  orderNumber,
  txRef,
  maskedPhone,
  amount,
  currency,
  statusDetail,
  checkingStatus = false,
  onCheckStatus,
}: PaymentStatusProps) {
  const isMpesa = mode === 'awaiting_mpesa';

  return (
    <section
      role="status"
      aria-live="polite"
      className="bg-white border border-[#F40009]/30 rounded-2xl p-6 sm:p-8 space-y-5"
    >
      <div className="flex items-start gap-4">
        <div className="w-11 h-11 rounded-xl bg-[#FFF0F0] border border-[#F40009]/20 flex items-center justify-center shrink-0">
          {isMpesa ? (
            <Smartphone className="w-5 h-5 text-[#C40007]" aria-hidden="true" />
          ) : (
            <Loader2 className="w-5 h-5 text-[#C40007] animate-spin" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-1.5 min-w-0 flex-1">
          <h3 className="font-serif text-lg font-semibold text-[#1D1D1F]">
            {isMpesa
              ? 'Check your phone and enter your M-Pesa PIN to complete payment.'
              : 'Securely processing your payment...'}
          </h3>
          <p className="text-sm text-[#515154]">
            {statusDetail ||
              (isMpesa
                ? `An STK Push request for ${formatCurrency(amount, currency)} has been sent${
                    maskedPhone ? ` to ${maskedPhone}` : ''
                  }. Please confirm on your handset.`
                : `Verifying ${formatCurrency(amount, currency)} with the payment provider.`)}
          </p>
        </div>
      </div>

      <div className="pt-4 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs text-[#6E6E73]">
        <div className="flex flex-wrap items-center gap-3 tabular-nums">
          {orderNumber && (
            <span>
              Order: <strong className="font-mono text-[#1D1D1F]">{orderNumber}</strong>
            </span>
          )}
          <span>
            Amount:{' '}
            <strong className="text-[#1D1D1F]">{formatCurrency(amount, currency)}</strong>
          </span>
          {txRef && (
            <span className="font-mono text-[11px] text-[#86868B] truncate max-w-[200px]">
              {txRef}
            </span>
          )}
        </div>

        {isMpesa && onCheckStatus && txRef && (
          <button
            type="button"
            disabled={checkingStatus}
            onClick={onCheckStatus}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 rounded-xl text-xs font-semibold text-[#C40007] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{checkingStatus ? 'Checking...' : 'Check transaction status'}</span>
          </button>
        )}
      </div>
    </section>
  );
}
