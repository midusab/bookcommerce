import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Headphones,
  LayoutGrid,
  Library,
  List,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { getBookById } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book, BookFormat, OrderStatus } from '../types/bookstore';
import { PDF_EXPORT_FEE_KES, type AudioPlanId } from '../utils/pricingEngine';
import {
  formatReadingDuration,
  loadReaderBookData,
  type ReaderBookData,
} from '../utils/readerStorage';
import { formatLabel } from '../utils/recommendations';
import { AudioPassModal } from './AudioPassModal';
import { BookImage } from './BookImage';
import { RecommendationCard } from './RecommendationCard';
import { WebBookReader } from './WebBookReader';

interface OrdersViewProps {
  onBrowseCatalog: () => void;
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
  onUpgradePdfExport?: (bookId: string) => void;
  onSubscribeAudioPass?: (planId: AudioPlanId) => void;
}

type ShelfFilter = 'all' | 'reading' | 'unread' | 'finished';
type ShelfViewMode = 'shelf' | 'list';

interface LibraryBookItem {
  bookId: string;
  title: string;
  author: string;
  coverImage: string;
  category: string;
  totalPages: number;
  catalogBook?: Book;
  addedAtMs: number;
  pdfUnlocked: boolean;
  readerData: ReaderBookData;
  progressPct: number;
  readingStatus: 'reading' | 'unread' | 'finished';
  lastActivityMs: number;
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
  const [shelfFilter, setShelfFilter] = useState<ShelfFilter>('all');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [viewMode, setViewMode] = useState<ShelfViewMode>('shelf');
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [checkingTxRef, setCheckingTxRef] = useState<string | null>(null);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [readerRefreshTick, setReaderRefreshTick] = useState(0);
  const [activeReaderBook, setActiveReaderBook] = useState<{
    bookId: string;
    title: string;
  } | null>(null);

  // Build deduplicated personal bookshelf from all unlocked orders
  const libraryBooks = useMemo<LibraryBookItem[]>(() => {
    void readerRefreshTick; // Re-read progress whenever WebBookReader closes
    const byId = new Map<string, LibraryBookItem>();

    for (const order of orders) {
      if (!isOrderUnlocked(order.status)) continue;
      for (const item of order.items) {
        if (!item.bookId || item.bookId.startsWith('audio_')) continue;
        const existing = byId.get(item.bookId);
        const catalogBook = getBookById(item.bookId);
        const totalPages = Math.max(1, catalogBook?.pages || 240);
        const readerData = loadReaderBookData(item.bookId);
        const hasStarted =
          readerData.totalSecondsRead > 0 ||
          readerData.lastPage > 1 ||
          readerData.pagesRead.length > 1;
        const rawPct = hasStarted
          ? Math.min(100, Math.round((readerData.lastPage / totalPages) * 100))
          : 0;
        const readingStatus: LibraryBookItem['readingStatus'] =
          rawPct >= 98 ? 'finished' : hasStarted ? 'reading' : 'unread';
        const parsedUpdated = Date.parse(readerData.updatedAt || '');
        const lastActivityMs = hasStarted && Number.isFinite(parsedUpdated)
          ? Math.max(parsedUpdated, order.createdAtMs)
          : order.createdAtMs;

        if (!existing) {
          byId.set(item.bookId, {
            bookId: item.bookId,
            title: catalogBook?.title || item.title,
            author: catalogBook?.author || item.author,
            coverImage: catalogBook?.coverImage || item.coverImage,
            category: catalogBook?.category || 'Library',
            totalPages,
            catalogBook,
            addedAtMs: order.createdAtMs,
            pdfUnlocked: hasPdfExportForBook(item.bookId),
            readerData,
            progressPct: rawPct,
            readingStatus,
            lastActivityMs,
          });
        } else {
          existing.pdfUnlocked = existing.pdfUnlocked || hasPdfExportForBook(item.bookId);
          existing.addedAtMs = Math.max(existing.addedAtMs, order.createdAtMs);
        }
      }
    }

    return Array.from(byId.values()).sort((a, b) => b.lastActivityMs - a.lastActivityMs);
  }, [orders, hasPdfExportForBook, readerRefreshTick]);

