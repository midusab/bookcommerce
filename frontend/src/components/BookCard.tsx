import { useEffect, useId, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  Download,
  Eye,
  FileText,
  Heart,
  ShoppingBasket,
  Star,
  Tablet,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { getEffectiveKesPrice, getFlashSaleDeal } from '../data/books';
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
  const { isInWishlist, toggleWishlist, getReviewsForBook, addToCart, formatBookAmount, selectedCurrency } =
    useStore();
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
  const flashDeal = getFlashSaleDeal(book.id, selectedFormat);
  const effectiveKesPrice = getEffectiveKesPrice(book, selectedFormat);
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
      whileHover={{ y: -4 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className="group flex flex-col liquid-glass-card rounded-2xl overflow-hidden"
    >
      <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden">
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

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(book.id, selectedFormat);
          }}
          aria-label={saved ? `Remove ${book.title} from wishlist` : `Save ${book.title} to wishlist`}
          className="absolute top-3 right-3 w-11 h-11 inline-flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md border border-black/10 text-[#1D1D1F] hover:bg-white transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${saved ? 'fill-[#F40009] text-[#F40009]' : 'text-[#515154]'}`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      <div className="p-4 xl:p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-[#6E6E73]">
            <span className="truncate">
              {book.category} · {book.author}
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-[#B45309] text-[#B45309]" />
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
            className="text-left block w-full cursor-pointer space-y-1.5"
          >
            <h3 className="font-serif text-lg font-semibold text-[#1D1D1F] group-hover:text-[#C40007] transition-colors leading-snug">
              {book.title}
            </h3>
            <p className="text-sm text-[#515154] line-clamp-2 leading-relaxed">
              {book.tagline}
            </p>
          </a>
          {recommendationNote && (
            <p className="text-xs text-[#C40007] font-medium pt-0.5 line-clamp-2">
              {recommendationNote}
            </p>
          )}
        </div>

        {/* Interactive EPUB / PDF Switcher + Direct Add to Bag */}
        <div className="space-y-3 pt-3 border-t border-black/[0.06]">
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
              <Download className="w-3.5 h-3.5 text-[#C40007]" />
              <span>Instant · {edition.fileSize}</span>
            </span>
            <motion.span
              key={`${selectedFormat}-${selectedCurrency}-${effectiveKesPrice}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-baseline gap-1.5 tabular-nums"
            >
              {flashDeal && (
                <span className="text-xs text-[#6E6E73] line-through">
                  {formatBookAmount(edition.kesPrice)}
                </span>
              )}
              <span className="text-base font-semibold text-[#1D1D1F]">
                {formatBookAmount(effectiveKesPrice)}
              </span>
            </motion.span>
          </div>

          <div className="flex items-center gap-2">
            <a
              href={`/books/${book.slug}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                onSelect(book);
              }}
              className="flex-1 min-h-[42px] px-4 py-2 border border-black/10 bg-[#F5F5F7] hover:bg-[#EBEBEF] text-[#1D1D1F] text-xs sm:text-sm font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>Details</span>
            </a>

            <motion.button
              type="button"
              whileTap={{ scale: 0.94 }}
              onClick={handleQuickAdd}
              aria-label={`Add ${book.title} (${edition.label}) to bag`}
              title={`Add ${edition.label} — ${formatBookAmount(effectiveKesPrice)}`}
              className="w-11 min-h-[42px] liquid-cta-blue rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              {justAdded ? (
                <Check className="w-4 h-4" strokeWidth={2} />
              ) : (
                <ShoppingBasket className="w-4 h-4" strokeWidth={1.75} />
              )}
            </motion.button>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
