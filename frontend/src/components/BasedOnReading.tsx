import { ArrowRight, LogIn } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import type { Book } from '../types/bookstore';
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
    purchaseRecommendations,
  } = useStore();

  const { recommendations, hasPurchaseHistory } = purchaseRecommendations;

  return (
    <section
      id="based-on-reading-section"
      aria-labelledby="based-on-reading-heading"
      className="w-full py-6 md:py-10 bg-white"
    >
      <div className="w-full px-4 sm:px-6 lg:px-10">
        <div className="space-y-6">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col sm:flex-row sm:items-end justify-between gap-4"
          >
            <div className="space-y-1">
              <h2
                id="based-on-reading-heading"
                className="text-2xl sm:text-3xl font-semibold text-[#202124] text-balance"
              >
                {hasPurchaseHistory ? 'Recommended for you' : 'Picked for you'}
              </h2>
            </div>

            <div className="shrink-0">
              {hasPurchaseHistory ? (
                <button
                  type="button"
                  onClick={onNavigateOrders}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D1D1F] hover:text-[#1873CC] transition-colors cursor-pointer py-2 whitespace-nowrap"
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

          {recommendations.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {recommendations.slice(0, 4).map((rec, idx) => (
                <motion.div
                  key={rec.book.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.04,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="h-full"
                >
                  <RecommendationCard
                    book={rec.book}
                    defaultFormat={rec.recommendedFormat}
                    variant="horizontal"
                    onSelect={onSelectBook}
                    onOpenCart={onOpenCart}
                  />
                </motion.div>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