  // Pending payments (kept separate from the clean bookshelf)
  const pendingOrders = useMemo(
    () => orders.filter((o) => isOrderPending(o.status)),
    [orders]
  );

  // Genres present in the user's library
  const ownedGenres = useMemo(() => {
    const set = new Set<string>();
    for (const b of libraryBooks) {
      if (b.category) set.add(b.category);
    }
    return ['All', ...Array.from(set).sort()];
  }, [libraryBooks]);

  // Spotlight "Continue Reading" book (most recently active in-progress book, or newest book)
  const continueReadingBook = useMemo(() => {
    if (libraryBooks.length === 0) return null;
    const inProgress = libraryBooks.find((b) => b.readingStatus === 'reading');
    return inProgress || libraryBooks[0];
  }, [libraryBooks]);

  // Aggregate personal reading stats
  const libraryStats = useMemo(() => {
    let readingCount = 0;
    let finishedCount = 0;
    let bookmarksCount = 0;
    let notesCount = 0;
    for (const b of libraryBooks) {
      if (b.readingStatus === 'reading') readingCount += 1;
      if (b.readingStatus === 'finished') finishedCount += 1;
      bookmarksCount += b.readerData.bookmarks.length;
      notesCount += b.readerData.notes.length;
    }
    return {
      total: libraryBooks.length,
      readingCount,
      finishedCount,
      bookmarksCount,
      notesCount,
    };
  }, [libraryBooks]);

