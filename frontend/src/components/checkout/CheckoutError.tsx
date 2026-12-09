import { AlertCircle, Clock, Info, RefreshCw, WifiOff } from 'lucide-react';
import { formatCurrency } from '../../data/books';
import type { CurrencyCode } from '../../types/bookstore';

export type CheckoutErrorKind = 'failed' | 'cancelled' | 'expired_quote' | 'network';

export interface CheckoutErrorState {
  kind: CheckoutErrorKind;
  title: string;
  message: string;
  txRef?: string | null;
  previousAmount?: number;
  updatedAmount?: number;
  currency?: CurrencyCode;
}

interface CheckoutErrorProps {
  error: CheckoutErrorState;
  checkingStatus?: boolean;
  refreshingQuote?: boolean;
  onRetry: () => void;
  onCheckTransactionStatus?: (txRef: string) => void;
  onConfirmUpdatedQuote?: () => void;
  onDismiss: () => void;
}

export function CheckoutError({
  error,
  checkingStatus = false,
  refreshingQuote = false,
  onRetry,
  onCheckTransactionStatus,
  onConfirmUpdatedQuote,
  onDismiss,
}: CheckoutErrorProps) {
  const isCancelled = error.kind === 'cancelled';
  const isExpired = error.kind === 'expired_quote';
  const isNetwork = error.kind === 'network';

  const containerStyle = isCancelled
    ? 'bg-[#F5F5F7] border border-black/12 text-[#1D1D1F]'
    : isExpired
      ? 'bg-[#FFFBEB] border border-[#F59E0B]/35 text-[#78350F]'
      : 'bg-[#FEF2F2] border border-[#FECACA] text-[#7F1D1D]';

  const Icon = isCancelled
    ? Info
    : isExpired
      ? Clock
      : isNetwork
        ? WifiOff
        : AlertCircle;

  return (
    <div
      role={isCancelled ? 'status' : 'alert'}
      aria-live="assertive"
      className={`rounded-2xl p-4 sm:p-5 space-y-3 ${containerStyle}`}
    >
      <div className="flex items-start gap-3">
        <Icon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{error.title}</h3>
          <p className="text-xs sm:text-sm leading-relaxed opacity-90">{error.message}</p>

          {isExpired &&
            error.currency &&
            typeof error.updatedAmount === 'number' && (
              <div className="mt-2 pt-2 border-t border-black/10 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs tabular-nums">
                {typeof error.previousAmount === 'number' && (
                  <span>
                    Previous quote:{' '}
                    <span className="line-through">
                      {formatCurrency(error.previousAmount, error.currency)}
                    </span>
                  </span>
                )}
                <span>
                  Updated total:{' '}
                  <strong>{formatCurrency(error.updatedAmount, error.currency)}</strong>
                </span>
              </div>
            )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 pl-8">
        {isNetwork && error.txRef && onCheckTransactionStatus && (
          <button
            type="button"
            disabled={checkingStatus}
            onClick={() => onCheckTransactionStatus(error.txRef!)}
            className="min-h-[40px] px-4 py-2 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{checkingStatus ? 'Checking...' : 'Check transaction status'}</span>
          </button>
        )}

        {isExpired && onConfirmUpdatedQuote && (
          <button
            type="button"
            disabled={refreshingQuote}
            onClick={onConfirmUpdatedQuote}
            className="min-h-[40px] px-4 py-2 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
          >
            <span>
              {refreshingQuote ? 'Refreshing quote...' : 'Confirm updated amount'}
            </span>
          </button>
        )}

        {(error.kind === 'failed' || (isNetwork && !error.txRef)) && (
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[40px] px-4 py-2 liquid-cta-blue text-xs font-semibold rounded-xl cursor-pointer"
          >
            Try again
          </button>
        )}

        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[40px] px-3.5 py-2 bg-white border border-black/12 rounded-xl text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
        >
          {isCancelled ? 'Continue checkout' : 'Dismiss'}
        </button>
      </div>
    </div>
  );
}
