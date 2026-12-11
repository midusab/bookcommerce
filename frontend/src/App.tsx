import { lazy, Suspense, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Feather,
  FileText,
  Flame,
  Landmark,
  Layers,
  Leaf,
  Mail,
  Search,
  Sparkles,
  Tablet,
  TrendingUp,
  Utensils,
  X,
} from 'lucide-react';
import { BasedOnReading } from './components/BasedOnReading';
import { BookCard } from './components/BookCard';
import { CartDrawer } from './components/CartDrawer';
import { LegalPolicyModal } from './components/LegalPolicyModal';
import {
  hasCompletedOnboardingTour,
  markOnboardingTourCompleted,
  OnboardingTour,
} from './components/OnboardingTour';
import { SignInModal } from './components/SignInModal';
import {
  isFirstTimeSiteVisitor,
  markGuestWelcomeSeen,
  shouldShowGuestWelcome,
  WelcomeModal,
} from './components/WelcomeModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FlashSaleSection } from './components/FlashSaleSection';
import { HeroShowcase } from './components/HeroShowcase';
import { Navbar, type ActiveView } from './components/Navbar';
import { StoreProvider, useStore } from './context/StoreContext';
import {
  BOOKS,
} from './data/books';
import type { Book, BookCategory, BookFormat, CurrencyCode } from './types/bookstore';
import type { AudioPlanId } from './utils/pricingEngine';
import { searchBooks } from './utils/search';
import { applyPageSeo } from './utils/seo';
import { validateEmail } from './utils/validation';

const LazyAdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const LazyAccountView = lazy(() =>
  import('./components/AccountView').then((m) => ({ default: m.AccountView }))
);
const LazyBookDetailView = lazy(() =>
  import('./components/BookDetailView').then((m) => ({ default: m.BookDetailView }))
);
const LazyCheckoutPage = lazy(() =>
  import('./components/checkout/CheckoutPage').then((m) => ({ default: m.CheckoutPage }))
);
const LazyOrdersView = lazy(() =>
  import('./components/OrdersView').then((m) => ({ default: m.OrdersView }))
);
const LazyWishlistView = lazy(() =>
  import('./components/WishlistView').then((m) => ({ default: m.WishlistView }))
);

type SortOption = 'featured' | 'price-asc' | 'price-desc';
type CollectionFilter = BookCategory | 'All' | 'Trending' | 'New Additions' | 'Recommended';

const BOOKS_PER_PAGE = 5;

const CATEGORY_ICONS: Record<BookCategory, typeof BookOpen> = {
  Fiction: Feather,
  Architecture: Landmark,
  'Natural History': Leaf,
  Culinary: Utensils,
  Essays: BookText,
  Science: Compass,
};

function resolveRouteFromLocation(booksPool: Book[] = BOOKS): { view: ActiveView; book: Book | null } {
  if (typeof window === 'undefined') {
    return { view: 'home', book: null };
  }
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const bookPathMatch = pathname.match(/^\/books\/([^/]+)$/i);
  if (bookPathMatch && bookPathMatch[1]) {
    const slug = decodeURIComponent(bookPathMatch[1]).toLowerCase();
    const found = booksPool.find((b) => b.slug.toLowerCase() === slug || b.id.toLowerCase() === slug) ?? null;
    if (found) {
      return { view: 'book', book: found };
    }
  }

  const queryBook = new URLSearchParams(window.location.search).get('book');
  if (queryBook) {
    const slug = queryBook.trim().toLowerCase();
    const found = booksPool.find((b) => b.slug.toLowerCase() === slug || b.id.toLowerCase() === slug) ?? null;
    if (found) {
      return { view: 'book', book: found };
    }
  }

  if (pathname === '/checkout') return { view: 'checkout', book: null };
  if (pathname === '/orders') return { view: 'orders', book: null };
  if (pathname === '/wishlist') return { view: 'wishlist', book: null };
  if (pathname === '/account') return { view: 'account', book: null };
  if (pathname === '/admin') return { view: 'admin', book: null };

  return { view: 'home', book: null };
}

