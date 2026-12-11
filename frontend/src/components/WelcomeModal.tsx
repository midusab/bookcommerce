import { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { BookOpen, Headphones, Loader2, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';

const VISITOR_SEEN_KEY = 'melibrary_visitor_seen_v1';
const SESSION_WELCOMED_KEY = 'melibrary_guest_welcomed_session_v1';

export function shouldShowGuestWelcome(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (sessionStorage.getItem(SESSION_WELCOMED_KEY) === '1') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isFirstTimeSiteVisitor(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return localStorage.getItem(VISITOR_SEEN_KEY) !== '1';
  } catch {
    return true;
  }
}

export function markGuestWelcomeSeen(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(VISITOR_SEEN_KEY, '1');
    sessionStorage.setItem(SESSION_WELCOMED_KEY, '1');
  } catch {
    // Ignore storage quota errors
  }
}

function getTimeOfDayGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

interface WelcomeModalProps {
  open: boolean;
  isFirstVisit: boolean;
  onExplore: () => void;
  onDismiss: () => void;
}

export function WelcomeModal({
  open,
  isFirstVisit,
  onExplore,
  onDismiss,
}: WelcomeModalProps) {
  const { signInWithGoogle, authLoading, visitorLocation } = useStore();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onDismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onDismiss]);

  const greeting = getTimeOfDayGreeting();
  const locationSuffix =
    visitorLocation.countryName && visitorLocation.countryName !== 'Unknown'
      ? ` from ${visitorLocation.countryName}`
      : '';

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="welcome-modal-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onDismiss}
            aria-hidden="true"
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />

          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.26, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md bg-white border border-black/10 rounded-3xl shadow-[0_28px_64px_-16px_rgba(15,23,42,0.35)] overflow-hidden"
          >
            {/* Warm Header Glow */}
            <div className="relative px-6 pt-7 pb-5 bg-gradient-to-b from-[#FFF5F5] to-white text-center space-y-3">
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close welcome message"
                className="absolute top-4 right-4 w-8 h-8 rounded-full bg-[#F5F5F7] hover:bg-[#EBEBEF] inline-flex items-center justify-center text-[#1D1D1F] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="w-14 h-14 rounded-2xl bg-white border border-black/[0.08] shadow-sm flex items-center justify-center mx-auto p-2">
                <img
                  src="/src/assets/images/melibrary-logo.webp"
                  alt="MeLibrary"
                  width={40}
                  height={40}
                  className="w-full h-full object-contain rounded-lg"
                />
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFF0F0] border border-[#F40009]/20 text-[11px] font-semibold text-[#C40007]">
                <Sparkles className="w-3 h-3" />
                <span>
                  {greeting}
                  {locationSuffix}
                </span>
              </div>

              <div className="space-y-1.5">
                <h2
                  id="welcome-modal-title"
                  className="font-serif text-2xl sm:text-[26px] font-semibold text-[#1D1D1F] leading-tight"
                >
                  {isFirstVisit ? 'Welcome to MeLibrary' : 'Welcome back, friend'}
                </h2>
                <p className="text-sm text-[#515154] leading-relaxed">
                  We&rsquo;re glad you&rsquo;re here. Make yourself at home &mdash; explore
                  curated books, read comfortably in your browser, or listen hands-free anytime.
                </p>
              </div>
            </div>

            {/* Highlights & Actions */}
            <div className="px-6 pb-6 pt-2 space-y-5">
              <div className="space-y-2.5 bg-[#F5F5F7] rounded-2xl p-4">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-black/[0.06] flex items-center justify-center text-[#C40007] shrink-0">
                    <BookOpen className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1D1D1F]">Read in MeLibrary</p>
                    <p className="text-xs text-[#515154]">
                      Instant access with light/dark themes, bookmarks &amp; personal notes.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-black/[0.06] flex items-center justify-center text-[#C40007] shrink-0">
                    <Headphones className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1D1D1F]">Listen Hands-Free</p>
                    <p className="text-xs text-[#515154]">
                      Clear male &amp; female studio voices with speed control &amp; sleep timer.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-xl bg-white border border-black/[0.06] flex items-center justify-center text-[#C40007] shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-[#1D1D1F]">
                      Simple M-Pesa &amp; Card Checkout
                    </p>
                    <p className="text-xs text-[#515154]">
                      Your library stays synced across all your devices with one free account.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={() => {
                    onDismiss();
                    void signInWithGoogle();
                  }}
                  className="w-full min-h-[46px] px-5 py-3 rounded-2xl liquid-cta-blue text-sm font-semibold inline-flex items-center justify-center gap-2.5 disabled:opacity-60 cursor-pointer"
                >
                  {authLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                  )}
                  <span>{authLoading ? 'Connecting...' : 'Create Free Account with Google'}</span>
                </button>

                <button
                  type="button"
                  onClick={onExplore}
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-2xl bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/[0.08] text-xs font-semibold text-[#1D1D1F] transition-colors cursor-pointer"
                >
                  Browse Books First
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
