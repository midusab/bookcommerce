import { useState } from 'react';
import { ChevronDown, Clock, FileText, Headphones, RefreshCw } from 'lucide-react';
import { formatCurrency, formatKES, getBookById } from '../../data/books';
import type { CartItem, CurrencyCode, CurrencyQuoteDto } from '../../types/bookstore';
import type { AudioSubscriptionPlan } from '../../utils/pricingEngine';
import { BookImage } from '../BookImage';

interface OrderSummaryProps {
  cart: CartItem[];
  lockedQuote: CurrencyQuoteDto | null;
  displayCurrency: CurrencyCode;
  quoteLoading: boolean;
  quoteRemainingMs: number;
  isQuoteExpired: boolean;
  discountAmount?: number;
  paymentInFlight: boolean;
  audioPlan?: AudioSubscriptionPlan;
  pdfUpgradeBookId?: string | null;
  onRefreshQuote: () => void;
  onEditBag: () => void;
}

function formatCountdown(msRemaining: number): string {
  const totalSec = Math.max(0, Math.floor(msRemaining / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function OrderSummary({
  cart,
  lockedQuote,
  displayCurrency,
  quoteLoading,
  quoteRemainingMs,
  isQuoteExpired,
  discountAmount = 0,
  paymentInFlight,
  audioPlan,
  pdfUpgradeBookId,
  onRefreshQuote,
  onEditBag,
}: OrderSummaryProps) {
  const [mobileExpanded, setMobileExpanded] = useState(false);

  const isAudioSub = Boolean(audioPlan);
  const upgradeBook = !isAudioSub && pdfUpgradeBookId ? getBookById(pdfUpgradeBookId) : undefined;
  const isPdfUpgrade = Boolean(upgradeBook);

  const lineEntries =
    isAudioSub || isPdfUpgrade
      ? []
      : cart
          .map((item) => {
            const book = getBookById(item.bookId);
            if (!book) return null;
            const edition = book.editions[item.format];
            const quotedLine = lockedQuote?.items.find(
              (q) => q.bookId === book.id && q.format === item.format
            );
            return {
              key: item.id,
              book,
              edition,
              quantity: item.quantity || 1,
              quotedUnitAmount: quotedLine?.unitAmount ?? null,
              originalUnitAmount: quotedLine?.originalUnitAmount ?? null,
              discountPercent: quotedLine?.discountPercent ?? 0,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);

  const itemCount = isAudioSub || isPdfUpgrade ? 1 : lineEntries.length;
  const itemCountLabel = isAudioSub
    ? '1 pass'
    : isPdfUpgrade
      ? '1 add-on'
      : `${lineEntries.length} ${lineEntries.length === 1 ? 'edition' : 'editions'}`;

  const hasQuote = Boolean(lockedQuote && lockedQuote.paymentCurrency === displayCurrency);
  const quotedSubtotal = hasQuote ? lockedQuote!.convertedAmount : null;
  const quotedOriginalTotal =
    hasQuote && !isAudioSub && !isPdfUpgrade
      ? Math.round(
          lineEntries.reduce(
            (sum, entry) => sum + (entry.originalUnitAmount ?? entry.quotedUnitAmount ?? 0),
            0
          ) * 100
        ) / 100
      : null;
  const quoteDiscountSavings =
    quotedOriginalTotal !== null && quotedSubtotal !== null && quotedOriginalTotal > quotedSubtotal
      ? Math.round((quotedOriginalTotal - quotedSubtotal) * 100) / 100
      : 0;
  const finalTotal =
    quotedSubtotal !== null
      ? Math.max(0, Math.round((quotedSubtotal - discountAmount) * 100) / 100)
      : null;

  const summaryBody = (
    <div className="space-y-5">
      {/* Quote timer & reference */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6E73]">
        <div className="inline-flex items-center gap-1.5 tabular-nums">
          <Clock
            className={`w-3.5 h-3.5 shrink-0 ${
              isQuoteExpired ? 'text-[#DC2626]' : 'text-[#1873CC]'
            }`}
            aria-hidden="true"
          />
          <span className={isQuoteExpired ? 'text-[#DC2626] font-semibold' : ''}>
            {quoteLoading
              ? 'Locking rate...'
              : isQuoteExpired
                ? 'Rate quote expired'
                : lockedQuote
                  ? `Rate locked · ${formatCountdown(quoteRemainingMs)}`
                  : 'Preparing backend quote'}
          </span>
        </div>

        <button
          type="button"
          disabled={quoteLoading || paymentInFlight}
          onClick={onRefreshQuote}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#1873CC] hover:underline disabled:opacity-40 cursor-pointer"
        >
          <RefreshCw className={`w-3 h-3 ${quoteLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Itemized Books / Audio Pass / PDF Export Upgrade */}
      <div className="divide-y divide-black/[0.06]">
        {isAudioSub && audioPlan ? (
          <div className="py-3.5 first:pt-0 flex items-start gap-3.5">
            <div className="w-12 h-14 bg-[#EAF4FF] border border-[#1E90FF]/20 rounded-lg flex items-center justify-center shrink-0">
              <Headphones className="w-5 h-5 text-[#1873CC]" aria-hidden="true" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-serif text-sm font-semibold text-[#1D1D1F] leading-snug">
                Audio Plan — {audioPlan.name}
              </p>
              <p className="text-xs text-[#515154] mt-0.5">
                Listen to all your books hands-free
              </p>
              <p className="text-xs text-[#6E6E73] mt-1 tabular-nums">
                {audioPlan.durationDays} days · Speed, voice &amp; sleep timer
              </p>
            </div>
            <div className="text-right shrink-0">
              {quotedSubtotal !== null ? (
                <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                  {formatCurrency(quotedSubtotal, displayCurrency)}
                </span>
              ) : (
                <span
                  aria-label="Calculating quote"
                  className="inline-block w-16 h-4 bg-[#EBEBEF] rounded animate-pulse"
                />
              )}
            </div>
          </div>
        ) : isPdfUpgrade && upgradeBook ? (
          <div className="py-3.5 first:pt-0 flex items-start gap-3.5">
            <div className="w-12 aspect-[3/4] bg-[#F5F5F7] border border-black/[0.06] rounded-lg overflow-hidden shrink-0">
              <BookImage
                src={upgradeBook.coverImage}
                alt={upgradeBook.title}
                title={upgradeBook.title}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-serif text-sm font-semibold text-[#1D1D1F] leading-snug truncate">
                {upgradeBook.title}
              </p>
              <p className="text-xs text-[#515154] truncate mt-0.5">{upgradeBook.author}</p>
              <p className="text-xs text-[#1873CC] font-medium mt-1 inline-flex items-center gap-1">
                <FileText className="w-3 h-3" aria-hidden="true" />
                <span>External PDF Export Add-on</span>
              </p>
            </div>
            <div className="text-right shrink-0">
              {quotedSubtotal !== null ? (
                <span className="text-sm font-semibold text-[#1D1D1F] tabular-nums">
                  {formatCurrency(quotedSubtotal, displayCurrency)}
                </span>
              ) : (
                <span
                  aria-label="Calculating quote"
                  className="inline-block w-16 h-4 bg-[#EBEBEF] rounded animate-pulse"
                />
              )}
            </div>
          </div>
        ) : (
          lineEntries.map(
            ({
              key,
              book,
              edition,
              quantity,
              quotedUnitAmount,
              originalUnitAmount,
              discountPercent,
            }) => (
              <div key={key} className="py-3.5 first:pt-0 flex items-start gap-3.5">
                <div className="w-12 aspect-[3/4] bg-[#F5F5F7] border border-black/[0.06] rounded-lg overflow-hidden shrink-0">
                  <BookImage
                    src={book.coverImage}
                    alt={book.title}
                    title={book.title}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <p className="font-serif text-sm font-semibold text-[#1D1D1F] leading-snug truncate">
                    {book.title}
                  </p>
                  <p className="text-xs text-[#515154] truncate mt-0.5">{book.author}</p>
                  <div className="flex items-center gap-1.5 flex-wrap mt-1">
                    <p className="text-xs text-[#6E6E73] tabular-nums">
                      {edition.label} · {edition.fileSize} · Qty {quantity}
                    </p>
                    {discountPercent > 0 && hasQuote && (
                      <span className="px-1.5 py-0.5 rounded bg-[#E8F8EE] text-[#15803D] text-[10px] font-semibold tabular-nums">
                        -{discountPercent}%
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right shrink-0">
                  {quotedUnitAmount !== null && hasQuote ? (
                    <div className="flex flex-col items-end tabular-nums">
                      <span className="text-sm font-semibold text-[#1D1D1F]">
                        {formatCurrency(quotedUnitAmount, displayCurrency)}
                      </span>
                      {originalUnitAmount !== null && originalUnitAmount > quotedUnitAmount && (
                        <span className="text-[11px] text-[#86868B] line-through">
                          {formatCurrency(originalUnitAmount, displayCurrency)}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span
                      aria-label="Calculating quote"
                      className="inline-block w-16 h-4 bg-[#EBEBEF] rounded animate-pulse"
                    />
                  )}
                </div>
              </div>
            )
          )
        )}
      </div>

      {/* Totals Breakdown */}
      <div className="pt-4 border-t border-black/[0.08] space-y-2.5 text-sm">
        {quoteDiscountSavings > 0 && quotedOriginalTotal !== null && (
          <div className="flex items-center justify-between text-[#515154]">
            <span>Original price</span>
            <span className="tabular-nums line-through text-[#86868B]">
              {formatCurrency(quotedOriginalTotal, displayCurrency)}
            </span>
          </div>
        )}

        {quoteDiscountSavings > 0 && (
          <div className="flex items-center justify-between text-[#15803D]">
            <span>Discounts applied</span>
            <span className="font-medium tabular-nums">
              −{formatCurrency(quoteDiscountSavings, displayCurrency)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between text-[#515154]">
          <span>Subtotal ({displayCurrency})</span>
          <span className="font-medium text-[#1D1D1F] tabular-nums">
            {quotedSubtotal !== null ? (
              formatCurrency(quotedSubtotal, displayCurrency)
            ) : (
              <span className="inline-block w-16 h-4 bg-[#EBEBEF] rounded animate-pulse align-middle" />
            )}
          </span>
        </div>

        {discountAmount > 0 && (
          <div className="flex items-center justify-between text-[#15803D]">
            <span>Promo code discount</span>
            <span className="font-medium tabular-nums">
              −{formatCurrency(discountAmount, displayCurrency)}
            </span>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-[#6E6E73]">
          <span>Digital delivery</span>
          <span>
            {isAudioSub
              ? 'Instant audio access'
              : isPdfUpgrade
                ? 'Instant PDF export unlock'
                : 'Read in MeLibrary'}
          </span>
        </div>

        {lockedQuote && displayCurrency !== 'KES' && (
          <div className="flex items-center justify-between text-xs text-[#6E6E73]">
            <span>Catalogue price (KES)</span>
            <span className="tabular-nums">{formatKES(lockedQuote.baseAmountKes)}</span>
          </div>
        )}

        {lockedQuote && displayCurrency !== 'KES' && (
          <div className="flex items-center justify-between text-xs text-[#6E6E73]">
            <span>Locked rate</span>
            <span className="font-mono tabular-nums">
              1 KES = {lockedQuote.exchangeRate.toFixed(6)} {displayCurrency}
            </span>
          </div>
        )}

        <div className="pt-3 border-t border-black/[0.08] flex items-baseline justify-between gap-2">
          <div>
            <span className="text-base font-semibold text-[#1D1D1F]">Total</span>
            <span className="ml-1.5 text-xs font-medium text-[#6E6E73]">({displayCurrency})</span>
          </div>
          <span className="text-xl font-semibold text-[#1D1D1F] tabular-nums">
            {finalTotal !== null ? (
              formatCurrency(finalTotal, displayCurrency)
            ) : (
              <span className="inline-block w-20 h-5 bg-[#EBEBEF] rounded animate-pulse align-middle" />
            )}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between pt-1 text-xs">
        {!isAudioSub && !isPdfUpgrade ? (
          <button
            type="button"
            disabled={paymentInFlight}
            onClick={onEditBag}
            className="font-medium text-[#1873CC] hover:underline disabled:opacity-40 cursor-pointer"
          >
            Edit bag
          </button>
        ) : (
          <span className="text-[#6E6E73]">
            {isAudioSub ? 'Starts right after payment' : 'Permanent export license'}
          </span>
        )}
        {lockedQuote && (
          <span className="font-mono text-[11px] text-[#86868B] tabular-nums">
            Quote {lockedQuote.quoteRef}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Mobile collapsible order summary */}
      <section
        aria-label="Order summary"
        className="lg:hidden bg-[#F5F5F7] border border-black/[0.08] rounded-2xl overflow-hidden"
      >
        <button
          type="button"
          aria-expanded={mobileExpanded}
          onClick={() => setMobileExpanded((prev) => !prev)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left cursor-pointer"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-[#1D1D1F]">
            <span>
              {mobileExpanded ? 'Hide order summary' : `Show order summary (${itemCount})`}
            </span>
            <ChevronDown
              className={`w-4 h-4 text-[#6E6E73] transition-transform duration-150 ${
                mobileExpanded ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </span>

          <span className="text-base font-semibold text-[#1D1D1F] tabular-nums">
            {finalTotal !== null ? formatCurrency(finalTotal, displayCurrency) : displayCurrency}
          </span>
        </button>

        {mobileExpanded && (
          <div className="px-4 pb-4 pt-2 border-t border-black/[0.08] bg-white">{summaryBody}</div>
        )}
      </section>

      {/* Desktop sticky order summary */}
      <aside
        aria-label="Order summary"
        className="hidden lg:block lg:sticky lg:top-24 bg-[#F5F5F7] border border-black/[0.08] rounded-2xl p-6 space-y-5"
      >
        <div className="flex items-center justify-between gap-2 pb-4 border-b border-black/[0.08]">
          <h2 className="font-serif text-lg font-semibold text-[#1D1D1F]">Order summary</h2>
          <span className="text-xs font-medium text-[#6E6E73] tabular-nums">
            {itemCountLabel}
          </span>
        </div>

        {summaryBody}
      </aside>
    </>
  );
}
