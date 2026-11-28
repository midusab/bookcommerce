import { useEffect, useState } from 'react';
import {
  Book as BookIcon,
  BookOpen,
  Check,
  Download,
  Eye,
  Heart,
  PackageCheck,
  ShoppingBag,
  Star,
  Tablet,
} from 'lucide-react';
import { formatKES } from '../data/books';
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

const FORMATS: BookFormat[] = ['hardcover', 'paperback', 'ebook'];

const FORMAT_ICONS: Record<BookFormat, typeof BookIcon> = {
  hardcover: BookIcon,
  paperback: BookOpen,
  ebook: Tablet,
};

export function BookCard({
  book,
  onSelect,
  onOpenCart,
  defaultFormat = 'hardcover',
  recommendationNote,
}: BookCardProps) {
  const { isInWishlist, toggleWishlist, getReviewsForBook, addToCart } = useStore();
  const [selectedFormat, setSelectedFormat] = useState<BookFormat>(defaultFormat);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setSelectedFormat(defaultFormat);
  }, [defaultFormat]);

  const saved = isInWishlist(book.id);
  const edition = book.editions[selectedFormat];
  const bookReviews = getReviewsForBook(book.id);
  const avgRating =
    bookReviews.length > 0
      ? (bookReviews.reduce((s, r) => s + r.rating, 0) / bookReviews.length).toFixed(1)
      : '5.0';

  const handleQuickAdd = async (e: React.MouseEvent) => {
    e.stopPropagation();
    await addToCart(book.id, selectedFormat, 1);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
    if (onOpenCart) {
      onOpenCart();
    }
  };

  return (
    <article className="group flex flex-col liquid-glass-card rounded-2xl overflow-hidden hover:-translate-y-1.5">
      <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden">
        <button
          type="button"
          onClick={() => onSelect(book)}
          className="w-full h-full block cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#E4000F]"
          aria-label={`View details for ${book.title} by ${book.author}`}
        >
          <BookImage
            src={book.coverImage}
            alt={`${book.title} hardcover edition by ${book.author}`}
            title={book.title}
            author={book.author}
            className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
          />
        </button>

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
            className={`w-4 h-4 ${saved ? 'fill-[#E4000F] text-[#E4000F]' : 'text-[#515154]'}`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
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

          <button
            type="button"
            onClick={() => onSelect(book)}
            className="text-left block w-full cursor-pointer space-y-1.5"
          >
            <h3 className="font-serif text-lg font-semibold text-[#1D1D1F] group-hover:text-[#D1000D] transition-colors leading-snug">
              {book.title}
            </h3>
            <p className="text-sm text-[#515154] line-clamp-2 leading-relaxed">
              {book.tagline}
            </p>
          </button>
          {recommendationNote && (
            <p className="text-xs text-[#D1000D] font-medium pt-0.5 line-clamp-2">
              {recommendationNote}
            </p>
          )}
        </div>

        {/* Interactive Format Switcher + Direct Add to Bag */}
        <div className="space-y-3 pt-3 border-t border-black/[0.06]">
          <div
            role="group"
            aria-label={`Select format for ${book.title}`}
            className="grid grid-cols-3 gap-1 p-1 bg-[#F5F5F7] border border-black/[0.05] rounded-xl"
          >
            {FORMATS.map((fmt) => {
              const active = selectedFormat === fmt;
              const FormatIcon = FORMAT_ICONS[fmt];
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`py-1.5 px-2 text-xs font-medium rounded-lg transition-all inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-white text-[#1D1D1F] shadow-xs border border-black/[0.06]'
                      : 'text-[#515154] hover:text-[#1D1D1F] border border-transparent'
                  }`}
                >
                  <FormatIcon className="w-3 h-3 shrink-0" />
                  <span>
                    {fmt === 'ebook' ? 'E-Book' : fmt === 'hardcover' ? 'Hardcover' : 'Paperback'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-[#515154]">
            <span className="inline-flex items-center gap-1.5">
              {selectedFormat === 'ebook' ? (
                <Download className="w-3.5 h-3.5 text-[#D1000D]" />
              ) : (
                <PackageCheck className="w-3.5 h-3.5 text-[#D1000D]" />
              )}
              <span>
                {edition.stockStatus === 'Low Stock'
                  ? `Only ${edition.stockCount} left`
                  : edition.stockStatus}
              </span>
            </span>
            <span className="text-base font-semibold text-[#1D1D1F] tabular-nums">
              {formatKES(edition.price)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelect(book)}
              className="flex-1 min-h-[42px] px-4 py-2 border border-black/10 bg-[#F5F5F7] hover:bg-[#EBEBEF] text-[#1D1D1F] text-xs sm:text-sm font-medium rounded-xl transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>Details</span>
            </button>

            <button
              type="button"
              onClick={handleQuickAdd}
              aria-label={`Add ${book.title} (${edition.label}) to cart`}
              title={`Add ${edition.label} — ${formatKES(edition.price)}`}
              className="w-11 min-h-[42px] liquid-cta-red rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              {justAdded ? (
                <Check className="w-4 h-4" strokeWidth={2} />
              ) : (
                <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
