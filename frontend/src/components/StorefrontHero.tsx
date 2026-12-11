import { useMemo } from 'react';
import { ChevronRight } from 'lucide-react';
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
      <div className="rounded-[28px] bg-[#F8F9FA] border border-[#E8EAED] px-6 py-9 sm:px-12 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left: Signature Google Store typography & pill CTA */}
          <div className="lg:col-span-7 space-y-5">
            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-[44px] font-semibold text-[#202124] leading-[1.12] tracking-tight max-w-xl">
                Books built for how you read and listen.
              </h1>
              <p className="text-sm sm:text-base text-[#5F6368] max-w-lg leading-relaxed">
                Open books instantly in MeLibrary or listen with clear studio voices. Fast checkout
                with M-Pesa and Card.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  onSelectCategory('All');
                  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="h-11 px-7 liquid-cta-blue text-sm font-medium rounded-full inline-flex items-center justify-center cursor-pointer"
              >
                Explore books
              </button>

              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-1 text-sm font-medium text-[#1873CC] hover:underline underline-offset-4 cursor-pointer"
              >
                <span>Open My Library</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Right: Clean Google Play Books floating cover showcase */}
          {featuredThree.length > 0 && (
            <div className="lg:col-span-5 flex items-center justify-center lg:justify-end gap-4">
              {featuredThree.map((book, idx) => (
                <button
                  key={book.id}
                  type="button"
                  onClick={() => onSelectBook(book)}
                  aria-label={`View ${book.title}`}
                  className={`relative aspect-[3/4] rounded-2xl overflow-hidden bg-white shadow-[0_2px_6px_rgba(60,64,67,0.16),0_12px_28px_rgba(60,64,67,0.12)] hover:-translate-y-1.5 transition-transform duration-200 cursor-pointer shrink-0 ${
                    idx === 1 ? 'w-32 sm:w-36 -mt-3 z-10' : 'w-24 sm:w-28'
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
