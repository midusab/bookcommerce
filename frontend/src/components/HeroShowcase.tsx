import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  ShoppingBasket,
  Sparkles,
} from 'lucide-react';
import {
  animate,
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { BOOKS, getEffectiveKesPrice } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book } from '../types/bookstore';
import { BookImage } from './BookImage';

interface HeroShowcaseProps {
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
}

const AUTO_SCROLL_PX_PER_SEC = 44;
const NUDGE_STEP_PX = 296;

export function HeroShowcase({ onSelectBook, onOpenCart }: HeroShowcaseProps) {
  const { books, addToCart, isInWishlist, toggleWishlist, formatBookAmount } = useStore();
  const prefersReducedMotion = useReducedMotion();

  const sectionRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const halfWidthRef = useRef(0);
  const resumeTimerRef = useRef<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  const showcaseBooks = useMemo(() => {
    return [...books].sort((a, b) => {
      const aScore = (a.newArrival ? 2 : 0) + (a.publishedYear >= 2026 ? 1 : 0);
      const bScore = (b.newArrival ? 2 : 0) + (b.publishedYear >= 2026 ? 1 : 0);
      return bScore - aScore || b.publishedYear - a.publishedYear;
    });
  }, [books]);

  const loopedBooks = useMemo(
    () => [...showcaseBooks, ...showcaseBooks],
    [showcaseBooks]
  );

  const x = useMotionValue(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const scrollY = useTransform(scrollYProgress, [0, 1], [0, 28]);
  const scrollScale = useTransform(scrollYProgress, [0, 1], [1, 0.975]);
  const scrollOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.84]);

  const wrapX = useCallback((value: number): number => {
    const half = halfWidthRef.current;
    if (half <= 0) return value;
    let next = value % half;
    if (next > 0) next -= half;
    return next;
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    const measure = () => {
      halfWidthRef.current = track.scrollWidth / 2;
      x.set(wrapX(x.get()));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, [x, wrapX, loopedBooks.length]);

  useAnimationFrame((_time, delta) => {
    if (isPaused || prefersReducedMotion) return;
    const half = halfWidthRef.current;
    if (half <= 0) return;
    const step = (AUTO_SCROLL_PX_PER_SEC * delta) / 1000;
    x.set(wrapX(x.get() - step));
  });

  const handleNudge = (direction: -1 | 1) => {
    const current = x.get();
    const target = current + (direction === 1 ? -NUDGE_STEP_PX : NUDGE_STEP_PX);
    animate(x, target, {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        const wrapped = wrapX(latest);
        if (wrapped !== latest) {
          x.set(wrapped);
        }
      },
      onComplete: () => {
        x.set(wrapX(x.get()));
      },
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
      e.preventDefault();
      x.set(wrapX(x.get() - e.deltaX));
    }
  };

  const scheduleResume = () => {
    if (resumeTimerRef.current !== null) {
      window.clearTimeout(resumeTimerRef.current);
    }
    resumeTimerRef.current = window.setTimeout(() => setIsPaused(false), 180);
  };

  if (showcaseBooks.length === 0) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      aria-label="Newly Published Carousel"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onPointerDown={() => setIsPaused(true)}
      onPointerUp={scheduleResume}
      onPointerCancel={scheduleResume}
      className="relative w-full pt-5 md:pt-7 pb-4 overflow-hidden bg-white"
    >
      <motion.div
        style={
          prefersReducedMotion
            ? undefined
            : { y: scrollY, scale: scrollScale, opacity: scrollOpacity }
        }
        className="w-full px-4 sm:px-6 lg:px-10"
      >
        <div className="space-y-5">
          {/* Minimal Icon-Driven Carousel Header */}
          <div className="flex items-center justify-between gap-4">
            <div className="inline-flex items-center gap-2 text-xs font-medium text-[#515154]">
              <Sparkles className="w-3.5 h-3.5 text-[#F40009]" />
              <span>Newly Published</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNudge(-1)}
                aria-label="Slide newly published books left"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-black/[0.08] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBEF] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleNudge(1)}
                aria-label="Slide newly published books right"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-black/[0.08] bg-[#F5F5F7] text-[#1D1D1F] hover:bg-[#EBEBEF] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Continuous Horizontal Carousel Track */}
          <div
            onWheel={handleWheel}
            className="relative -mx-4 px-4 py-4 overflow-hidden no-scrollbar"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-white to-transparent z-10"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent z-10"
            />

            <motion.div
              ref={trackRef}
              style={{ x }}
              className="flex items-stretch gap-5 w-max will-change-transform"
            >
              {loopedBooks.map((book, idx) => {
                const saved = isInWishlist(book.id);
                const isDuplicate = idx >= showcaseBooks.length;

                return (
                  <motion.article
                    key={`${book.id}-${idx}`}
                    aria-hidden={isDuplicate ? true : undefined}
                    onFocus={() => setIsPaused(true)}
                    onBlur={() => setIsPaused(false)}
                    whileHover={{ y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="group relative w-[224px] sm:w-[252px] lg:w-[276px] shrink-0 liquid-glass-card rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden">
                      <a
                        href={`/books/${book.slug}`}
                        tabIndex={isDuplicate ? -1 : 0}
                        onClick={(e) => {
                          if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                          e.preventDefault();
                          onSelectBook(book);
                        }}
                        className="w-full h-full block cursor-pointer"
                        aria-label={`Open ${book.title}`}
                      >
                        <BookImage
                          src={book.coverImage}
                          alt={`${book.title} by ${book.author}`}
                          title={book.title}
                          author={book.author}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                      </a>

                      <button
                        type="button"
                        tabIndex={isDuplicate ? -1 : 0}
                        onClick={() => toggleWishlist(book.id, 'epub')}
                        aria-label={
                          saved
                            ? `Remove ${book.title} from wishlist`
                            : `Save ${book.title} to wishlist`
                        }
                        className="absolute top-2.5 right-2.5 w-9 h-9 inline-flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md border border-black/10 text-[#1D1D1F] hover:bg-white transition-colors cursor-pointer"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            saved ? 'fill-[#F40009] text-[#F40009]' : 'text-[#515154]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-3">
                      <div>
                        <p className="text-[11px] text-[#6E6E73] inline-flex items-center gap-1 truncate max-w-full tabular-nums">
                          {book.newArrival ? (
                            <Sparkles className="w-3 h-3 text-[#F40009] shrink-0" />
                          ) : (
                            <Flame className="w-3 h-3 text-[#F40009] shrink-0" />
                          )}
                          <span className="truncate">
                            {book.publishedYear} · {book.category}
                          </span>
                        </p>
                        <a
                          href={`/books/${book.slug}`}
                          tabIndex={isDuplicate ? -1 : 0}
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            onSelectBook(book);
                          }}
                          className="font-serif text-base font-semibold text-[#1D1D1F] group-hover:text-[#C40007] transition-colors text-left truncate block w-full mt-0.5 cursor-pointer"
                        >
                          {book.title}
                        </a>
                        <p className="text-xs text-[#515154] truncate">{book.author}</p>
                      </div>

                      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-black/[0.06]">
                        <span className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
                          From{' '}
                          {formatBookAmount(
                            Math.min(
                              getEffectiveKesPrice(book, 'epub'),
                              getEffectiveKesPrice(book, 'pdf')
                            )
                          )}
                        </span>
                        <button
                          type="button"
                          tabIndex={isDuplicate ? -1 : 0}
                          onClick={async () => {
                            await addToCart(book.id, 'epub');
                            onOpenCart();
                          }}
                          aria-label={`Add ${book.title} to cart`}
                          title={`Add EPUB (${formatBookAmount(book.editions.epub.kesPrice)})`}
                          className="w-9 h-9 inline-flex items-center justify-center liquid-cta-blue rounded-xl cursor-pointer shrink-0"
                        >
                          <ShoppingBasket className="w-4 h-4" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          </div>
        </div>
      </motion.div>
    </section>
  );
}
