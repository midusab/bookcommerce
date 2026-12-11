import { useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Compass,
  Feather,
  Headphones,
  Landmark,
  Leaf,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Utensils,
  Zap,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Book, BookCategory } from '../types/bookstore';
import { BookImage } from './BookImage';

const CATEGORY_ICONS: Record<BookCategory, typeof BookOpen> = {
  Fiction: Feather,
  Architecture: Landmark,
  'Natural History': Leaf,
  Culinary: Utensils,
  Essays: BookText,
  Science: Compass,
};

interface StorefrontHeroProps {
  onSelectBook: (book: Book) => void;
  onSelectCategory: (category: BookCategory | 'All') => void;
  onOpenLibrary: () => void;
  onOpenCart: () => void;
}

export function StorefrontHero({
  onSelectBook,
  onSelectCategory,
  onOpenLibrary,
  onOpenCart,
}: StorefrontHeroProps) {
  const {
    books,
    categories,
    addToCart,
    formatBookAmount,
    getAlgorithmicPriceForBook,
  } = useStore();

  const spotlightBook = useMemo(() => {
    return books.find((b) => b.featured) || books.find((b) => b.trending) || books[0] || null;
  }, [books]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of books) {
      map[b.category] = (map[b.category] || 0) + 1;
    }
    return map;
  }, [books]);

  const spotlightPrice = spotlightBook
    ? getAlgorithmicPriceForBook(spotlightBook, 'epub')
    : null;

  return (
    <section
      aria-label="Storefront overview"
      className="w-full px-4 sm:px-6 lg:px-10 pt-6 pb-4 bg-white space-y-6"
    >
      {/* Modern Split E-Commerce Hero */}
      <div className="rounded-3xl border border-black/[0.08] bg-gradient-to-br from-[#F2F8FF] via-white to-white p-6 sm:p-8 lg:p-10 shadow-[0_16px_40px_-24px_rgba(30,144,255,0.22)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Store Value Proposition & CTAs */}
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF4FF] border border-[#1E90FF]/25 text-xs font-semibold text-[#1873CC]">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Digital Books &amp; Studio Audio</span>
            </span>

            <div className="space-y-3">
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-semibold text-[#1D1D1F] leading-[1.12] tracking-tight">
                Discover, read, and listen to your next great book.
              </h1>
              <p className="text-sm sm:text-base text-[#515154] max-w-xl leading-relaxed">
                Instant digital access in MeLibrary, clear male &amp; female audio voices, and fast
                secure checkout with M-Pesa or Card.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('All');
                  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[46px] px-6 py-3 liquid-cta-blue text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Shop All Books</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenLibrary}
                className="min-h-[46px] px-5 py-3 bg-white hover:bg-[#F5F5F7] border border-black/[0.12] text-[#1D1D1F] text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <BookOpen className="w-4 h-4 text-[#1873CC]" />
                <span>My Library</span>
              </button>
            </div>

            {/* Clean Trust Bar */}
            <div className="pt-3 border-t border-black/[0.06] flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-[#515154]">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#1E90FF]" />
                <span>Instant digital access</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[#1E90FF]" />
                <span>8 studio audio voices</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E90FF]" />
                <span>Verified M-Pesa &amp; Card</span>
              </span>
            </div>
          </div>

          {/* Right: Featured Product Card */}
          {spotlightBook && spotlightPrice && (
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-black/[0.08] bg-white p-4 sm:p-5 shadow-[0_14px_32px_-16px_rgba(15,23,42,0.12)] flex items-center gap-4 sm:gap-5">
                <button
                  type="button"
                  onClick={() => onSelectBook(spotlightBook)}
                  className="w-28 sm:w-32 aspect-[3/4] rounded-xl overflow-hidden bg-[#F5F5F7] shrink-0 shadow-sm cursor-pointer group"
                >
                  <BookImage
                    src={spotlightBook.coverImage}
                    alt={spotlightBook.title}
                    title={spotlightBook.title}
                    author={spotlightBook.author}
                    priority
                    className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                </button>

                <div className="flex-1 min-w-0 space-y-2.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#EAF4FF] text-[#1873CC] text-[10px] font-semibold">
                    Featured Bestseller
                  </span>

                  <div>
                    <button
                      type="button"
                      onClick={() => onSelectBook(spotlightBook)}
                      className="font-serif text-lg font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors line-clamp-2 text-left leading-snug cursor-pointer"
                    >
                      {spotlightBook.title}
                    </button>
                    <p className="text-xs text-[#6E6E73] truncate mt-0.5">
                      {spotlightBook.author} · {spotlightBook.category}
                    </p>
                  </div>

                  <div className="flex items-baseline gap-2 tabular-nums">
                    <span className="text-lg font-bold text-[#1D1D1F]">
                      {formatBookAmount(spotlightPrice.finalKesPrice)}
                    </span>
                    {spotlightPrice.discountPercent > 0 && (
                      <span className="text-xs text-[#86868B] line-through">
                        {formatBookAmount(spotlightPrice.baseKesPrice)}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart(spotlightBook.id, 'epub');
                        onOpenCart();
                      }}
                      className="flex-1 h-9 px-3 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" />
                      <span>Add to Cart</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectBook(spotlightBook)}
                      className="h-9 px-3 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/[0.08] text-xs font-medium text-[#1D1D1F] rounded-xl cursor-pointer whitespace-nowrap"
                    >
                      View
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Shop by Category Tiles */}
      {categories.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {categories.map((cat) => {
            const Icon = CATEGORY_ICONS[cat] ?? BookOpen;
            const count = categoryCounts[cat] || 0;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  onSelectCategory(cat);
                  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="group p-3.5 rounded-2xl border border-black/[0.08] bg-white hover:border-[#1E90FF]/45 hover:shadow-[0_10px_24px_-12px_rgba(30,144,255,0.22)] transition-all flex items-center gap-3 text-left cursor-pointer"
              >
                <span className="w-9 h-9 rounded-xl bg-[#EAF4FF] text-[#1873CC] group-hover:bg-[#1E90FF] group-hover:text-white transition-colors inline-flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#1D1D1F] truncate">{cat}</p>
                  <p className="text-[11px] text-[#6E6E73] tabular-nums">
                    {count} {count === 1 ? 'book' : 'books'}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
