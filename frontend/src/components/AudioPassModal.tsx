import { useState } from 'react';
import { Check, Headphones, Play, X } from 'lucide-react';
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

      <div className="relative z-10 w-full max-w-md bg-white border border-black/10 rounded-3xl shadow-[0_28px_64px_-16px_rgba(15,23,42,0.35)] overflow-hidden">
        {/* Close */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#EBEBEF] inline-flex items-center justify-center text-[#1D1D1F] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="p-6 space-y-5">
          {/* Simple Familiar Header */}
          <div className="text-center space-y-2 pt-1">
            <div className="w-12 h-12 rounded-2xl bg-[#C40007] text-white flex items-center justify-center mx-auto shadow-sm">
              <Headphones className="w-6 h-6" aria-hidden="true" />
            </div>
            <h2
              id="audio-pass-modal-title"
              className="font-serif text-2xl font-semibold text-[#1D1D1F]"
            >
              {audioSubscription.active ? 'Renew Audio Plan' : 'Listen to your books'}
            </h2>
            <p className="text-sm text-[#515154]">
              {audioSubscription.active
                ? `${audioSubscription.daysRemaining} days left. Extra days are added to your plan.`
                : 'Play any book in your library hands-free.'}
            </p>
          </div>

          {/* 3 Clean Bullets */}
          <ul className="space-y-1.5 text-xs text-[#3A3A3C] bg-[#F5F5F7] rounded-2xl px-4 py-3">
            {[
              'Listen to any book in your library',
              '8 clear male & female voices (US, UK & Kenyan)',
              'Speed control, sleep timer & auto-play',
            ].map((perk) => (
              <li key={perk} className="flex items-center gap-2">
                <Check className="w-3.5 h-3.5 text-[#C40007] shrink-0" strokeWidth={2.5} />
                <span>{perk}</span>
              </li>
            ))}
          </ul>

          {/* 3 Simple Plans */}
          <div className="space-y-2" role="radiogroup" aria-label="Choose a plan">
            {AUDIO_SUBSCRIPTION_PLANS.map((plan) => {
              const selected = plan.id === selectedPlanId;
              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`w-full px-4 py-3.5 rounded-2xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    selected
                      ? 'border-[#C40007] bg-[#FFF5F5] ring-2 ring-[#F40009]/15'
                      : 'border-black/10 bg-white hover:border-black/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                        selected
                          ? 'bg-[#C40007] border-[#C40007] text-white'
                          : 'border-black/25 bg-white'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#1D1D1F]">{plan.name}</span>
                        {plan.popular && (
                          <span className="px-2 py-0.5 rounded-full bg-[#C40007] text-white text-[10px] font-semibold">
                            Popular
                          </span>
                        )}
                        {plan.savingsBadge && !plan.popular && (
                          <span className="px-2 py-0.5 rounded-full bg-[#E8F8EE] text-[#15803D] text-[10px] font-semibold">
                            {plan.savingsBadge}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#6E6E73]">{plan.tagline}</p>
                    </div>
                  </div>

                  <p className="text-base font-bold text-[#1D1D1F] tabular-nums shrink-0">
                    {formatBookAmount(plan.kesPrice)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Primary CTA + Optional Preview */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() => onSelectPlan(selectedPlan.id)}
              className="w-full min-h-[46px] px-5 py-3 rounded-2xl liquid-cta-blue text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                {audioSubscription.active ? 'Renew' : 'Continue'} ·{' '}
                {formatBookAmount(selectedPlan.kesPrice)}
              </span>
            </button>

            <div className="flex items-center justify-between gap-2 text-xs text-[#6E6E73]">
              <span>Pay with M-Pesa or Card</span>
              {onTryPreview && !audioSubscription.active && (
                <button
                  type="button"
                  disabled={previewUsed}
                  onClick={() => {
                    onClose();
                    onTryPreview();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-[#C40007] hover:underline disabled:opacity-45 cursor-pointer"
                >
                  <Play className="w-3 h-3 fill-current" />
                  <span>{previewUsed ? 'Preview used' : 'Try 15s preview'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
