import { useEffect, useState } from 'react';
import { ChevronRight, ShoppingCart, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { FLASH_SALE_DEALS, getBookById } from '../data/books';
import type { Book } from '../types/bookstore';
import { BookImage } from './BookImage';

interface FlashSaleSectionProps {
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
  onSeeAll: () => void;
}

const FLASH_CYCLE_MS = 6 * 60 * 60 * 1000;

function getRemainingTimeParts(nowMs: number) {
  const remainder = FLASH_CYCLE_MS - (nowMs % FLASH_CYCLE_MS);
  const totalSeconds = Math.max(0, Math.floor(remainder / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return {
    hours: String(hours).padStart(2, '0'),
    minutes: String(minutes).padStart(2, '0'),
    seconds: String(seconds).padStart(2, '0'),
  };
}

export function FlashSaleSection({
  onSelectBook,
  onOpenCart,
  onSeeAll,
}: FlashSaleSectionProps) {
  const { addToCart, formatBookAmount, getAlgorithmicPriceForBook } = useStore();
  const [timeParts, setTimeParts] = useState(() => getRemainingTimeParts(Date.now()));
  const [addingKey, setAddingKey] = useState<string | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimeParts(getRemainingTimeParts(Date.now()));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  // Deduplicate by book.id so each book appears ONCE (no duplicate EPUB + PDF cards)
  const flashEntries = (() => {
    const byBookId = new Map<
      string,
      {
        deal: (typeof FLASH_SALE_DEALS)[number];
        book: Book;
        edition: Book['editions']['epub'];
        pricing: ReturnType<typeof getAlgorithmicPriceForBook>;
      }
    >();

    for (const deal of FLASH_SALE_DEALS) {
      const book = getBookById(deal.bookId);
      if (!book) continue;
      const edition = book.editions[deal.format];
      const pricing = getAlgorithmicPriceForBook(book, deal.format);
      if (pricing.discountPercent <= 0) continue;

      const existing = byBookId.get(book.id);
      if (
        !existing ||
        pricing.discountPercent > existing.pricing.discountPercent ||
        (pricing.discountPercent === existing.pricing.discountPercent &&
          deal.format === 'epub' &&
          existing.deal.format !== 'epub')
      ) {
        byBookId.set(book.id, { deal, book, edition, pricing });
      }
    }

    return Array.from(byBookId.values())
      .sort((a, b) => b.pricing.discountPercent - a.pricing.discountPercent)
      .slice(0, 10);
  })();

  if (flashEntries.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="flash-sales-heading"
      className="w-full px-4 sm:px-6 lg:px-10 py-6 bg-white"
    >
      <div className="rounded-[28px] border border-[#E8EAED] bg-[#F8F9FA] p-5 sm:p-7 space-y-5">
        {/* Google Store Clean Deals Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h2
              id="flash-sales-heading"
              className="text-xl sm:text-2xl font-semibold text-[#202124] tracking-tight whitespace-nowrap"
            >
              Limited-time deals
            </h2>
            <span
              aria-label={`Time left ${timeParts.hours} hours ${timeParts.minutes} minutes ${timeParts.seconds} seconds`}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EAF4FF] text-[#1873CC] text-xs font-medium tabular-nums"
            >
              <Zap className="w-3.5 h-3.5 fill-[#1E90FF] text-[#1E90FF] shrink-0" aria-hidden="true" />
              <span>
                Ends in {timeParts.hours}h {timeParts.minutes}m {timeParts.seconds}s
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-sm font-medium text-[#1873CC] hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>See all</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clean 5-Column Deal Cards */}
        <div>
          <div className="flex gap-4 overflow-x-auto no-scrollbar snap-x snap-mandatory lg:grid lg:grid-cols-5 lg:gap-5 lg:overflow-visible">
            {flashEntries.map(({ deal, book, edition, pricing }, idx) => {
              const dealKey = `${book.id}:${deal.format}`;
              const isAdding = addingKey === dealKey;

              return (
                <motion.article
                  key={dealKey}
                  whileHover={{ y: -2 }}
                  transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }}
                  className="snap-start w-[172px] sm:w-[196px] lg:w-auto h-full shrink-0 rounded-2xl border border-[#E8EAED] bg-white p-3 hover:shadow-[0_4px_12px_rgba(60,64,67,0.12)] transition-shadow flex flex-col gap-3"
                >
                  <div className="relative aspect-[3/4] rounded-xl bg-[#F1F3F4] overflow-hidden shrink-0">
                    <a
                      href={`/books/${book.slug}`}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                          return;
                        }
                        e.preventDefault();
                        onSelectBook(book);
                      }}
                      aria-label={`View ${book.title} flash deal`}
                      className="block w-full h-full cursor-pointer"
                    >
                      <BookImage
                        src={book.coverImage}
                        alt={`${book.title} by ${book.author}`}
                        title={book.title}
                        author={book.author}
                        priority={idx < 2}
                        className="w-full h-full object-cover transition-transform duration-500 ease-out hover:scale-[1.04]"
                      />
                    </a>

                    {pricing.discountPercent > 0 && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#EAF4FF] text-[#1873CC] text-xs font-semibold tabular-nums shadow-xs">
                        -{pricing.discountPercent}%
                      </span>
                    )}
                  </div>

                  <div className="flex-1 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <p className="text-[11px] text-[#6E6E73] truncate">
                        {book.author} · {edition.label}
                      </p>
                      <a
                        href={`/books/${book.slug}`}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
                            return;
                          }
                          e.preventDefault();
                          onSelectBook(book);
                        }}
                        className="font-serif text-sm font-semibold text-[#1D1D1F] hover:text-[#1873CC] transition-colors line-clamp-2 min-h-[2.5rem] leading-snug block"
                      >
                        {book.title}
                      </a>

                      <div className="flex items-baseline gap-2 pt-0.5 flex-wrap">
                        <span className="text-base font-semibold text-[#1D1D1F] tabular-nums">
                          {formatBookAmount(pricing.finalKesPrice)}
                        </span>
                        {pricing.discountPercent > 0 && (
                          <span className="text-xs text-[#6E6E73] line-through tabular-nums">
                            {formatBookAmount(pricing.baseKesPrice)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={isAdding}
                        onClick={async () => {
                          setAddingKey(dealKey);
                          try {
                            await addToCart(book.id, deal.format);
                            onOpenCart();
                          } finally {
                            setAddingKey(null);
                          }
                        }}
                        className="w-full h-8 px-3 liquid-cta-blue rounded-full text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <ShoppingCart className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span>{isAdding ? 'Adding...' : 'Add to Cart'}</span>
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
