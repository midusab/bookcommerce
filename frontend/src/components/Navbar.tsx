import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  BookText,
  Compass,
  Feather,
  Heart,
  Landmark,
  Layers,
  Leaf,
  Library,
  LogIn,
  Menu,
  Moon,
  Search,
  ShieldCheck,
  ShoppingCart,
  Sun,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { getEffectiveKesPrice } from '../data/books';
import { searchBooks } from '../utils/search';
import { useStore } from '../context/StoreContext';
import type { Book, BookCategory } from '../types/bookstore';
import { BookImage } from './BookImage';

const CATEGORY_ICONS: Record<BookCategory, typeof BookOpen> = {
  Fiction: Feather,
  Architecture: Landmark,
  'Natural History': Leaf,
  Culinary: Utensils,
  Essays: BookText,
  Science: Compass,
};

export type ActiveView = 'home' | 'book' | 'wishlist' | 'orders' | 'checkout' | 'account' | 'admin';

interface NavbarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onSelectBook: (book: Book) => void;
  onSelectCategory: (category: BookCategory | 'All') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCart: () => void;
  onOpenSignIn: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  onSelectBook,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenCart,
  onOpenSignIn,
}: NavbarProps) {
  const {
    user,
    isAdmin,
    books,
    categories,
    cart,
    wishlist,
    formatBookAmount,
    theme,
    toggleTheme,
  } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(-1);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const deferredQuery = useDeferredValue(searchQuery);
  const trimmedQuery = deferredQuery.trim();
  const liveMatches = useMemo(
    () => (trimmedQuery ? searchBooks(books, trimmedQuery) : []),
    [books, trimmedQuery]
  );
  const topSuggestions = useMemo(() => liveMatches.slice(0, 6), [liveMatches]);

  useEffect(() => {
    setHighlightedIdx(-1);
  }, [trimmedQuery]);

  // Global "/" or Ctrl/Cmd+K shortcut to jump straight to search
  useEffect(() => {
    const handleGlobalKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        setSearchFocused(true);
        return;
      }

      if (e.key === '/' && !isEditable && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  // Close search dropdown on outside click
  useEffect(() => {
    if (!searchFocused) return;
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [searchFocused]);

  const jumpToCatalogResults = () => {
    setSearchFocused(false);
    setMobileMenuOpen(false);
    const delay = activeView === 'home' ? 40 : 240;
    if (activeView !== 'home') {
      onNavigate('home');
    }
    window.setTimeout(() => {
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    }, delay);
  };

  const handleSelectSuggestion = (book: Book) => {
    setSearchFocused(false);
    setMobileMenuOpen(false);
    onSelectBook(book);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      if (topSuggestions.length === 0) return;
      e.preventDefault();
      setSearchFocused(true);
      setHighlightedIdx((prev) => (prev + 1) % topSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      if (topSuggestions.length === 0) return;
      e.preventDefault();
      setSearchFocused(true);
      setHighlightedIdx((prev) => (prev <= 0 ? topSuggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (highlightedIdx >= 0 && topSuggestions[highlightedIdx]) {
        handleSelectSuggestion(topSuggestions[highlightedIdx]);
      } else if (searchQuery.trim()) {
        jumpToCatalogResults();
      }
    } else if (e.key === 'Escape') {
      setSearchFocused(false);
      searchInputRef.current?.blur();
    }
  };

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 30,
    restDelta: 0.001,
  });

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCatalogClick = () => {
    const delay = activeView === 'home' ? 60 : 280;
    onNavigate('home');
    window.setTimeout(() => {
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    }, delay);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full liquid-glass-header">
        <div className="w-full px-4 sm:px-6 lg:px-10 h-14 md:h-16 flex items-center justify-between gap-4 lg:gap-6">
          {/* Zone 1: Brand Title (single text element) */}
          <a
            href="/"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onNavigate('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center gap-2.5 font-serif text-xl md:text-2xl font-semibold tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F40009]"
          >
            <img
              src="/src/assets/images/melibrary-logo.webp"
              alt="MeLibrary logo"
              width={28}
              height={28}
              decoding="async"
              fetchPriority="high"
              className="h-7 w-auto object-contain rounded-md shrink-0"
            />
            <span>MeLibrary</span>
          </a>

          {/* Zone 2: Concise single-line nav links (Desktop) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#515154] shrink-0"
          >
            <a
              href="/"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                handleCatalogClick();
              }}
              className={`inline-flex items-center gap-1.5 hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b ${
                activeView === 'home' || activeView === 'book'
                  ? 'border-[#1D1D1F] text-[#1D1D1F]'
                  : 'border-transparent hover:border-[#D2D2D7]'
              }`}
            >
              <BookOpen className="w-4 h-4" strokeWidth={1.75} />
              <span>Catalog</span>
            </a>
            <button
              id="nav-my-library"
              type="button"
              onClick={() => onNavigate('orders')}
              className={`inline-flex items-center gap-1.5 hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b ${
                activeView === 'orders'
                  ? 'border-[#1D1D1F] text-[#1D1D1F]'
                  : 'border-transparent hover:border-[#D2D2D7]'
              }`}
            >
              <Library className="w-4 h-4" strokeWidth={1.75} />
              <span>My Library</span>
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className={`inline-flex items-center gap-1.5 hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b ${
                  activeView === 'admin'
                    ? 'border-[#F40009] text-[#C40007]'
                    : 'border-transparent hover:border-[#D2D2D7]'
                }`}
              >
                <ShieldCheck className="w-4 h-4" strokeWidth={1.75} />
                <span>Admin</span>
              </button>
            )}
          </nav>

          {/* Zone 2B: Fast Instant Search Bar (Desktop & Tablet) */}
          <div ref={searchContainerRef} className="hidden md:block relative flex-1 max-w-md min-w-[180px]">
            <label htmlFor="navbar-book-search" className="sr-only">
              Search books by title, author, category, or ISBN
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-[#6E6E73] pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                id="navbar-book-search"
                type="text"
                role="combobox"
                aria-expanded={searchFocused && Boolean(trimmedQuery)}
                aria-controls="navbar-search-results"
                aria-autocomplete="list"
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setSearchFocused(true);
                }}
                onKeyDown={handleSearchKeyDown}
                placeholder="Search title, author, category, ISBN..."
                className="w-full h-10 pl-10 pr-16 liquid-glass-input rounded-xl text-sm"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    onSearchChange('');
                    searchInputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-md text-[#6E6E73] hover:text-[#1D1D1F] hover:bg-black/[0.06] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <kbd
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#6E6E73] bg-[#F5F5F7] border border-black/[0.08] rounded-md"
                >
                  /
                </kbd>
              )}
            </div>

            <AnimatePresence>
              {searchFocused && Boolean(trimmedQuery) && (
                <motion.div
                  id="navbar-search-results"
                  role="listbox"
                  initial={{ opacity: 0, y: 6, scale: 0.99 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.99 }}
                  transition={{ duration: 0.14, ease: [0.16, 1, 0.3, 1] }}
                  className="absolute left-0 right-0 mt-2 bg-white border border-black/10 rounded-2xl shadow-[0_24px_48px_-14px_rgba(15,23,42,0.2)] overflow-hidden z-50"
                >
                  {topSuggestions.length === 0 ? (
                    <div className="p-4 text-center space-y-1">
                      <p className="text-sm font-medium text-[#1D1D1F]">No books found</p>
                      <p className="text-xs text-[#6E6E73]">
                        Try another title, author name, category, or ISBN.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-black/[0.06] max-h-[340px] overflow-y-auto">
                        {topSuggestions.map((book, idx) => {
                          const minKes = Math.min(
                            getEffectiveKesPrice(book, 'epub'),
                            getEffectiveKesPrice(book, 'pdf')
                          );
                          const isHighlighted = idx === highlightedIdx;
                          return (
                            <button
                              key={book.id}
                              type="button"
                              role="option"
                              aria-selected={isHighlighted}
                              onMouseEnter={() => setHighlightedIdx(idx)}
                              onClick={() => handleSelectSuggestion(book)}
                              className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                                isHighlighted ? 'bg-[#FFF0F0]' : 'hover:bg-[#F5F5F7]'
                              }`}
                            >
                              <div className="w-9 aspect-[3/4] rounded-md overflow-hidden bg-[#F5F5F7] border border-black/[0.06] shrink-0">
                                <BookImage
                                  src={book.coverImage}
                                  alt={book.title}
                                  title={book.title}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="font-serif text-sm font-semibold text-[#1D1D1F] truncate">
                                  {book.title}
                                </p>
                                <p className="text-xs text-[#6E6E73] truncate">
                                  {book.author} · {book.category}
                                </p>
                              </div>
                              <span className="text-xs font-semibold text-[#C40007] tabular-nums shrink-0">
                                {formatBookAmount(minKes)}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={jumpToCatalogResults}
                        className="w-full px-3.5 py-2.5 bg-[#F5F5F7] hover:bg-[#EBEBEF] border-t border-black/[0.08] flex items-center justify-between text-xs font-semibold text-[#1D1D1F] cursor-pointer"
                      >
                        <span>
                          View {liveMatches.length}{' '}
                          {liveMatches.length === 1 ? 'matching edition' : 'matching editions'} in
                          catalog
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#C40007]" />
                      </button>
                    </>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Zone 3: Account, Wishlist & Cart controls + Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (user) {
                  onNavigate('account');
                } else {
                  onOpenSignIn();
                }
              }}
              aria-label={user ? `Account (${user.displayName || 'Reader'})` : 'Sign In'}
              title={user ? user.displayName || 'Account' : 'Sign In'}
              className={`relative inline-flex items-center justify-center w-10 h-10 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009] ${
                activeView === 'account'
                  ? 'bg-[#FFF0F0] border-[#F40009]/35 text-[#C40007]'
                  : 'bg-[#F5F5F7] border-black/[0.08] text-[#1D1D1F] hover:bg-[#EBEBEF]'
              }`}
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-black/15"
                />
              ) : (
                <User
                  className={`w-4 h-4 ${user ? 'fill-[#F40009] text-[#F40009]' : ''}`}
                  strokeWidth={1.75}
                />
              )}
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-xl border bg-[#F5F5F7] border-black/[0.08] text-[#1D1D1F] hover:bg-[#EBEBEF] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009]"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4 text-amber-400" strokeWidth={1.75} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('wishlist')}
              aria-label={`Wishlist, ${wishlist.length} saved items`}
              title="Wishlist"
              className={`relative inline-flex items-center justify-center w-10 h-10 rounded-xl border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009] ${
                activeView === 'wishlist'
                  ? 'bg-[#FFF0F0] border-[#F40009]/35 text-[#C40007]'
                  : 'bg-[#F5F5F7] border-black/[0.08] text-[#1D1D1F] hover:bg-[#EBEBEF]'
              }`}
            >
              <Heart
                className={`w-4 h-4 ${activeView === 'wishlist' ? 'fill-[#F40009] text-[#F40009]' : ''}`}
                strokeWidth={1.75}
              />
              {wishlist.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-[#F40009] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {wishlist.length}
                </span>
              )}
            </button>

            <button
              id="nav-cart-button"
              type="button"
              onClick={onOpenCart}
              aria-label={`Cart, ${totalBagCount} items`}
              title="Cart"
              className="relative inline-flex items-center justify-center w-10 h-10 liquid-cta-blue rounded-xl cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F40009]"
            >
              <ShoppingCart className="w-4 h-4" strokeWidth={1.75} />
              {totalBagCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1D1D1F] border border-white text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {totalBagCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mobile navigation menu"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] hover:bg-[#EBEBEF] rounded-xl transition-colors cursor-pointer"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <motion.div
          aria-hidden="true"
          style={{ scaleX }}
          className="h-[2px] bg-[#F40009] origin-left"
        />
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-black/30 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            aria-label="Mobile Navigation"
            className="fixed inset-y-0 right-0 w-full max-w-sm liquid-glass-drawer flex flex-col justify-between overflow-y-auto"
          >
            <div className="p-5 space-y-6">
              <div className="flex items-center justify-between border-b border-black/[0.08] pb-4">
                <span className="inline-flex items-center gap-2 font-serif text-xl font-semibold text-[#1D1D1F]">
                  <img
                    src="/src/assets/images/melibrary-logo.webp"
                    alt="MeLibrary logo"
                    width={24}
                    height={24}
                    decoding="async"
                    className="h-6 w-auto object-contain rounded-md shrink-0"
                  />
                  <span>MeLibrary</span>
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-10 h-10 inline-flex items-center justify-center text-[#1D1D1F] bg-[#F5F5F7] border border-black/[0.08] hover:bg-[#EBEBEF] rounded-xl cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Search inside mobile drawer */}
              <div>
                <label htmlFor="mobile-book-search" className="sr-only">
                  Search books, authors, or ISBN
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6E6E73] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="mobile-book-search"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      onSearchChange(e.target.value);
                      if (activeView !== 'home') onNavigate('home');
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchQuery.trim()) {
                        e.preventDefault();
                        jumpToCatalogResults();
                      }
                    }}
                    placeholder="Search title, author, ISBN..."
                    className="w-full pl-10 pr-9 py-3 liquid-glass-input rounded-xl text-sm"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => onSearchChange('')}
                      aria-label="Clear mobile search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-md text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {trimmedQuery && topSuggestions.length > 0 && (
                  <div className="mt-2 bg-white border border-black/10 rounded-xl divide-y divide-black/[0.06] overflow-hidden">
                    {topSuggestions.slice(0, 4).map((book) => (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => handleSelectSuggestion(book)}
                        className="w-full px-3 py-2 flex items-center gap-2.5 text-left hover:bg-[#F5F5F7] cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-serif text-xs font-semibold text-[#1D1D1F] truncate">
                            {book.title}
                          </p>
                          <p className="text-[11px] text-[#6E6E73] truncate">{book.author}</p>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#C40007] shrink-0" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Primary Routes */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={handleCatalogClick}
                  className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] rounded-xl transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#C40007]" />
                  <span>Browse Catalog</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('wishlist');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-3 text-base font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] rounded-xl transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3">
                    <Heart className="w-4 h-4 text-[#C40007]" />
                    <span>Saved Wishlist</span>
                  </span>
                  <span className="text-sm text-[#6E6E73] tabular-nums">{wishlist.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('orders');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] rounded-xl transition-colors cursor-pointer"
                >
                  <Library className="w-4 h-4 text-[#C40007]" />
                  <span>My Library</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (user) {
                      onNavigate('account');
                    } else {
                      onOpenSignIn();
                    }
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] rounded-xl transition-colors cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#C40007]" />
                  <span>{user ? 'Reader Account & Shelf' : 'Account & Recommendations'}</span>
                </button>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('admin');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#C40007] hover:bg-[#FFF0F0] rounded-xl transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#C40007]" />
                    <span>Admin Dashboard</span>
                  </button>
                )}
              </div>

              {/* Categories Quick Filter */}
              <div className="pt-4 border-t border-black/[0.08]">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory('All');
                      handleCatalogClick();
                    }}
                    className="flex items-center gap-2 text-left px-3 py-2.5 text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] rounded-xl cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#515154] shrink-0" />
                    <span>All Editions</span>
                  </button>
                  {categories.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat] ?? BookOpen;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          onSelectCategory(cat);
                          handleCatalogClick();
                        }}
                        className="flex items-center gap-2 text-left px-3 py-2.5 text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] rounded-xl cursor-pointer truncate"
                      >
                        <Icon className="w-3.5 h-3.5 text-[#515154] shrink-0" />
                        <span className="truncate">{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Theme Toggle & Social Sign-In Footer in Mobile Drawer */}
            <div className="p-5 border-t border-black/[0.08] bg-[#F5F5F7] space-y-3">
              <button
                type="button"
                onClick={toggleTheme}
                className="w-full py-2.5 px-3.5 bg-white border border-black/10 rounded-xl text-xs font-medium text-[#1D1D1F] flex items-center justify-between cursor-pointer"
              >
                <span>Appearance</span>
                <span className="inline-flex items-center gap-1.5 text-[#515154]">
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-400" />
                      <span>Dark Mode</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5" />
                      <span>Light Mode</span>
                    </>
                  )}
                </span>
              </button>
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#1D1D1F] truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs text-[#6E6E73] truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('account');
                      setMobileMenuOpen(false);
                    }}
                    className="px-3.5 py-2 text-xs font-medium bg-white border border-black/10 rounded-xl text-[#1D1D1F] shrink-0 cursor-pointer"
                  >
                    Profile
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onOpenSignIn();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-3 px-4 liquid-cta-blue text-sm font-medium rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Continue with Google</span>
                </button>
              )}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
