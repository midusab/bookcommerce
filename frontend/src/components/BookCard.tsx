import { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  BookOpen,
  Check,
  Eye,
  FileText,
  Heart,
  ShoppingCart,
  Sparkles,
  Star,
  Tablet,
} from 'lucide-react';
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

const FORMATS: BookFormat[] = ['epub', 'pdf'];

const FORMAT_ICONS: Record<BookFormat, typeof Tablet> = {
  epub: Tablet,
  pdf: FileText,
};

export function BookCard({
  book,
  onSelect,
  onOpenCart,
  defaultFormat = 'epub',
  recommendationNote,
}: BookCardProps) {
  const {
    isInWishlist,
    toggleWishlist,
    getReviewsForBook,
    addToCart,
    formatBookAmount,
    selectedCurrency,
    getAlgorithmicPriceForBook,
  } = useStore();
  const cardInstanceId = useId();
  const [selectedFormat, setSelectedFormat] = useState<BookFormat>(defaultFormat);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setSelectedFormat(defaultFormat);
  }, [defaultFormat]);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const saved = isInWishlist(book.id);
  const edition = book.editions[selectedFormat];
  const algorithmicPrice = getAlgorithmicPriceForBook(book, selectedFormat);
  const effectiveKesPrice = algorithmicPrice.finalKesPrice;
  const bookReviews = getReviewsForBook(book.id);
  const avgRating =
    bookReviews.length > 0
      ? (bookReviews.reduce((s, r) => s + r.rating, 0) / bookReviews.length).toFixed(1)
      : '5.0';

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await addToCart(book.id, selectedFormat);
    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => setJustAdded(false), 1600);
    if (onOpenCart) {
      onOpenCart();
    }
  };

  return (
    <motion.article
      whileHover={{ y: -6 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="group h-full flex flex-col bg-white border border-black/[0.08] rounded-2xl overflow-hidden shadow-[0_10px_24px_-12px_rgba(30,20,10,0.16)] hover:shadow-[0_20px_36px_-14px_rgba(30,20,10,0.24)] transition-shadow"
    >
      <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden shrink-0 library-book-cover">
        <div aria-hidden="true" className="library-book-spine" />
        <a
          href={`/books/${book.slug}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
            e.preventDefault();
            onSelect(book);
          }}
          className="w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#F40009]"
          aria-label={`View details for ${book.title} by ${book.author}`}
        >
          <BookImage
            src={book.coverImage}
            alt={`${book.title} by ${book.author}`}
            title={book.title}
            author={book.author}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        </a>

        {algorithmicPrice.discountPercent > 0 && (
          <span
            title={algorithmicPrice.reasons.join(' · ')}
            className="absolute top-2.5 left-3.5 z-10 px-2 py-0.5 rounded-full bg-[#C40007] text-white text-[11px] font-semibold inline-flex items-center gap-1 shadow-xs tabular-nums"
          >
            <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
            <span>-{algorithmicPrice.discountPercent}%</span>
          </span>
        )}

        <span
          aria-hidden="true"
          className="absolute bottom-2 left-3.5 z-10 px-1.5 py-0.5 rounded bg-black/65 text-white/95 font-mono text-[9px] tracking-wider backdrop-blur-xs tabular-nums"
        >
          ML-{book.publishedYear} · {book.pages}p
        </span>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(book.id, selectedFormat);
          }}
          aria-label={saved ? `Remove ${book.title} from wishlist` : `Save ${book.title} to wishlist`}
          className="absolute top-2.5 right-2.5 z-10 w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md border border-black/10 text-[#1D1D1F] hover:bg-white transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${saved ? 'fill-[#F40009] text-[#F40009]' : 'text-[#515154]'}`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E6E73]">
            <span className="truncate">
              {book.category} · {book.author}
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
              <Star className="w-3 h-3 fill-[#B45309] text-[#B45309]" />
              <span className="font-medium text-[#1D1D1F]">{avgRating}</span>
              <span>({bookReviews.length})</span>
            </span>
          </div>

          <a
            href={`/books/${book.slug}`}
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onSelect(book);
            }}
            className="text-left block w-full cursor-pointer space-y-1"
          >
            <h3 className="font-serif text-base font-semibold text-[#1D1D1F] group-hover:text-[#C40007] transition-colors leading-snug line-clamp-2 min-h-[2.5rem]">
              {book.title}
            </h3>
            <p className="text-xs text-[#515154] line-clamp-2 min-h-[2.25rem] leading-relaxed">
              {book.tagline}
            </p>
          </a>
          {recommendationNote && (
            <p className="text-[11px] text-[#C40007] font-medium pt-0.5 line-clamp-1">
              {recommendationNote}
            </p>
          )}
        </div>

        {/* Interactive EPUB / PDF Switcher + Balanced Centered CTAs */}
        <div className="space-y-2.5 pt-2.5 border-t border-black/[0.06]">
          <div
            role="group"
            aria-label={`Select format for ${book.title}`}
            className="grid grid-cols-2 gap-1 p-1 bg-[#F5F5F7] border border-black/[0.05] rounded-xl"
          >
            {FORMATS.map((fmt) => {
              const active = selectedFormat === fmt;
              const FormatIcon = FORMAT_ICONS[fmt];
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`relative py-1.5 px-2 text-xs font-medium rounded-lg transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums ${
                    active
                      ? 'text-[#1D1D1F]'
                      : 'text-[#515154] hover:text-[#1D1D1F]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId={`card-format-${book.id}-${cardInstanceId}`}
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs border border-black/[0.06]"
                    />
                  )}
                  <FormatIcon className="relative z-10 w-3.5 h-3.5 shrink-0" />
                  <span className="relative z-10">{book.editions[fmt].label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-[#515154]">
            <span className="inline-flex items-center gap-1.5 tabular-nums">
              <BookOpen className="w-3.5 h-3.5 text-[#C40007]" />
              <span>Read in MeLibrary</span>
            </span>
            <motion.span
              key={`${selectedFormat}-${selectedCurrency}-${effectiveKesPrice}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-baseline gap-1.5 tabular-nums"
            >
              {algorithmicPrice.discountPercent > 0 && (
                <span className="text-xs text-[#6E6E73] line-through">
                  {formatBookAmount(algorithmicPrice.baseKesPrice)}
                </span>
              )}
              <span className="text-base font-semibold text-[#1D1D1F]">
                {formatBookAmount(effectiveKesPrice)}
              </span>
            </motion.span>
          </div>
          {algorithmicPrice.reasons.length > 0 && (
            <p className="text-[11px] text-[#15803D] font-medium truncate">
              {algorithmicPrice.reasons[0]}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2">
            <a
              href={`/books/${book.slug}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onSelect(book);
              }}
              className="min-h-[38px] px-2.5 py-1.5 border border-black/10 bg-[#F5F5F7] hover:bg-[#EBEBEF] text-[#1D1D1F] text-xs font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>Details</span>
            </a>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={handleQuickAdd}
              aria-label={`Add ${book.title} (${edition.label}) to cart`}
              title={`Add ${edition.label} — ${formatBookAmount(effectiveKesPrice)}`}
              className="min-h-[38px] px-2.5 py-1.5 liquid-cta-blue rounded-xl text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {justAdded ? (
                <>
                  <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  <span>Added</span>
                </>
              ) : (
                <>
                  <ShoppingCart className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>Add</span>
                </>
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
