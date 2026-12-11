import { useMemo } from 'react';
import { ArrowRight, BookOpen, Headphones, ShieldCheck, Zap } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Book, BookCategory } from '../types/bookstore';
import { BookImage } from './BookImage';

interface StorefrontHeroProps {
  onSelectBook: (book: Book) => void;
  onSelectCategory: (category: BookCategory | 'All') => void;
  onOpenLibrary: () => void;
}

export function StorefrontHero({
  onSelectBook,
  onSelectCategory,
  onOpenLibrary,
}: StorefrontHeroProps) {
  const { books } = useStore();

  const featuredThree = useMemo(() => {
    const sorted = [...books].sort(
      (a, b) => Number(b.featured) - Number(a.featured) || Number(b.trending) - Number(a.trending)
    );
    return sorted.slice(0, 3);
  }, [books]);

  return (
    <section
      aria-label="Featured bookstore banner"
      className="w-full px-4 sm:px-6 lg:px-10 pt-6 pb-2 bg-white"
    >
      <div className="rounded-3xl border border-[#1E90FF]/15 bg-gradient-to-r from-[#F2F8FF] via-white to-[#F2F8FF] px-6 py-8 sm:px-10 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Clean Headline & Actions */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#1873CC]">
                MeLibrary Digital Bookstore
              </p>
              <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-semibold text-[#1D1D1F] leading-[1.12] tracking-tight max-w-xl">
                Read instantly. Listen anywhere.
              </h1>
              <p className="text-sm sm:text-base text-[#515154] max-w-lg leading-relaxed">
                Curated digital books with built-in reading tools and clear studio audio — checkout
                in seconds with M-Pesa or Card.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('All');
                  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[44px] px-6 py-2.5 liquid-cta-blue text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Shop Books</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={onOpenLibrary}
                className="min-h-[44px] px-5 py-2.5 bg-white hover:bg-[#F5F5F7] border border-black/[0.12] text-[#1D1D1F] text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer transition-colors"
              >
                <BookOpen className="w-4 h-4 text-[#1873CC]" />
                <span>My Library</span>
              </button>
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6E6E73]">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-[#1E90FF]" />
                <span>Instant access</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Headphones className="w-3.5 h-3.5 text-[#1E90FF]" />
                <span>Studio audio</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-[#1E90FF]" />
                <span>M-Pesa &amp; Card</span>
              </span>
            </div>
          </div>

          {/* Right: Clean Trio of Book Covers (Zero Box-Inside-Box Clutter) */}
          {featuredThree.length > 0 && (
            <div className="lg:col-span-5 flex items-center justify-center lg:justify-end gap-3 sm:gap-4">
              {featuredThree.map((book, idx) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onSelectBook(book)}
                  aria-label={`View ${book.title}`}
                  className={`relative aspect-[3/4] rounded-2xl overflow-hidden bg-[#F5F5F7] border border-black/[0.08] shadow-[0_18px_36px_-14px_rgba(15,23,42,0.22)] hover:-translate-y-1.5 transition-transform duration-300 cursor-pointer shrink-0 ${
                    idx === 1
                      ? 'w-32 sm:w-36 -mt-3 z-10 ring-2 ring-[#1E90FF]/25'
                      : 'w-24 sm:w-28 opacity-95'
                  }`}
                >
                  <BookImage
                    src={book.coverImage}
                    alt={book.title}
                    title={book.title}
                    author={book.author}
                    priority={idx === 1}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
