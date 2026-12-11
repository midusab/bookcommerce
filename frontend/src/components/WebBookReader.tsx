import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  List,
  Loader2,
  Lock,
  Minus,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PDF_EXPORT_FEE_KES } from '../utils/pricingEngine';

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

const PROGRESS_STORAGE_KEY = 'melibrary_reader_progress_v1';

function loadSavedChapter(bookId: string): number {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return 0;
    const map = JSON.parse(raw) as Record<string, number>;
    return typeof map[bookId] === 'number' && map[bookId] >= 0 ? map[bookId] : 0;
  } catch {
    return 0;
  }
}

function saveChapterProgress(bookId: string, chapterIndex: number): void {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[bookId] = chapterIndex;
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
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ReaderPayload | null>(null);
  const [chapterIdx, setChapterIdx] = useState(() => loadSavedChapter(bookId));
  const [fontSize, setFontSize] = useState(18);
  const [theme, setTheme] = useState<ReaderTheme>('sepia');
  const [tocOpen, setTocOpen] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadBook = useCallback(async () => {
    if (!user) {
      setError('Sign in with Google to open your Web Library Reader.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const idToken = await user.getIdToken();
      const res = await fetch(`/api/downloads/reader/${encodeURIComponent(bookId)}`, {
        headers: { Authorization: `Bearer ${idToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as ReaderPayload & { error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Unable to load this book in the Web Reader.');
      }
      setPayload(data);
      setChapterIdx((prev) => Math.min(prev, Math.max(0, (data.chapters?.length || 1) - 1)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open Web Reader.');
    } finally {
      setLoading(false);
    }
  }, [bookId, user]);

  useEffect(() => {
    void loadBook();
  }, [loadBook]);

  useEffect(() => {
    saveChapterProgress(bookId, chapterIdx);
  }, [bookId, chapterIdx]);

  // Keyboard navigation + anti-export shortcut guards inside reader
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ['p', 's', 'c'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        showToast('External copy/print is disabled in Web Reader. Use Export PDF for offline copies.');
        return;
      }
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' && payload && chapterIdx < payload.chapters.length - 1) {
        setChapterIdx((c) => c + 1);
      } else if (e.key === 'ArrowLeft' && chapterIdx > 0) {
        setChapterIdx((c) => c - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [chapterIdx, payload, onClose, showToast]);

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

  const themeClasses: Record<ReaderTheme, { shell: string; bar: string; muted: string }> = {
    light: {
      shell: 'bg-white text-[#1D1D1F]',
      bar: 'bg-white/95 border-black/[0.08] text-[#1D1D1F]',
      muted: 'text-[#6E6E73]',
    },
    sepia: {
      shell: 'bg-[#FBF6EC] text-[#2C241B]',
      bar: 'bg-[#F5ECD9]/95 border-[#D8CBB2] text-[#2C241B]',
      muted: 'text-[#73624D]',
    },
    dark: {
      shell: 'bg-[#141416] text-[#ECECF0]',
      bar: 'bg-[#1C1C20]/95 border-white/10 text-[#ECECF0]',
      muted: 'text-[#A0A0AA]',
    },
  };

  const palette = themeClasses[theme];
  const chapters = payload?.chapters || [];
  const currentChapter = chapters[chapterIdx] || null;
  const progressPercent =
    chapters.length > 0 ? Math.round(((chapterIdx + 1) / chapters.length) * 100) : 0;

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
        className={`px-4 sm:px-6 h-14 border-b flex items-center justify-between gap-3 shrink-0 backdrop-blur-md ${palette.bar}`}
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

          <button
            type="button"
            onClick={() => setTocOpen((v) => !v)}
            aria-label="Toggle table of contents"
            className="w-9 h-9 rounded-xl border border-current/15 inline-flex items-center justify-center hover:opacity-80 cursor-pointer shrink-0"
          >
            <List className="w-4 h-4" />
          </button>

          <div className="min-w-0">
            <p className="font-serif text-sm sm:text-base font-semibold truncate">
              {payload?.book.title || bookTitleFallback || 'MeLibrary Web Reader'}
            </p>
            {payload && (
              <p className={`text-[11px] truncate ${palette.muted}`}>
                {payload.book.author} · Section {chapterIdx + 1} of {chapters.length}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {/* Font size */}
          <div className="hidden sm:inline-flex items-center rounded-xl border border-current/15 overflow-hidden">
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.max(14, s - 2))}
              aria-label="Decrease font size"
              className="w-8 h-8 inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="px-2 text-xs font-mono tabular-nums">{fontSize}px</span>
            <button
              type="button"
              onClick={() => setFontSize((s) => Math.min(26, s + 2))}
              aria-label="Increase font size"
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
                    Export PDF (+{formatBookAmount(payload.readerLicense.pdfExportFeeKes || PDF_EXPORT_FEE_KES)})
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

      {/* Body Area */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Table of Contents Drawer */}
        {tocOpen && chapters.length > 0 && (
          <aside
            className={`w-64 sm:w-72 border-r overflow-y-auto p-4 space-y-2 shrink-0 ${palette.bar}`}
          >
            <p className={`text-xs font-semibold uppercase tracking-wider ${palette.muted}`}>
              Sections ({chapters.length})
            </p>
            {chapters.map((ch, idx) => (
              <button
                key={ch.id}
                type="button"
                onClick={() => {
                  setChapterIdx(idx);
                  setTocOpen(false);
                }}
                className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  idx === chapterIdx
                    ? 'bg-[#C40007] text-white'
                    : 'hover:bg-current/10'
                }`}
              >
                {idx + 1}. {ch.title}
              </button>
            ))}
          </aside>
        )}

        {/* Main Reading Surface */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-10 py-8 sm:py-12">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-[#C40007]" />
              <p className={`text-sm ${palette.muted}`}>Opening your secured edition...</p>
            </div>
          ) : error ? (
            <div className="max-w-md mx-auto py-16 text-center space-y-4">
              <BookOpen className="w-8 h-8 text-[#C40007] mx-auto" />
              <p className="font-serif text-lg font-semibold">Unable to open edition</p>
              <p className={`text-sm ${palette.muted}`}>{error}</p>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 liquid-cta-blue text-sm font-semibold rounded-xl cursor-pointer"
              >
                Back to Library
              </button>
            </div>
          ) : payload && currentChapter ? (
            <article className="max-w-2xl mx-auto space-y-6">
              <div className={`pb-4 border-b border-current/10 space-y-1`}>
                <p className={`text-xs font-medium uppercase tracking-wider ${palette.muted}`}>
                  {payload.book.category} · {payload.book.publisher} ({payload.book.publishedYear})
                </p>
                <h1 className="font-serif text-2xl sm:text-3xl font-semibold leading-snug">
                  {currentChapter.title}
                </h1>
              </div>

              <div
                className="font-serif space-y-5 leading-relaxed"
                style={{ fontSize: `${fontSize}px` }}
              >
                {currentChapter.paragraphs.map((para, i) => (
                  <p key={`${currentChapter.id}-p-${i}`}>{para}</p>
                ))}
              </div>

              {/* License Watermark Footer */}
              <div
                className={`mt-10 pt-4 border-t border-current/10 flex flex-wrap items-center justify-between gap-2 text-[11px] ${palette.muted}`}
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
            </article>
          ) : null}
        </div>
      </div>

      {/* Bottom Chapter Pager */}
      {payload && chapters.length > 0 && (
        <footer
          className={`px-4 sm:px-6 h-14 border-t flex items-center justify-between gap-3 shrink-0 ${palette.bar}`}
        >
          <button
            type="button"
            disabled={chapterIdx <= 0}
            onClick={() => setChapterIdx((c) => Math.max(0, c - 1))}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-current/15 text-xs font-medium disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>

          <span className={`text-xs font-medium tabular-nums ${palette.muted}`}>
            {progressPercent}% · Section {chapterIdx + 1} / {chapters.length}
          </span>

          <button
            type="button"
            disabled={chapterIdx >= chapters.length - 1}
            onClick={() => setChapterIdx((c) => Math.min(chapters.length - 1, c + 1))}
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
