import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import {
  formatKES,
  FREE_SHIPPING_THRESHOLD_KES,
  getBookById,
  STANDARD_SHIPPING_KES,
} from '../data/books';
import { useStore } from '../context/StoreContext';
import { formatLabel, getCartUpsells } from '../utils/recommendations';
import type { Book } from '../types/bookstore';
import { BookImage } from './BookImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onCheckout: () => void;
  onSelectBook?: (book: Book) => void;
}

const FREE_SHIPPING_THRESHOLD = FREE_SHIPPING_THRESHOLD_KES;

export function CartDrawer({ open, onClose, onCheckout, onSelectBook }: CartDrawerProps) {
  const { cart, orders, updateCartQuantity, removeFromCart, addToCart } = useStore();

  const enrichedItems = cart
    .map((item) => {
      const book = getBookById(item.bookId);
      if (!book) return null;
      const edition = book.editions[item.format];
      return { item, book, edition };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal = enrichedItems.reduce(
    (sum, entry) => sum + entry.edition.price * entry.item.quantity,
    0
  );
  const hasPhysical = enrichedItems.some((e) => e.item.format !== 'ebook');
  const remainingForFreeShipping = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const progressPct = Math.min(100, Math.round((subtotal / FREE_SHIPPING_THRESHOLD) * 100));

  const upsellBooks = getCartUpsells(cart, orders, 2);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 bg-black/25 backdrop-blur-sm"
            onClick={onClose}
            aria-hidden="true"
          />
          <motion.aside
            aria-label="Shopping Bag"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="fixed inset-y-0 right-0 w-full max-w-md liquid-glass-drawer flex flex-col"
          >
        <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#D1000D]" />
            <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
              Your Bag ({cart.reduce((s, c) => s + c.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-[#F5F5F7] border border-black/10 text-[#1D1D1F] hover:bg-black/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Complimentary shipping threshold bar */}
        {enrichedItems.length > 0 && hasPhysical && (
          <div className="px-6 py-3 bg-[#F5F5F7] border-b border-black/[0.08]">
            <p className="text-xs text-[#515154] mb-2 tabular-nums">
              {remainingForFreeShipping === 0
                ? 'Complimentary standard courier shipping unlocked.'
                : `Add ${formatKES(remainingForFreeShipping)} more for complimentary courier shipping.`}
            </p>
            <div className="h-1.5 w-full bg-black/10 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#E4000F] transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Itemized List + Upsells */}
        <div className="flex-1 overflow-y-auto px-6 py-4">
          {enrichedItems.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-[#86868B] mb-3" strokeWidth={1.25} />
              <p className="font-serif text-lg font-medium text-[#1D1D1F] mb-1">
                Your reading bag is empty
              </p>
              <p className="text-sm text-[#6E6E73] max-w-xs">
                Explore hardcover monographs, trade paperbacks, or DRM-free e-books from our catalog.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-black/[0.08]">
                {enrichedItems.map(({ item, book, edition }) => (
                  <div key={item.id} className="py-5 flex gap-4">
                    <button
                      type="button"
                      onClick={() => {
                        if (onSelectBook) {
                          onClose();
                          onSelectBook(book);
                        }
                      }}
                      className="w-20 aspect-[3/4] bg-[#F5F5F7] border border-black/[0.08] rounded-xl overflow-hidden shrink-0 cursor-pointer"
                    >
                      <BookImage
                        src={book.coverImage}
                        alt={book.title}
                        title={book.title}
                        className="w-full h-full object-cover"
                      />
                    </button>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectBook) {
                                onClose();
                                onSelectBook(book);
                              }
                            }}
                            className="font-serif text-base font-semibold text-[#1D1D1F] hover:text-[#D1000D] transition-colors leading-snug truncate text-left cursor-pointer"
                          >
                            {book.title}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            aria-label={`Remove ${book.title}`}
                            className="p-1.5 text-[#6E6E73] hover:text-[#D1000D] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#6E6E73] mt-0.5">
                          {edition.label} · {book.author}
                        </p>
                      </div>

                      <div className="flex items-center justify-between mt-3">
                        {item.format === 'ebook' ? (
                          <span className="text-xs text-[#D1000D] font-medium">
                            Instant Digital Delivery
                          </span>
                        ) : (
                          <div className="inline-flex items-center border border-black/10 bg-[#F5F5F7] rounded-xl">
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                              aria-label="Decrease quantity"
                              className="w-9 h-9 inline-flex items-center justify-center text-[#1D1D1F] hover:bg-black/[0.06] rounded-l-xl cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-medium text-[#1D1D1F] tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                              aria-label="Increase quantity"
                              className="w-9 h-9 inline-flex items-center justify-center text-[#1D1D1F] hover:bg-black/[0.06] rounded-r-xl cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                          {formatKES(edition.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Cross-Sell inside Cart Drawer */}
              {upsellBooks.length > 0 && (
                <div className="mt-6 pt-5 border-t border-black/[0.08] space-y-3">
                  <p className="text-xs font-semibold text-[#515154]">
                    Readers Also Added
                  </p>
                  <div className="space-y-2.5">
                    {upsellBooks.map(({ book: u, reason, recommendedFormat }) => {
                      const recEdition = u.editions[recommendedFormat];
                      return (
                        <div
                          key={u.id}
                          className="flex items-center gap-3 p-2.5 liquid-glass-subtle rounded-xl"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (onSelectBook) {
                                onClose();
                                onSelectBook(u);
                              }
                            }}
                            className="w-10 aspect-[3/4] bg-white border border-black/[0.06] rounded-lg overflow-hidden shrink-0 cursor-pointer"
                          >
                            <BookImage
                              src={u.coverImage}
                              alt={u.title}
                              className="w-full h-full object-cover"
                            />
                          </button>
                          <div className="flex-1 min-w-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (onSelectBook) {
                                  onClose();
                                  onSelectBook(u);
                                }
                              }}
                              className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#D1000D] transition-colors truncate block text-left w-full cursor-pointer"
                            >
                              {u.title}
                            </button>
                            <p className="text-xs text-[#6E6E73] truncate tabular-nums">
                              {reason} · {formatLabel(recommendedFormat)} · {formatKES(recEdition.price)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addToCart(u.id, recommendedFormat, 1)}
                            aria-label={`Add ${u.title} ${formatLabel(recommendedFormat)} to cart`}
                            title="Add to Cart"
                            className="w-9 h-9 inline-flex items-center justify-center liquid-cta-red rounded-xl cursor-pointer shrink-0"
                          >
                            <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer Checkout Action */}
        {enrichedItems.length > 0 && (
          <div className="p-6 border-t border-black/[0.08] bg-[#F5F5F7] space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#515154]">Subtotal</span>
                <span className="text-base font-semibold text-[#1D1D1F] tabular-nums">
                  {formatKES(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                <span>Estimated Shipping</span>
                <span className="tabular-nums">
                  {!hasPhysical || subtotal >= FREE_SHIPPING_THRESHOLD
                    ? 'Complimentary'
                    : formatKES(STANDARD_SHIPPING_KES)}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onCheckout();
              }}
              className="w-full py-3.5 px-5 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </motion.aside>
    </div>
      )}
    </AnimatePresence>
  );
}
