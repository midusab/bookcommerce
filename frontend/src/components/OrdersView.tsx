import { useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  FileText,
  Headphones,
  Library,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Tablet,
  XCircle,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { formatCurrency, formatKES, getBookById } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book, BookFormat, OrderStatus } from '../types/bookstore';
import { PDF_EXPORT_FEE_KES, type AudioPlanId } from '../utils/pricingEngine';
import { formatLabel } from '../utils/recommendations';
import { AudioPassModal } from './AudioPassModal';
import { BookCard } from './BookCard';
import { BookImage } from './BookImage';
import { WebBookReader } from './WebBookReader';

interface OrdersViewProps {
  onBrowseCatalog: () => void;
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
  onUpgradePdfExport?: (bookId: string) => void;
  onSubscribeAudioPass?: (planId: AudioPlanId) => void;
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
  onUpgradePdfExport,
  onSubscribeAudioPass,
}: OrdersViewProps) {
  const {
    user,
    orders,
    purchaseRecommendations,
    signInWithGoogle,
    authLoading,
    authError,
    downloadPurchasedBook,
    hasPdfExportForBook,
    audioSubscription,
    formatBookAmount,
    pollPaymentStatus,
    showToast,
  } = useStore();

  const [lookupQuery, setLookupQuery] = useState('');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [checkingTxRef, setCheckingTxRef] = useState<string | null>(null);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [activeReaderBook, setActiveReaderBook] = useState<{
    bookId: string;
    title: string;
  } | null>(null);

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
            My Library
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

      {user && (
        <section className="rounded-2xl border border-black/[0.08] bg-gradient-to-r from-[#FFF5F5] to-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#C40007] text-white flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#1D1D1F]">
                {audioSubscription.active
                  ? `${audioSubscription.planName || 'MeLibrary Audio Pass'} Active`
                  : 'Listen Hands-Free with MeLibrary Audio Pass'}
              </p>
              <p className="text-xs text-[#515154]">
                {audioSubscription.active && audioSubscription.expiresAt
                  ? `${audioSubscription.daysRemaining} days remaining (expires ${new Date(audioSubscription.expiresAt).toLocaleDateString()}). Unlimited Read Aloud unlocked in every book.`
                  : `Unlock unlimited Read Aloud, voice selector, variable speed & sleep timer across all your books from ${formatBookAmount(45)}/week.`}
              </p>
            </div>
          </div>
          {onSubscribeAudioPass && (
            <button
              type="button"
              onClick={() => setAudioModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-xl liquid-cta-blue text-xs font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>{audioSubscription.active ? 'Extend Audio Pass' : 'Get Audio Pass'}</span>
            </button>
          )}
        </section>
      )}

      {!user ? (
        <div className="py-12 flex justify-center border-b border-black/[0.08]">
          <div className="w-full max-w-md rounded-2xl bg-white border border-black/[0.08] shadow-[0_14px_34px_-14px_rgba(15,23,42,0.1)] p-6 sm:p-8 text-center space-y-5">
            <div className="w-11 h-11 rounded-xl bg-[#FFF0F0] border border-[#F40009]/20 flex items-center justify-center text-[#C40007] mx-auto">
              <Library className="w-5 h-5" strokeWidth={1.75} />
            </div>

            <div className="space-y-1.5">
              <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
                Sign in to Open Your Library
              </h2>
              <p className="text-sm text-[#515154] leading-relaxed">
                Sign in is required to continue
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-left text-xs text-red-700"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-3 rounded-xl border border-black/[0.12] bg-white hover:bg-[#F5F5F7] active:bg-[#EBEBEF] disabled:opacity-60 disabled:cursor-not-allowed px-4 py-3 text-sm font-medium text-[#1D1D1F] shadow-xs transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009]"
            >
              {authLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#C40007]" />
              ) : (
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              )}
              <span>{authLoading ? 'Signing in...' : 'Continue with Google'}</span>
            </button>
          </div>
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
                  ? `M-Pesa${order.paymentLast4 ? ` (••${order.paymentLast4})` : ''}`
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
                          <span>Verified Payment · Ready to Read in MeLibrary</span>
                        </p>
                      ) : pending ? (
                        <div className="flex flex-wrap items-center gap-3">
                          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#C40007]">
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
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#C40007] hover:underline cursor-pointer disabled:opacity-50"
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
                                className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#C40007] transition-colors truncate block text-left cursor-pointer disabled:cursor-default"
                              >
                                {item.title}
                              </button>
                              <p className="text-xs text-[#515154] truncate">{item.author}</p>
                              <p className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5 tabular-nums">
                                <FormatIcon className="w-3.5 h-3.5 text-[#C40007] shrink-0" />
                                <span>
                                  {formatLabel(item.format)}
                                  {edition ? ` · ${edition.fileSize}` : ''} ·{' '}
                                  {formatCurrency(item.unitPrice, order.currency)}
                                </span>
                              </p>
                            </div>
                          </div>

                          {unlocked && (
                            <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-center">
                              {item.bookId.startsWith('audio_') ? (
                                <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#E8F8EE] border border-[#16A34A]/30 text-[#15803D] text-xs font-semibold">
                                  <Headphones className="w-3.5 h-3.5" />
                                  <span>Audio Pass Activated</span>
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setActiveReaderBook({
                                        bookId: item.bookId,
                                        title: item.title,
                                      })
                                    }
                                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 liquid-cta-blue text-xs font-semibold rounded-xl cursor-pointer whitespace-nowrap"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    <span>Read in MeLibrary</span>
                                  </button>

                                  {hasPdfExportForBook(item.bookId) ? (
                                    <button
                                      type="button"
                                      disabled={isDownloading}
                                      onClick={() =>
                                        void handleDownload(
                                          itemKey,
                                          item.bookId,
                                          'pdf',
                                          item.title,
                                          item.author
                                        )
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#E8F8EE] hover:bg-[#DCFCE7] border border-[#16A34A]/30 text-[#15803D] text-xs font-semibold rounded-xl disabled:opacity-60 cursor-pointer whitespace-nowrap"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>{isDownloading ? 'Exporting...' : 'Export PDF'}</span>
                                    </button>
                                  ) : (
                                    onUpgradePdfExport && (
                                      <button
                                        type="button"
                                        onClick={() => onUpgradePdfExport(item.bookId)}
                                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-[#1D1D1F] text-xs font-medium rounded-xl cursor-pointer whitespace-nowrap"
                                      >
                                        <Lock className="w-3.5 h-3.5 text-[#C40007]" />
                                        <span>Export PDF (+{formatBookAmount(PDF_EXPORT_FEE_KES)})</span>
                                      </button>
                                    )
                                  )}
                                </>
                              )}
                            </div>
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
              <BookOpen className="w-3.5 h-3.5 text-[#C40007]" strokeWidth={1.75} />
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

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5 items-stretch">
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
      {activeReaderBook && (
        <WebBookReader
          bookId={activeReaderBook.bookId}
          bookTitleFallback={activeReaderBook.title}
          onClose={() => setActiveReaderBook(null)}
          onUpgradePdfExport={(bookId) => {
            setActiveReaderBook(null);
            onUpgradePdfExport?.(bookId);
          }}
          onSubscribeAudioPass={(planId) => {
            setActiveReaderBook(null);
            onSubscribeAudioPass?.(planId);
          }}
        />
      )}

      <AudioPassModal
        open={audioModalOpen}
        onClose={() => setAudioModalOpen(false)}
        onSelectPlan={(planId) => {
          setAudioModalOpen(false);
          onSubscribeAudioPass?.(planId);
        }}
      />
    </div>
  );
}
