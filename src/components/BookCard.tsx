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
    <article className="group flex flex-col bg-white border border-[#E4E2DC] rounded-lg overflow-hidden transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-[#E4000F]/45 hover:shadow-[0_20px_38px_-12px_rgba(20,20,19,0.16),0_8px_16px_-6px_rgba(228,0,15,0.13)]">
      <div className="relative aspect-[3/4] bg-[#F1F0EC] overflow-hidden">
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
          className="absolute top-3 right-3 w-11 h-11 inline-flex items-center justify-center rounded-full bg-white/90 backdrop-blur-xs border border-[#E4E2DC] text-[#141413] hover:bg-white transition-colors cursor-pointer"
        >
          <Heart
            className={`w-4 h-4 ${saved ? 'fill-[#E4000F] text-[#E4000F]' : 'text-[#575550]'}`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      <div className="p-5 flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs text-[#6B6964]">
            <span className="truncate">
              {book.category} · {book.author}
            </span>
            <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
              <Star className="w-3.5 h-3.5 fill-[#B45309] text-[#B45309]" />
              <span className="font-medium text-[#141413]">{avgRating}</span>
              <span>({bookReviews.length})</span>
            </span>
          </div>

          <button
            type="button"
            onClick={() => onSelect(book)}
            className="text-left block w-full cursor-pointer group-hover:text-[#D1000D] transition-colors"
          >
            <h3 className="font-serif text-lg font-semibold text-[#141413] leading-snug">
              {book.title}
            </h3>
          </button>

          <p className="text-sm text-[#575550] line-clamp-2 leading-relaxed">
            {book.tagline}
          </p>
          {recommendationNote && (
            <p className="text-xs text-[#D1000D] font-medium pt-0.5 line-clamp-2">
              {recommendationNote}
            </p>
          )}
        </div>

        {/* Interactive Format Switcher + Direct Add to Bag */}
        <div className="space-y-3 pt-3 border-t border-[#F1F0EC]">
          <div
            role="group"
            aria-label={`Select format for ${book.title}`}
            className="grid grid-cols-3 gap-1 p-1 bg-[#F1F0EC] rounded-md"
          >
            {FORMATS.map((fmt) => {
              const active = selectedFormat === fmt;
              const FormatIcon = FORMAT_ICONS[fmt];
              return (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setSelectedFormat(fmt)}
                  className={`py-1.5 px-2 text-xs font-medium rounded transition-colors inline-flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap tabular-nums ${
                    active
                      ? 'bg-white text-[#141413] shadow-xs'
                      : 'text-[#575550] hover:text-[#141413]'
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

          <div className="flex items-center justify-between gap-2 text-xs text-[#575550]">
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
            <span className="text-base font-semibold text-[#141413] tabular-nums">
              {formatKES(edition.price)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onSelect(book)}
              className="flex-1 min-h-[42px] px-4 py-2 border border-[#DCD9D0] bg-white hover:bg-[#F1F0EC] text-[#141413] text-xs sm:text-sm font-medium rounded-md transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4" />
              <span>Details</span>
            </button>

            <button
              type="button"
              onClick={handleQuickAdd}
              aria-label={`Add ${book.title} (${edition.label}) to cart`}
              title={`Add ${edition.label} — ${formatKES(edition.price)}`}
              className="w-11 min-h-[42px] bg-[#E4000F] text-white rounded-md hover:bg-[#BE000C] transition-colors inline-flex items-center justify-center cursor-pointer shrink-0"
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
