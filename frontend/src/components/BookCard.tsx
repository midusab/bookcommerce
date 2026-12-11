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
    /* Google Play Books frameless product tile */
    <article className="group h-full flex flex-col gap-3">
      <div className="relative aspect-[3/4] rounded-2xl bg-[#F1F3F4] overflow-hidden shadow-[0_1px_3px_rgba(60,64,67,0.16),0_4px_10px_rgba(60,64,67,0.08)] group-hover:shadow-[0_4px_12px_rgba(60,64,67,0.2),0_12px_24px_rgba(60,64,67,0.12)] transition-shadow duration-200 shrink-0">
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
            className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </a>

        {algorithmicPrice.discountPercent > 0 && (
          <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-[#1E90FF] text-white text-[11px] font-medium tabular-nums shadow-xs">
            -{algorithmicPrice.discountPercent}%
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(book.id, defaultFormat);
          }}
          aria-label={saved ? `Remove ${book.title} from saved` : `Save ${book.title}`}
          className={`absolute top-2.5 right-2.5 w-8 h-8 inline-flex items-center justify-center rounded-full bg-white/95 shadow-sm transition-opacity cursor-pointer ${
            saved ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
          }`}
        >
          <Heart
            className={`w-3.5 h-3.5 ${saved ? 'fill-[#1E90FF] text-[#1E90FF]' : 'text-[#5F6368]'}`}
            strokeWidth={2}
          />
        </button>
      </div>

      {/* Clean Google Play Books metadata directly on white canvas */}
      <div className="flex-1 flex flex-col justify-between gap-2 px-0.5">
        <div className="space-y-0.5">
          <a
            href={`/books/${book.slug}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onSelect(book);
            }}
            className="block cursor-pointer"
          >
            <h3 className="text-sm font-medium text-[#202124] group-hover:text-[#1873CC] transition-colors leading-snug line-clamp-2 min-h-[2.4rem]">
              {book.title}
            </h3>
          </a>

          <div className="flex items-center justify-between gap-2 text-xs text-[#5F6368]">
            <span className="truncate">{book.author}</span>
            {avgRating && (
              <span className="inline-flex items-center gap-0.5 shrink-0 tabular-nums">
                <span>{avgRating}</span>
                <Star className="w-3 h-3 fill-[#5F6368] text-[#5F6368]" />
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <div className="flex items-baseline gap-1.5 min-w-0 tabular-nums">
            <span className="text-sm font-semibold text-[#202124]">
              {formatBookAmount(effectiveKesPrice)}
            </span>
            {algorithmicPrice.discountPercent > 0 && (
              <span className="text-[11px] text-[#5F6368] line-through">
                {formatBookAmount(algorithmicPrice.baseKesPrice)}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleQuickAdd}
            aria-label={`Add ${book.title} to cart`}
            className="h-7 px-3 rounded-full bg-[#EAF4FF] hover:bg-[#1E90FF] text-[#1873CC] hover:text-white text-xs font-medium inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
          >
            {justAdded ? (
              <>
                <Check className="w-3 h-3" strokeWidth={2.5} />
                <span>Added</span>
              </>
            ) : (
              <>
                <Plus className="w-3 h-3" strokeWidth={2.5} />
                <span>Add</span>
              </>
            )}
          </button>
        </div>
      </div>
    </article>
  );
}
