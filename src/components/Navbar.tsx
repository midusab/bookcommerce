import { useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import {
  BookOpen,
  BookText,
  Compass,
  Feather,
  Heart,
  Landmark,
  Layers,
  Leaf,
  LogIn,
  Menu,
  Search,
  ShoppingBag,
  Truck,
  User,
  Utensils,
  X,
} from 'lucide-react';
import { BOOK_CATEGORIES } from '../data/books';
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

export type ActiveView = 'home' | 'book' | 'wishlist' | 'orders' | 'checkout' | 'account';

interface NavbarProps {
  activeView: ActiveView;
  onNavigate: (view: ActiveView) => void;
  onSelectCategory: (category: BookCategory | 'All') => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onOpenCart: () => void;
}

export function Navbar({
  activeView,
  onNavigate,
  onSelectCategory,
  searchQuery,
  onSearchChange,
  onOpenCart,
}: NavbarProps) {
  const { user, cart, wishlist, signInWithGoogle } = useStore();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 30,
    restDelta: 0.001,
  });

  const totalBagCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCatalogClick = () => {
    onNavigate('home');
    window.setTimeout(() => {
      document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
    }, 60);
    setMobileMenuOpen(false);
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-[#F9F9F7]/95 backdrop-blur-sm border-b border-[#E4E2DC]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title (single text element) */}
          <button
            type="button"
            onClick={() => {
              onNavigate('home');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="font-serif text-xl md:text-2xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E4000F]"
          >
            Alder &amp; Folio
          </button>

          {/* Zone 2: Concise single-line nav links (Desktop) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#575550]"
          >
            <button
              type="button"
              onClick={handleCatalogClick}
              className={`inline-flex items-center gap-1.5 hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b ${
                activeView === 'home' || activeView === 'book'
                  ? 'border-[#141413] text-[#141413]'
                  : 'border-transparent hover:border-[#C8C5BC]'
              }`}
            >
              <BookOpen className="w-4 h-4" strokeWidth={1.75} />
              <span>Catalog</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className={`inline-flex items-center gap-1.5 hover:text-[#141413] transition-colors whitespace-nowrap shrink-0 cursor-pointer pb-0.5 border-b ${
                activeView === 'orders'
                  ? 'border-[#141413] text-[#141413]'
                  : 'border-transparent hover:border-[#C8C5BC]'
              }`}
            >
              <Truck className="w-4 h-4" strokeWidth={1.75} />
              <span>Track Order</span>
            </button>
          </nav>

          {/* Zone 3: Icon-only Sign In / Account, Wishlist & Cart controls + Mobile Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('account')}
              aria-label={user ? `Account (${user.displayName || 'Reader'})` : 'Sign In'}
              title={user ? user.displayName || 'Account' : 'Sign In'}
              className={`relative inline-flex items-center justify-center w-11 h-11 rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4000F] ${
                activeView === 'account'
                  ? 'bg-[#FDECEC] text-[#D1000D]'
                  : 'text-[#141413] hover:bg-[#ECEAE4]'
              }`}
            >
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-[#DCD9D0]"
                />
              ) : (
                <User
                  className={`w-5 h-5 ${user ? 'fill-[#E4000F] text-[#E4000F]' : ''}`}
                  strokeWidth={1.75}
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => onNavigate('wishlist')}
              aria-label={`Wishlist, ${wishlist.length} saved items`}
              title="Wishlist"
              className={`relative inline-flex items-center justify-center w-11 h-11 rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4000F] ${
                activeView === 'wishlist'
                  ? 'bg-[#FDECEC] text-[#D1000D]'
                  : 'text-[#141413] hover:bg-[#ECEAE4]'
              }`}
            >
              <Heart
                className={`w-5 h-5 ${activeView === 'wishlist' ? 'fill-[#E4000F] text-[#E4000F]' : ''}`}
                strokeWidth={1.75}
              />
              {wishlist.length > 0 && (
                <span className="absolute top-1.5 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#E4000F] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              aria-label={`Cart, ${totalBagCount} items`}
              title="Cart"
              className="relative inline-flex items-center justify-center w-11 h-11 bg-[#E4000F] text-white rounded-md hover:bg-[#BE000C] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4000F]"
            >
              <ShoppingBag className="w-5 h-5" strokeWidth={1.75} />
              {totalBagCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#141413] border border-white text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                  {totalBagCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open mobile navigation menu"
              className="md:hidden inline-flex items-center justify-center w-11 h-11 text-[#141413] hover:bg-[#ECEAE4] rounded-md transition-colors cursor-pointer"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
        </div>
        <motion.div
          aria-hidden="true"
          style={{ scaleX }}
          className="h-[2px] bg-[#E4000F] origin-left"
        />
      </header>

      {/* Intuitive Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside
            aria-label="Mobile Navigation"
            className="fixed inset-y-0 right-0 w-full max-w-sm bg-[#F9F9F7] border-l border-[#E4E2DC] flex flex-col justify-between overflow-y-auto"
          >
            <div className="p-5 space-y-6">
              <div className="flex items-center justify-between border-b border-[#E4E2DC] pb-4">
                <span className="font-serif text-xl font-semibold text-[#141413]">
                  Alder &amp; Folio
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-11 h-11 inline-flex items-center justify-center text-[#141413] hover:bg-[#ECEAE4] rounded-md cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Quick Search inside mobile drawer */}
              <div>
                <label htmlFor="mobile-book-search" className="sr-only">
                  Search books, authors, or ISBN
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#6B6964] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="mobile-book-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      onSearchChange(e.target.value);
                      if (activeView !== 'home') onNavigate('home');
                    }}
                    placeholder="Search title, author, ISBN..."
                    className="w-full pl-10 pr-4 py-3 bg-white border border-[#DCD9D0] rounded-md text-sm text-[#141413] placeholder:text-[#78756E] focus:outline-none focus:border-[#E4000F]"
                  />
                </div>
              </div>

              {/* Primary Routes */}
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={handleCatalogClick}
                  className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#141413] hover:bg-[#ECEAE4] rounded-md transition-colors cursor-pointer"
                >
                  <BookOpen className="w-4 h-4 text-[#D1000D]" />
                  <span>Browse Catalog</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('wishlist');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center justify-between px-3 py-3 text-base font-medium text-[#141413] hover:bg-[#ECEAE4] rounded-md transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-3">
                    <Heart className="w-4 h-4 text-[#D1000D]" />
                    <span>Saved Wishlist</span>
                  </span>
                  <span className="text-sm text-[#6B6964] tabular-nums">{wishlist.length}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('orders');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#141413] hover:bg-[#ECEAE4] rounded-md transition-colors cursor-pointer"
                >
                  <Truck className="w-4 h-4 text-[#D1000D]" />
                  <span>Orders &amp; Shipping Tracking</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('account');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-3 text-left px-3 py-3 text-base font-medium text-[#141413] hover:bg-[#ECEAE4] rounded-md transition-colors cursor-pointer"
                >
                  <User className="w-4 h-4 text-[#D1000D]" />
                  <span>{user ? 'Reader Account & Shelf' : 'Account & Recommendations'}</span>
                </button>
              </div>

              {/* Categories Quick Filter */}
              <div className="pt-4 border-t border-[#E4E2DC]">
                <p className="px-3 text-xs font-medium text-[#6B6964] mb-2">
                  Browse by Category
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectCategory('All');
                      handleCatalogClick();
                    }}
                    className="flex items-center gap-2 text-left px-3 py-2.5 text-sm text-[#141413] hover:bg-[#ECEAE4] rounded-md cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#575550] shrink-0" />
                    <span>All Editions</span>
                  </button>
                  {BOOK_CATEGORIES.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => {
                          onSelectCategory(cat);
                          handleCatalogClick();
                        }}
                        className="flex items-center gap-2 text-left px-3 py-2.5 text-sm text-[#141413] hover:bg-[#ECEAE4] rounded-md cursor-pointer truncate"
                      >
                        <Icon className="w-3.5 h-3.5 text-[#575550] shrink-0" />
                        <span className="truncate">{cat}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Social Sign-In Footer in Mobile Drawer */}
            <div className="p-5 border-t border-[#E4E2DC] bg-[#F1F0EC]">
              {user ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[#141413] truncate">
                      {user.displayName}
                    </p>
                    <p className="text-xs text-[#6B6964] truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('account');
                      setMobileMenuOpen(false);
                    }}
                    className="px-3 py-2 text-xs font-medium bg-white border border-[#DCD9D0] rounded-md text-[#141413] shrink-0 cursor-pointer"
                  >
                    Profile
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={async () => {
                    await signInWithGoogle();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-3 px-4 bg-[#E4000F] text-white text-sm font-medium rounded-md hover:bg-[#BE000C] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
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
