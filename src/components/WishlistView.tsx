import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { motion } from 'motion/react';
import { formatKES, getBookById } from '../data/books';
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
  const { wishlist, toggleWishlist, addToCart } = useStore();

  const savedBooks = wishlist
    .map((w) => {
      const book = getBookById(w.bookId);
      if (!book) return null;
      return { book, preferredFormat: w.preferredFormat };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-14 space-y-8">
      <div className="border-b border-[#E4E2DC] pb-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6B6964] mb-1">Saved Editions</p>
          <h1 className="font-serif text-3xl font-semibold text-[#141413]">
            Reading Wishlist
          </h1>
        </div>
      </div>

      {savedBooks.length === 0 ? (
        <div className="bg-white border border-[#E4E2DC] rounded-lg p-12 text-center space-y-4">
          <Heart className="w-8 h-8 text-[#9C9990] mx-auto" strokeWidth={1.5} />
          <h2 className="font-serif text-xl font-semibold text-[#141413]">
            Your reading wishlist is empty
          </h2>
          <p className="text-sm text-[#575550] max-w-md mx-auto">
            Save titles as you browse to keep track of editions you plan to collect or read next.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="px-6 py-3 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] cursor-pointer"
          >
            Browse Catalog
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {savedBooks.map(({ book, preferredFormat }, idx) => {
            const edition = book.editions[preferredFormat];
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
                className="group bg-white border border-[#E4E2DC] rounded-lg overflow-hidden flex flex-col transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-[#E4000F]/45 hover:shadow-[0_20px_38px_-12px_rgba(20,20,19,0.16),0_8px_16px_-6px_rgba(228,0,15,0.13)]"
              >
                <button
                  type="button"
                  onClick={() => onSelectBook(book)}
                  className="aspect-[3/4] bg-[#F1F0EC] overflow-hidden cursor-pointer block"
                >
                  <BookImage
                    src={book.coverImage}
                    alt={book.title}
                    title={book.title}
                    author={book.author}
                    className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-500 ease-out"
                  />
                </button>

                <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#6B6964] mb-1">
                      {book.category} · {book.author}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectBook(book)}
                      className="font-serif text-lg font-semibold text-[#141413] hover:text-[#D1000D] text-left cursor-pointer"
                    >
                      {book.title}
                    </button>
                    <p className="text-xs text-[#575550] mt-1 tabular-nums">
                      Preferred: {edition.label} · {formatKES(edition.price)}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#F1F0EC]">
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart(book.id, preferredFormat, 1);
                        onOpenCart();
                      }}
                      aria-label={`Add ${book.title} (${edition.label}) to cart`}
                      title={`Add ${edition.label} to Cart`}
                      className="flex-1 h-10 bg-[#E4000F] text-white rounded-md hover:bg-[#BE000C] inline-flex items-center justify-center cursor-pointer"
                    >
                      <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleWishlist(book.id, preferredFormat)}
                      aria-label={`Remove ${book.title} from wishlist`}
                      title="Remove from Wishlist"
                      className="w-10 h-10 inline-flex items-center justify-center border border-[#DCD9D0] rounded-md text-[#575550] hover:text-[#991B1B] cursor-pointer"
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
