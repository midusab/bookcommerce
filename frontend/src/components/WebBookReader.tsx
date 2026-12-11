import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  Lock,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type RenderTask,
} from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useStore } from '../context/StoreContext';
import { PDF_EXPORT_FEE_KES } from '../utils/pricingEngine';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type ReaderTheme = 'light' | 'sepia' | 'dark';

interface ReaderChapter {
  id: string;
  title: string;
  paragraphs: string[];
}

interface ReaderPayload {
  book: {
    id: string;
    slug: string;
    title: string;
    subtitle: string;
    author: string;
    category: string;
    publisher: string;
    publishedYear: number;
    pages: number;
    coverImage: string;
  };
  hasPdfStream?: boolean;
  pdfStreamUrl?: string;
  chapters: ReaderChapter[];
  readerLicense: {
    licensedTo: string;
    orderNumber: string;
    accessCode: string | null;
    pdfExportUnlocked: boolean;
    pdfExportFeeKes: number;
  };
}

interface WebBookReaderProps {
  bookId: string;
  bookTitleFallback?: string;
  onClose: () => void;
  onUpgradePdfExport: (bookId: string) => void;
}

const PROGRESS_STORAGE_KEY = 'melibrary_reader_page_v1';

function loadSavedPage(bookId: string): number {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return 1;
    const map = JSON.parse(raw) as Record<string, number>;
    return typeof map[bookId] === 'number' && map[bookId] >= 1 ? map[bookId] : 1;
  } catch {
    return 1;
  }
}

