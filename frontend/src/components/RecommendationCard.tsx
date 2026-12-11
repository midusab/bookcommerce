import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Heart, ShoppingCart, Sparkles, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Book, BookFormat } from '../types/bookstore';
import { BookImage } from './BookImage';

interface RecommendationCardProps {
  book: Book;
  reason?: string;
  defaultFormat?: BookFormat;
  rank?: number;
  variant?: 'spotlight' | 'horizontal';
  onSelect: (book: Book) => void;
  onOpenCart?: () => void;
}

export function RecommendationCard({
  book,
  reason,
  defaultFormat = 'epub',
  rank,
  variant = 'horizontal',
  onSelect,
  onOpenCart,
}: RecommendationCardProps) {
  const {
    isInWishlist,
    toggleWishlist,
    getReviewsForBook,
    addToCart,
    formatBookAmount,
    getAlgorithmicPriceForBook,
  } = useStore();

  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const saved = isInWishlist(book.id);
  const pricing = getAlgorithmicPriceForBook(book, defaultFormat);
  const bookReviews = getReviewsForBook(book.id);
  const avgRating =
    bookReviews.length > 0
      ? (bookReviews.reduce((s, r) => s + r.rating, 0) / bookReviews.length).toFixed(1)
      : null;

  const handleQuickAdd = async () => {
    await addToCart(book.id, defaultFormat);
    setJustAdded(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setJustAdded(false), 1800);
    onOpenCart?.();
  };

  if (variant === 'spotlight') {
    return (
      <article className="relative rounded-2xl border border-black/[0.08] border-l-4 border-l-[#1873CC] bg-white p-5 sm:p-6 flex flex-col md:flex-row items-start md:items-center gap-6 shadow-[0_12px_32px_-16px_rgba(15,23,42,0.12)] overflow-hidden">
        {/* Left: Standing Book Cover with Spine */}
        <a
          href={`/books/${book.slug}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onSelect(book);
          }}
          className="relative w-32 sm:w-40 aspect-[3/4] rounded-2xl overflow-hidden bg-[#F5F5F7] shrink-0 shadow-[0_18px_36px_-10px_rgba(0,0,0,0.28)] group"
        >
          <BookImage
            src={book.coverImage}
            alt={book.title}
            title={book.title}
            author={book.author}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/35 via-white/15 to-transparent"
          />
        </a>

        {/* Right: Editorial Spotlight Copy */}
        <div className="flex-1 min-w-0 space-y-3.5 w-full">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#1873CC] text-white text-[11px] font-semibold">
              <Sparkles className="w-3 h-3" />
              <span>Top Pick for You</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-white border border-black/[0.08] text-[11px] font-medium text-[#515154]">
              {book.category}
            </span>
            {avgRating && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#1D1D1F] tabular-nums">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {avgRating}
              </span>
            )}
          </div>

          <div className="space-y-1">
            <a
              href={`/books/${book.slug}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onSelect(book);
              }}
              className="font-serif text-2xl sm:text-3xl font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors leading-tight block"
            >
              {book.title}
            </a>
            <p className="text-sm text-[#515154]">
              by {book.author} · {book.pages} pages
            </p>
          </div>

          {reason && (
            <p className="text-xs font-medium text-[#1873CC] bg-[#EAF4FF] border border-[#1E90FF]/20 rounded-xl px-3 py-1.5 inline-block">
              Why we picked this: {reason}
            </p>
          )}

          <p className="text-sm text-[#515154] leading-relaxed line-clamp-2 max-w-2xl">
            {book.description}
          </p>

          <div className="pt-1 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="font-serif text-xl font-bold text-[#1D1D1F]">
                {formatBookAmount(pricing.finalKesPrice)}
              </span>
              {pricing.discountPercent > 0 && (
                <>
                  <span className="text-xs text-[#86868B] line-through">
                    {formatBookAmount(pricing.baseKesPrice)}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#E8F8EE] text-[#15803D] text-[10px] font-semibold">
                    Save {pricing.discountPercent}%
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void toggleWishlist(book.id, defaultFormat)}
                aria-label={saved ? `Remove ${book.title} from wishlist` : `Save ${book.title}`}
                className={`w-10 h-10 rounded-xl border inline-flex items-center justify-center cursor-pointer transition-colors ${
                  saved
                    ? 'bg-[#EAF4FF] border-[#1E90FF]/30 text-[#1873CC]'
                    : 'bg-white border-black/10 text-[#515154] hover:text-[#1D1D1F]'
                }`}
              >
                <Heart className={`w-4 h-4 ${saved ? 'fill-[#1873CC]' : ''}`} />
              </button>

              <button
                type="button"
                onClick={() => onSelect(book)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-white hover:bg-[#F5F5F7] border border-black/10 text-xs font-semibold text-[#1D1D1F] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Preview</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => void handleQuickAdd()}
                className="min-h-[40px] px-4 py-2 rounded-xl liquid-cta-blue text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {justAdded ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Added</span>
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-3.5 h-3.5" />
                    <span>Add to Bag</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  }

  // Horizontal Editorial Companion Card (distinct landscape geometry vs vertical 5-col Collection cards)
  return (
    <article className="group h-full rounded-2xl border border-black/[0.08] border-l-[3px] border-l-[#1873CC]/60 bg-white p-3.5 sm:p-4 flex items-stretch gap-4 hover:border-l-[#1873CC] hover:shadow-[0_14px_30px_-14px_rgba(15,23,42,0.14)] transition-all">
      {/* Left Cover with Spine & Pick Number */}
      <a
        href={`/books/${book.slug}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
          e.preventDefault();
          onSelect(book);
        }}
        className="relative w-24 sm:w-28 aspect-[3/4] rounded-xl overflow-hidden bg-[#F5F5F7] shrink-0 shadow-sm self-center"
      >
        <BookImage
          src={book.coverImage}
          alt={book.title}
          title={book.title}
          author={book.author}
          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-gradient-to-r from-black/30 via-white/15 to-transparent"
        />
        {typeof rank === 'number' && (
          <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/70 text-white font-mono text-[10px] font-semibold backdrop-blur-xs">
            #{rank}
          </span>
        )}
      </a>

      {/* Right Editorial Details */}
      <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1873CC] truncate">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span className="truncate">{reason || `Matches ${book.category}`}</span>
            </span>
            {avgRating && (
              <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#1D1D1F] shrink-0 tabular-nums">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {avgRating}
              </span>
            )}
          </div>

          <a
            href={`/books/${book.slug}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onSelect(book);
            }}
            className="font-serif text-base font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors line-clamp-1 leading-snug block"
          >
            {book.title}
          </a>

          <p className="text-xs text-[#6E6E73] truncate">
            {book.author} · {book.category}
          </p>

          <p className="text-xs text-[#515154] line-clamp-2 leading-relaxed">
            {book.description}
          </p>
        </div>

        <div className="pt-2 border-t border-black/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 tabular-nums min-w-0">
            <span className="text-sm font-bold text-[#1D1D1F]">
              {formatBookAmount(pricing.finalKesPrice)}
            </span>
            {pricing.discountPercent > 0 && (
              <span className="text-[11px] text-[#86868B] line-through">
                {formatBookAmount(pricing.baseKesPrice)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void toggleWishlist(book.id, defaultFormat)}
              aria-label={saved ? `Remove ${book.title} from wishlist` : `Save ${book.title}`}
              className={`w-8 h-8 rounded-lg border inline-flex items-center justify-center cursor-pointer transition-colors ${
                saved
                  ? 'bg-[#EAF4FF] border-[#1E90FF]/30 text-[#1873CC]'
                  : 'bg-[#F5F5F7] border-black/[0.08] text-[#515154] hover:text-[#1D1D1F]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${saved ? 'fill-[#1873CC]' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => void handleQuickAdd()}
              className="h-8 px-3 rounded-lg liquid-cta-blue text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              {justAdded ? (
                <>
                  <Check className="w-3 h-3" />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="w-3 h-3" />
                  <span>Add</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
