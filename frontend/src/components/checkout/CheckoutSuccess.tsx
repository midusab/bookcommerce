import { useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Headphones,
  KeyRound,
  Lock,
  Tablet,
} from 'lucide-react';
import { formatCurrency, formatKES, getBookById } from '../../data/books';
import { useStore } from '../../context/StoreContext';
import type { BookFormat, ServerOrderDto, ServerPaymentDto } from '../../types/bookstore';
import { PDF_EXPORT_FEE_KES, type AudioPlanId } from '../../utils/pricingEngine';
import { BookImage } from '../BookImage';
import { WebBookReader } from '../WebBookReader';

interface CheckoutSuccessProps {
  order: ServerOrderDto;
  payment: ServerPaymentDto | null;
  onViewLibrary: () => void;
  onContinueBrowsing: () => void;
  onUpgradePdfExport?: (bookId: string) => void;
  onSubscribeAudioPass?: (planId: AudioPlanId) => void;
}

export function CheckoutSuccess({
  order,
  payment,
  onViewLibrary,
  onContinueBrowsing,
  onUpgradePdfExport,
  onSubscribeAudioPass,
}: CheckoutSuccessProps) {
  const { downloadPurchasedBook, hasPdfExportForBook, formatBookAmount, showToast } = useStore();
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeReaderBook, setActiveReaderBook] = useState<{
    bookId: string;
    title: string;
  } | null>(null);

  const securityCode =
    order.accessCode ||
    `ML-${order.orderNumber.replace(/[^A-Z0-9]/gi, '').slice(-8).toUpperCase()}`;

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(securityCode);
      setCopiedCode(true);
      showToast('Security access code copied');
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      showToast('Unable to copy code');
    }
  };

  const handleDownload = async (
    key: string,
    bookId: string,
    format: BookFormat,
    title: string,
    author: string
  ) => {
    setDownloadingKey(key);
    try {
      await downloadPurchasedBook(bookId, format, title, author);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to authorize download right now.');
    } finally {
      setDownloadingKey(null);
    }
  };

  const providerLabel =
    order.provider === 'MPESA_DARAJA'
      ? `M-Pesa${payment?.paymentLast4 ? ` (••${payment.paymentLast4})` : ''}`
      : `Card via Flutterwave${payment?.paymentLast4 ? ` ••${payment.paymentLast4}` : ''}`;

  return (
    <section
      role="status"
      aria-live="polite"
      className="max-w-3xl mx-auto py-4 sm:py-6 space-y-8"
    >
      {/* Confirmation Header */}
      <div className="bg-white border border-black/[0.08] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-[#E8F8EE] border border-[#16A34A]/25 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-6 h-6 text-[#15803D]" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1D1D1F]">
              Payment successful. Your books are ready.
            </h2>
            <p className="text-sm text-[#515154]">
              A digital receipt has been recorded for {order.customerEmail}. Start reading
              immediately in MeLibrary below or anytime from My Library.
            </p>
          </div>
        </div>

        {/* Receipt Summary Grid */}
        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-5 border-t border-black/[0.08] text-sm">
          <div>
            <dt className="text-xs text-[#6E6E73]">Order reference</dt>
            <dd className="font-mono font-semibold text-[#1D1D1F] mt-0.5 tabular-nums">
              {order.orderNumber}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#6E6E73]">Amount paid</dt>
            <dd className="font-semibold text-[#1D1D1F] mt-0.5 tabular-nums">
              {formatCurrency(order.totalAmount, order.paymentCurrency)}{' '}
              <span className="text-xs font-normal text-[#6E6E73]">({order.paymentCurrency})</span>
              {order.paymentCurrency !== 'KES' && (
                <span className="block text-xs font-normal text-[#6E6E73] tabular-nums">
                  {formatKES(order.baseSubtotalKes)} base
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-[#6E6E73]">Payment method</dt>
            <dd className="font-medium text-[#1D1D1F] mt-0.5">{providerLabel}</dd>
          </div>
        </dl>

        {/* Unique Document Access Security Code */}
        <div className="rounded-xl bg-[#F5F5F7] border border-black/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-black/[0.08] flex items-center justify-center text-[#C40007] shrink-0">
              <KeyRound className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#6E6E73]">Document Access Security Code</p>
              <p className="font-mono text-lg font-semibold tracking-wider text-[#1D1D1F] tabular-nums">
                {securityCode}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-black/10 text-xs font-medium text-[#1D1D1F] hover:bg-black/[0.04] transition-colors cursor-pointer shrink-0"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#15803D]" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Purchased Books & Verified Downloads */}
      <div className="bg-white border border-black/[0.08] rounded-2xl p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-black/[0.08]">
          <h2 className="font-serif text-lg font-semibold text-[#1D1D1F]">Purchased editions</h2>
          <span className="text-xs text-[#6E6E73] tabular-nums">
            {order.items.length} {order.items.length === 1 ? 'file' : 'files'} unlocked
          </span>
        </div>

        <div className="divide-y divide-black/[0.06]">
          {order.items.map((item, idx) => {
            const book = getBookById(item.bookId);
            const edition = book?.editions[item.format];
            const FormatIcon = item.format === 'pdf' ? FileText : Tablet;
            const downloadKey = `${order.id}-${item.bookId}-${item.format}-${idx}`;
            const isDownloading = downloadingKey === downloadKey;

            return (
              <div
                key={downloadKey}
                className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div className="w-12 aspect-[3/4] bg-[#F5F5F7] border border-black/[0.06] rounded-lg overflow-hidden shrink-0">
                    <BookImage
                      src={item.coverImage}
                      alt={item.title}
                      title={item.title}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-serif text-base font-semibold text-[#1D1D1F] truncate">
                      {item.title}
                    </p>
                    <p className="text-xs text-[#515154] truncate">{item.author}</p>
                    <p className="text-xs text-[#6E6E73] inline-flex items-center gap-1.5 tabular-nums">
                      <FormatIcon className="w-3.5 h-3.5 text-[#C40007] shrink-0" />
                      <span>
                        {item.format.toUpperCase()}
                        {edition ? ` · ${edition.fileSize}` : ''} ·{' '}
                        {formatCurrency(item.unitAmount, order.paymentCurrency)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {item.accessMode === 'audio_subscription' ? (
                    <button
                      type="button"
                      onClick={onViewLibrary}
                      className="min-h-[44px] px-4 py-2.5 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                    >
                      <Headphones className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Start Listening in My Library</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveReaderBook({
                            bookId: item.bookId,
                            title: item.title,
                          })
                        }
                        className="min-h-[44px] px-4 py-2.5 liquid-cta-blue text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Read in MeLibrary</span>
                      </button>

                      {hasPdfExportForBook(item.bookId) ||
                      item.accessMode === 'web_read_plus_pdf' ||
                      item.accessMode === 'pdf_export_upgrade' ? (
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() =>
                            void handleDownload(
                              downloadKey,
                              item.bookId,
                              'pdf',
                              item.title,
                              item.author
                            )
                          }
                          className="min-h-[44px] px-3.5 py-2.5 bg-[#E8F8EE] hover:bg-[#DCFCE7] border border-[#16A34A]/30 text-[#15803D] text-xs font-semibold rounded-xl inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>{isDownloading ? 'Exporting...' : 'Export PDF'}</span>
                        </button>
                      ) : (
                        onUpgradePdfExport && (
                          <button
                            type="button"
                            onClick={() => onUpgradePdfExport(item.bookId)}
                            className="min-h-[44px] px-3.5 py-2.5 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 text-[#1D1D1F] text-xs font-medium rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                          >
                            <Lock className="w-3.5 h-3.5 text-[#C40007] shrink-0" aria-hidden="true" />
                            <span>Export PDF (+{formatBookAmount(PDF_EXPORT_FEE_KES)})</span>
                          </button>
                        )
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Next Navigation Actions */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={onContinueBrowsing}
          className="min-h-[44px] px-5 py-2.5 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/10 rounded-xl text-sm font-medium text-[#1D1D1F] cursor-pointer"
        >
          Continue browsing
        </button>
        <button
          type="button"
          onClick={onViewLibrary}
          className="min-h-[44px] px-6 py-2.5 liquid-cta-blue rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>View library</span>
        </button>
      </div>
      {activeReaderBook && (
        <WebBookReader
          bookId={activeReaderBook.bookId}
          bookTitleFallback={activeReaderBook.title}
          onClose={() => setActiveReaderBook(null)}
          onUpgradePdfExport={(bookId) => {
            setActiveReaderBook(null);
            onUpgradePdfExport?.(bookId);
          }}
          onSubscribeAudioPass={(planId) => {
            setActiveReaderBook(null);
            onSubscribeAudioPass?.(planId);
          }}
        />
      )}
    </section>
  );
}