function savePageProgress(bookId: string, pageNum: number): void {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[bookId] = pageNum;
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function WebBookReader({
  bookId,
  bookTitleFallback,
  onClose,
  onUpgradePdfExport,
}: WebBookReaderProps) {
  const {
    user,
    formatBookAmount,
    downloadPurchasedBook,
    showToast,
  } = useStore();

  const [loading, setLoading] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ReaderPayload | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(() => loadSavedPage(bookId));
  const [pageInput, setPageInput] = useState(() => String(loadSavedPage(bookId)));
  const [zoom, setZoom] = useState(1.15);
  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [exporting, setExporting] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const pdfDocRef = useRef<PDFDocumentProxy | null>(null);
  const loadingTaskRef = useRef<ReturnType<typeof getDocument> | null>(null);

  const loadBook = useCallback(async () => {
    if (!user) {
      setError('Sign in with Google to open your Web Library Reader.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setPdfDoc(null);

    try {
      const idToken = await user.getIdToken();
      const metaRes = await fetch(`/api/downloads/reader/${encodeURIComponent(bookId)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const metaData = (await metaRes.json().catch(() => ({}))) as ReaderPayload & {
        error?: string;
      };
      if (!metaRes.ok) {
        throw new Error(metaData.error || 'Unable to load this book in the Web Reader.');
      }

      setPayload(metaData);

      // Load actual PDF stream for full multi-page canvas rendering inside the app
      const streamUrl =
        metaData.pdfStreamUrl || `/api/downloads/reader/${encodeURIComponent(bookId)}/stream`;
      try {
        const streamRes = await fetch(streamUrl, {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        if (streamRes.ok) {
          const arrayBuf = await streamRes.arrayBuffer();
          const loadingTask = getDocument({ data: new Uint8Array(arrayBuf) });
          void loadingTaskRef.current?.destroy().catch(() => {});
          loadingTaskRef.current = loadingTask;
          const doc = await loadingTask.promise;
          pdfDocRef.current = doc;
          setPdfDoc(doc);
          setTotalPages(doc.numPages);
          const initial = Math.min(Math.max(1, loadSavedPage(bookId)), doc.numPages);
          setCurrentPage(initial);
          setPageInput(String(initial));
          return;
        }
      } catch {
        // Fall back gracefully to structured text chapters below
      }

      const fallbackCount = Math.max(1, metaData.chapters?.length || 1);
      setTotalPages(fallbackCount);
      setCurrentPage((prev) => Math.min(Math.max(1, prev), fallbackCount));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open Web Reader.');
    } finally {
      setLoading(false);
    }
  }, [bookId, user]);

  useEffect(() => {
    void loadBook();
    return () => {
      renderTaskRef.current?.cancel();
      void loadingTaskRef.current?.destroy().catch(() => {});
      loadingTaskRef.current = null;
      pdfDocRef.current = null;
    };
  }, [loadBook]);

  // Render active PDF page onto HiDPI protected canvas
  useEffect(() => {
    if (!pdfDoc || !canvasRef.current) return;

    let cancelled = false;
    setRenderingPage(true);

    const renderPage = async () => {
      try {
        if (renderTaskRef.current) {
          renderTaskRef.current.cancel();
          renderTaskRef.current = null;
        }

        const page = await pdfDoc.getPage(currentPage);
        if (cancelled) return;

        const containerWidth = Math.max(
          300,
          Math.min(860, (scrollContainerRef.current?.clientWidth || 760) - 40)
        );
        const unscaledViewport = page.getViewport({ scale: 1 });
        const fitScale = containerWidth / unscaledViewport.width;
        const cssScale = Math.max(0.6, fitScale * zoom);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: cssScale * dpr });
        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

        const task = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
        });
        renderTaskRef.current = task;
        await task.promise;
      } catch (err) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          (err as { name?: string }).name === 'RenderingCancelledException'
        ) {
          return;
        }
      } finally {
        if (!cancelled) {
          setRenderingPage(false);
        }
      }
    };

    void renderPage();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [pdfDoc, currentPage, zoom]);

  useEffect(() => {
    savePageProgress(bookId, currentPage);
    setPageInput(String(currentPage));
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [bookId, currentPage]);

  // Keyboard navigation + anti-export shortcut guards inside reader
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['p', 's', 'c'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        showToast(
          `External copy/print is disabled in Web Reader. Unlock Export PDF (+KES ${PDF_EXPORT_FEE_KES}) for offline copies.`
        );
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target && target.tagName === 'INPUT') return;

      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && currentPage < totalPages) {
        setCurrentPage((p) => Math.min(totalPages, p + 1));
      } else if (e.key === 'ArrowLeft' && currentPage > 1) {
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, totalPages, onClose, showToast]);

  const handleExportPdf = async () => {
    if (!payload) return;
    if (!payload.readerLicense.pdfExportUnlocked) {
      onUpgradePdfExport(payload.book.id);
      return;
    }
    setExporting(true);
    try {
      await downloadPurchasedBook(payload.book.id, 'pdf', payload.book.title, payload.book.author);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to export PDF right now.');
    } finally {
      setExporting(false);
    }
  };

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(pageInput);
    if (Number.isFinite(parsed) && parsed >= 1 && parsed <= totalPages) {
      setCurrentPage(Math.round(parsed));
    } else {
      setPageInput(String(currentPage));
    }
  };

  const themeClasses: Record<
    ReaderTheme,
    { shell: string; bar: string; muted: string; canvasFilter: string }
  > = {
    light: {
      shell: 'bg-[#F5F5F7] text-[#1D1D1F]',
      bar: 'bg-white/95 border-black/[0.08] text-[#1D1D1F]',
      muted: 'text-[#6E6E73]',
      canvasFilter: 'none',
    },
    sepia: {
      shell: 'bg-[#EFE6D5] text-[#2C241B]',
      bar: 'bg-[#F7EFE0]/95 border-[#D8CBB2] text-[#2C241B]',
      muted: 'text-[#73624D]',
      canvasFilter: 'sepia(0.24) contrast(0.97) brightness(0.98)',
    },
    dark: {
      shell: 'bg-[#141416] text-[#ECECF0]',
      bar: 'bg-[#1C1C20]/95 border-white/10 text-[#ECECF0]',
      muted: 'text-[#A0A0AA]',
      canvasFilter: 'invert(0.9) hue-rotate(180deg)',
    },
  };

  const palette = themeClasses[theme];
  const progressPercent = totalPages > 0 ? Math.round((currentPage / totalPages) * 100) : 0;
  const fallbackChapter = payload?.chapters?.[Math.max(0, currentPage - 1)] || payload?.chapters?.[0];

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col select-none ${palette.shell}`}
      onContextMenu={(e) => {
        e.preventDefault();
        showToast('Protected MeLibrary Web Reader');
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Web Reader: ${payload?.book.title || bookTitleFallback || 'Book'}`}
    >
      {/* Top Reader Toolbar */}
      <header
        className={`px-3 sm:px-6 h-14 border-b flex items-center justify-between gap-2 sm:gap-3 shrink-0 backdrop-blur-md ${palette.bar}`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Web Reader"
            className="w-9 h-9 rounded-xl border border-current/15 inline-flex items-center justify-center hover:opacity-80 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <p className="font-serif text-sm sm:text-base font-semibold truncate">
              {payload?.book.title || bookTitleFallback || 'MeLibrary Web Reader'}
            </p>
            {payload && (
              <p className={`text-[11px] truncate tabular-nums ${palette.muted}`}>
                {payload.book.author} · Page {currentPage} of {totalPages}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Zoom Controls */}
          <div className="hidden sm:inline-flex items-center rounded-xl border border-current/15 overflow-hidden">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
              aria-label="Zoom out"
              className="w-8 h-8 inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums">{Math.round(zoom * 100)}%</span>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.0, Math.round((z + 0.15) * 100) / 100))}
              aria-label="Zoom in"
              className="w-8 h-8 inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Theme Switcher */}
          <div className="inline-flex items-center gap-1 rounded-xl border border-current/15 p-1">
            <button
              type="button"
              onClick={() => setTheme('light')}
              aria-label="Light reading theme"
              className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                theme === 'light' ? 'bg-[#1D1D1F] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setTheme('sepia')}
              aria-label="Sepia reading theme"
              className={`w-7 h-7 rounded-lg inline-flex items-center justify-center text-[11px] font-serif font-bold cursor-pointer ${
                theme === 'sepia' ? 'bg-[#735129] text-white' : 'opacity-70 hover:opacity-100'
              }`}
            >
              Aa
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              aria-label="Night reading theme"
              className={`w-7 h-7 rounded-lg inline-flex items-center justify-center cursor-pointer ${
                theme === 'dark' ? 'bg-white text-[#141416]' : 'opacity-70 hover:opacity-100'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* External PDF Export (Paid Add-On) */}
          {payload && (
            <button
              type="button"
              disabled={exporting}
              onClick={() => void handleExportPdf()}
              className={`h-9 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                payload.readerLicense.pdfExportUnlocked
                  ? 'bg-[#15803D] text-white hover:bg-[#166534]'
                  : 'liquid-cta-blue'
              }`}
            >
              {payload.readerLicense.pdfExportUnlocked ? (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>{exporting ? 'Exporting...' : 'Export PDF'}</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    Export PDF (+
                    {formatBookAmount(payload.readerLicense.pdfExportFeeKes || PDF_EXPORT_FEE_KES)})
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Progress hairline */}
      <div className="h-[3px] w-full bg-current/10 shrink-0">
        <div
          className="h-full bg-[#C40007] transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Main Reading Surface */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-auto px-3 sm:px-6 py-6 sm:py-8 flex flex-col items-center"
      >
        {loading ? (
          <div className="my-auto flex flex-col items-center justify-center gap-3 py-16">
            <Loader2 className="w-7 h-7 animate-spin text-[#C40007]" />
            <p className={`text-sm ${palette.muted}`}>Loading your secured edition...</p>
          </div>
        ) : error ? (
          <div className="max-w-md my-auto py-16 text-center space-y-4">
            <BookOpen className="w-8 h-8 text-[#C40007] mx-auto" />
            <p className="font-serif text-lg font-semibold">Unable to open edition</p>
            <p className={`text-sm ${palette.muted}`}>{error}</p>
            <div className="flex items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => void loadBook()}
                className="px-4 py-2.5 rounded-xl border border-current/15 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 liquid-cta-blue text-xs font-semibold rounded-xl cursor-pointer"
              >
                Back to Library
              </button>
            </div>
          </div>
        ) : pdfDoc ? (
          <div className="flex flex-col items-center gap-4 w-full max-w-5xl">
            <div className="relative rounded-xl overflow-hidden shadow-[0_20px_50px_-16px_rgba(15,23,42,0.3)] bg-white">
              {renderingPage && (
                <div className="absolute inset-0 bg-black/10 backdrop-blur-[1px] flex items-center justify-center z-10">
                  <Loader2 className="w-6 h-6 animate-spin text-[#C40007]" />
                </div>
              )}
              <canvas
                ref={canvasRef}
                style={{ filter: palette.canvasFilter }}
                className="block max-w-full h-auto"
              />
            </div>

            {payload && (
              <div
                className={`w-full max-w-2xl pt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] ${palette.muted}`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#15803D]" />
                  <span>
                    In-Web Reading License · {payload.readerLicense.licensedTo} (
                    {payload.readerLicense.orderNumber})
                  </span>
                </span>
                {payload.readerLicense.accessCode && (
                  <span className="font-mono">Code: {payload.readerLicense.accessCode}</span>
                )}
              </div>
            )}
          </div>
        ) : payload && fallbackChapter ? (
          <article className="max-w-2xl w-full mx-auto space-y-6 py-4">
            <div className="pb-4 border-b border-current/10 space-y-1">
              <p className={`text-xs font-medium uppercase tracking-wider ${palette.muted}`}>
                {payload.book.category} · {payload.book.publisher} ({payload.book.publishedYear})
              </p>
              <h1 className="font-serif text-2xl sm:text-3xl font-semibold leading-snug">
                {fallbackChapter.title}
              </h1>
            </div>
            <div className="font-serif text-lg space-y-5 leading-relaxed">
              {fallbackChapter.paragraphs.map((para, i) => (
                <p key={`${fallbackChapter.id}-p-${i}`}>{para}</p>
              ))}
            </div>
          </article>
        ) : null}
      </div>

      {/* Bottom Page Navigator */}
      {payload && !error && (
        <footer
          className={`px-4 sm:px-6 h-14 border-t flex items-center justify-between gap-3 shrink-0 ${palette.bar}`}
        >
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-current/15 text-xs font-medium disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <form onSubmit={handlePageJumpSubmit} className="inline-flex items-center gap-2 text-xs">
            <span className={palette.muted}>Page</span>
            <input
              type="number"
              min={1}
              max={totalPages}
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value)}
              onBlur={handlePageJumpSubmit}
              aria-label="Jump to page number"
              className="w-14 h-8 px-2 text-center rounded-lg border border-current/20 bg-transparent font-mono tabular-nums focus:outline-none focus:border-[#C40007]"
            />
            <span className={`tabular-nums ${palette.muted}`}>
              of {totalPages} ({progressPercent}%)
            </span>
          </form>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-current/15 text-xs font-medium disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <span>Next</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </footer>
      )}
    </div>
  );
}
