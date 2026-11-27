import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import {
  formatKES,
  FREE_SHIPPING_THRESHOLD_KES,
  getBookById,
  STANDARD_SHIPPING_KES,
} from '../data/books';
import { useStore } from '../context/StoreContext';
import { formatLabel, getCartUpsells } from '../utils/recommendations';
import { BookImage } from './BookImage';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onCheckout: () => void;
}

const FREE_SHIPPING_THRESHOLD = FREE_SHIPPING_THRESHOLD_KES;

export function CartDrawer({ open, onClose, onCheckout }: CartDrawerProps) {
  const { cart, orders, updateCartQuantity, removeFromCart, addToCart } = useStore();

  if (!open) return null;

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
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        aria-label="Shopping Bag"
        className="fixed inset-y-0 right-0 w-full max-w-md bg-[#F9F9F7] border-l border-[#E4E2DC] flex flex-col shadow-xl"
      >
        <div className="px-6 py-4 border-b border-[#E4E2DC] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#D1000D]" />
            <h2 className="font-serif text-xl font-semibold text-[#141413]">
              Your Bag ({cart.reduce((s, c) => s + c.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shopping bag"
            className="w-11 h-11 inline-flex items-center justify-center rounded-md text-[#141413] hover:bg-[#ECEAE4] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Complimentary shipping threshold bar */}
        {enrichedItems.length > 0 && hasPhysical && (
          <div className="px-6 py-3 bg-[#F1F0EC] border-b border-[#E4E2DC]">
            <p className="text-xs text-[#3D3C38] mb-2 tabular-nums">
              {remainingForFreeShipping === 0
                ? 'Complimentary standard courier shipping unlocked.'
                : `Add ${formatKES(remainingForFreeShipping)} more for complimentary courier shipping.`}
            </p>
            <div className="h-1.5 w-full bg-[#DCD9D0] rounded-full overflow-hidden">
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
              <ShoppingBag className="w-10 h-10 text-[#9C9990] mb-3" strokeWidth={1.25} />
              <p className="font-serif text-lg font-medium text-[#141413] mb-1">
                Your reading bag is empty
              </p>
              <p className="text-sm text-[#6B6964] max-w-xs">
                Explore hardcover monographs, trade paperbacks, or DRM-free e-books from our catalog.
              </p>
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#E4E2DC]">
                {enrichedItems.map(({ item, book, edition }) => (
                  <div key={item.id} className="py-5 flex gap-4">
                    <div className="w-20 aspect-[3/4] bg-[#F1F0EC] border border-[#E4E2DC] rounded overflow-hidden shrink-0">
                      <BookImage
                        src={book.coverImage}
                        alt={book.title}
                        title={book.title}
                        className="w-full h-full object-cover"
                      />
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-serif text-base font-semibold text-[#141413] leading-snug truncate">
                            {book.title}
                          </h3>
                          <button
                            type="button"
                            onClick={() => removeFromCart(item.id)}
                            aria-label={`Remove ${book.title}`}
                            className="p-1.5 text-[#6B6964] hover:text-[#991B1B] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                        <p className="text-xs text-[#6B6964] mt-0.5">
                          {edition.label} · {book.author}
                        </p>
                      </div>

                      <div className="flex items-center justify-between mt-3">
                        {item.format === 'ebook' ? (
                          <span className="text-xs text-[#D1000D] font-medium">
                            Instant Digital Delivery
                          </span>
                        ) : (
                          <div className="inline-flex items-center border border-[#DCD9D0] bg-white rounded-md">
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(item.id, item.quantity - 1)}
                              aria-label="Decrease quantity"
                              className="w-9 h-9 inline-flex items-center justify-center text-[#141413] hover:bg-[#F1F0EC] cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="w-8 text-center text-xs font-medium tabular-nums">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartQuantity(item.id, item.quantity + 1)}
                              aria-label="Increase quantity"
                              className="w-9 h-9 inline-flex items-center justify-center text-[#141413] hover:bg-[#F1F0EC] cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}

                        <span className="text-sm font-semibold text-[#141413] tabular-nums">
                          {formatKES(edition.price * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Cross-Sell inside Cart Drawer */}
              {upsellBooks.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[#E4E2DC] space-y-3">
                  <p className="text-xs font-semibold text-[#575550]">
                    Readers Also Added
                  </p>
                  <div className="space-y-2.5">
                    {upsellBooks.map(({ book: u, reason, recommendedFormat }) => {
                      const recEdition = u.editions[recommendedFormat];
                      return (
                        <div
                          key={u.id}
                          className="flex items-center gap-3 p-2.5 bg-white border border-[#E4E2DC] rounded-md"
                        >
                          <div className="w-10 aspect-[3/4] bg-[#F1F0EC] rounded overflow-hidden shrink-0">
                            <BookImage
                              src={u.coverImage}
                              alt={u.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-serif text-sm font-semibold text-[#141413] truncate">
                              {u.title}
                            </p>
                            <p className="text-xs text-[#6B6964] truncate tabular-nums">
                              {reason} · {formatLabel(recommendedFormat)} · {formatKES(recEdition.price)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => addToCart(u.id, recommendedFormat, 1)}
                            aria-label={`Add ${u.title} ${formatLabel(recommendedFormat)} to cart`}
                            title="Add to Cart"
                            className="w-9 h-9 inline-flex items-center justify-center border border-[#DCD9D0] hover:border-[#E4000F] text-[#D1000D] hover:bg-[#FDECEC] rounded cursor-pointer shrink-0"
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
          <div className="p-6 border-t border-[#E4E2DC] bg-white space-y-4">
            <div className="space-y-1.5 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-[#575550]">Subtotal</span>
                <span className="text-base font-semibold text-[#141413] tabular-nums">
                  {formatKES(subtotal)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-[#6B6964]">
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
              className="w-full py-3.5 px-5 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] transition-colors cursor-pointer"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
