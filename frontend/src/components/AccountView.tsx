import { useState } from 'react';
import {
  Check,
  Headphones,
  LogOut,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
  User as UserIcon,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Book } from '../types/bookstore';
import type { AudioPlanId } from '../utils/pricingEngine';
import { AudioPassModal } from './AudioPassModal';
import { RecommendationCard } from './RecommendationCard';

interface AccountViewProps {
  onSelectBook: (book: Book) => void;
  onNavigateOrders: () => void;
  onNavigateAdmin?: () => void;
  onStartTour?: () => void;
  onSubscribeAudioPass?: (planId: AudioPlanId) => void;
}

export function AccountView({
  onSelectBook,
  onNavigateOrders,
  onNavigateAdmin,
  onStartTour,
  onSubscribeAudioPass,
}: AccountViewProps) {
  const {
    user,
    isAdmin,
    authLoading,
    authError,
    signInWithGoogle,
    signOutUser,
    favoriteCategories,
    toggleFavoriteCategory,
    purchaseRecommendations,
    orders,
    categories,
    audioSubscription,
    formatBookAmount,
    theme,
    toggleTheme,
  } = useStore();
  const [audioModalOpen, setAudioModalOpen] = useState(false);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-10 md:py-14 space-y-10">
      {/* Account Identity Header */}
      <section className="liquid-glass rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Reader'}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-black/10"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-[#F5F5F7] border border-black/10 flex items-center justify-center text-[#C40007]">
              <UserIcon className="w-6 h-6" strokeWidth={1.5} />
            </div>
          )}

          <div>
            <p className="text-xs text-[#6E6E73]">
              {user ? 'Signed in with Google' : 'Reader Membership'}
            </p>
            <h1 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
              {user ? user.displayName || 'Reader' : 'Personalize Your Library'}
            </h1>
            <p className="text-sm text-[#515154] mt-0.5">
              {user
                ? `${user.email} · ${orders.length} ${orders.length === 1 ? 'order' : 'orders'}`
                : 'Sign in with Google for synced bags, saved wishlists, and tailored recommendations.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F5F5F7] border border-black/10 hover:bg-black/[0.06] text-[#1D1D1F] text-sm font-medium rounded-xl transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span>Light Mode</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                <span>Dark Mode</span>
              </>
            )}
          </button>
          {user ? (
            <>
              {isAdmin && onNavigateAdmin && (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 liquid-cta-blue text-xs font-medium rounded-xl cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Admin Dashboard</span>
                </button>
              )}
              <button
                type="button"
                onClick={onNavigateOrders}
                className="px-4 py-2.5 bg-[#F5F5F7] border border-black/10 hover:bg-black/[0.06] text-[#1D1D1F] text-sm font-medium rounded-xl transition-colors cursor-pointer"
              >
                My Library
              </button>
              {onStartTour && (
                <button
                  type="button"
                  onClick={onStartTour}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#FFF0F0] border border-[#F40009]/25 hover:bg-[#FFE4E4] text-[#C40007] text-sm font-medium rounded-xl transition-colors cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Website Tour</span>
                </button>
              )}
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-white border border-black/10 hover:bg-[#F5F5F7] text-[#1D1D1F] text-sm font-medium rounded-xl transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={signInWithGoogle}
              className="px-5 py-3 liquid-cta-blue text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer"
            >
              {authLoading ? 'Signing in...' : 'Continue with Google'}
            </button>
          )}
        </div>
      </section>

      {authError && (
        <div
          role="alert"
          className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-sm text-[#991B1B]"
        >
          {authError}
        </div>
      )}

      {/* Audio Listener Subscription Card */}
      {user && onSubscribeAudioPass && (
        <section className="liquid-glass rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#C40007] text-white flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                {audioSubscription.active
                  ? `Audio Plan · ${audioSubscription.daysRemaining} days left`
                  : 'Audio Plan'}
              </h2>
              <p className="text-sm text-[#515154]">
                {audioSubscription.active && audioSubscription.expiresAt
                  ? `Active until ${new Date(audioSubscription.expiresAt).toLocaleDateString()}. Open any book and tap Listen.`
                  : `Listen to any book in your library hands-free from ${formatBookAmount(45)}/week.`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setAudioModalOpen(true)}
            className="min-h-[44px] px-5 py-2.5 liquid-cta-blue text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer whitespace-nowrap"
          >
            <Headphones className="w-4 h-4" />
            <span>{audioSubscription.active ? 'Renew' : 'Get Audio'}</span>
          </button>
        </section>
      )}

      {/* Reading Interests Selector */}
      {categories.length > 0 && (
        <section className="liquid-glass rounded-2xl p-6 sm:p-8 space-y-4">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
              Reading Interests
            </h2>
            <p className="text-sm text-[#515154] mt-1">
              Select subjects you collect. Your recommendations update immediately across devices.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {categories.map((category) => {
              const active = favoriteCategories.includes(category);
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => toggleFavoriteCategory(category)}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'liquid-cta-blue'
                      : 'bg-[#F5F5F7] text-[#1D1D1F] border-black/10 hover:bg-black/[0.06]'
                  }`}
                >
                  {active && <Check className="w-3.5 h-3.5" />}
                  <span>{category}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Personalized Recommendations Shelf */}
      <section className="space-y-6 pt-2">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#C40007] font-semibold mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tailored to Your Reading Shelf</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
              Recommended Editions
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {purchaseRecommendations.recommendations.slice(0, 4).map((rec, idx) => (
            <RecommendationCard
              key={rec.book.id}
              book={rec.book}
              reason={purchaseRecommendations.hasPurchaseHistory ? rec.reason : undefined}
              defaultFormat={rec.recommendedFormat}
              rank={idx + 1}
              variant="horizontal"
              onSelect={onSelectBook}
            />
          ))}
        </div>
      </section>
      <AudioPassModal
        open={audioModalOpen}
        onClose={() => setAudioModalOpen(false)}
        onSelectPlan={(planId) => {
          setAudioModalOpen(false);
          onSubscribeAudioPass?.(planId);
        }}
      />
    </div>
  );
}
