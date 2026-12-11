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
  const { addToCart, formatBookAmount } = useStore();
  const [timeParts, setTimeParts] = useState(() => getRemainingTimeParts(Date.now()));
  const [addingKey, setAddingKey] = useState<string | null>(null);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setTimeParts(getRemainingTimeParts(Date.now()));
    }, 1000);
    return () => window.clearInterval(interval);
  }, []);

  const flashEntries = FLASH_SALE_DEALS.map((deal) => {
    const book = getBookById(deal.bookId);
    if (!book) return null;
    const edition = book.editions[deal.format];
    const claimedPercent = Math.min(
      95,
      Math.max(15, Math.round(((deal.totalAllocation - deal.itemsLeft) / deal.totalAllocation) * 100))
    );
    return { deal, book, edition, claimedPercent };
  }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  if (flashEntries.length === 0) {
    return null;
  }

  return (
    <section
      aria-labelledby="flash-sales-heading"
      className="w-full px-4 sm:px-6 lg:px-10 pt-5 md:pt-7 pb-3 bg-white"
    >
      <div className="rounded-2xl border border-black/[0.08] bg-white shadow-[0_14px_34px_-14px_rgba(15,23,42,0.1)] overflow-hidden">
        {/* Dodger Blue Flash Sales Top Strip */}
        <div className="bg-gradient-to-r from-[#1873CC] to-[#1E90FF] text-white px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Zap className="w-5 h-5 fill-white text-white shrink-0" aria-hidden="true" />
            <h2
              id="flash-sales-heading"
              className="font-serif text-lg sm:text-xl font-semibold tracking-tight whitespace-nowrap"
            >
              Flash Sales
            </h2>
          </div>

          <div
            aria-label={`Time left ${timeParts.hours} hours ${timeParts.minutes} minutes ${timeParts.seconds} seconds`}
            className="flex items-center gap-2 text-xs sm:text-sm font-medium tabular-nums"
          >
            <span className="text-white/90 whitespace-nowrap">Time Left:</span>
            <div className="inline-flex items-center gap-1 font-mono font-semibold">
              <span className="px-2 py-0.5 rounded-md bg-white/15 border border-white/20">
                {timeParts.hours}h
              </span>
              <span aria-hidden="true">:</span>
              <span className="px-2 py-0.5 rounded-md bg-white/15 border border-white/20">
                {timeParts.minutes}m
              </span>
              <span aria-hidden="true">:</span>
              <span className="px-2 py-0.5 rounded-md bg-white/15 border border-white/20">
                {timeParts.seconds}s
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onSeeAll}
            className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-white hover:text-white/90 hover:underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <span>See All</span>
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Deal Cards Strip (Horizontal scroll on mobile, 5-up grid on desktop) */}
        <div className="p-4 sm:p-5 bg-white">
          <div className="flex gap-3.5 overflow-x-auto no-scrollbar snap-x snap-mandatory lg:grid lg:grid-cols-5 lg:gap-4 lg:overflow-visible">
            {flashEntries.map(({ deal, book, edition, claimedPercent }, idx) => {
              const dealKey = `${book.id}:${deal.format}`;
              const isAdding = addingKey === dealKey;

              return (
                <motion.article
                  key={dealKey}
                  whileHover={{ y: -3 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="snap-start w-[172px] sm:w-[196px] lg:w-auto h-full shrink-0 rounded-xl border border-black/[0.08] bg-white hover:shadow-[0_14px_28px_-12px_rgba(15,23,42,0.16)] transition-shadow overflow-hidden flex flex-col"
                >
                  <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden shrink-0">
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

                    <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#EAF4FF] text-[#1873CC] text-xs font-semibold tabular-nums shadow-xs">
                      -{deal.discountPercent}%
                    </span>
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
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
                          {formatBookAmount(deal.flashKesPrice)}
                        </span>
                        <span className="text-xs text-[#6E6E73] line-through tabular-nums">
                          {formatBookAmount(edition.kesPrice)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {/* Jumia-style remaining stock bar */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] text-[#515154] tabular-nums">
                          <span>{deal.itemsLeft} copies left</span>
                          <span>{claimedPercent}% claimed</span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={`${deal.itemsLeft} copies remaining`}
                          aria-valuenow={claimedPercent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          className="h-1.5 w-full bg-[#F5F5F7] rounded-full overflow-hidden"
                        >
                          <div
                            className={`h-full bg-[#1E90FF] rounded-full transition-all duration-300 ${
                              claimedPercent >= 84
                                ? 'w-5/6'
                                : claimedPercent >= 74
                                  ? 'w-3/4'
                                  : 'w-2/3'
                            }`}
                          />
                        </div>
                      </div>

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
                        className="w-full h-9 px-3 liquid-cta-blue rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <ShoppingCart className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                        <span>{isAdding ? 'Adding...' : `Buy ${edition.label}`}</span>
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
