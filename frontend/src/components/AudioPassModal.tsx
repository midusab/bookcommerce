import { useState } from 'react';
import { Check, Clock, Headphones, Play, Sparkles, Volume2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  AUDIO_SUBSCRIPTION_PLANS,
  type AudioPlanId,
} from '../utils/pricingEngine';

interface AudioPassModalProps {
  open: boolean;
  onClose: () => void;
  onSelectPlan: (planId: AudioPlanId) => void;
  onTryPreview?: () => void;
  previewUsed?: boolean;
}

export function AudioPassModal({
  open,
  onClose,
  onSelectPlan,
  onTryPreview,
  previewUsed = false,
}: AudioPassModalProps) {
  const { formatBookAmount, audioSubscription } = useStore();
  const [selectedPlanId, setSelectedPlanId] = useState<AudioPlanId>('audio_monthly');

  if (!open) return null;

  const selectedPlan =
    AUDIO_SUBSCRIPTION_PLANS.find((p) => p.id === selectedPlanId) || AUDIO_SUBSCRIPTION_PLANS[1];

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="audio-pass-modal-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-xl bg-white border border-black/10 rounded-2xl shadow-[0_28px_64px_-16px_rgba(15,23,42,0.35)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-black/[0.08] bg-gradient-to-r from-[#FFF5F5] to-white flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-[#C40007] text-white flex items-center justify-center shrink-0 shadow-sm">
              <Headphones className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#C40007]">
                MeLibrary Audio Pass
              </p>
              <h2
                id="audio-pass-modal-title"
                className="font-serif text-xl sm:text-2xl font-semibold text-[#1D1D1F]"
              >
                {audioSubscription.active
                  ? 'Extend Your Audio Listener Pass'
                  : 'Listen Hands-Free to Every Book'}
              </h2>
              <p className="text-xs text-[#515154] mt-0.5">
                {audioSubscription.active && audioSubscription.expiresAt
                  ? `Active now (${audioSubscription.daysRemaining}d left) — extending adds days onto your current pass.`
                  : 'Turn your entire MeLibrary shelf into personal audiobooks while commuting, walking, or relaxing.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Audio Pass modal"
            className="w-9 h-9 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] inline-flex items-center justify-center text-[#1D1D1F] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Features Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs text-[#3A3A3C]">
            <div className="rounded-xl bg-[#F5F5F7] p-3 flex items-start gap-2">
              <Volume2 className="w-4 h-4 text-[#C40007] shrink-0 mt-0.5" />
              <span>Unlimited Read Aloud + Voice Selector</span>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-3 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-[#C40007] shrink-0 mt-0.5" />
              <span>Speeds 0.75x–2.0x + Auto-Next Page</span>
            </div>
            <div className="rounded-xl bg-[#F5F5F7] p-3 flex items-start gap-2">
              <Clock className="w-4 h-4 text-[#C40007] shrink-0 mt-0.5" />
              <span>Built-in Sleep Timer (15 / 30 / 45m)</span>
            </div>
          </div>

          {/* 3 Subscription Plans */}
          <div className="space-y-2.5" role="radiogroup" aria-label="Choose an Audio Pass plan">
            {AUDIO_SUBSCRIPTION_PLANS.map((plan) => {
              const selected = plan.id === selectedPlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`w-full p-4 rounded-2xl border text-left transition-all flex items-center justify-between gap-4 cursor-pointer ${
                    selected
                      ? 'border-[#C40007] bg-[#FFF5F5] ring-2 ring-[#F40009]/15'
                      : 'border-black/10 bg-white hover:border-black/25'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[#C40007] border-[#C40007] text-white'
                          : 'border-black/25 bg-white'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif text-base font-semibold text-[#1D1D1F]">
                          {plan.name}
                        </span>
                        {plan.popular && (
                          <span className="px-2 py-0.5 rounded-full bg-[#C40007] text-white text-[10px] font-semibold">
                            Most Popular
                          </span>
                        )}
                        {plan.savingsBadge && !plan.popular && (
                          <span className="px-2 py-0.5 rounded-full bg-[#E8F8EE] text-[#15803D] text-[10px] font-semibold">
                            {plan.savingsBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#515154] mt-0.5">{plan.tagline}</p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-base font-bold text-[#1D1D1F]">
                      {formatBookAmount(plan.kesPrice)}
                    </p>
                    <p className="text-[11px] text-[#6E6E73]">{plan.durationDays} days</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Actions */}
          <div className="pt-2 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            {onTryPreview && !audioSubscription.active ? (
              <button
                type="button"
                disabled={previewUsed}
                onClick={() => {
                  onClose();
                  onTryPreview();
                }}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-xs font-semibold text-[#1D1D1F] inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 text-[#C40007]" />
                <span>{previewUsed ? '15s Preview Used' : 'Try 15s Free Preview'}</span>
              </button>
            ) : (
              <span className="text-xs text-[#6E6E73]">
                Pay securely via M-Pesa STK Push or Card
              </span>
            )}

            <button
              type="button"
              onClick={() => onSelectPlan(selectedPlan.id)}
              className="min-h-[44px] px-5 py-2.5 rounded-xl liquid-cta-blue text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Headphones className="w-4 h-4 shrink-0" />
              <span>
                Activate {selectedPlan.name.replace(' Audio Pass', '')} ·{' '}
                {formatBookAmount(selectedPlan.kesPrice)}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