function BookstoreShell() {
  const {
    user,
    authReady,
    books: catalogBooks,
    categories: catalogCategories,
    recommendedBooks,
    purchaseRecommendations,
    recordBookView,
    getReviewsForBook,
    subscribeToNewsletter,
    toastMessage,
    clearToast,
    selectedCurrency,
    setSelectedCurrency,
    merchantCurrencies,
    currencyFallbackNotice,
    policyAccepted,
    policyAcceptedAt,
    acceptLegalPolicy,
    setPdfExportUpgradeBookId,
    setAudioSubscriptionPlanId,
  } = useStore();

  const [initialRoute] = useState(() => resolveRouteFromLocation());
  const [activeView, setActiveView] = useState<ActiveView>(initialRoute.view);
  const [selectedBook, setSelectedBook] = useState<Book | null>(initialRoute.book);
  const [cartOpen, setCartOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [legalPolicyOpen, setLegalPolicyOpen] = useState(false);
  const [acceptingFooterPolicy, setAcceptingFooterPolicy] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [welcomeIsFirstVisit, setWelcomeIsFirstVisit] = useState(true);

  // Warmly welcome visitors who have never visited before or haven't created an account yet
  useEffect(() => {
    if (!authReady) return;
    if (user) {
      setWelcomeOpen(false);
      return;
    }
    if (signInOpen || activeView === 'checkout' || activeView === 'admin') return;
    if (!shouldShowGuestWelcome()) return;

    setWelcomeIsFirstVisit(isFirstTimeSiteVisitor());
    const timer = window.setTimeout(() => {
      setWelcomeOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [authReady, user, signInOpen, activeView]);

  const handleDismissWelcome = () => {
    markGuestWelcomeSeen();
    setWelcomeOpen(false);
  };

  const handleExploreFromWelcome = () => {
    markGuestWelcomeSeen();
    setWelcomeOpen(false);
    if (activeView !== 'home') {
      navigateTo('home');
    }
    window.setTimeout(() => {
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 180);
  };

  // Automatically launch interactive tour the first time a newly signed-in user authenticates
  useEffect(() => {
    if (!authReady || !user) {
      setTourOpen(false);
      return;
    }
    if (hasCompletedOnboardingTour(user.uid)) return;
    if (activeView === 'checkout' || activeView === 'admin') return;

    const timer = window.setTimeout(() => {
      setTourOpen(true);
    }, 450);
    return () => window.clearTimeout(timer);
  }, [authReady, user, activeView]);

  const handleCompleteTour = () => {
    setTourOpen(false);
    if (user) {
      markOnboardingTourCompleted(user.uid);
    }
  };

  const handleReplayTour = () => {
    if (activeView !== 'home') {
      navigateTo('home');
    }
    window.setTimeout(() => {
      setTourOpen(true);
    }, 180);
  };

  // Footer newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const [newsletterError, setNewsletterError] = useState<string | null>(null);
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'subscribed' | 'already-subscribed'>('idle');

  // Catalog filters & pagination
  const [selectedCategory, setSelectedCategory] = useState<CollectionFilter>('All');
  const [selectedFormat, setSelectedFormat] = useState<BookFormat | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('featured');
  const [currentPage, setCurrentPage] = useState(1);

  const syncRouteUrl = (view: ActiveView, bookSlug: string | null, push = false) => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    url.searchParams.delete('book');
    const targetPath =
      view === 'book' && bookSlug
        ? `/books/${encodeURIComponent(bookSlug)}`
        : view === 'home'
          ? '/'
          : `/${view}`;
    const changed = window.location.pathname !== targetPath || url.search !== window.location.search;
    url.pathname = targetPath;
    if (push && changed) {
      window.history.pushState({ view, book: bookSlug }, '', url.toString());
    } else {
      window.history.replaceState({ view, book: bookSlug }, '', url.toString());
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const next = resolveRouteFromLocation(catalogBooks);
      setSelectedBook(next.book);
      setActiveView(next.view);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [catalogBooks]);

  // Resolve direct /books/:slug deep links once runtime catalog loads
  useEffect(() => {
    if (selectedBook || catalogBooks.length === 0) return;
    const resolved = resolveRouteFromLocation(catalogBooks);
    if (resolved.view === 'book' && resolved.book) {
      setSelectedBook(resolved.book);
      setActiveView('book');
    }
  }, [catalogBooks, selectedBook]);

  const selectedBookReviews = useMemo(
    () => (selectedBook ? getReviewsForBook(selectedBook.id) : []),
    [selectedBook, getReviewsForBook]
  );

  useEffect(() => {
    applyPageSeo({
      activeView,
      selectedBook,
      reviewsForSelectedBook: selectedBookReviews,
      catalogBooks,
    });
  }, [activeView, selectedBook, selectedBookReviews, catalogBooks]);

  const navigateTo = (view: ActiveView) => {
    setActiveView(view);
    if (view !== 'book') {
      setSelectedBook(null);
      syncRouteUrl(view, null, true);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleSelectBook = (book: Book) => {
    setSelectedBook(book);
    setActiveView('book');
    syncRouteUrl('book', book.slug, true);
    void recordBookView(book.id);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleUpgradePdfExport = (bookId: string) => {
    setAudioSubscriptionPlanId(null);
    setPdfExportUpgradeBookId(bookId);
    navigateTo('checkout');
  };

  const handleSubscribeAudioPass = (planId: AudioPlanId) => {
    setPdfExportUpgradeBookId(null);
    setAudioSubscriptionPlanId(planId);
    navigateTo('checkout');
  };

  const deferredSearchQuery = useDeferredValue(searchQuery);

  const filteredBooks = useMemo(() => {
    const base = selectedCategory === 'Recommended' ? recommendedBooks : catalogBooks;

    const categoryAndFormatFiltered = base.filter((book) => {
      if (selectedCategory === 'Trending' && !book.trending) {
        return false;
      }
      if (selectedCategory === 'New Additions' && !book.newArrival) {
        return false;
      }
      if (
        selectedCategory !== 'All' &&
        selectedCategory !== 'Trending' &&
        selectedCategory !== 'New Additions' &&
        selectedCategory !== 'Recommended' &&
        book.category !== selectedCategory
      ) {
        return false;
      }
      if (selectedFormat !== 'all' && !book.editions[selectedFormat]) {
        return false;
      }
      return true;
    });

    const filtered = deferredSearchQuery.trim()
      ? searchBooks(categoryAndFormatFiltered, deferredSearchQuery)
      : categoryAndFormatFiltered;

    const getStartingKes = (b: Book) =>
      Math.min(b.editions.epub.kesPrice, b.editions.pdf.kesPrice);
    if (sortBy === 'price-asc') {
      return [...filtered].sort((a, b) => getStartingKes(a) - getStartingKes(b));
    }
    if (sortBy === 'price-desc') {
      return [...filtered].sort((a, b) => getStartingKes(b) - getStartingKes(a));
    }
    return filtered;
  }, [selectedCategory, selectedFormat, deferredSearchQuery, sortBy, recommendedBooks, catalogBooks]);

  const totalPages = Math.max(1, Math.ceil(filteredBooks.length / BOOKS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedBooks = useMemo(() => {
    const start = (safeCurrentPage - 1) * BOOKS_PER_PAGE;
    return filteredBooks.slice(start, start + BOOKS_PER_PAGE);
  }, [filteredBooks, safeCurrentPage]);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNewsletterError(null);
    const check = validateEmail(newsletterEmail);
    if (!check.valid) {
      setNewsletterError(check.error || 'Please enter a valid email address.');
      return;
    }

    setNewsletterSubmitting(true);
    try {
      const outcome = await subscribeToNewsletter(check.value);
      setNewsletterStatus(outcome);
      setNewsletterEmail('');
    } catch (err) {
      let readable =
        err instanceof Error ? err.message : 'Unable to complete subscription right now.';
      try {
        const parsed = JSON.parse(readable);
        if (parsed && typeof parsed.error === 'string') {
          readable = parsed.error;
        }
      } catch {
        // Keep readable string
      }
      setNewsletterError(readable);
    } finally {
      setNewsletterSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex flex-col relative bg-white text-[#1D1D1F]">
      <Navbar
        activeView={activeView}
        onNavigate={navigateTo}
        onSelectBook={handleSelectBook}
        onSelectCategory={(cat) => {
          setSelectedCategory(cat);
          setCurrentPage(1);
        }}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          setCurrentPage(1);
        }}
        onOpenCart={() => setCartOpen(true)}
        onOpenSignIn={() => setSignInOpen(true)}
      />

      <main className="flex-1 w-full">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeView === 'book' && selectedBook ? `book-${selectedBook.id}` : activeView}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          >
        {activeView === 'home' && (
          <>
            {/* Section 1: Sunlit Real-Life Library Entrance & New Arrivals Oak Shelf */}
            <HeroShowcase
              onSelectBook={handleSelectBook}
              onOpenCart={() => setCartOpen(true)}
              onSelectAisle={(cat) => {
                setSelectedCategory(cat);
                setCurrentPage(1);
              }}
              onOpenLibrary={() => navigateTo('orders')}
            />

            {/* Section 2: Main Library Stacks (5 Books per Oak Shelf) */}
            <section
              id="catalog-section"
              className="w-full px-4 sm:px-6 lg:px-10 py-6 md:py-10"
            >
              <div className="space-y-7">
                <motion.div
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col md:flex-row md:items-end justify-between gap-4"
                >
                  <div className="space-y-1.5">
                    <span className="library-brass-plaque">
                      <Layers className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {selectedCategory === 'All'
                          ? 'Main Stacks · All Aisles'
                          : `Aisle · ${selectedCategory}`}
                      </span>
                    </span>
                    <h1 className="font-serif text-3xl font-semibold text-[#1D1D1F]">
                      Library Collection
                    </h1>
                  </div>

                  {/* Search, Currency Selector & Sort Controls */}
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-[#6E6E73] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setCurrentPage(1);
                        }}
                        placeholder="Filter by title, author, ISBN..."
                        aria-label="Search catalog"
                        className="w-full sm:w-64 pl-10 pr-9 py-2.5 liquid-glass-input rounded-xl text-sm"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setCurrentPage(1);
                          }}
                          aria-label="Clear catalog search"
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.06] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <select
                      aria-label="Select display currency"
                      value={selectedCurrency}
                      onChange={(e) => setSelectedCurrency(e.target.value as CurrencyCode)}
                      className="px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm font-medium cursor-pointer tabular-nums"
                    >
                      {merchantCurrencies.map((code) => (
                        <option key={code} value={code}>
                          {code === 'KES'
                            ? 'KES (Kenya Shilling)'
                            : code === 'USD'
                              ? 'USD ($)'
                              : code === 'GBP'
                                ? 'GBP (£)'
                                : 'EUR (€)'}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Sort books"
                      value={sortBy}
                      onChange={(e) => {
                        setSortBy(e.target.value as SortOption);
                        setCurrentPage(1);
                      }}
                      className="px-3.5 py-2.5 liquid-glass-input rounded-xl text-sm cursor-pointer"
                    >
                      <option value="featured">Sort: Featured</option>
                      <option value="price-asc">Price: Low to High</option>
                      <option value="price-desc">Price: High to Low</option>
                    </select>
                  </div>
                </motion.div>

                {currencyFallbackNotice && (
                  <p role="status" className="text-xs font-medium text-[#C40007]">
                    {currencyFallbackNotice}
                  </p>
                )}

                {/* Interactive Category & Format Filter Bar */}
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-black/[0.08]">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('All');
                        setCurrentPage(1);
                      }}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === 'All'
                          ? 'text-white'
                          : 'text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {selectedCategory === 'All' && (
                        <motion.span
                          layoutId="catalog-category-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 liquid-cta-blue rounded-xl"
                        />
                      )}
                      <Layers className="relative z-10 w-3.5 h-3.5" />
                      <span className="relative z-10">All Collection</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('Trending');
                        setCurrentPage(1);
                      }}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === 'Trending'
                          ? 'text-white'
                          : 'text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {selectedCategory === 'Trending' && (
                        <motion.span
                          layoutId="catalog-category-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 liquid-cta-blue rounded-xl"
                        />
                      )}
                      <TrendingUp className="relative z-10 w-3.5 h-3.5" />
                      <span className="relative z-10">Trending</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('New Additions');
                        setCurrentPage(1);
                      }}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === 'New Additions'
                          ? 'text-white'
                          : 'text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {selectedCategory === 'New Additions' && (
                        <motion.span
                          layoutId="catalog-category-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 liquid-cta-blue rounded-xl"
                        />
                      )}
                      <Flame className="relative z-10 w-3.5 h-3.5" />
                      <span className="relative z-10">New Additions</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory('Recommended');
                        setCurrentPage(1);
                      }}
                      className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        selectedCategory === 'Recommended'
                          ? 'text-white'
                          : 'text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {selectedCategory === 'Recommended' && (
                        <motion.span
                          layoutId="catalog-category-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                          className="absolute inset-0 liquid-cta-blue rounded-xl"
                        />
                      )}
                      <Sparkles className="relative z-10 w-3.5 h-3.5" />
                      <span className="relative z-10">For You</span>
                    </button>
                    {catalogCategories.map((cat) => {
                      const Icon = CATEGORY_ICONS[cat] ?? BookOpen;
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => {
                            setSelectedCategory(cat);
                            setCurrentPage(1);
                          }}
                          className={`relative inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            selectedCategory === cat
                              ? 'text-white'
                              : 'text-[#515154] hover:bg-black/[0.05] hover:text-[#1D1D1F]'
                          }`}
                        >
                          {selectedCategory === cat && (
                            <motion.span
                              layoutId="catalog-category-pill"
                              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                              className="absolute inset-0 liquid-cta-blue rounded-xl"
                            />
                          )}
                          <Icon className="relative z-10 w-3.5 h-3.5" />
                          <span className="relative z-10">{cat}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Format quick filter */}
                  <div className="flex items-center gap-1 p-1 bg-[#F5F5F7] border border-black/[0.08] rounded-xl self-start lg:self-auto shrink-0">
                    {(['all', 'epub', 'pdf'] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => {
                          setSelectedFormat(fmt);
                          setCurrentPage(1);
                        }}
                        className={`relative inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          selectedFormat === fmt
                            ? 'text-[#1D1D1F]'
                            : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                        }`}
                      >
                        {selectedFormat === fmt && (
                          <motion.span
                            layoutId="catalog-format-pill"
                            transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                            className="absolute inset-0 bg-white rounded-lg shadow-sm"
                          />
                        )}
                        {fmt === 'epub' && <Tablet className="relative z-10 w-3.5 h-3.5" />}
                        {fmt === 'pdf' && <FileText className="relative z-10 w-3.5 h-3.5" />}
                        <span className="relative z-10">
                          {fmt === 'all' ? 'All Formats' : fmt.toUpperCase()}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                {selectedCategory === 'Recommended' && (
                  <div className="flex items-center justify-between gap-4 px-4 py-3 liquid-glass-subtle rounded-xl text-xs text-[#515154]">
                    <span>
                      {purchaseRecommendations.hasPurchaseHistory &&
                      purchaseRecommendations.purchasedSummaries[0]
                        ? `Selected from your purchase of ${purchaseRecommendations.purchasedSummaries[0].title} and your saved reading shelf.`
                        : user
                          ? `Selected for ${user.displayName?.split(' ')[0] || 'you'} based on your saved reading interests and shelf history.`
                          : 'Personalized from your browsing and saved interests. Sign in with Google to sync across devices.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => navigateTo('account')}
                      className="font-semibold text-[#C40007] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Edit Interests
                    </button>
                  </div>
                )}

                {/* Book Grid + Pagination */}
                {filteredBooks.length === 0 ? (
                  <div className="liquid-glass-subtle rounded-2xl p-12 text-center space-y-3">
                    <BookOpen className="w-8 h-8 text-[#6E6E73] mx-auto" strokeWidth={1.5} />
                    <p className="font-serif text-xl font-medium text-[#1D1D1F]">
                      No editions match your filter
                    </p>
                    <p className="text-sm text-[#515154]">
                      Try clearing your search term or switching back to all categories.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setSelectedCategory('All');
                        setSelectedFormat('all');
                        setCurrentPage(1);
                      }}
                      className="px-4 py-2 liquid-cta-blue text-xs font-medium rounded-xl cursor-pointer"
                    >
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="space-y-0">
                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5 items-stretch pb-3">
                        <AnimatePresence mode="popLayout">
                          {paginatedBooks.map((book, idx) => (
                            <motion.div
                              key={book.id}
                              layout
                              initial={{ opacity: 0, y: 18, scale: 0.98 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.96 }}
                              transition={{
                                duration: 0.34,
                                delay: idx * 0.045,
                                ease: [0.16, 1, 0.3, 1],
                              }}
                              className="h-full"
                            >
                              <BookCard
                                book={book}
                                onSelect={handleSelectBook}
                                onOpenCart={() => setCartOpen(true)}
                              />
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                      {/* Continuous Warm Oak Wooden Bookshelf Plank under the 5 books */}
                      <div aria-hidden="true" className="library-shelf-plank" />
                    </div>

                    {totalPages > 1 && (
                      <nav
                        aria-label="Catalog pagination"
                        className="pt-6 border-t border-black/[0.08] flex items-center justify-center gap-2"
                      >
                        <button
                          type="button"
                          disabled={safeCurrentPage === 1}
                          onClick={() => handlePageChange(safeCurrentPage - 1)}
                          className="inline-flex items-center gap-1.5 px-3.5 h-10 bg-[#F5F5F7] border border-black/10 rounded-xl text-xs font-medium text-[#1D1D1F] hover:bg-black/[0.06] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                        >
                          <ChevronLeft className="w-4 h-4" />
                          <span>Previous</span>
                        </button>

                        <div className="flex items-center gap-1.5">
                          {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((page) => (
                            <button
                              key={page}
                              type="button"
                              onClick={() => handlePageChange(page)}
                              aria-current={page === safeCurrentPage ? 'page' : undefined}
                              className={`w-10 h-10 rounded-xl text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                                page === safeCurrentPage
                                  ? 'liquid-cta-blue'
                                  : 'bg-[#F5F5F7] border border-black/10 text-[#1D1D1F] hover:bg-black/[0.06]'
                              }`}
                            >
                              {page}
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          disabled={safeCurrentPage === totalPages}
                          onClick={() => handlePageChange(safeCurrentPage + 1)}
                          className="inline-flex items-center gap-1.5 px-3.5 h-10 bg-[#F5F5F7] border border-black/10 rounded-xl text-xs font-medium text-[#1D1D1F] hover:bg-black/[0.06] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                        >
                          <span>Next</span>
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </nav>
                    )}
                  </>
                )}
              </div>
            </section>

            {/* Section 3: Librarian's Reading Table (Personalized Recommendations) */}
            <BasedOnReading
              onSelectBook={handleSelectBook}
              onOpenCart={() => setCartOpen(true)}
              onNavigateOrders={() => navigateTo('orders')}
            />

            {/* Section 4: Today's Limited Library Offers */}
            <FlashSaleSection
              onSelectBook={handleSelectBook}
              onOpenCart={() => setCartOpen(true)}
              onSeeAll={() =>
                document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' })
              }
            />
          </>
        )}

        {activeView !== 'home' && (
          <Suspense
            fallback={
              <div className="w-full px-4 sm:px-6 lg:px-10 py-12">
                <div className="max-w-6xl mx-auto h-72 rounded-2xl bg-[#F5F5F7] animate-pulse" />
              </div>
            }
          >
            {activeView === 'book' && selectedBook && (
              <LazyBookDetailView
                key={selectedBook.id}
                book={selectedBook}
                onBack={() => navigateTo('home')}
                onOpenCart={() => setCartOpen(true)}
                onSelectBook={handleSelectBook}
              />
            )}

            {activeView === 'wishlist' && (
              <LazyWishlistView
                onSelectBook={handleSelectBook}
                onBrowseCatalog={() => navigateTo('home')}
                onOpenCart={() => setCartOpen(true)}
              />
            )}

            {activeView === 'orders' && (
              <LazyOrdersView
                onBrowseCatalog={() => navigateTo('home')}
                onSelectBook={handleSelectBook}
                onOpenCart={() => setCartOpen(true)}
                onUpgradePdfExport={handleUpgradePdfExport}
                onSubscribeAudioPass={handleSubscribeAudioPass}
              />
            )}

            {activeView === 'checkout' && (
              <LazyCheckoutPage
                onBack={() => navigateTo('home')}
                onOpenCart={() => setCartOpen(true)}
                onOrderComplete={() => navigateTo('orders')}
                onUpgradePdfExport={handleUpgradePdfExport}
                onSubscribeAudioPass={handleSubscribeAudioPass}
              />
            )}

            {activeView === 'account' && (
              <LazyAccountView
                onSelectBook={handleSelectBook}
                onNavigateOrders={() => navigateTo('orders')}
                onNavigateAdmin={() => navigateTo('admin')}
                onStartTour={handleReplayTour}
                onSubscribeAudioPass={handleSubscribeAudioPass}
              />
            )}

            {activeView === 'admin' && (
              <LazyAdminDashboard onBrowseCatalog={() => navigateTo('home')} />
            )}
          </Suspense>
        )}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Section 4: Full-Width Borderless Editorial Footer & Newsletter */}
      <footer className="w-full pt-8 pb-10 border-t border-black/[0.08]">
        <div className="w-full px-4 sm:px-6 lg:px-10 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            {/* Brand & Navigation Column */}
            <div className="lg:col-span-5 space-y-5">
              <div className="space-y-2">
                <p className="font-serif text-xl font-semibold tracking-tight text-[#1D1D1F]">
                  MeLibrary
                </p>
                <p className="text-sm text-[#515154] max-w-sm leading-relaxed">
                  DRM-free EPUB and print-grade PDF editions with instant online library access
                  across your devices.
                </p>
              </div>

              <nav
                aria-label="Footer Navigation"
                className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#515154]"
              >
                <a
                  href="/"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    navigateTo('home');
                  }}
                  className="hover:text-[#1D1D1F] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Catalog
                </a>
                <a
                  href="/wishlist"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    navigateTo('wishlist');
                  }}
                  className="hover:text-[#1D1D1F] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Wishlist
                </a>
                <a
                  href="/orders"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    navigateTo('orders');
                  }}
                  className="hover:text-[#1D1D1F] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  My Library
                </a>
                <a
                  href="/account"
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                    e.preventDefault();
                    navigateTo('account');
                  }}
                  className="hover:text-[#1D1D1F] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Account
                </a>
                <button
                  type="button"
                  onClick={() => setLegalPolicyOpen(true)}
                  className="hover:text-[#1D1D1F] hover:underline underline-offset-4 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Legal &amp; Reading Policy
                </button>
              </nav>
            </div>

            {/* Borderless Editorial Newsletter Subscription */}
            <section
              aria-labelledby="footer-newsletter-heading"
              className="lg:col-span-7 space-y-4"
            >
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-[#C40007]">
                  Seasonal Dispatch
                </p>
                <h2
                  id="footer-newsletter-heading"
                  className="font-serif text-2xl font-semibold text-[#1D1D1F] leading-snug text-balance"
                >
                  New digital releases &amp; editorial dispatches
                </h2>
                <p className="text-sm text-[#515154] leading-relaxed max-w-xl">
                  Receive quarterly notes on upcoming EPUB and PDF releases, archival monographs,
                  and long-form essays from our editors.
                </p>
              </div>

              <form
                onSubmit={handleNewsletterSubmit}
                noValidate
                className="flex flex-col sm:flex-row items-stretch gap-2.5 pt-1 max-w-xl"
              >
                <div className="relative flex-1">
                  <label htmlFor="footer-newsletter-email" className="sr-only">
                    Email address
                  </label>
                  <Mail
                    className="w-4 h-4 text-[#6E6E73] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                    strokeWidth={1.75}
                  />
                  <input
                    id="footer-newsletter-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    maxLength={254}
                    value={newsletterEmail}
                    aria-invalid={Boolean(newsletterError)}
                    aria-describedby={newsletterError ? 'footer-newsletter-error' : undefined}
                    onChange={(e) => {
                      setNewsletterEmail(e.target.value);
                      if (newsletterError) setNewsletterError(null);
                      if (newsletterStatus !== 'idle') setNewsletterStatus('idle');
                    }}
                    placeholder="reader@domain.com"
                    className={`w-full h-12 pl-10 pr-4 liquid-glass-input rounded-xl text-sm ${
                      newsletterError ? '!border-[#DC2626]' : ''
                    }`}
                  />
                </div>

                <button
                  type="submit"
                  disabled={newsletterSubmitting}
                  className="h-12 px-7 liquid-cta-blue disabled:opacity-60 text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009]"
                >
                  <span>{newsletterSubmitting ? 'Joining...' : 'Join'}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                </button>
              </form>

              {newsletterError && (
                <p id="footer-newsletter-error" role="alert" className="text-xs text-[#DC2626] font-medium">
                  {newsletterError}
                </p>
              )}

              {newsletterStatus !== 'idle' && !newsletterError && (
                <p
                  role="status"
                  className="text-xs text-[#1D1D1F] font-medium inline-flex items-center gap-1.5"
                >
                  <Check className="w-3.5 h-3.5 text-[#C40007] shrink-0" strokeWidth={2} />
                  <span>
                    {newsletterStatus === 'already-subscribed'
                      ? 'You are already subscribed to the MeLibrary Dispatch.'
                      : 'You are on the list — look out for our next seasonal letter.'}
                  </span>
                </p>
              )}

              <p className="text-xs text-[#6E6E73]">
                Four dispatches a year. Unsubscribe anytime.
              </p>
            </section>
          </div>

          <div className="pt-6 border-t border-black/[0.08] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#6E6E73]">
            <span>© 2026 MeLibrary. All rights reserved.</span>
            <span>Secure Online Checkout · Instant PDF &amp; EPUB Access</span>
          </div>
        </div>
      </footer>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        onCheckout={() => navigateTo('checkout')}
        onSelectBook={handleSelectBook}
      />

      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
      />

      <WelcomeModal
        open={welcomeOpen}
        isFirstVisit={welcomeIsFirstVisit}
        onDismiss={handleDismissWelcome}
        onExplore={handleExploreFromWelcome}
      />

      <LegalPolicyModal
        open={legalPolicyOpen}
        alreadyAccepted={policyAccepted}
        acceptedAt={policyAcceptedAt}
        accepting={acceptingFooterPolicy}
        onAccept={async () => {
          setAcceptingFooterPolicy(true);
          try {
            await acceptLegalPolicy();
            setLegalPolicyOpen(false);
          } finally {
            setAcceptingFooterPolicy(false);
          }
        }}
        onClose={() => setLegalPolicyOpen(false)}
      />

      <OnboardingTour
        open={tourOpen}
        userName={user?.displayName}
        onComplete={handleCompleteTour}
        onGoToLibrary={() => navigateTo('orders')}
      />

      {/* Non-intrusive Action Toast */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed bottom-5 right-5 z-50 max-w-sm bg-[#1D1D1F] border border-black/15 shadow-[0_20px_44px_-12px_rgba(15,23,42,0.32)] px-4 py-3 rounded-2xl flex items-center gap-3 text-xs sm:text-sm text-white"
          >
            <Check className="w-4 h-4 text-[#F40009] shrink-0" />
            <span className="flex-1">{toastMessage}</span>
            <button
              type="button"
              onClick={clearToast}
              aria-label="Dismiss notification"
              className="text-white/75 hover:text-white cursor-pointer text-xs"
            >
              Close
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <StoreProvider>
          <BookstoreShell />
        </StoreProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
