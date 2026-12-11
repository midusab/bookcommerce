import { Heart, ShoppingCart, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { getBookById } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book } from '../types/bookstore';
import { BookImage } from './BookImage';

interface WishlistViewProps {
  onSelectBook: (book: Book) => void;
  onBrowseCatalog: () => void;
  onOpenCart: () => void;
}

export function WishlistView({
  onSelectBook,
  onBrowseCatalog,
  onOpenCart,
}: WishlistViewProps) {
  const { wishlist, toggleWishlist, addToCart, formatBookAmount, getAlgorithmicPriceForBook } =
    useStore();

  const savedBooks = wishlist
    .map((w) => {
      const book = getBookById(w.bookId);
      if (!book) return null;
      return { book, preferredFormat: w.preferredFormat };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-10 md:py-14 space-y-8">
      <div className="liquid-glass rounded-2xl p-6 sm:p-8 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6E6E73] mb-1">Saved Editions</p>
          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">
            Reading Wishlist
          </h1>
        </div>
      </div>

      {savedBooks.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-12 text-center space-y-4">
          <Heart className="w-8 h-8 text-[#6E6E73] mx-auto" strokeWidth={1.5} />
          <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
            Your reading wishlist is empty
          </h2>
          <p className="text-sm text-[#515154] max-w-md mx-auto">
            Save titles as you browse to keep track of editions you plan to collect or read next.
          </p>
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onBrowseCatalog();
            }}
            className="inline-flex items-center justify-center px-6 py-3 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
          >
            Browse Catalog
          </a>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5 items-stretch">
          {savedBooks.map(({ book, preferredFormat }, idx) => {
            const edition = book.editions[preferredFormat];
            const pricing = getAlgorithmicPriceForBook(book, preferredFormat);
            return (
              <motion.article
                key={book.id}
                initial={{ opacity: 0, y: 20, scale: 0.98 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.1 }}
                transition={{
                  duration: 0.42,
                  delay: idx * 0.06,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="group h-full liquid-glass-card rounded-2xl overflow-hidden flex flex-col hover:-translate-y-1.5"
              >
                <a
                  href={`/books/${book.slug}`}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    onSelectBook(book);
                  }}
                  className="aspect-[3/4] bg-[#F5F5F7] overflow-hidden cursor-pointer block shrink-0"
                >
                  <BookImage
                    src={book.coverImage}
                    alt={book.title}
                    title={book.title}
                    author={book.author}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-out"
                  />
                </a>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[11px] text-[#6E6E73] truncate">
                      {book.category} · {book.author}
                    </p>
                    <a
                      href={`/books/${book.slug}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                        e.preventDefault();
                        onSelectBook(book);
                      }}
                      className="font-serif text-base font-semibold text-[#1D1D1F] hover:text-[#1873CC] text-left cursor-pointer line-clamp-2 min-h-[2.5rem] leading-snug block"
                    >
                      {book.title}
                    </a>
                    <div className="flex items-baseline gap-1.5 text-xs text-[#515154] tabular-nums flex-wrap">
                      <span>{edition.label} ·</span>
                      <span className="font-semibold text-[#1D1D1F]">
                        {formatBookAmount(pricing.finalKesPrice)}
                      </span>
                      {pricing.discountPercent > 0 && (
                        <>
                          <span className="text-[#86868B] line-through">
                            {formatBookAmount(pricing.baseKesPrice)}
                          </span>
                          <span className="text-[#1873CC] font-semibold">
                            -{pricing.discountPercent}%
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-center gap-2 pt-2.5 border-t border-black/[0.08]">
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart(book.id, preferredFormat);
                        onOpenCart();
                      }}
                      aria-label={`Add ${book.title} (${edition.label}) to cart`}
                      title={`Add ${edition.label} to Cart`}
                      className="flex-1 h-9 liquid-cta-blue rounded-xl inline-flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer"
                    >
                      <ShoppingCart className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Add</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(book.id, preferredFormat)}
                      aria-label={`Remove ${book.title} from wishlist`}
                      title="Remove from Wishlist"
                      className="w-10 h-10 inline-flex items-center justify-center bg-[#F5F5F7] border border-black/10 rounded-xl text-[#515154] hover:text-[#1873CC] hover:bg-black/[0.06] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
