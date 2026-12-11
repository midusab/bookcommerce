import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, LogIn } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { Book } from '../types/bookstore';
import { formatLabel, getPurchaseRecommendations } from '../utils/recommendations';
import { RecommendationCard } from './RecommendationCard';

interface BasedOnReadingProps {
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
  onNavigateOrders: () => void;
}

export function BasedOnReading({
  onSelectBook,
  onOpenCart,
  onNavigateOrders,
}: BasedOnReadingProps) {
  const {
    user,
    authLoading,
    signInWithGoogle,
    orders,
    wishlist,
    recentlyViewedIds,
    favoriteCategories,
    purchaseRecommendations,
  } = useStore();

  const [focusBookId, setFocusBookId] = useState<string | null>(null);

  const activeRecommendations = useMemo(() => {
    if (!focusBookId) return purchaseRecommendations;
    return getPurchaseRecommendations({
      orders,
      wishlist,
      recentlyViewedIds,
      favoriteCategories,
      focusPurchaseBookId: focusBookId,
      limit: 5,
    });
  }, [focusBookId, purchaseRecommendations, orders, wishlist, recentlyViewedIds, favoriteCategories]);

  const {
    recommendations,
    hasPurchaseHistory,
    purchasedSummaries,
    preferredFormat,
  } = activeRecommendations;

  const focusedPurchase = focusBookId
    ? purchasedSummaries.find((s) => s.bookId === focusBookId)
    : null;
  const recentPurchase = purchasedSummaries[0] || null;

  return (
    <section
      id="based-on-reading-section"
      aria-labelledby="based-on-reading-heading"
      className="w-full py-6 md:py-10 bg-white"
    >
      <div className="w-full px-4 sm:px-6 lg:px-10">
        <div className="rounded-3xl border border-black/[0.08] bg-[#F5F5F7] p-5 sm:p-8 space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#6E6E73] inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#C40007]" strokeWidth={1.75} />
                <span>
                  {hasPurchaseHistory
                    ? `Based on Your Purchases · Preferred Format: ${formatLabel(preferredFormat)}`
                    : 'Recommended Shelf'}
                </span>
              </p>
              <h2
                id="based-on-reading-heading"
                className="font-serif text-3xl font-semibold text-[#1D1D1F] text-balance"
              >
                {hasPurchaseHistory ? 'Recommended from your purchases' : 'Based on your reading'}
              </h2>
              <p className="text-sm text-[#515154] max-w-2xl leading-relaxed">
                {hasPurchaseHistory && (focusedPurchase || recentPurchase)
                  ? `Companion volumes selected from your purchase of ${(focusedPurchase || recentPurchase)?.title}, tailored to your ${formatLabel(preferredFormat).toLowerCase()} library.`
                  : user
                    ? 'Drawn from your reading interests and saved shelf — completed orders will unlock purchase-paired recommendations.'
                    : 'Selected from your browsing and saved interests. Sign in to tailor pairings from your purchase history.'}
              </p>
            </div>

            <div className="shrink-0">
              {hasPurchaseHistory ? (
                <button
                  type="button"
                  onClick={onNavigateOrders}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D1D1F] hover:text-[#C40007] transition-colors cursor-pointer py-2 whitespace-nowrap"
                >
                  <span>My Library</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : !user ? (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={signInWithGoogle}
                  aria-label="Sign in with Google to personalize from purchase history"
                  title="Sign in with Google"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-xl border border-black/[0.08] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBEF] transition-colors cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4" strokeWidth={1.75} />
                </button>
              ) : null}
            </div>
          </motion.div>

          {/* Interactive purchase-source selector when user has 2+ purchased titles */}
          {hasPurchaseHistory && purchasedSummaries.length > 1 && (
            <div
              role="group"
              aria-label="Filter recommendations by past purchase"
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
            >
              <button
                type="button"
                onClick={() => setFocusBookId(null)}
                className={`relative px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  focusBookId === null
                    ? 'text-white'
                    : 'bg-[#F5F5F7] border border-black/[0.08] text-[#515154] hover:text-[#1D1D1F]'
                }`}
              >
                {focusBookId === null && (
                  <motion.span
                    layoutId="based-on-reading-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    className="absolute inset-0 liquid-cta-blue rounded-xl"
                  />
                )}
                <span className="relative z-10">All Purchases</span>
              </button>
              {purchasedSummaries.map((item) => (
                <button
                  key={item.bookId}
                  type="button"
                  onClick={() => setFocusBookId(item.bookId)}
                  className={`relative px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    focusBookId === item.bookId
                      ? 'text-white'
                      : 'bg-[#F5F5F7] border border-black/[0.08] text-[#515154] hover:text-[#1D1D1F]'
                  }`}
                >
                  {focusBookId === item.bookId && (
                    <motion.span
                      layoutId="based-on-reading-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 liquid-cta-blue rounded-xl"
                    />
                  )}
                  <span className="relative z-10">Because you bought {item.title}</span>
                </button>
              ))}
            </div>
          )}

          {recommendations.length > 0 && (
            <div className="space-y-5">
              {/* #1 Editorial Spotlight Pick */}
              <motion.div
                key={`spot-${recommendations[0].book.id}-${focusBookId || 'all'}`}
                layout
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
              >
                <RecommendationCard
                  book={recommendations[0].book}
                  reason={recommendations[0].reason}
                  defaultFormat={recommendations[0].recommendedFormat}
                  variant="spotlight"
                  onSelect={onSelectBook}
                  onOpenCart={onOpenCart}
                />
              </motion.div>

              {/* 2-Column Horizontal Editorial Companion Picks */}
              {recommendations.length > 1 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {recommendations.slice(1).map((rec, idx) => (
                    <motion.div
                      key={`${rec.book.id}-${focusBookId || 'all'}`}
                      layout
                      initial={{ opacity: 0, y: 14 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.34,
                        delay: (idx + 1) * 0.05,
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      className="h-full"
                    >
                      <RecommendationCard
                        book={rec.book}
                        reason={rec.reason}
                        defaultFormat={rec.recommendedFormat}
                        rank={idx + 2}
                        variant="horizontal"
                        onSelect={onSelectBook}
                        onOpenCart={onOpenCart}
                      />
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