  // Apply search, shelf status tab, and genre filters
  const filteredBooks = useMemo(() => {
    const q = lookupQuery.trim().toLowerCase();
    return libraryBooks.filter((b) => {
      if (shelfFilter !== 'all' && b.readingStatus !== shelfFilter) return false;
      if (selectedGenre !== 'All' && b.category !== selectedGenre) return false;
      if (q) {
        return (
          b.title.toLowerCase().includes(q) ||
          b.author.toLowerCase().includes(q) ||
          b.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [libraryBooks, shelfFilter, selectedGenre, lookupQuery]);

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
      showToast(err instanceof Error ? err.message : 'Unable to export PDF.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleCheckStatus = async (txRef: string) => {
    setCheckingTxRef(txRef);
    try {
      const res = await pollPaymentStatus(txRef);
      if (res.order?.status === 'PAID') {
        showToast('Payment confirmed — added to your library!');
      } else if (res.order?.status === 'FAILED' || res.order?.status === 'CANCELLED') {
        showToast(res.payment?.statusReason || 'Payment was cancelled or declined.');
      } else {
        showToast('Still awaiting payment confirmation.');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to check payment status.');
    } finally {
      setCheckingTxRef(null);
    }
  };

  const openBookInReader = (book: LibraryBookItem) => {
    setActiveReaderBook({ bookId: book.bookId, title: book.title });
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 md:py-10 space-y-8">
      {/* Library Top Header */}
      <div className="pb-6 border-b border-black/[0.08] flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-2">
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

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1D1D1F]">
              My Library
            </h1>
            {user && libraryBooks.length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-[#F5F5F7] border border-black/[0.08] text-xs font-medium text-[#515154] tabular-nums">
                {libraryStats.total} {libraryStats.total === 1 ? 'book' : 'books'}
              </span>
            )}
          </div>

          {user && libraryBooks.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#6E6E73] tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#C40007]" />
                <span>{libraryStats.readingCount} currently reading</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                <span>{libraryStats.finishedCount} finished</span>
              </span>
              {(libraryStats.bookmarksCount > 0 || libraryStats.notesCount > 0) && (
                <span className="inline-flex items-center gap-1.5">
                  <Bookmark className="w-3.5 h-3.5 text-amber-500" />
                  <span>
                    {libraryStats.bookmarksCount} bookmarks · {libraryStats.notesCount} notes
                  </span>
                </span>
              )}
            </div>
          )}
        </div>

        {user && (
          <div className="flex flex-wrap items-center gap-2.5">
            {libraryBooks.length > 0 && (
              <div className="relative flex-1 sm:flex-none sm:w-64">
                <Search className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Search your books..."
                  aria-label="Search your books by title or author"
                  className="w-full pl-10 pr-4 py-2.5 liquid-glass-input rounded-xl text-sm"
                />
              </div>
            )}

            {onSubscribeAudioPass && (
              <button
                type="button"
                onClick={() => setAudioModalOpen(true)}
                className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap transition-colors ${
                  audioSubscription.active
                    ? 'bg-[#E8F8EE] border border-[#16A34A]/30 text-[#15803D]'
                    : 'bg-[#FFF5F5] border border-[#C40007]/25 text-[#C40007] hover:bg-[#FFF0F0]'
                }`}
              >
                <Headphones className="w-4 h-4 shrink-0" />
                <span>
                  {audioSubscription.active
                    ? `Audio · ${audioSubscription.daysRemaining}d left`
                    : 'Get Audio'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Discreet Pending Payment Strip (only visible if an M-Pesa/Card payment is awaiting confirmation) */}
      {user && pendingOrders.length > 0 && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-[#1D1D1F]">
            <Clock className="w-4 h-4 text-amber-500 shrink-0" />
            <span>
              <strong>{pendingOrders.length}</strong>{' '}
              {pendingOrders.length === 1 ? 'book purchase is' : 'book purchases are'} waiting for
              payment confirmation.
            </span>
          </div>
          {pendingOrders[0]?.transactionRef && (
            <button
              type="button"
              disabled={checkingTxRef === pendingOrders[0].transactionRef}
              onClick={() => void handleCheckStatus(pendingOrders[0].transactionRef!)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-black/10 text-xs font-semibold text-[#C40007] hover:bg-[#F5F5F7] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${
                  checkingTxRef === pendingOrders[0].transactionRef ? 'animate-spin' : ''
                }`}
              />
              <span>Check Status</span>
            </button>
          )}
        </div>
      )}

      {/* Main Library Content */}
      {!user ? (
        <div className="py-12 flex justify-center border-b border-black/[0.08]">
          <div className="w-full max-w-md rounded-2xl bg-white border border-black/[0.08] shadow-[0_14px_34px_-14px_rgba(15,23,42,0.1)] p-6 sm:p-8 text-center space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-[#FFF0F0] border border-[#F40009]/20 flex items-center justify-center text-[#C40007] mx-auto">
              <Library className="w-6 h-6" strokeWidth={1.75} />
            </div>

            <div className="space-y-1.5">
              <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
                Open Your Personal Library
              </h2>
              <p className="text-sm text-[#515154] leading-relaxed">
                Sign in with Google to access your bookshelf, reading progress, bookmarks, and notes
                across every device.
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
      ) : libraryBooks.length === 0 ? (
        <div className="py-16 text-center space-y-4 rounded-3xl border border-black/[0.08] bg-[#F5F5F7] px-6">
          <div className="w-14 h-14 rounded-2xl bg-white border border-black/[0.08] flex items-center justify-center text-[#C40007] mx-auto shadow-xs">
            <BookOpen className="w-7 h-7" strokeWidth={1.6} />
          </div>
          <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
            Your bookshelf is ready for its first book
          </h2>
          <p className="text-sm text-[#515154] max-w-md mx-auto">
            Every book you unlock appears right here on your personal shelf with reading progress,
            bookmarks, notes, and hands-free audio.
          </p>
          <button
            type="button"
            onClick={onBrowseCatalog}
            className="px-6 py-3 liquid-cta-blue text-sm font-semibold rounded-xl cursor-pointer"
          >
            Browse Books
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {/* Your Reading Desk Spotlight (Pure White Architectural Surface + Brass Plaque) */}
          {continueReadingBook && !lookupQuery.trim() && shelfFilter === 'all' && selectedGenre === 'All' && (
            <section
              aria-label="Your reading desk"
              className="rounded-3xl border border-black/[0.08] bg-white p-5 sm:p-7 shadow-[0_18px_40px_-20px_rgba(30,20,10,0.14)] space-y-5"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
                {/* Realistic Book Cover with Spine & Ribbon */}
                <button
                  type="button"
                  onClick={() => openBookInReader(continueReadingBook)}
                  className="relative w-32 sm:w-36 aspect-[3/4] overflow-hidden shrink-0 group cursor-pointer library-book-cover"
                >
                  <div aria-hidden="true" className="library-book-spine" />
                  {continueReadingBook.readingStatus === 'reading' && (
                    <span
                      aria-hidden="true"
                      className="library-ribbon-bookmark absolute top-0 right-3 z-10"
                    />
                  )}
                  <BookImage
                    src={continueReadingBook.coverImage}
                    alt={continueReadingBook.title}
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>

                <div className="flex-1 min-w-0 space-y-4 w-full">
                  <div className="space-y-1.5">
                    <span className="library-brass-plaque">
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {continueReadingBook.readingStatus === 'reading'
                          ? 'Your Reading Desk · Continue Reading'
                          : continueReadingBook.readingStatus === 'finished'
                            ? 'Your Reading Desk · Read Again'
                            : 'Your Reading Desk · Up Next'}
                      </span>
                    </span>
                    <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1D1D1F] leading-tight">
                      {continueReadingBook.title}
                    </h2>
                    <p className="text-sm text-[#515154]">
                      by {continueReadingBook.author} · {continueReadingBook.category}
                    </p>
                  </div>

                  {/* Reading Progress Bar */}
                  <div className="space-y-1.5 max-w-lg">
                    <div className="flex items-center justify-between text-xs text-[#6E6E73] tabular-nums">
                      <span>
                        {continueReadingBook.progressPct > 0
                          ? `Page ${continueReadingBook.readerData.lastPage} of ${continueReadingBook.totalPages}`
                          : `${continueReadingBook.totalPages} pages · Ready to begin`}
                      </span>
                      <span className="font-semibold text-[#1D1D1F]">
                        {continueReadingBook.progressPct}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-black/[0.08] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#C40007] transition-all duration-300"
                        style={{ width: `${Math.max(continueReadingBook.progressPct, 2)}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6E6E73] pt-0.5 tabular-nums">
                      {continueReadingBook.readerData.totalSecondsRead > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          <span>
                            {formatReadingDuration(continueReadingBook.readerData.totalSecondsRead)}{' '}
                            read
                          </span>
                        </span>
                      )}
                      {continueReadingBook.readerData.bookmarks.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <Bookmark className="w-3 h-3 text-amber-500" />
                          <span>{continueReadingBook.readerData.bookmarks.length} bookmarks</span>
                        </span>
                      )}
                      {continueReadingBook.readerData.notes.length > 0 && (
                        <span className="inline-flex items-center gap-1">
                          <StickyNote className="w-3 h-3 text-[#C40007]" />
                          <span>{continueReadingBook.readerData.notes.length} notes</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => openBookInReader(continueReadingBook)}
                      className="min-h-[44px] px-5 py-2.5 liquid-cta-blue text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                    >
                      <BookOpen className="w-4 h-4" />
                      <span>
                        {continueReadingBook.readingStatus === 'reading'
                          ? 'Continue Reading'
                          : 'Read in MeLibrary'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (audioSubscription.active) {
                          openBookInReader(continueReadingBook);
                        } else {
                          setAudioModalOpen(true);
                        }
                      }}
                      className="min-h-[44px] px-4 py-2.5 bg-white hover:bg-[#F5F5F7] border border-black/10 text-[#1D1D1F] text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Headphones className="w-4 h-4 text-[#C40007]" />
                      <span>Listen</span>
                    </button>

                    {continueReadingBook.pdfUnlocked ? (
                      <button
                        type="button"
                        disabled={downloadingKey === `hero-${continueReadingBook.bookId}`}
                        onClick={() =>
                          void handleDownload(
                            `hero-${continueReadingBook.bookId}`,
                            continueReadingBook.bookId,
                            'pdf',
                            continueReadingBook.title,
                            continueReadingBook.author
                          )
                        }
                        className="min-h-[44px] px-4 py-2.5 bg-[#E8F8EE] hover:bg-[#DCFCE7] border border-[#16A34A]/30 text-[#15803D] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>
                          {downloadingKey === `hero-${continueReadingBook.bookId}`
                            ? 'Exporting...'
                            : 'Export PDF'}
                        </span>
                      </button>
                    ) : (
                      onUpgradePdfExport && (
                        <button
                          type="button"
                          onClick={() => onUpgradePdfExport(continueReadingBook.bookId)}
                          className="min-h-[44px] px-4 py-2.5 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-[#1D1D1F] text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5 text-[#C40007]" />
                          <span>Export PDF (+{formatBookAmount(PDF_EXPORT_FEE_KES)})</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Shelf Controls: Reading Status Tabs + Genre Filter + Grid/List Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-black/[0.08]">
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'all', label: 'All Books', count: libraryStats.total },
                  { id: 'reading', label: 'Reading', count: libraryStats.readingCount },
                  {
                    id: 'unread',
                    label: 'Not Started',
                    count: libraryStats.total - libraryStats.readingCount - libraryStats.finishedCount,
                  },
                  { id: 'finished', label: 'Finished', count: libraryStats.finishedCount },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setShelfFilter(tab.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    shelfFilter === tab.id
                      ? 'liquid-cta-blue'
                      : 'bg-[#F5F5F7] text-[#515154] hover:bg-[#EBEBEF] hover:text-[#1D1D1F]'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="opacity-80 tabular-nums">{tab.count}</span>
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {ownedGenres.length > 2 && (
                <select
                  aria-label="Filter shelf by genre"
                  value={selectedGenre}
                  onChange={(e) => setSelectedGenre(e.target.value)}
                  className="h-9 px-3 liquid-glass-input rounded-xl text-xs font-medium cursor-pointer"
                >
                  {ownedGenres.map((genre) => (
                    <option key={genre} value={genre}>
                      {genre === 'All' ? 'All Shelves' : genre}
                    </option>
                  ))}
                </select>
              )}

              <div
                className="inline-flex items-center p-0.5 rounded-xl bg-[#F5F5F7] border border-black/[0.08]"
                role="group"
                aria-label="Shelf layout"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('shelf')}
                  aria-label="Bookshelf grid view"
                  title="Bookshelf view"
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'shelf'
                      ? 'bg-white text-[#C40007] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-label="Reading list view"
                  title="List view"
                  className={`w-8 h-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white text-[#C40007] shadow-xs'
                      : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* Filtered Bookshelf */}
          {filteredBooks.length === 0 ? (
            <div className="py-12 text-center space-y-2 rounded-2xl border border-black/[0.08] bg-[#F5F5F7]">
              <p className="font-serif text-lg font-semibold text-[#1D1D1F]">
                No books on this shelf
              </p>
              <p className="text-xs text-[#515154]">
                Try clearing your search or switching back to All Books.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLookupQuery('');
                  setShelfFilter('all');
                  setSelectedGenre('All');
                }}
                className="mt-2 px-4 py-2 rounded-xl bg-white border border-black/10 text-xs font-semibold text-[#C40007] cursor-pointer"
              >
                Show All Books
              </button>
            </div>
          ) : viewMode === 'shelf' ? (
            /* Visual Bookshelf Grid */
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-8">
              <AnimatePresence initial={false}>
                {filteredBooks.map((book) => {
                  const dlKey = `shelf-${book.bookId}`;
                  const isDownloading = downloadingKey === dlKey;

                  return (
                    <motion.article
                      key={book.bookId}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.96 }}
                      transition={{ duration: 0.22 }}
                      className="flex flex-col group"
                    >
                      {/* Standing Physical Book on Oak Shelf */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => openBookInReader(book)}
                          aria-label={`Read ${book.title}`}
                          className="relative block w-full aspect-[3/4] overflow-hidden bg-[#F5F5F7] transition-transform duration-300 group-hover:-translate-y-2 cursor-pointer library-book-cover"
                        >
                          <div aria-hidden="true" className="library-book-spine" />

                          {/* Silk Ribbon Bookmark for Books Currently Being Read */}
                          {book.readingStatus === 'reading' && (
                            <span
                              aria-hidden="true"
                              className="library-ribbon-bookmark absolute top-0 right-3 z-10"
                            />
                          )}

                          <BookImage
                            src={book.coverImage}
                            alt={book.title}
                            className="w-full h-full object-cover"
                          />

                          {/* Top Status Pill */}
                          <div className="absolute top-2.5 left-3.5 right-2.5 z-10 flex items-center justify-between gap-1 pointer-events-none">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold backdrop-blur-md shadow-xs ${
                                book.readingStatus === 'finished'
                                  ? 'bg-[#15803D]/90 text-white'
                                  : book.readingStatus === 'reading'
                                    ? 'bg-black/75 text-white tabular-nums'
                                    : 'bg-white/90 text-[#1D1D1F]'
                              }`}
                            >
                              {book.readingStatus === 'finished'
                                ? 'Finished'
                                : book.readingStatus === 'reading'
                                  ? `${book.progressPct}%`
                                  : 'New'}
                            </span>

                            {book.pdfUnlocked && (
                              <span className="px-1.5 py-0.5 rounded-md bg-[#15803D]/90 text-white text-[9px] font-semibold backdrop-blur-md">
                                PDF
                              </span>
                            )}
                          </div>

                          {/* Bottom Progress Bar on Cover */}
                          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-black/30 z-10">
                            <div
                              className="h-full bg-[#F40009] transition-all duration-300"
                              style={{ width: `${book.progressPct}%` }}
                            />
                          </div>
                        </button>

                        {/* Real Warm Oak Wooden Shelf Plank */}
                        <div
                          aria-hidden="true"
                          className="library-shelf-plank -mx-2.5 mt-2"
                        />
                      </div>

                      {/* Title, Author & Quick Shelf Actions */}
                      <div className="pt-2 flex-1 flex flex-col justify-between gap-2.5">
                        <div className="min-w-0 space-y-0.5">
                          <button
                            type="button"
                            onClick={() => openBookInReader(book)}
                            className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#C40007] transition-colors line-clamp-2 text-left leading-snug cursor-pointer"
                          >
                            {book.title}
                          </button>
                          <p className="text-xs text-[#6E6E73] truncate">{book.author}</p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openBookInReader(book)}
                            className="flex-1 min-h-[36px] px-3 py-1.5 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <BookOpen className="w-3.5 h-3.5 shrink-0" />
                            <span>{book.readingStatus === 'reading' ? 'Resume' : 'Read'}</span>
                          </button>

                          {book.pdfUnlocked ? (
                            <button
                              type="button"
                              disabled={isDownloading}
                              onClick={() =>
                                void handleDownload(
                                  dlKey,
                                  book.bookId,
                                  'pdf',
                                  book.title,
                                  book.author
                                )
                              }
                              aria-label={`Export ${book.title} as PDF`}
                              title="Export PDF"
                              className="w-9 h-9 rounded-xl bg-[#E8F8EE] hover:bg-[#DCFCE7] border border-[#16A34A]/30 text-[#15803D] inline-flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-50"
                            >
                              {isDownloading ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            onUpgradePdfExport && (
                              <button
                                type="button"
                                onClick={() => onUpgradePdfExport(book.bookId)}
                                aria-label={`Unlock PDF Export for ${book.title}`}
                                title={`Unlock PDF Export (+${formatBookAmount(PDF_EXPORT_FEE_KES)})`}
                                className="w-9 h-9 rounded-xl bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-[#515154] inline-flex items-center justify-center shrink-0 cursor-pointer"
                              >
                                <Lock className="w-3.5 h-3.5 text-[#C40007]" />
                              </button>
                            )
                          )}
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </AnimatePresence>
            </div>
          ) : (
            /* Clean Reading List View */
            <div className="rounded-2xl border border-black/[0.08] bg-white divide-y divide-black/[0.06] overflow-hidden">
              {filteredBooks.map((book) => {
                const dlKey = `list-${book.bookId}`;
                const isDownloading = downloadingKey === dlKey;

                return (
                  <div
                    key={book.bookId}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FAFAFC] transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => openBookInReader(book)}
                        className="relative w-12 aspect-[3/4] rounded-lg overflow-hidden bg-[#F5F5F7] shadow-xs shrink-0 cursor-pointer"
                      >
                        <BookImage
                          src={book.coverImage}
                          alt={book.title}
                          className="w-full h-full object-cover"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-y-0 left-0 w-1.5 bg-gradient-to-r from-black/30 to-transparent"
                        />
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => openBookInReader(book)}
                            className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#C40007] truncate text-left cursor-pointer"
                          >
                            {book.title}
                          </button>
                          <span className="hidden sm:inline-block px-2 py-0.5 rounded-full bg-[#F5F5F7] text-[10px] font-medium text-[#6E6E73] shrink-0">
                            {book.category}
                          </span>
                        </div>
                        <p className="text-xs text-[#515154] truncate">{book.author}</p>

                        <div className="flex items-center gap-3 max-w-xs">
                          <div className="flex-1 h-1.5 rounded-full bg-black/[0.08] overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[#C40007]"
                              style={{ width: `${book.progressPct}%` }}
                            />
                          </div>
                          <span className="text-[11px] text-[#6E6E73] tabular-nums shrink-0">
                            {book.progressPct > 0
                              ? `Page ${book.readerData.lastPage}/${book.totalPages} (${book.progressPct}%)`
                              : 'Not started'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openBookInReader(book)}
                        className="px-4 py-2 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        <span>Read in MeLibrary</span>
                      </button>

                      {book.pdfUnlocked ? (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() =>
                            void handleDownload(
                              dlKey,
                              book.bookId,
                              'pdf',
                              book.title,
                              book.author
                            )
                          }
                          className="px-3.5 py-2 bg-[#E8F8EE] hover:bg-[#DCFCE7] border border-[#16A34A]/30 text-[#15803D] text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{isDownloading ? 'Exporting...' : 'Export PDF'}</span>
                        </button>
                      ) : (
                        onUpgradePdfExport && (
                          <button
                            type="button"
                            onClick={() => onUpgradePdfExport(book.bookId)}
                            className="px-3.5 py-2 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-[#1D1D1F] text-xs font-medium rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Lock className="w-3.5 h-3.5 text-[#C40007]" />
                            <span>Export PDF (+{formatBookAmount(PDF_EXPORT_FEE_KES)})</span>
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Discover More Shelf below Personal Library */}
      {user && purchaseRecommendations.hasPurchaseHistory && (
        <section
          aria-labelledby="orders-purchase-recommendations"
          className="space-y-5 pt-4 border-t border-black/[0.08]"
        >
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#515154] inline-flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-[#C40007]" strokeWidth={1.75} />
              <span>
                Picked for Your Shelf · Preferred Format:{' '}
                {formatLabel(purchaseRecommendations.preferredFormat)}
              </span>
            </p>
            <h2
              id="orders-purchase-recommendations"
              className="font-serif text-2xl font-semibold text-[#1D1D1F]"
            >
              Add to Your Library
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {purchaseRecommendations.recommendations.slice(0, 4).map((rec, idx) => (
              <RecommendationCard
                key={rec.book.id}
                book={rec.book}
                reason={rec.reason}
                defaultFormat={rec.recommendedFormat}
                rank={idx + 1}
                variant="horizontal"
                onSelect={onSelectBook}
                onOpenCart={onOpenCart}
              />
            ))}
          </div>
        </section>
      )}

      {activeReaderBook && (
        <WebBookReader
          bookId={activeReaderBook.bookId}
          bookTitleFallback={activeReaderBook.title}
          onClose={() => {
            setActiveReaderBook(null);
            setReaderRefreshTick((t) => t + 1);
          }}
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
