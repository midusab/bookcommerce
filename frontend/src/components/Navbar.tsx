import { useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  BookOpen,
  BookText,
  Compass,
  Feather,
  Globe,
  Heart,
  Landmark,
  Layers,
  Leaf,
  Library,
  LogIn,
  Menu,
  Search,
  ShieldCheck,
  ShoppingCart,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { BOOK_CATEGORIES } from '../data/books';
import { SUPPORTED_COUNTRIES } from '../utils/geolocation';
import { useStore } from '../context/StoreContext';
import type { BookCategory } from '../types/bookstore';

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
  onSelectCategory: (category: BookCategory | 'All') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCart: () => void;
  onOpenSignIn: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenCart,
  onOpenSignIn,
}: NavbarProps) {
  const { user, isAdmin, categories, cart, wishlist, visitorLocation, selectedCurrency, setVisitorCountry } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
        <div className="w-full px-4 sm:px-6 lg:px-10 h-14 md:h-16 flex items-center justify-between gap-8">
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
              className="h-7 w-auto object-contain rounded-md shrink-0"
            />
            <span>MeLibrary</span>
          </a>

          {/* Zone 2: Concise single-line nav links (Desktop) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#515154]"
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

          {/* Zone 3: Country/Region Pricing + Account, Wishlist & Cart controls + Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <label
              className="hidden sm:inline-flex items-center gap-1.5 h-10 px-2.5 rounded-xl bg-[#F5F5F7] border border-black/[0.08] text-xs font-medium text-[#1D1D1F] hover:bg-[#EBEBEF] transition-colors cursor-pointer"
              title={`Pricing region: ${visitorLocation.countryName} (${visitorLocation.pricingTier})`}
            >
              <Globe className="w-3.5 h-3.5 text-[#C40007] shrink-0" strokeWidth={1.75} />
              <select
                aria-label="Select country for regional pricing"
                value={visitorLocation.countryCode}
                onChange={(e) => setVisitorCountry(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#1D1D1F] focus:outline-none cursor-pointer pr-1"
              >
                {SUPPORTED_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} · {c.name}
                  </option>
                ))}
              </select>
              <span className="text-[10px] font-semibold text-[#6E6E73] tabular-nums">
                {selectedCurrency}
              </span>
            </label>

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
              className="md:hidden inline-flex items-center justify-center w-10 h-10 bg-[#F5F5F7] border border-black/[0.08] text-[#1D1D1F] hover:bg-[#EBEBEF] rounded-xl transition-colors cursor-pointer"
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
        <div className="fixed inset-0 z-50 md:hidden">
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
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      onSearchChange(e.target.value);
                      if (activeView !== 'home') onNavigate('home');
                    }}
                    placeholder="Search title, author, ISBN..."
                    className="w-full pl-10 pr-4 py-3 liquid-glass-input rounded-xl text-sm"
                  />
                </div>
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

            {/* Social Sign-In Footer in Mobile Drawer */}
            <div className="p-5 border-t border-black/[0.08] bg-[#F5F5F7]">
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
