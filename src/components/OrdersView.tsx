import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  Package,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { formatKES, getBookById } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book, OrderRecord, OrderStatus } from '../types/bookstore';
import { formatLabel } from '../utils/recommendations';
import { BookCard } from './BookCard';
import { BookImage } from './BookImage';

interface OrdersViewProps {
  onBrowseCatalog: () => void;
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
}

const TIMELINE_STEPS: OrderStatus[] = ['Confirmed', 'Packed', 'In Transit', 'Delivered'];

export function OrdersView({
  onBrowseCatalog,
  onSelectBook,
  onOpenCart,
}: OrdersViewProps) {
  const {
    user,
    orders,
    purchaseRecommendations,
    signInWithGoogle,
    advanceOrderStatus,
    cancelOrder,
    showToast,
  } = useStore();
  const [lookupQuery, setLookupQuery] = useState('');

  const filteredOrders = lookupQuery.trim()
    ? orders.filter(
        (o) =>
          o.orderNumber.toLowerCase().includes(lookupQuery.trim().toLowerCase()) ||
          o.trackingNumber.toLowerCase().includes(lookupQuery.trim().toLowerCase())
      )
    : orders;

  const handleDownloadEbook = (bookId: string, title: string, author: string) => {
    const book = getBookById(bookId);
    const content = [
      `ALDER & FOLIO — DRM-FREE DIGITAL EDITION`,
      `========================================`,
      `Title: ${title}`,
      `Author: ${author}`,
      book ? `ISBN-13: ${book.editions.ebook.isbn}` : '',
      '',
      `TABLE OF CONTENTS`,
      ...(book?.tableOfContents || []),
      '',
      `OPENING EXCERPT`,
      book?.excerpt || '',
      '',
      `Thank you for supporting independent publishing.`,
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${bookId}-alder-folio-edition.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`Downloaded digital edition for "${title}"`);
  };

  const renderTimeline = (order: OrderRecord) => {
    if (order.status === 'Cancelled') {
      return (
        <div className="flex items-center gap-2.5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B]">
          <XCircle className="w-4 h-4 text-[#D1000D] shrink-0" />
          <span className="font-medium">Order Cancelled — No shipment will be dispatched.</span>
        </div>
      );
    }

    const activeIdx = TIMELINE_STEPS.indexOf(order.status);

    return (
      <div className="pt-2">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {TIMELINE_STEPS.map((step, idx) => {
            const reached = idx <= activeIdx;
            return (
              <div
                key={step}
                className={`p-3 rounded-xl border ${
                  reached
                    ? 'bg-white border-black/15 shadow-sm'
                    : 'bg-[#F5F5F7] border-black/[0.06] opacity-70'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] font-mono text-[#6E6E73] tabular-nums">
                    0{idx + 1}
                  </span>
                  {reached ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#D1000D]" />
                  ) : (
                    <Package className="w-3.5 h-3.5 text-[#86868B]" />
                  )}
                </div>
                <p
                  className={`text-xs font-semibold ${
                    reached ? 'text-[#1D1D1F]' : 'text-[#6E6E73]'
                  }`}
                >
                  {step}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-10 md:py-14 space-y-8">
      <div className="liquid-glass rounded-2xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs text-[#6E6E73] mb-1">Order History &amp; Dispatch</p>
          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">
            Shipping &amp; Order Tracking
          </h1>
        </div>

        {user && orders.length > 0 && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Filter by AF-XXXXXX or tracking..."
              aria-label="Filter orders by order number or tracking ID"
              className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-sm"
            />
          </div>
        )}
      </div>

      {!user ? (
        <div className="liquid-glass rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <Truck className="w-8 h-8 text-[#D1000D] mx-auto" strokeWidth={1.5} />
          <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
            Sign in to View Your Orders
          </h2>
          <p className="text-sm text-[#515154] max-w-md mx-auto leading-relaxed">
            Access real-time courier tracking numbers, delivery timelines, and your purchased
            DRM-free e-book downloads.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="px-6 py-3 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="liquid-glass rounded-2xl p-10 text-center space-y-4">
          <Package className="w-8 h-8 text-[#6E6E73] mx-auto" strokeWidth={1.5} />
          <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
            {orders.length === 0 ? 'No orders placed yet' : 'No matching orders found'}
          </h2>
          <p className="text-sm text-[#515154] max-w-md mx-auto">
            {orders.length === 0
              ? 'Once you complete an order, its courier tracking timeline and digital editions will appear here.'
              : 'Check your order number (AF-XXXXXX) and try again.'}
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="px-5 py-2.5 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
            >
              Explore Catalog
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-6">
          {filteredOrders.map((order) => {
            const placedDate = new Date(order.createdAtMs).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              year: 'numeric',
            });

            return (
              <article
                key={order.id}
                className="liquid-glass rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-black/[0.08] pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                      <span className="font-mono font-semibold text-sm text-[#1D1D1F] tabular-nums">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Placed {placedDate}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#D1000D]">Status: {order.status}</span>
                    </div>
                    <p className="text-xs text-[#515154]">
                      Carrier: {order.carrier} · Tracking:{' '}
                      <span className="font-mono text-[#1D1D1F] tabular-nums">
                        {order.trackingNumber}
                      </span>{' '}
                      · Est. Arrival: {order.estimatedDelivery}
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p className="text-xs text-[#6E6E73]">
                      Total Paid ·{' '}
                      {order.paymentMethod === 'mpesa'
                        ? `M-Pesa${order.paymentLast4 ? ` (••${order.paymentLast4})` : ''}`
                        : order.paymentMethod === 'card'
                          ? `Card${order.paymentLast4 ? ` ••${order.paymentLast4}` : ''}`
                          : order.paymentMethod === 'express_wallet'
                            ? 'Express Pay'
                            : 'Cash on Delivery'}
                    </p>
                    <p className="text-lg font-semibold text-[#1D1D1F] tabular-nums">
                      {formatKES(order.total)}
                    </p>
                  </div>
                </div>

                {/* Shipping Progress Timeline */}
                {renderTimeline(order)}

                {/* Ordered Books */}
                <div className="divide-y divide-black/[0.06]">
                  {order.items.map((item, idx) => {
                    const catalogBook = getBookById(item.bookId);
                    return (
                    <div
                      key={`${order.id}-${item.bookId}-${item.format}-${idx}`}
                      className="py-3 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <button
                          type="button"
                          disabled={!catalogBook}
                          onClick={() => catalogBook && onSelectBook(catalogBook)}
                          className="w-12 aspect-[3/4] bg-[#F5F5F7] border border-black/[0.08] rounded-lg overflow-hidden shrink-0 cursor-pointer disabled:cursor-default"
                        >
                          <BookImage
                            src={item.coverImage}
                            alt={item.title}
                            className="w-full h-full object-cover"
                          />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            disabled={!catalogBook}
                            onClick={() => catalogBook && onSelectBook(catalogBook)}
                            className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#D1000D] transition-colors truncate block text-left cursor-pointer disabled:cursor-default"
                          >
                            {item.title}
                          </button>
                          <p className="text-xs text-[#6E6E73] tabular-nums">
                            {item.format === 'ebook'
                              ? 'E-Book'
                              : item.format.charAt(0).toUpperCase() + item.format.slice(1)}{' '}
                            × {item.quantity} · {formatKES(item.unitPrice)} each
                          </p>
                        </div>
                      </div>

                      {item.format === 'ebook' && order.status !== 'Cancelled' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleDownloadEbook(item.bookId, item.title, item.author)
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-black/10 bg-[#F5F5F7] text-[#1D1D1F] text-xs font-medium rounded-xl hover:bg-black/[0.06] transition-colors cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 text-[#D1000D]" />
                          <span>Download EPUB/TXT</span>
                        </button>
                      )}
                    </div>
                    );
                  })}
                </div>

                {/* Tracking Actions & Destination */}
                <div className="pt-3 border-t border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-xs text-[#6E6E73]">
                    {order.hasPhysicalItems
                      ? `Shipping to: ${order.customerName}, ${order.shippingAddress.street}, ${order.shippingAddress.city} ${order.shippingAddress.postalCode}`
                      : `Delivered digitally to ${order.customerEmail}`}
                  </div>

                  {order.status !== 'Delivered' && order.status !== 'Cancelled' && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => advanceOrderStatus(order)}
                        className="px-3.5 py-2 bg-[#F5F5F7] border border-black/10 hover:bg-black/[0.06] text-[#1D1D1F] text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Simulate Next Carrier Scan
                      </button>
                      {order.status === 'Confirmed' && (
                        <button
                          type="button"
                          onClick={() => cancelOrder(order)}
                          className="px-3.5 py-2 border border-black/10 hover:border-[#E4000F]/50 hover:text-[#D1000D] text-[#515154] text-xs font-medium rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Cancel Order
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Purchase-Based Recommendations below customer order history */}
      {user && purchaseRecommendations.hasPurchaseHistory && (
        <section
          aria-labelledby="orders-purchase-recommendations"
          className="space-y-6 pt-4"
        >
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#515154] inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#D1000D]" strokeWidth={1.75} />
              <span>
                Based on Your Purchases · Preferred Format:{' '}
                {formatLabel(purchaseRecommendations.preferredFormat)}
              </span>
            </p>
            <h2
              id="orders-purchase-recommendations"
              className="font-serif text-2xl font-semibold text-[#1D1D1F]"
            >
              Recommended Next Editions
            </h2>
            <p className="text-sm text-[#515154] max-w-2xl">
              Selected from the titles in your order history, excluding editions you already own.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {purchaseRecommendations.recommendations.map((rec) => (
              <BookCard
                key={rec.book.id}
                book={rec.book}
                onSelect={onSelectBook}
                onOpenCart={onOpenCart}
                defaultFormat={rec.recommendedFormat}
                recommendationNote={rec.reason}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
