import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowLeft,
  Book as BookIcon,
  BookOpen,
  Building2,
  Calendar,
  Check,
  Copy,
  Download,
  Edit3,
  Feather,
  FileText,
  Globe,
  Hash,
  Heart,
  Mail,
  Minus,
  Package,
  Plus,
  Ruler,
  Share2,
  ShoppingBag,
  Star,
  Tablet,
  Trash2,
} from 'lucide-react';
import { formatKES } from '../data/books';
import { useStore } from '../context/StoreContext';
import type { Book, BookFormat, ReviewItem } from '../types/bookstore';
import { formatLabel, getProductPairings } from '../utils/recommendations';
import { BookImage } from './BookImage';

interface BookDetailViewProps {
  book: Book;
  onBack: () => void;
  onOpenCart: () => void;
  onSelectBook: (book: Book) => void;
}

const FORMAT_ORDER: BookFormat[] = ['hardcover', 'paperback', 'ebook'];

const FORMAT_ICONS: Record<BookFormat, typeof BookIcon> = {
  hardcover: BookIcon,
  paperback: BookOpen,
  ebook: Tablet,
};

export function BookDetailView({
  book,
  onBack,
  onOpenCart,
  onSelectBook,
}: BookDetailViewProps) {
  const {
    user,
    orders,
    cart,
    signInWithGoogle,
    addToCart,
    isInWishlist,
    toggleWishlist,
    getReviewsForBook,
    submitReview,
    updateReview,
    deleteReview,
    showToast,
  } = useStore();

  const [selectedFormat, setSelectedFormat] = useState<BookFormat>('hardcover');
  const [quantity, setQuantity] = useState(1);
  const [showExcerpt, setShowExcerpt] = useState(false);

  // Share dropdown state
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const shareMenuRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!shareMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (shareMenuRef.current && !shareMenuRef.current.contains(e.target as Node)) {
        setShareMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShareMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [shareMenuOpen]);

  // Review state
  const [reviewFilter, setReviewFilter] = useState<BookFormat | 'all'>('all');
  const [rating, setRating] = useState(5);
  const [reviewFormat, setReviewFormat] = useState<BookFormat>('hardcover');
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [editingReviewId, setEditingReviewId] = useState<string | null>(null);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?book=${encodeURIComponent(book.slug)}`
      : `?book=${encodeURIComponent(book.slug)}`;
  const shareSummary = `${book.title} by ${book.author} — Alder & Folio`;
  const mailtoHref = `mailto:?subject=${encodeURIComponent(shareSummary)}&body=${encodeURIComponent(
    `Take a look at "${book.title}" by ${book.author} at Alder & Folio:\n\n${shareUrl}`
  )}`;
  const xShareHref = `https://twitter.com/intent/tweet?text=${encodeURIComponent(
    shareSummary
  )}&url=${encodeURIComponent(shareUrl)}`;
  const linkedInShareHref = `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(
    shareUrl
  )}`;
  const facebookShareHref = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(
    shareUrl
  )}`;

  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = shareUrl;
        input.setAttribute('readonly', '');
        input.style.position = 'absolute';
        input.style.left = '-9999px';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        document.body.removeChild(input);
      }
      setCopiedLink(true);
      showToast('Book link copied to clipboard');
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      showToast('Unable to copy link automatically');
    }
  };

  const edition = book.editions[selectedFormat];
  const saved = isInWishlist(book.id);
  const allBookReviews = getReviewsForBook(book.id);
  const pairedBooks = getProductPairings(book, orders, cart, 4);

  const filteredReviews =
    reviewFilter === 'all'
      ? allBookReviews
      : allBookReviews.filter((r) => r.format === reviewFilter);

  const avgRating =
    allBookReviews.length > 0
      ? (allBookReviews.reduce((sum, r) => sum + r.rating, 0) / allBookReviews.length).toFixed(1)
      : '5.0';

  const handleAddToBag = async () => {
    await addToCart(book.id, selectedFormat, selectedFormat === 'ebook' ? 1 : quantity);
    onOpenCart();
  };

  const handleStartEdit = (rev: ReviewItem) => {
    setEditingReviewId(rev.id);
    setRating(rev.rating);
    setReviewFormat(rev.format);
    setReviewTitle(rev.title);
    setReviewComment(rev.comment);
    document.getElementById('write-review-form')?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);

    if (reviewTitle.trim().length < 2) {
      setReviewError('Please add a brief headline (at least 2 characters).');
      return;
    }
    if (reviewComment.trim().length < 10) {
      setReviewError('Please share at least 10 characters in your review.');
      return;
    }

    setSubmittingReview(true);
    try {
      if (editingReviewId) {
        await updateReview(editingReviewId, {
          rating,
          format: reviewFormat,
          title: reviewTitle,
          comment: reviewComment,
        });
        setEditingReviewId(null);
      } else {
        await submitReview({
          bookId: book.id,
          rating,
          format: reviewFormat,
          title: reviewTitle,
          comment: reviewComment,
        });
      }
      setReviewTitle('');
      setReviewComment('');
      setRating(5);
    } catch (err) {
      let readable = err instanceof Error ? err.message : 'Unable to submit review.';
      try {
        const parsed = JSON.parse(readable);
        if (parsed && typeof parsed.error === 'string') {
          readable = parsed.error;
        }
      } catch {
        // Keep readable string
      }
      setReviewError(readable);
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-8 md:py-12 pb-24 md:pb-14">
      {/* Back navigation */}
      <div className="mb-8 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#F5F5F7] border border-black/10 text-sm font-medium text-[#1D1D1F] hover:bg-black/[0.06] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Catalog</span>
        </button>
      </div>

      {/* Contiguous Purchase Module */}
      <div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Sticky Gallery & Excerpt Reader */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div className="aspect-[3/4] bg-[#F5F5F7] border border-black/[0.08] rounded-2xl overflow-hidden shadow-[0_20px_40px_-14px_rgba(15,23,42,0.16)]">
              <BookImage
                src={book.coverImage}
                alt={`${book.title} by ${book.author}`}
                title={book.title}
                author={book.author}
                className="w-full h-full object-cover"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowExcerpt((prev) => !prev)}
              className="w-full py-3 px-4 bg-[#F5F5F7] border border-black/10 rounded-xl text-sm font-medium text-[#1D1D1F] hover:bg-black/[0.06] transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <BookOpen className="w-4 h-4 text-[#D1000D]" />
              <span>{showExcerpt ? 'Hide Opening Excerpt' : 'Read Opening Excerpt'}</span>
            </button>

            <AnimatePresence initial={false}>
              {showExcerpt && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="liquid-glass-subtle rounded-2xl p-6 space-y-3"
                >
                  <p className="text-xs font-medium text-[#6E6E73]">
                    Excerpt · {book.tableOfContents[0]}
                  </p>
                  <blockquote className="font-serif text-base leading-relaxed text-[#1D1D1F] italic">
                    “{book.excerpt}”
                  </blockquote>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Right Purchase Module & Story Details */}
          <div className="lg:col-span-7 space-y-8">
            <div className="space-y-3 border-b border-black/[0.08] pb-6">
              <div className="flex items-center gap-2 text-xs text-[#6E6E73]">
                <span>{book.category}</span>
                <span aria-hidden="true">·</span>
                <span>{book.publisher}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{book.pages} pages</span>
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-[#1D1D1F] leading-tight text-balance">
                {book.title}
              </h1>

              <p className="text-base text-[#515154]">{book.subtitle}</p>

              <div className="flex flex-wrap items-center gap-4 pt-1">
                <span className="text-sm font-medium text-[#1D1D1F]">By {book.author}</span>
                <span aria-hidden="true" className="text-black/20">
                  |
                </span>
                <button
                  type="button"
                  onClick={() =>
                    document.getElementById('reader-reviews')?.scrollIntoView({ behavior: 'smooth' })
                  }
                  className="inline-flex items-center gap-1.5 text-sm text-[#515154] hover:text-[#1D1D1F] tabular-nums cursor-pointer"
                >
                  <Star className="w-4 h-4 fill-[#B45309] text-[#B45309]" />
                  <span className="font-semibold text-[#1D1D1F]">{avgRating}</span>
                  <span>({allBookReviews.length} reviews)</span>
                </button>
              </div>
            </div>

            {/* Format Selector */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-[#1D1D1F]">Select Edition Format</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {FORMAT_ORDER.map((fmt) => {
                  const ed = book.editions[fmt];
                  const isSelected = selectedFormat === fmt;
                  const FormatIcon = FORMAT_ICONS[fmt];
                  return (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setSelectedFormat(fmt)}
                      className={`text-left p-4 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-white border-[#E4000F] ring-1 ring-[#E4000F] shadow-[0_10px_24px_-8px_rgba(228,0,15,0.22)]'
                          : 'bg-[#F5F5F7] border-black/[0.08] hover:bg-black/[0.04]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D1D1F]">
                          <FormatIcon className={`w-4 h-4 ${isSelected ? 'text-[#D1000D]' : 'text-[#6E6E73]'}`} />
                          <span>{ed.label}</span>
                        </span>
                        <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                          {formatKES(ed.price)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6E6E73] leading-snug">{ed.stockStatus}</p>
                    </button>
                  );
                })}
              </div>

              {/* Availability & Delivery Clarity */}
              <div className="flex items-start gap-2.5 p-3.5 liquid-glass-subtle rounded-xl text-xs text-[#515154]">
                {selectedFormat === 'ebook' ? (
                  <Download className="w-4 h-4 text-[#D1000D] shrink-0 mt-0.5" />
                ) : (
                  <Package className="w-4 h-4 text-[#D1000D] shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="font-medium text-[#1D1D1F]">
                    {edition.stockStatus} — {edition.specs}
                  </p>
                  <p className="text-[#515154] mt-0.5">{edition.deliveryNote}</p>
                </div>
              </div>
            </div>

            {/* Price, Quantity + Icon-only Cart, Wishlist & Share Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="mr-auto">
                <p className="text-xs text-[#6E6E73]">{edition.label}</p>
                <motion.p
                  key={`${selectedFormat}-${quantity}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="text-2xl font-semibold text-[#1D1D1F] tabular-nums"
                >
                  {formatKES(edition.price * (selectedFormat === 'ebook' ? 1 : quantity))}
                </motion.p>
              </div>

              {selectedFormat !== 'ebook' && (
                <div className="inline-flex items-center justify-between border border-black/10 bg-[#F5F5F7] rounded-xl h-12 px-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="w-10 h-10 inline-flex items-center justify-center text-[#1D1D1F] hover:bg-black/[0.06] rounded-lg cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-10 text-center text-sm font-medium text-[#1D1D1F] tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    aria-label="Increase quantity"
                    className="w-10 h-10 inline-flex items-center justify-center text-[#1D1D1F] hover:bg-black/[0.06] rounded-lg cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={handleAddToBag}
                aria-label={`Add ${edition.label} to cart`}
                title="Add to Cart"
                className="w-14 h-12 liquid-cta-red rounded-xl inline-flex items-center justify-center cursor-pointer shrink-0"
              >
                <ShoppingBag className="w-5 h-5" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(book.id, selectedFormat)}
                aria-label={saved ? `Remove ${book.title} from wishlist` : `Save ${book.title} to wishlist`}
                title={saved ? 'Saved in Wishlist' : 'Save to Wishlist'}
                className={`w-12 h-12 border rounded-xl inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  saved
                    ? 'bg-[#FEF2F2] border-[#E4000F] text-[#D1000D]'
                    : 'bg-[#F5F5F7] border-black/10 text-[#1D1D1F] hover:bg-black/[0.06]'
                }`}
              >
                <Heart className={`w-5 h-5 ${saved ? 'fill-[#E4000F] text-[#E4000F]' : ''}`} strokeWidth={1.75} />
              </button>

              <div ref={shareMenuRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShareMenuOpen((prev) => !prev)}
                  aria-haspopup="menu"
                  aria-expanded={shareMenuOpen}
                  aria-label={`Share ${book.title}`}
                  className={`h-12 px-4 border rounded-xl inline-flex items-center justify-center gap-2 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E4000F] ${
                    shareMenuOpen
                      ? 'bg-black/[0.08] border-black/20 text-[#1D1D1F]'
                      : 'bg-[#F5F5F7] border-black/10 text-[#1D1D1F] hover:bg-black/[0.06]'
                  }`}
                >
                  <Share2 className="w-4 h-4" strokeWidth={1.75} />
                  <span>Share</span>
                </button>

                <AnimatePresence>
                  {shareMenuOpen && (
                    <motion.div
                      role="menu"
                      aria-label={`Share ${book.title}`}
                      initial={{ opacity: 0, y: -6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.98 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      className="absolute left-0 sm:left-auto sm:right-0 top-full mt-2 z-30 w-56 rounded-2xl bg-white/95 backdrop-blur-[32px] border border-black/10 shadow-[0_20px_44px_-12px_rgba(15,23,42,0.18),inset_0_1px_0_rgba(255,255,255,0.95)] p-1.5"
                    >
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleCopyLink}
                        className="w-full h-10 px-3 rounded-xl text-left text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors inline-flex items-center gap-2.5 cursor-pointer"
                      >
                        {copiedLink ? (
                          <Check className="w-4 h-4 text-[#D1000D] shrink-0" strokeWidth={2} />
                        ) : (
                          <Copy className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.75} />
                        )}
                        <span>{copiedLink ? 'Copied link' : 'Copy link'}</span>
                      </button>

                      <a
                        href={mailtoHref}
                        role="menuitem"
                        onClick={() => setShareMenuOpen(false)}
                        className="w-full h-10 px-3 rounded-xl text-left text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors inline-flex items-center gap-2.5"
                      >
                        <Mail className="w-4 h-4 text-[#6E6E73] shrink-0" strokeWidth={1.75} />
                        <span>Email</span>
                      </a>

                      <div className="my-1 border-t border-black/[0.08]" role="separator" />
                      <p className="px-3 py-1 text-[11px] font-medium text-[#6E6E73]">
                        Social
                      </p>

                      <a
                        href={xShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        role="menuitem"
                        onClick={() => setShareMenuOpen(false)}
                        className="w-full h-10 px-3 rounded-xl text-left text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors inline-flex items-center gap-2.5"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          className="w-4 h-4 text-[#6E6E73] shrink-0 fill-current"
                        >
                          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
                        </svg>
                        <span>Share on X</span>
                      </a>

                      <a
                        href={linkedInShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        role="menuitem"
                        onClick={() => setShareMenuOpen(false)}
                        className="w-full h-10 px-3 rounded-xl text-left text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors inline-flex items-center gap-2.5"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          className="w-4 h-4 text-[#6E6E73] shrink-0 fill-current"
                        >
                          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
                        </svg>
                        <span>Share on LinkedIn</span>
                      </a>

                      <a
                        href={facebookShareHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        role="menuitem"
                        onClick={() => setShareMenuOpen(false)}
                        className="w-full h-10 px-3 rounded-xl text-left text-sm text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors inline-flex items-center gap-2.5"
                      >
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          className="w-4 h-4 text-[#6E6E73] shrink-0 fill-current"
                        >
                          <path d="M12 2.04c-5.5 0-10 4.49-10 10.02 0 5 3.66 9.15 8.44 9.9v-7H7.9v-2.9h2.54V9.85c0-2.51 1.49-3.89 3.78-3.89 1.09 0 2.23.19 2.23.19v2.47h-1.26c-1.24 0-1.63.77-1.63 1.56v1.88h2.78l-.45 2.9h-2.33v7a10 10 0 0 0 8.44-9.9c0-5.53-4.5-10.02-10-10.02z" />
                        </svg>
                        <span>Share on Facebook</span>
                      </a>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Book Description & Editorial Story */}
            <div className="space-y-6 pt-4 border-t border-black/[0.08]">
              <div className="space-y-3">
                <h2 className="font-serif text-xl font-semibold text-[#1D1D1F]">
                  About This Edition
                </h2>
                <p className="text-[15px] text-[#515154] leading-relaxed">{book.description}</p>
              </div>

              {/* Editor's Notes — Curatorial Commentary & Formatted Excerpt */}
              <motion.section
                aria-labelledby="editors-notes-heading"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                className="liquid-glass-subtle rounded-2xl p-6 sm:p-7 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    id="editors-notes-heading"
                    className="font-serif text-xl font-semibold text-[#1D1D1F] inline-flex items-center gap-2"
                  >
                    <Feather className="w-4 h-4 text-[#D1000D]" strokeWidth={1.75} />
                    <span>Editor&rsquo;s Notes</span>
                  </h2>
                  <span className="text-xs text-[#6E6E73]">
                    Curatorial Selection · {book.category}
                  </span>
                </div>

                <div className="space-y-3">
                  <p className="text-[15px] text-[#515154] leading-relaxed">
                    {book.curatorialNote}
                  </p>
                  <p className="text-xs text-[#6E6E73] leading-relaxed">
                    <span className="font-semibold text-[#1D1D1F]">Press &amp; Craft:</span>{' '}
                    {book.editorialNotes}
                  </p>
                </div>

                <div className="pt-4 border-t border-black/[0.08] space-y-2.5">
                  <p className="text-xs font-medium text-[#6E6E73]">
                    Selected Passage · {book.tableOfContents[0]}
                  </p>
                  <blockquote className="font-serif text-[17px] leading-relaxed text-[#1D1D1F] italic">
                    &ldquo;{book.excerpt}&rdquo;
                  </blockquote>
                  <p className="text-xs text-[#6E6E73] tabular-nums">
                    &mdash; {book.author}, {book.title} ({book.publishedYear})
                  </p>
                </div>
              </motion.section>

              {/* Table of Contents */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#1D1D1F]">Contents</h3>
                <ul className="divide-y divide-black/[0.08] border-y border-black/[0.08]">
                  {book.tableOfContents.map((chapter) => (
                    <li key={chapter} className="py-2.5 text-sm text-[#515154]">
                      {chapter}
                    </li>
                  ))}
                </ul>
              </div>

              {/* Technical Book Details Table */}
              <div className="space-y-2.5">
                <h3 className="text-sm font-semibold text-[#1D1D1F]">Edition Specifications</h3>
                <dl className="grid grid-cols-2 sm:grid-cols-3 gap-4 p-4 liquid-glass-subtle rounded-2xl text-sm">
                  <div>
                    <dt className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5" />
                      <span>ISBN-13</span>
                    </dt>
                    <dd className="font-mono text-xs font-medium text-[#1D1D1F] mt-0.5 tabular-nums">
                      {edition.isbn}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" />
                      <span>Extent</span>
                    </dt>
                    <dd className="font-medium text-[#1D1D1F] mt-0.5 tabular-nums">
                      {book.pages} pages
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5" />
                      <span>Trim Size</span>
                    </dt>
                    <dd className="font-medium text-[#1D1D1F] mt-0.5 tabular-nums">
                      {book.dimensions}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5">
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Publisher</span>
                    </dt>
                    <dd className="font-medium text-[#1D1D1F] mt-0.5">{book.publisher}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" />
                      <span>Language</span>
                    </dt>
                    <dd className="font-medium text-[#1D1D1F] mt-0.5">{book.language}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>Published</span>
                    </dt>
                    <dd className="font-medium text-[#1D1D1F] mt-0.5 tabular-nums">
                      {book.publishedYear}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Author Note */}
              <div className="pt-2">
                <h3 className="text-sm font-semibold text-[#1D1D1F] mb-1">
                  About {book.author}
                </h3>
                <p className="text-sm text-[#515154] leading-relaxed">{book.authorBio}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Integrated Reader Review System */}
      <section id="reader-reviews" className="mt-12 pt-10 border-t border-black/[0.08]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          {/* Left: Summary & Write Review Form */}
          <div className="lg:col-span-5 space-y-8">
            <div>
              <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
                Reader Reviews
              </h2>
              <div className="flex items-baseline gap-3 mt-2">
                <span className="font-serif text-4xl font-semibold text-[#1D1D1F] tabular-nums">
                  {avgRating}
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      className={`w-4 h-4 ${
                        star <= Math.round(Number(avgRating))
                          ? 'fill-[#B45309] text-[#B45309]'
                          : 'text-black/15'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs text-[#6E6E73] tabular-nums">
                  Based on {allBookReviews.length} reviews
                </span>
              </div>
            </div>

            {/* Write a Review Card */}
            <div id="write-review-form" className="liquid-glass-subtle rounded-2xl p-6">
              <h3 className="font-serif text-lg font-semibold text-[#1D1D1F] mb-1">
                {editingReviewId ? 'Edit Your Review' : 'Share Your Reading Notes'}
              </h3>
              <p className="text-xs text-[#6E6E73] mb-5">
                Reviews help fellow readers choose the right edition.
              </p>

              {!user ? (
                <div className="space-y-4">
                  <p className="text-sm text-[#515154] leading-relaxed">
                    Sign in with Google to publish a verified reader review and save your shelf.
                  </p>
                  <button
                    type="button"
                    onClick={signInWithGoogle}
                    className="w-full py-2.5 px-4 liquid-cta-red text-sm font-medium rounded-xl cursor-pointer"
                  >
                    Sign in with Google to Review
                  </button>
                </div>
              ) : (
                <form onSubmit={handleReviewSubmit} className="space-y-4">
                  <div>
                    <span className="block text-xs font-medium text-[#515154] mb-1.5">
                      Rating
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((val) => (
                        <button
                          key={val}
                          type="button"
                          onClick={() => setRating(val)}
                          aria-label={`Rate ${val} out of 5 stars`}
                          className="p-1.5 rounded-lg hover:bg-black/[0.05] cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 ${
                              val <= rating
                                ? 'fill-[#B45309] text-[#B45309]'
                                : 'text-black/15'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="review-format"
                      className="block text-xs font-medium text-[#515154] mb-1.5"
                    >
                      Edition Read
                    </label>
                    <select
                      id="review-format"
                      value={reviewFormat}
                      onChange={(e) => setReviewFormat(e.target.value as BookFormat)}
                      className="w-full px-3 py-2.5 liquid-glass-input rounded-xl text-sm"
                    >
                      <option value="hardcover">Hardcover</option>
                      <option value="paperback">Paperback</option>
                      <option value="ebook">E-Book</option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="review-title"
                      className="block text-xs font-medium text-[#515154] mb-1.5"
                    >
                      Headline
                    </label>
                    <input
                      id="review-title"
                      type="text"
                      required
                      maxLength={120}
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      placeholder="Summarize your impression"
                      className="w-full px-3 py-2.5 liquid-glass-input rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="review-comment"
                      className="block text-xs font-medium text-[#515154] mb-1.5"
                    >
                      Review
                    </label>
                    <textarea
                      id="review-comment"
                      required
                      rows={4}
                      maxLength={2000}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Write about the prose, binding quality, or reading experience..."
                      className="w-full px-3 py-2.5 liquid-glass-input rounded-xl text-sm"
                    />
                  </div>

                  {reviewError && (
                    <p className="text-xs text-[#D1000D]" role="alert">
                      {reviewError}
                    </p>
                  )}

                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="flex-1 py-2.5 px-4 liquid-cta-red text-sm font-medium rounded-xl disabled:opacity-60 cursor-pointer"
                    >
                      {submittingReview
                        ? 'Publishing...'
                        : editingReviewId
                          ? 'Save Changes'
                          : 'Publish Review'}
                    </button>
                    {editingReviewId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingReviewId(null);
                          setReviewTitle('');
                          setReviewComment('');
                        }}
                        className="py-2.5 px-4 border border-black/10 rounded-xl text-sm text-[#515154] hover:text-[#1D1D1F] cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>
              )}
            </div>
          </div>

          {/* Right: Filterable Review Feed */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 p-1 bg-[#F5F5F7] border border-black/[0.08] rounded-xl">
                {(['all', 'hardcover', 'paperback', 'ebook'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setReviewFilter(fmt)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      reviewFilter === fmt
                        ? 'bg-white text-[#1D1D1F] shadow-sm'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                    }`}
                  >
                    {fmt === 'all'
                      ? 'All Formats'
                      : fmt === 'ebook'
                        ? 'E-Book'
                        : fmt.charAt(0).toUpperCase() + fmt.slice(1)}
                  </button>
                ))}
              </div>
              <span className="text-xs text-[#6E6E73] tabular-nums">
                Showing {filteredReviews.length} {filteredReviews.length === 1 ? 'review' : 'reviews'}
              </span>
            </div>

            {filteredReviews.length === 0 ? (
              <div className="liquid-glass-subtle rounded-2xl p-8 text-center">
                <p className="text-sm text-[#515154]">
                  No reviews for this format yet. Be the first reader to leave a note.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-black/[0.08] border-t border-black/[0.08]">
                {filteredReviews.map((rev) => {
                  const isOwn = Boolean(user && rev.userId === user.uid);
                  const dateStr = new Date(rev.createdAtMs).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  });
                  return (
                    <article key={rev.id} className="py-6 space-y-2.5">
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 text-xs text-[#6E6E73]">
                          <span className="font-semibold text-[#1D1D1F]">{rev.authorName}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {rev.format === 'ebook'
                              ? 'E-Book'
                              : rev.format.charAt(0).toUpperCase() + rev.format.slice(1)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{dateStr}</span>
                          {!rev.isEditorial && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 text-[#D1000D] font-medium">
                                <Check className="w-3 h-3" />
                                Verified Reader
                              </span>
                            </>
                          )}
                        </div>

                        {isOwn && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(rev)}
                              aria-label="Edit review"
                              className="p-2 text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteReview(rev.id)}
                              aria-label="Delete review"
                              className="p-2 text-[#6E6E73] hover:text-[#D1000D] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s <= rev.rating
                                ? 'fill-[#B45309] text-[#B45309]'
                                : 'text-black/15'
                            }`}
                          />
                        ))}
                      </div>

                      <h4 className="font-serif text-base font-semibold text-[#1D1D1F]">
                        {rev.title}
                      </h4>
                      <p className="text-sm text-[#515154] leading-relaxed">{rev.comment}</p>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Cross-shop Companion Editions */}
      <section className="mt-12 space-y-6">
        <div className="space-y-1">
          <h2 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
            Pair With Your Order
          </h2>
          <p className="text-xs text-[#6E6E73]">
            {orders.some((o) => o.status !== 'Cancelled')
              ? 'Curated companion editions selected from this title and your purchase history.'
              : 'Thematic companion editions selected by our editorial desk.'}
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {pairedBooks.map(({ book: item, reason, recommendedFormat }) => {
            const pairedEdition = item.editions[recommendedFormat];
            return (
              <div
                key={item.id}
                className="group liquid-glass-card rounded-2xl p-4 flex items-center gap-4 hover:-translate-y-1"
              >
                <button
                  type="button"
                  onClick={() => onSelectBook(item)}
                  className="w-16 aspect-[3/4] bg-[#F5F5F7] rounded-xl overflow-hidden shrink-0 cursor-pointer"
                >
                  <BookImage
                    src={item.coverImage}
                    alt={item.title}
                    className="w-full h-full object-cover"
                  />
                </button>
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-[#6E6E73] truncate">{reason}</p>
                  <button
                    type="button"
                    onClick={() => onSelectBook(item)}
                    className="font-serif text-base font-semibold text-[#1D1D1F] hover:text-[#D1000D] truncate block w-full text-left cursor-pointer"
                  >
                    {item.title}
                  </button>
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-xs font-semibold text-[#1D1D1F] tabular-nums">
                      {formatKES(pairedEdition.price)} {formatLabel(recommendedFormat)}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await addToCart(item.id, recommendedFormat, 1);
                        onOpenCart();
                      }}
                      aria-label={`Add ${item.title} ${formatLabel(recommendedFormat)} to cart`}
                      title="Add to Cart"
                      className="w-9 h-9 inline-flex items-center justify-center liquid-cta-red rounded-xl cursor-pointer shrink-0"
                    >
                      <ShoppingBag className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Sticky Mobile Bottom Buy Bar */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-30 liquid-glass-header px-4 py-2.5 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#6E6E73] truncate">{edition.label}</p>
          <p className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
            {formatKES(edition.price * (selectedFormat === 'ebook' ? 1 : quantity))}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => toggleWishlist(book.id, selectedFormat)}
            aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`w-11 h-11 border rounded-xl inline-flex items-center justify-center cursor-pointer ${
              saved
                ? 'bg-[#FEF2F2] border-[#E4000F] text-[#D1000D]'
                : 'bg-[#F5F5F7] border-black/10 text-[#1D1D1F]'
            }`}
          >
            <Heart className={`w-5 h-5 ${saved ? 'fill-[#E4000F] text-[#E4000F]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={handleAddToBag}
            aria-label={`Add ${edition.label} to cart`}
            className="w-12 h-11 liquid-cta-red rounded-xl inline-flex items-center justify-center cursor-pointer"
          >
            <ShoppingBag className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
