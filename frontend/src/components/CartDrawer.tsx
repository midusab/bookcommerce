import { Download, ShoppingCart, Trash2, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getBookById, getEffectiveKesPrice, getFlashSaleDeal } from '../data/books';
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

export function CartDrawer({ open, onClose, onCheckout, onSelectBook }: CartDrawerProps) {
  const {
    cart,
    orders,
    removeFromCart,
    addToCart,
    selectedCurrency,
    convertKesToSelected,
    formatBookAmount,
    formatAmountInCurrency,
  } = useStore();

  const enrichedItems = cart
    .map((item) => {
      const book = getBookById(item.bookId);
      if (!book) return null;
      const edition = book.editions[item.format];
      const flashDeal = getFlashSaleDeal(book.id, item.format);
      const effectiveKesPrice = getEffectiveKesPrice(book, item.format);
      return { item, book, edition, flashDeal, effectiveKesPrice };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const subtotal =
    selectedCurrency === 'KES'
      ? enrichedItems.reduce((sum, entry) => sum + convertKesToSelected(entry.effectiveKesPrice), 0)
      : Math.round(
          enrichedItems.reduce(
            (sum, entry) => sum + convertKesToSelected(entry.effectiveKesPrice),
            0
          ) * 100
        ) / 100;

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
            aria-label="Reading Bag"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className="fixed inset-y-0 right-0 w-full max-w-md liquid-glass-drawer flex flex-col"
          >
            <div className="px-6 py-4 border-b border-black/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShoppingCart className="w-4 h-4 text-[#1873CC]" />
                <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                  Your Bag ({enrichedItems.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close reading bag"
                className="w-10 h-10 inline-flex items-center justify-center rounded-xl bg-[#F5F5F7] border border-black/10 text-[#1D1D1F] hover:bg-black/[0.06] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Itemized Digital List + Upsells */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              {enrichedItems.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16">
                  <ShoppingCart className="w-10 h-10 text-[#86868B] mb-3" strokeWidth={1.25} />
                  <p className="font-serif text-lg font-medium text-[#1D1D1F] mb-1">
                    Your reading bag is empty
                  </p>
                  <p className="text-sm text-[#6E6E73] max-w-xs">
                    Explore DRM-free EPUB and print-grade PDF editions with instant online access.
                  </p>
                </div>
              ) : (
                <>
                  <div className="divide-y divide-black/[0.08]">
                    {enrichedItems.map(({ item, book, edition, flashDeal, effectiveKesPrice }) => (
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
                                className="font-serif text-base font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors leading-snug truncate text-left cursor-pointer"
                              >
                                {book.title}
                              </button>
                              <button
                                type="button"
                                onClick={() => removeFromCart(item.id)}
                                aria-label={`Remove ${book.title}`}
                                className="p-1.5 text-[#6E6E73] hover:text-[#1873CC] cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <p className="text-xs text-[#6E6E73] mt-0.5 tabular-nums">
                              {edition.label} · {edition.fileSize} · {book.author}
                            </p>
                          </div>

                          <div className="flex items-center justify-between mt-3">
                            <span className="inline-flex items-center gap-1.5 text-xs text-[#1873CC] font-medium">
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {flashDeal
                                  ? `Flash Deal (-${flashDeal.discountPercent}%)`
                                  : `Instant ${edition.label} Access`}
                              </span>
                            </span>

                            <div className="inline-flex items-baseline gap-1.5 tabular-nums">
                              {flashDeal && (
                                <span className="text-xs text-[#6E6E73] line-through">
                                  {formatBookAmount(edition.kesPrice)}
                                </span>
                              )}
                              <span className="text-sm font-semibold text-[#1D1D1F]">
                                {formatBookAmount(effectiveKesPrice)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Quick Cross-Sell inside Cart Drawer */}
                  {upsellBooks.length > 0 && (
                    <div className="mt-6 pt-5 border-t border-black/[0.08] space-y-2">
                      <p className="text-xs font-semibold text-[#515154]">
                        Readers Also Added
                      </p>
                      <div className="divide-y divide-black/[0.06]">
                        {upsellBooks.map(({ book: u, reason, recommendedFormat }) => {
                          const recEdition = u.editions[recommendedFormat];
                          return (
                            <div
                              key={u.id}
                              className="flex items-center gap-3 py-3"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (onSelectBook) {
                                    onClose();
                                    onSelectBook(u);
                                  }
                                }}
                                className="w-10 aspect-[3/4] bg-[#F5F5F7] rounded-lg overflow-hidden shrink-0 cursor-pointer"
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
                                  className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors truncate block text-left w-full cursor-pointer"
                                >
                                  {u.title}
                                </button>
                                <p className="text-xs text-[#6E6E73] truncate tabular-nums">
                                  {reason} · {formatLabel(recommendedFormat)} ·{' '}
                                  {formatBookAmount(getEffectiveKesPrice(u, recommendedFormat))}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => addToCart(u.id, recommendedFormat)}
                                aria-label={`Add ${u.title} ${formatLabel(recommendedFormat)} to bag`}
                                title="Add to Bag"
                                className="w-9 h-9 inline-flex items-center justify-center liquid-cta-blue rounded-xl cursor-pointer shrink-0"
                              >
                                <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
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
                  <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                    <span>Delivery</span>
                    <span>Instant Online Download</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[#515154]">Total ({selectedCurrency})</span>
                    <span className="text-base font-semibold text-[#1D1D1F] tabular-nums">
                      {formatAmountInCurrency(subtotal, selectedCurrency)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCheckout();
                  }}
                  className="w-full py-3.5 px-5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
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
