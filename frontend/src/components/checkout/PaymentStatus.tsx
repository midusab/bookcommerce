import { useEffect, useState } from 'react';
import { Check, Circle, CreditCard, Loader2, RefreshCw, Smartphone } from 'lucide-react';
import { formatCurrency } from '../../data/books';
import type { CurrencyCode } from '../../types/bookstore';

export type PaymentLiveStage = 'initiating' | 'awaiting_pin' | 'authorizing_card' | 'verifying';

interface PaymentStatusProps {
  mode: 'processing' | 'awaiting_mpesa';
  paymentMethod?: 'mpesa' | 'flutterwave_card';
  stage?: PaymentLiveStage;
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
  paymentMethod = 'mpesa',
  stage,
  orderNumber,
  txRef,
  maskedPhone,
  amount,
  currency,
  statusDetail,
  checkingStatus = false,
  onCheckStatus,
}: PaymentStatusProps) {
  const isMpesa = mode === 'awaiting_mpesa' || paymentMethod === 'mpesa';
  const resolvedStage: PaymentLiveStage =
    stage ?? (mode === 'awaiting_mpesa' ? 'awaiting_pin' : isMpesa ? 'initiating' : 'authorizing_card');

  const [elapsedSec, setElapsedSec] = useState(0);
  useEffect(() => {
    setElapsedSec(0);
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [txRef, mode]);

  const microSteps: { id: string; label: string; state: 'done' | 'active' | 'pending' }[] = isMpesa
    ? [
        {
          id: 'order',
          label: 'Price locked & order created',
          state: resolvedStage === 'initiating' ? 'active' : 'done',
        },
        {
          id: 'stk',
          label: maskedPhone ? `M-Pesa prompt sent to ${maskedPhone}` : 'M-Pesa STK prompt sent to phone',
          state:
            resolvedStage === 'initiating'
              ? 'pending'
              : resolvedStage === 'awaiting_pin' || resolvedStage === 'verifying'
                ? 'done'
                : 'pending',
        },
        {
          id: 'confirm',
          label: 'Confirm PIN on handset & instant verification',
          state:
            resolvedStage === 'awaiting_pin' || resolvedStage === 'verifying' ? 'active' : 'pending',
        },
        {
          id: 'unlock',
          label: 'Unlock books immediately in MeLibrary',
          state: 'pending',
        },
      ]
    : [
        {
          id: 'order',
          label: 'Price locked & order created',
          state: resolvedStage === 'initiating' ? 'active' : 'done',
        },
        {
          id: 'window',
          label: 'Secure card authorization',
          state:
            resolvedStage === 'initiating'
              ? 'pending'
              : resolvedStage === 'authorizing_card'
                ? 'active'
                : 'done',
        },
        {
          id: 'verify',
          label: 'Instant payment verification',
          state: resolvedStage === 'verifying' ? 'active' : 'pending',
        },
        {
          id: 'unlock',
          label: 'Unlock books immediately in MeLibrary',
          state: 'pending',
        },
      ];

  return (
    <section
      role="status"
      aria-live="polite"
      className="bg-white border border-[#1E90FF]/30 rounded-2xl p-6 sm:p-8 space-y-6 shadow-[0_12px_32px_-16px_rgba(30,144,255,0.22)]"
    >
      <div className="flex items-start gap-4">
        <div className="w-11 h-11 rounded-xl bg-[#EAF4FF] border border-[#1E90FF]/25 flex items-center justify-center shrink-0">
          {isMpesa ? (
            mode === 'awaiting_mpesa' ? (
              <Smartphone className="w-5 h-5 text-[#1873CC] animate-pulse" aria-hidden="true" />
            ) : (
              <Loader2 className="w-5 h-5 text-[#1873CC] animate-spin" aria-hidden="true" />
            )
          ) : resolvedStage === 'authorizing_card' ? (
            <CreditCard className="w-5 h-5 text-[#1873CC]" aria-hidden="true" />
          ) : (
            <Loader2 className="w-5 h-5 text-[#1873CC] animate-spin" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="font-serif text-lg font-semibold text-[#1D1D1F]">
              {mode === 'awaiting_mpesa'
                ? 'Enter your M-Pesa PIN on your phone'
                : resolvedStage === 'verifying'
                  ? 'Verifying your payment...'
                  : resolvedStage === 'authorizing_card'
                    ? 'Complete your card authorization'
                    : isMpesa
                      ? 'Sending M-Pesa prompt...'
                      : 'Opening secure card checkout...'}
            </h3>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#EAF4FF] text-[#1873CC] text-[11px] font-semibold tabular-nums">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1E90FF] animate-ping" />
              <span>Live · {elapsedSec}s</span>
            </span>
          </div>
          <p className="text-sm text-[#515154]">
            {statusDetail ||
              (mode === 'awaiting_mpesa'
                ? `An STK Push request for ${formatCurrency(amount, currency)} has been sent${
                    maskedPhone ? ` to ${maskedPhone}` : ''
                  }. Confirmation unlocks your library immediately.`
                : `Processing ${formatCurrency(amount, currency)} securely.`)}
          </p>
        </div>
      </div>

      {/* Live Payment Micro-Step Timeline */}
      <ol aria-label="Live payment progress" className="space-y-2.5 bg-[#F8FAFC] border border-black/[0.06] rounded-xl p-4">
        {microSteps.map((step) => (
          <li key={step.id} className="flex items-center gap-3 text-xs sm:text-sm">
            {step.state === 'done' ? (
              <span className="w-5 h-5 rounded-full bg-[#15803D] text-white inline-flex items-center justify-center shrink-0">
                <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
              </span>
            ) : step.state === 'active' ? (
              <span className="w-5 h-5 rounded-full bg-[#EAF4FF] border border-[#1E90FF]/40 text-[#1873CC] inline-flex items-center justify-center shrink-0">
                <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
              </span>
            ) : (
              <span className="w-5 h-5 rounded-full bg-white border border-black/15 text-[#86868B] inline-flex items-center justify-center shrink-0">
                <Circle className="w-2.5 h-2.5" aria-hidden="true" />
              </span>
            )}
            <span
              className={
                step.state === 'done'
                  ? 'text-[#15803D] font-medium'
                  : step.state === 'active'
                    ? 'text-[#1D1D1F] font-semibold'
                    : 'text-[#6E6E73]'
              }
            >
              {step.label}
            </span>
          </li>
        ))}
      </ol>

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

        {mode === 'awaiting_mpesa' && onCheckStatus && txRef && (
          <button
            type="button"
            disabled={checkingStatus}
            onClick={onCheckStatus}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 rounded-xl text-xs font-semibold text-[#1873CC] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${checkingStatus ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{checkingStatus ? 'Checking...' : 'Check status now'}</span>
          </button>
        )}
      </div>
    </section>
  );
}
