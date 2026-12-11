import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Flame,
  Headphones,
  Heart,
  Library,
  ShoppingCart,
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
import type { Book, BookCategory } from '../types/bookstore';
import { BookImage } from './BookImage';

interface HeroShowcaseProps {
  onSelectBook: (book: Book) => void;
  onOpenCart: () => void;
  onSelectAisle?: (category: BookCategory | 'All') => void;
  onOpenLibrary?: () => void;
}

const AUTO_SCROLL_PX_PER_SEC = 38;
const NUDGE_STEP_PX = 216;
const EDGE_PAUSE_MS = 1100;

export function HeroShowcase({
  onSelectBook,
  onOpenCart,
  onSelectAisle,
  onOpenLibrary,
}: HeroShowcaseProps) {
  const { books, categories, addToCart, isInWishlist, toggleWishlist, formatBookAmount } =
    useStore();
  const prefersReducedMotion = useReducedMotion();

  const sectionRef = useRef<HTMLElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const maxScrollRef = useRef(0);
  const directionRef = useRef<-1 | 1>(-1);
  const edgePauseUntilRef = useRef(0);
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

  const x = useMotionValue(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });
  const scrollY = useTransform(scrollYProgress, [0, 1], [0, 28]);
  const scrollScale = useTransform(scrollYProgress, [0, 1], [1, 0.975]);
  const scrollOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.84]);

  const clampX = useCallback((value: number): number => {
    const maxScroll = maxScrollRef.current;
    if (maxScroll <= 0) return 0;
    return Math.max(-maxScroll, Math.min(0, value));
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    const container = containerRef.current;
    if (!track || !container) return;

    const measure = () => {
      maxScrollRef.current = Math.max(0, track.scrollWidth - container.clientWidth);
      x.set(clampX(x.get()));
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(container);
    return () => observer.disconnect();
  }, [x, clampX, showcaseBooks.length]);

  useAnimationFrame((time, delta) => {
    if (isPaused || prefersReducedMotion) return;
    const maxScroll = maxScrollRef.current;
    if (maxScroll <= 0) return;
    if (time < edgePauseUntilRef.current) return;

    const step = (AUTO_SCROLL_PX_PER_SEC * Math.min(delta, 64)) / 1000;
    const next = x.get() + directionRef.current * step;

    if (next <= -maxScroll) {
      x.set(-maxScroll);
      directionRef.current = 1;
      edgePauseUntilRef.current = time + EDGE_PAUSE_MS;
    } else if (next >= 0) {
      x.set(0);
      directionRef.current = -1;
      edgePauseUntilRef.current = time + EDGE_PAUSE_MS;
    } else {
      x.set(next);
    }
  });

  const handleNudge = (direction: -1 | 1) => {
    const current = x.get();
    const target = clampX(current + (direction === 1 ? -NUDGE_STEP_PX : NUDGE_STEP_PX));
    animate(x, target, {
      duration: 0.45,
      ease: [0.16, 1, 0.3, 1],
    });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
      e.preventDefault();
      x.set(clampX(x.get() - e.deltaX));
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
        <div className="space-y-6">
          {/* Sunlit Real-Life Library Entrance Banner (Pure White Walls + Brass Signage) */}
          <div className="pb-6 border-b border-black/[0.08] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="space-y-2.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="library-brass-plaque">
                  <Library className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Main Reading Hall</span>
                </span>
                <span className="text-xs text-[#6E6E73] tabular-nums">
                  {books.length} volumes on shelf · Read &amp; Listen
                </span>
              </div>

              <h2 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1D1D1F] leading-tight">
                Step into your quiet reading hall.
              </h2>
              <p className="text-sm text-[#515154] leading-relaxed">
                Browse warm oak shelves by aisle, open any volume at your reading desk with
                bookmarks and notes, or listen hands-free with clear studio voices.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenLibrary && (
                <button
                  type="button"
                  onClick={onOpenLibrary}
                  className="min-h-[42px] px-4 py-2 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>My Bookshelf</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onSelectAisle?.('All');
                  document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[42px] px-4 py-2 bg-white hover:bg-[#F5F5F7] border border-black/10 text-[#1D1D1F] text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Headphones className="w-4 h-4 text-[#C40007]" />
                <span>Browse All Aisles</span>
              </button>
            </div>
          </div>

          {/* Library Aisle Signposts */}
          {onSelectAisle && categories.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6E6E73] shrink-0 pr-1">
                Aisles:
              </span>
              {categories.map((cat, idx) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    onSelectAisle(cat);
                    document.getElementById('catalog-section')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-[#F5F5F7] border border-black/[0.09] text-xs font-medium text-[#1D1D1F] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  <span className="font-mono text-[10px] text-[#7c5218] dark:text-[#f3d299]">
                    0{idx + 1}
                  </span>
                  <span>{cat}</span>
                </button>
              ))}
            </div>
          )}

          {/* New Arrivals Oak Shelf Header */}
          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="inline-flex items-center gap-2.5">
              <span className="library-brass-plaque">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                <span>New Arrivals Shelf</span>
              </span>
              <span className="hidden sm:inline text-xs text-[#6E6E73]">
                Freshly shelved volumes
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleNudge(-1)}
                aria-label="Slide newly published books left"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-black/[0.08] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleNudge(1)}
                aria-label="Slide newly published books right"
                className="w-9 h-9 inline-flex items-center justify-center rounded-xl border border-black/[0.08] bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Continuous Horizontal Bookshelf Track + Warm Oak Shelf Plank */}
          <div className="relative">
          <div
            ref={containerRef}
            onWheel={handleWheel}
            className="relative -mx-4 px-4 pt-3 pb-2 overflow-hidden no-scrollbar"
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
              {showcaseBooks.map((book, idx) => {
                const saved = isInWishlist(book.id);

                return (
                  <motion.article
                    key={book.id}
                    onFocus={() => setIsPaused(true)}
                    onBlur={() => setIsPaused(false)}
                    whileHover={{ y: -6 }}
                    transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                    className="group relative w-[172px] sm:w-[196px] lg:w-[216px] xl:w-[228px] shrink-0 bg-white border border-black/[0.07] rounded-2xl overflow-hidden flex flex-col shadow-[0_10px_24px_-12px_rgba(30,20,10,0.18)]"
                  >
                    <div className="relative aspect-[3/4] bg-[#F5F5F7] overflow-hidden shrink-0 library-book-cover">
                      <div aria-hidden="true" className="library-book-spine" />
                      <a
                        href={`/books/${book.slug}`}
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
                          priority={idx < 2}
                          className="w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                      </a>

                      <button
                        type="button"
                        onClick={() => toggleWishlist(book.id, 'epub')}
                        aria-label={
                          saved
                            ? `Remove ${book.title} from wishlist`
                            : `Save ${book.title} to wishlist`
                        }
                        className="absolute top-2 right-2 z-10 w-8 h-8 inline-flex items-center justify-center rounded-full bg-white/90 backdrop-blur-md border border-black/10 text-[#1D1D1F] hover:bg-white transition-colors cursor-pointer"
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            saved ? 'fill-[#F40009] text-[#F40009]' : 'text-[#515154]'
                          }`}
                        />
                      </button>
                    </div>

                    <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
                      <div className="space-y-1">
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
                          onClick={(e) => {
                            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                            e.preventDefault();
                            onSelectBook(book);
                          }}
                          className="font-serif text-sm font-semibold text-[#1D1D1F] group-hover:text-[#C40007] transition-colors text-left line-clamp-2 min-h-[2.5rem] leading-snug block w-full cursor-pointer"
                        >
                          {book.title}
                        </a>
                        <p className="text-xs text-[#515154] truncate">{book.author}</p>
                      </div>

                      <div className="pt-2 border-t border-black/[0.06] flex flex-col items-center gap-2">
                        <span className="text-xs font-semibold text-[#1D1D1F] tabular-nums text-center">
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
                          onClick={async () => {
                            await addToCart(book.id, 'epub');
                            onOpenCart();
                          }}
                          aria-label={`Add ${book.title} to cart`}
                          title={`Add EPUB (${formatBookAmount(book.editions.epub.kesPrice)})`}
                          className="w-full h-8 inline-flex items-center justify-center gap-1.5 liquid-cta-blue rounded-xl text-xs font-medium cursor-pointer"
                        >
                          <ShoppingCart className="w-3.5 h-3.5" strokeWidth={1.75} />
                          <span>Add</span>
                        </button>
                      </div>
                    </div>
                  </motion.article>
                );
              })}
            </motion.div>
          </div>
          {/* Continuous Warm Oak Wooden Bookshelf Plank */}
          <div aria-hidden="true" className="library-shelf-plank mx-0 mt-1" />
          </div>
        </div>
      </motion.div>
    </section>
  );
}
