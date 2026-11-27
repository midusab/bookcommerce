import { Check, LogOut, Sparkles, User as UserIcon } from 'lucide-react';
import { BOOK_CATEGORIES } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book } from '../types/bookstore';
import { BookCard } from './BookCard';

interface AccountViewProps {
  onSelectBook: (book: Book) => void;
  onNavigateOrders: () => void;
}

export function AccountView({ onSelectBook, onNavigateOrders }: AccountViewProps) {
  const {
    user,
    authLoading,
    authError,
    signInWithGoogle,
    signOutUser,
    favoriteCategories,
    toggleFavoriteCategory,
    purchaseRecommendations,
    orders,
  } = useStore();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-12">
      {/* Account Identity Header */}
      <section className="bg-white border border-[#E4E2DC] rounded-lg p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          {user?.photoURL ? (
            <img
              src={user.photoURL}
              alt={user.displayName || 'Reader'}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-[#E4E2DC]"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-[#FDECEC] border border-[#E4E2DC] flex items-center justify-center text-[#D1000D]">
              <UserIcon className="w-6 h-6" strokeWidth={1.5} />
            </div>
          )}

          <div>
            <p className="text-xs text-[#6B6964]">
              {user ? 'Signed in with Google' : 'Reader Membership'}
            </p>
            <h1 className="font-serif text-2xl font-semibold text-[#141413]">
              {user ? user.displayName || 'Reader' : 'Personalize Your Library'}
            </h1>
            <p className="text-sm text-[#575550] mt-0.5">
              {user
                ? `${user.email} · ${orders.length} ${orders.length === 1 ? 'order' : 'orders'}`
                : 'Sign in with Google for synced bags, saved wishlists, and tailored recommendations.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {user ? (
            <>
              <button
                type="button"
                onClick={onNavigateOrders}
                className="px-4 py-2.5 bg-[#F1F0EC] hover:bg-[#E4E2DC] text-[#141413] text-sm font-medium rounded-md transition-colors cursor-pointer"
              >
                View Orders
              </button>
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex items-center gap-2 px-4 py-2.5 border border-[#DCD9D0] hover:bg-[#F1F0EC] text-[#141413] text-sm font-medium rounded-md transition-colors cursor-pointer"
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
              className="px-5 py-3 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {authLoading ? 'Signing in...' : 'Continue with Google'}
            </button>
          )}
        </div>
      </section>

      {authError && (
        <div role="alert" className="p-4 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-sm text-[#991B1B]">
          {authError}
        </div>
      )}

      {/* Reading Interests Selector (Drives Personalized Recommendations) */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl font-semibold text-[#141413]">
            Reading Interests
          </h2>
          <p className="text-sm text-[#575550] mt-1">
            Select subjects you collect. Your recommendations update immediately across devices.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          {BOOK_CATEGORIES.map((category) => {
            const active = favoriteCategories.includes(category);
            return (
              <button
                key={category}
                type="button"
                onClick={() => toggleFavoriteCategory(category)}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#E4000F] text-white border-[#E4000F]'
                    : 'bg-white text-[#141413] border-[#DCD9D0] hover:bg-[#F1F0EC]'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5" />}
                <span>{category}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Personalized Recommendations Shelf */}
      <section className="space-y-6 pt-4 border-t border-[#E4E2DC]">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#D1000D] font-medium mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tailored to Your Reading Shelf</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[#141413]">
              Recommended Editions
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {purchaseRecommendations.recommendations.map((rec) => (
            <BookCard
              key={rec.book.id}
              book={rec.book}
              onSelect={onSelectBook}
              defaultFormat={rec.recommendedFormat}
              recommendationNote={
                purchaseRecommendations.hasPurchaseHistory ? rec.reason : undefined
              }
            />
          ))}
        </div>
      </section>
    </div>
  );
}
