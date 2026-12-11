import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Library,
  Search,
  ShoppingCart,
  Sparkles,
  X,
} from 'lucide-react';
import { PDF_EXPORT_FEE_KES } from '../utils/pricingEngine';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  tip: string;
  targetSelector?: string;
  icon: typeof Sparkles;
}

const TOUR_STORAGE_KEY = 'melibrary_onboarding_tour_v1';

export function hasCompletedOnboardingTour(uid: string): boolean {
  try {
    const raw = localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return false;
    const map = JSON.parse(raw) as Record<string, string>;
    return Boolean(map[uid]);
  } catch {
    return false;
  }
}

export function markOnboardingTourCompleted(uid: string): void {
  try {
    const raw = localStorage.getItem(TOUR_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[uid] = new Date().toISOString();
    localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

interface OnboardingTourProps {
  open: boolean;
  userName?: string | null;
  onComplete: () => void;
  onGoToLibrary?: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

export function OnboardingTour({
  open,
  userName,
  onComplete,
  onGoToLibrary,
}: OnboardingTourProps) {
  const firstName = (userName || '').trim().split(/\s+/)[0] || 'Reader';

  const steps: TourStep[] = [
    {
      id: 'welcome',
      title: `Welcome to MeLibrary, ${firstName}`,
      description:
        'Your personal digital bookshop and in-web reading library. Every book is priced fairly in the KES 70–110 band and automatically converted for your region worldwide.',
      tip: 'Take a 30-second tour to discover smart search, behavioral discounts, and your Web Reader.',
      icon: Sparkles,
    },
    {
      id: 'search',
      title: 'Instant Smart Search',
      description:
        'Find any edition in milliseconds by title, author, category, or ISBN—even with minor typos. Live suggestions appear as you type.',
      tip: 'Shortcut: press "/" or Ctrl+K anywhere on the site to jump straight to search.',
      targetSelector: '#navbar-book-search',
      icon: Search,
    },
    {
      id: 'catalog',
      title: 'Behavioral Discounts Made For You',
      description:
        'As you explore books, browse categories, save to your wishlist, or bundle multiple titles, our pricing algorithm automatically unlocks up to 30% off personalized savings.',
      tip: 'Look for the crimson "-XX%" badge on book cards to see your live personalized rate.',
      targetSelector: '#catalog-section',
      icon: BookOpen,
    },
    {
      id: 'library',
      title: 'Read in MeLibrary',
      description:
        'Every purchase immediately unlocks distraction-free reading inside the MeLibrary Web Reader with Paper, Sepia, and Night themes plus automatic reading progress.',
      tip: `Want an offline PDF file later? You can unlock External PDF Export (+KES ${PDF_EXPORT_FEE_KES}) anytime.`,
      targetSelector: '#nav-my-library',
      icon: Library,
    },
    {
      id: 'checkout',
      title: 'Fast 3-Step Checkout',
      description:
        'Add titles to your bag and check out in seconds via Safaricom M-Pesa STK Push or international card with real-time payment verification and instant access.',
      tip: 'Enjoy instant access to your books and personalized recommendations anytime.',
      targetSelector: '#nav-cart-button',
      icon: ShoppingCart,
    },
  ];

  const [stepIdx, setStepIdx] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);

  useEffect(() => {
    if (open) {
      setStepIdx(0);
    }
  }, [open]);

  const currentStep = steps[stepIdx] || steps[0];
  const isFirst = stepIdx === 0;
  const isLast = stepIdx === steps.length - 1;
  const StepIcon = currentStep.icon;

  const updateSpotlight = useCallback(() => {
    if (!open || !currentStep.targetSelector) {
      setSpotlight(null);
      return;
    }
    const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
    if (!el) {
      setSpotlight(null);
      return;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) {
      setSpotlight(null);
      return;
    }
    const pad = 6;
    setSpotlight({
      top: Math.max(4, rect.top - pad),
      left: Math.max(4, rect.left - pad),
      width: Math.min(window.innerWidth - 8, rect.width + pad * 2),
      height: Math.min(window.innerHeight - 8, rect.height + pad * 2),
    });
  }, [open, currentStep.targetSelector]);

  useLayoutEffect(() => {
    if (!open) return;
    if (currentStep.targetSelector) {
      const el = document.querySelector(currentStep.targetSelector) as HTMLElement | null;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.top < 0 || rect.bottom > window.innerHeight) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }
    const raf = window.requestAnimationFrame(updateSpotlight);
    const timer = window.setTimeout(updateSpotlight, 260);
    window.addEventListener('resize', updateSpotlight);
    window.addEventListener('scroll', updateSpotlight, true);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('resize', updateSpotlight);
      window.removeEventListener('scroll', updateSpotlight, true);
    };
  }, [open, currentStep.targetSelector, updateSpotlight]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onComplete();
      } else if (e.key === 'ArrowRight') {
        if (isLast) onComplete();
        else setStepIdx((i) => Math.min(steps.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' && !isFirst) {
        setStepIdx((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isFirst, isLast, steps.length, onComplete]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-tour-title"
        >
          {/* Dim backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onComplete}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            aria-hidden="true"
          />

          {/* Live Spotlight Ring over target UI element */}
          {spotlight && (
            <motion.div
              key={currentStep.id}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{
                opacity: 1,
                scale: 1,
                top: spotlight.top,
                left: spotlight.left,
                width: spotlight.width,
                height: spotlight.height,
              }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="fixed pointer-events-none z-[61] rounded-2xl ring-2 ring-[#1E90FF] shadow-[0_0_0_9999px_rgba(15,23,42,0.38)]"
              aria-hidden="true"
            />
          )}

          {/* Tour Card */}
          <motion.div
            key={`card-${currentStep.id}`}
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-[62] w-full max-w-md bg-white border border-black/10 rounded-2xl shadow-[0_28px_64px_-16px_rgba(15,23,42,0.35)] overflow-hidden"
          >
            {/* Top Progress Bar */}
            <div className="h-1 w-full bg-[#F5F5F7]">
              <div
                className="h-full bg-[#1873CC] transition-all duration-300"
                style={{ width: `${((stepIdx + 1) / steps.length) * 100}%` }}
              />
            </div>

            <div className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="inline-flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-[#EAF4FF] border border-[#1E90FF]/20 flex items-center justify-center text-[#1873CC] shrink-0">
                    <StepIcon className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <span className="text-xs font-semibold text-[#1873CC] tabular-nums">
                    Step {stepIdx + 1} of {steps.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onComplete}
                  aria-label="Skip website tour"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer"
                >
                  <span>Skip</span>
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="space-y-2">
                <h2
                  id="onboarding-tour-title"
                  className="font-serif text-xl font-semibold text-[#1D1D1F]"
                >
                  {currentStep.title}
                </h2>
                <p className="text-sm text-[#515154] leading-relaxed">
                  {currentStep.description}
                </p>
              </div>

              <div className="rounded-xl bg-[#F5F5F7] border border-black/[0.06] px-3.5 py-2.5 text-xs text-[#3A3A3C]">
                {currentStep.tip}
              </div>

              {/* Progress Dots + Navigation */}
              <div className="pt-2 flex items-center justify-between gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {steps.map((s, idx) => (
                    <span
                      key={s.id}
                      className={`h-1.5 rounded-full transition-all ${
                        idx === stepIdx
                          ? 'w-5 bg-[#1873CC]'
                          : idx < stepIdx
                            ? 'w-2 bg-[#15803D]'
                            : 'w-2 bg-black/15'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  {!isFirst && (
                    <button
                      type="button"
                      onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-xs font-medium text-[#1D1D1F] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                  )}

                  {isLast ? (
                    <div className="flex items-center gap-2">
                      {onGoToLibrary && (
                        <button
                          type="button"
                          onClick={() => {
                            onComplete();
                            onGoToLibrary();
                          }}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-xs font-semibold text-[#1D1D1F] cursor-pointer"
                        >
                          My Library
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={onComplete}
                        className="min-h-[40px] px-4 py-2 rounded-xl liquid-cta-blue text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Start Exploring</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setStepIdx((i) => Math.min(steps.length - 1, i + 1))}
                      className="min-h-[40px] px-4 py-2 rounded-xl liquid-cta-blue text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Next</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
