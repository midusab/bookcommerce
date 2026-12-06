import { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  FileText,
  RefreshCw,
  Search,
  Tablet,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatCurrency, formatKES, getBookById } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book, BookFormat, OrderStatus } from '../types/bookstore';
import { formatLabel } from '../utils/recommendations';
import { BookCard } from './BookCard';
import { BookImage } from './BookImage';

interface OrdersViewProps {
  onBrowseCatalog: () => void;
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
}

function isOrderUnlocked(status: OrderStatus): boolean {
  return (
    status === 'PAID' ||
    status === 'Completed' ||
    status === 'Confirmed' ||
    status === 'Delivered'
  );
}

function isOrderPending(status: OrderStatus): boolean {
  return status === 'PENDING' || status === 'PROCESSING';
}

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
    downloadPurchasedBook,
    pollPaymentStatus,
    showToast,
  } = useStore();

  const [lookupQuery, setLookupQuery] = useState('');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [checkingTxRef, setCheckingTxRef] = useState<string | null>(null);

  const filteredOrders = lookupQuery.trim()
    ? orders.filter((o) => {
        const q = lookupQuery.trim().toLowerCase();
        if (o.orderNumber.toLowerCase().includes(q)) return true;
        return o.items.some(
          (item) =>
            item.title.toLowerCase().includes(q) ||
            item.author.toLowerCase().includes(q) ||
            item.format.toLowerCase().includes(q)
        );
      })
    : orders;

  const handleDownload = async (
    key: string,
    bookId: string,
    format: BookFormat,
    title: string,
    author: string
  ) => {
    setDownloadingKey(key);
    try {
      await downloadPurchasedBook(bookId, format, title, author);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to authorize download.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleCheckStatus = async (txRef: string) => {
    setCheckingTxRef(txRef);
    try {
      const res = await pollPaymentStatus(txRef);
      if (res.order?.status === 'PAID') {
        showToast(`Payment verified for ${res.order.orderNumber} — downloads unlocked`);
      } else if (res.order?.status === 'FAILED' || res.order?.status === 'CANCELLED') {
        showToast(res.payment?.statusReason || 'Payment was cancelled or declined.');
      } else {
        showToast('Still awaiting provider confirmation.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to check payment status.');
    } finally {
      setCheckingTxRef(null);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 md:py-12 space-y-10">
      <div className="pb-6 border-b border-black/[0.08] flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-[#6E6E73]">
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="hover:text-[#1D1D1F] transition-colors cursor-pointer"
            >
              Catalog
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#86868B]" />
            <span className="text-[#1D1D1F] font-medium">My Library</span>
          </nav>
          <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">
            My Library &amp; Downloads
          </h1>
        </div>

        {user && orders.length > 0 && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Filter by title or ML-XXXXXX..."
              aria-label="Filter your library by book title or order number"
              className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-sm"
            />
          </div>
        )}
      </div>

      {!user ? (
        <div className="py-12 text-center space-y-4 border-b border-black/[0.08]">
          <BookOpen className="w-8 h-8 text-[#1873CC] mx-auto" strokeWidth={1.5} />
          <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
            Sign in to Open Your Library
          </h2>
          <p className="text-sm text-[#515154] max-w-md mx-auto leading-relaxed">
            Access your verified payment receipts and download your DRM-free EPUB and PDF editions
            anytime.
          </p>
          <button
            type="button"
            onClick={signInWithGoogle}
            className="px-6 py-3 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
          >
            Sign in with Google
          </button>
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="py-12 text-center space-y-4 border-b border-black/[0.08]">
          <Download className="w-8 h-8 text-[#6E6E73] mx-auto" strokeWidth={1.5} />
          <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
            {orders.length === 0 ? 'Your library is empty' : 'No matching editions found'}
          </h2>
          <p className="text-sm text-[#515154] max-w-md mx-auto">
            {orders.length === 0
              ? 'Once payment is verified via M-Pesa or Flutterwave, your instant downloads and receipts will appear here.'
              : 'Try searching with a different title, format, or order number.'}
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="px-5 py-2.5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
            >
              Explore Catalog
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-black/[0.08] border-b border-black/[0.08]">
          <AnimatePresence initial={false}>
            {filteredOrders.map((order) => {
              const placedDate = new Date(order.createdAtMs).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
              });
              const unlocked = isOrderUnlocked(order.status);
              const pending = isOrderPending(order.status);

              const paymentLabel =
                order.paymentMethod === 'mpesa'
                  ? `M-Pesa Daraja${order.paymentLast4 ? ` (••${order.paymentLast4})` : ''}`
                  : order.paymentMethod === 'flutterwave_card'
                    ? `Flutterwave Card${order.paymentLast4 ? ` ••${order.paymentLast4}` : ''}`
                    : order.paymentMethod === 'card'
                      ? `Card${order.paymentLast4 ? ` ••${order.paymentLast4}` : ''}`
                      : order.paymentMethod === 'paypal'
                        ? 'PayPal'
                        : 'Express Pay';

              return (
                <motion.article
                  key={order.id}
                  layout
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22 }}
                  className="py-8 first:pt-0 space-y-5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                        <span className="font-mono font-semibold text-sm text-[#1D1D1F] tabular-nums">
                          {order.orderNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">Created {placedDate}</span>
                        <span aria-hidden="true">·</span>
                        <span>Receipt: {order.customerEmail}</span>
                      </div>

                      {unlocked ? (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#166534]">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                          <span>Verified Payment · Instant Downloads Unlocked</span>
                        </p>
                      ) : pending ? (
                        <div className="flex flex-wrap items-center gap-3">
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1873CC]">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              Awaiting Provider Confirmation
                              {order.statusReason ? ` — ${order.statusReason}` : ''}
                            </span>
                          </p>
                          {order.transactionRef && (
                            <button
                              type="button"
                              disabled={checkingTxRef === order.transactionRef}
                              onClick={() => void handleCheckStatus(order.transactionRef!)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#1873CC] hover:underline cursor-pointer disabled:opacity-50"
                            >
                              <RefreshCw
                                className={`w-3 h-3 ${
                                  checkingTxRef === order.transactionRef ? 'animate-spin' : ''
                                }`}
                              />
                              <span>Check Status</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#991B1B]">
                          <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                          <span>
                            {order.status === 'FAILED'
                              ? 'Payment Failed'
                              : order.status === 'EXPIRED'
                                ? 'Quote Expired'
                                : 'Order Cancelled'}
                            {order.statusReason ? ` — ${order.statusReason}` : ''}
                          </span>
                        </p>
                      )}
                    </div>

                    <div className="text-left sm:text-right shrink-0 space-y-0.5">
                      <p className="text-xs text-[#6E6E73]">
                        {paymentLabel}
                        {order.countryCode ? ` · ${order.countryCode}` : ''}
                      </p>
                      <p className="text-lg font-semibold text-[#1D1D1F] tabular-nums">
                        {formatCurrency(order.total, order.currency)}
                      </p>
                      {order.baseSubtotalKes && order.currency !== 'KES' && (
                        <p className="text-[11px] text-[#6E6E73] tabular-nums">
                          Base: {formatKES(order.baseSubtotalKes)}
                          {order.exchangeRate
                            ? ` · Rate 1 KES = ${order.exchangeRate.toFixed(5)} ${order.currency}`
                            : ''}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Digital Editions */}
                  <div className="divide-y divide-black/[0.06]">
                    {order.items.map((item, idx) => {
                      const catalogBook = getBookById(item.bookId);
                      const edition = catalogBook?.editions[item.format];
                      const FormatIcon = item.format === 'pdf' ? FileText : Tablet;
                      const itemKey = `${order.id}-${item.bookId}-${item.format}-${idx}`;
                      const isDownloading = downloadingKey === itemKey;

                      return (
                        <div
                          key={itemKey}
                          className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <button
                              type="button"
                              disabled={!catalogBook}
                              onClick={() => catalogBook && onSelectBook(catalogBook)}
                              className="w-12 aspect-[3/4] bg-[#F5F5F7] rounded-lg overflow-hidden shrink-0 cursor-pointer disabled:cursor-default"
                            >
                              <BookImage
                                src={item.coverImage}
                                alt={item.title}
                                className="w-full h-full object-cover"
                              />
                            </button>
                            <div className="min-w-0 space-y-0.5">
                              <button
                                type="button"
                                disabled={!catalogBook}
                                onClick={() => catalogBook && onSelectBook(catalogBook)}
                                className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors truncate block text-left cursor-pointer disabled:cursor-default"
                              >
                                {item.title}
                              </button>
                              <p className="text-xs text-[#515154] truncate">{item.author}</p>
                              <p className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5 tabular-nums">
                                <FormatIcon className="w-3.5 h-3.5 text-[#1873CC] shrink-0" />
                                <span>
                                  {formatLabel(item.format)}
                                  {edition ? ` · ${edition.fileSize}` : ''} ·{' '}
                                  {formatCurrency(item.unitPrice, order.currency)}
                                </span>
                              </p>
                            </div>
                          </div>

                          {unlocked && (
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={() =>
                                void handleDownload(
                                  itemKey,
                                  item.bookId,
                                  item.format,
                                  item.title,
                                  item.author
                                )
                              }
                              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 liquid-cta-blue text-xs font-medium rounded-xl disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap self-start sm:self-center"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>
                                {isDownloading
                                  ? 'Authorizing...'
                                  : `Download ${item.format.toUpperCase()}`}
                              </span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </motion.article>
              );
            })}
          </AnimatePresence>
        </div>
      )}

      {/* Purchase-Based Recommendations below digital library */}
      {user && purchaseRecommendations.hasPurchaseHistory && (
        <section
          aria-labelledby="orders-purchase-recommendations"
          className="space-y-6 pt-2"
        >
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#515154] inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#1873CC]" strokeWidth={1.75} />
              <span>
                Based on Your Library · Preferred Format:{' '}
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
              Selected from the titles in your library, excluding editions you already own.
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
