import { useEffect, useRef, useState } from 'react';
import { Check, Heart, Plus, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Book, BookFormat } from '../types/bookstore';
import { BookImage } from './BookImage';

interface BookCardProps {
  book: Book;
  onSelect: (book: Book) => void;
  onOpenCart?: () => void;
  defaultFormat?: BookFormat;
  recommendationNote?: string;
}

export function BookCard({
  book,
  onSelect,
  onOpenCart,
  defaultFormat = 'epub',
}: BookCardProps) {
  const {
    isInWishlist,
    toggleWishlist,
    getReviewsForBook,
    addToCart,
    formatBookAmount,
    getAlgorithmicPriceForBook,
  } = useStore();

  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const saved = isInWishlist(book.id);
  const algorithmicPrice = getAlgorithmicPriceForBook(book, defaultFormat);
  const effectiveKesPrice = algorithmicPrice.finalKesPrice;
  const bookReviews = getReviewsForBook(book.id);
  const avgRating =
    bookReviews.length > 0
      ? (bookReviews.reduce((s, r) => s + r.rating, 0) / bookReviews.length).toFixed(1)
      : null;

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await addToCart(book.id, defaultFormat);
    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => setJustAdded(false), 1500);
    onOpenCart?.();
  };

  return (
    <article className="group h-full flex flex-col bg-white rounded-2xl border border-black/[0.07] hover:border-[#1E90FF]/40 hover:shadow-[0_14px_30px_-14px_rgba(30,144,255,0.2)] transition-all duration-200 overflow-hidden">
      {/* Clean Cover Image */}
      <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden shrink-0">
        <a
          href={`/books/${book.slug}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onSelect(book);
          }}
          className="w-full h-full block cursor-pointer"
          aria-label={`View ${book.title} by ${book.author}`}
        >
          <BookImage
            src={book.coverImage}
            alt={`${book.title} by ${book.author}`}
            title={book.title}
            author={book.author}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
          />
        </a>

        {algorithmicPrice.discountPercent > 0 && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-lg bg-[#1E90FF] text-white text-[11px] font-semibold tabular-nums shadow-xs">
            -{algorithmicPrice.discountPercent}%
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(book.id, defaultFormat);
          }}
          aria-label={saved ? `Remove ${book.title} from wishlist` : `Save ${book.title} to wishlist`}
          className={`absolute top-2.5 right-2.5 w-8 h-8 inline-flex items-center justify-center rounded-full bg-white/90 backdrop-blur-sm border border-black/[0.08] transition-all cursor-pointer ${
            saved ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 ${saved ? 'fill-[#1E90FF] text-[#1E90FF]' : 'text-[#515154]'}`}
            strokeWidth={2}
          />
        </button>
      </div>

      {/* Minimal, Scannable Product Info */}
      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
            <span className="truncate">{book.category}</span>
            {avgRating && (
              <span className="inline-flex items-center gap-0.5 shrink-0 tabular-nums font-medium text-[#1D1D1F]">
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
            className="block cursor-pointer"
          >
            <h3 className="font-serif text-[15px] font-semibold text-[#1D1D1F] group-hover:text-[#1873CC] transition-colors leading-snug line-clamp-2 min-h-[2.4rem]">
              {book.title}
            </h3>
          </a>

          <p className="text-xs text-[#6E6E73] truncate">{book.author}</p>
        </div>

        {/* Clean Price + Single Quick Add Action */}
        <div className="pt-2.5 border-t border-black/[0.06] flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-1.5 min-w-0 tabular-nums">
            <span className="text-[15px] font-bold text-[#1D1D1F]">
              {formatBookAmount(effectiveKesPrice)}
            </span>
            {algorithmicPrice.discountPercent > 0 && (
              <span className="text-[11px] text-[#86868B] line-through">
                {formatBookAmount(algorithmicPrice.baseKesPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`Add ${book.title} to cart`}
            className="h-8 px-3 liquid-cta-blue rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
          >
            {justAdded ? (
              <>
                <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Added</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Add</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
