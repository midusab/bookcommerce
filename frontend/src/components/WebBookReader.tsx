import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  Download,
  Eye,
  Headphones,
  Keyboard,
  List,
  Loader2,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  StickyNote,
  Sun,
  Timer,
  Trash2,
  Volume2,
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
import type { AudioSubscriptionStatusDto } from '../types/bookstore';
import { PDF_EXPORT_FEE_KES, type AudioPlanId } from '../utils/pricingEngine';
import { AudioPassModal } from './AudioPassModal';
import {
  cleanPdfTextForAudio,
  getStudioVoiceById,
  pickFallbackBrowserVoice,
  splitIntoSpeechChunks,
  STUDIO_AUDIO_VOICES,
  type AudioVoiceGender,
} from '../utils/audioVoices';
import {
  formatReadingDuration,
  loadReaderBookData,
  loadReaderPrefs,
  saveReaderBookData,
  saveReaderPrefs,
  type NoteColor,
  type ReaderBookData,
  type ReaderPreferences,
  type ReaderTheme,
} from '../utils/readerStorage';

GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

type SidebarTab = 'toc' | 'search' | 'bookmarks' | 'notes';

interface ReaderChapter {
  id: string;
  title: string;
  paragraphs: string[];
}

interface OutlineEntry {
  id: string;
  title: string;
  page: number;
  depth: number;
}

interface SearchHit {
  page: number;
  snippet: string;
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
    audioSubscription?: AudioSubscriptionStatusDto;
  };
}

interface WebBookReaderProps {
  bookId: string;
  bookTitleFallback?: string;
  onClose: () => void;
  onUpgradePdfExport: (bookId: string) => void;
  onSubscribeAudioPass?: (planId: AudioPlanId) => void;
}

const NOTE_COLOR_STYLES: Record<NoteColor, { dot: string; card: string; label: string }> = {
  amber: {
    dot: 'bg-amber-400',
    card: 'bg-amber-50/90 border-amber-200 text-[#3B2A0A]',
    label: 'Key Idea',
  },
  emerald: {
    dot: 'bg-emerald-500',
    card: 'bg-emerald-50/90 border-emerald-200 text-[#0F3322]',
    label: 'Actionable',
  },
  sky: {
    dot: 'bg-sky-500',
    card: 'bg-sky-50/90 border-sky-200 text-[#0F2C45]',
    label: 'Quote',
  },
  rose: {
    dot: 'bg-rose-500',
    card: 'bg-rose-50/90 border-rose-200 text-[#451221]',
    label: 'Question',
  },
};

const TTS_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2];

export function WebBookReader({
  bookId,
  bookTitleFallback,
  onClose,
  onUpgradePdfExport,
  onSubscribeAudioPass,
}: WebBookReaderProps) {
  const {
    user,
    formatBookAmount,
    downloadPurchasedBook,
    audioSubscription,
    showToast,
  } = useStore();

  const [prefs, setPrefs] = useState<ReaderPreferences>(loadReaderPrefs);
  const [bookData, setBookData] = useState<ReaderBookData>(() => loadReaderBookData(bookId));
  const [loading, setLoading] = useState(true);
  const [renderingPage, setRenderingPage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<ReaderPayload | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [outline, setOutline] = useState<OutlineEntry[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [currentPage, setCurrentPage] = useState(() => loadReaderBookData(bookId).lastPage);
  const [pageInput, setPageInput] = useState(() => String(loadReaderBookData(bookId).lastPage));
  const [exporting, setExporting] = useState(false);

  // Panels & popovers
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('toc');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // In-book search state
  const [searchTerm, setSearchTerm] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchProgress, setSearchProgress] = useState(0);
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const searchCancelRef = useRef(false);

  // Notes composer state
  const [noteDraft, setNoteDraft] = useState('');
  const [noteColor, setNoteColor] = useState<NoteColor>('amber');

  // Focus reading ruler Y position
  const [rulerY, setRulerY] = useState<number | null>(null);

  // Audio player state
  const [ttsState, setTtsState] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const [ttsLoading, setTtsLoading] = useState(false);
  const [audioBarOpen, setAudioBarOpen] = useState(false);
  const [audioMenu, setAudioMenu] = useState<'voice' | 'timer' | null>(null);
  const [voiceGenderFilter, setVoiceGenderFilter] = useState<'all' | AudioVoiceGender>('all');
  const [audioProgress, setAudioProgress] = useState<{ current: number; duration: number }>({
    current: 0,
    duration: 0,
  });
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);
  const [audioModalOpen, setAudioModalOpen] = useState(false);
  const [previewUsed, setPreviewUsed] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [sleepMinutes, setSleepMinutes] = useState<number>(0);
  const sleepTimerRef = useRef<number | null>(null);
  const previewTimerRef = useRef<number | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobCacheRef = useRef<Map<string, string>>(new Map());
  const audioFetchAbortRef = useRef<AbortController | null>(null);
  const playbackEngineRef = useRef<'neural' | 'browser'>('neural');
  const speechSessionRef = useRef<number>(0);
  const browserSpeechSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';
  const ttsSupported = typeof window !== 'undefined';

  const activeStudioVoice = useMemo(
    () => getStudioVoiceById(prefs.ttsVoiceName),
    [prefs.ttsVoiceName]
  );

  const hasActiveAudioPass = Boolean(
    audioSubscription.active || payload?.readerLicense?.audioSubscription?.active
  );

  // Load browser speech synthesis voices (for seamless offline fallback)
  useEffect(() => {
    if (!browserSpeechSupported) return;
    const syncVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      if (voices.length > 0) {
        setAvailableVoices(voices);
      }
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', syncVoices);
    };
  }, [browserSpeechSupported]);

  // Clean up audio element and cached Blob URLs on unmount
  useEffect(() => {
    const cache = audioBlobCacheRef.current;
    return () => {
      audioFetchAbortRef.current?.abort();
      if (audioElRef.current) {
        audioElRef.current.pause();
        audioElRef.current.src = '';
      }
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, []);

  // Refs for DOM & PDF.js lifecycle
  const readerRootRef = useRef<HTMLDivElement | null>(null);
  const primaryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const secondaryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const primaryRenderTaskRef = useRef<RenderTask | null>(null);
  const secondaryRenderTaskRef = useRef<RenderTask | null>(null);
  const loadingTaskRef = useRef<ReturnType<typeof getDocument> | null>(null);
  const pageTextCacheRef = useRef<Map<number, string>>(new Map());
  const sessionStartRef = useRef<number>(Date.now());
  const [sessionSeconds, setSessionSeconds] = useState(0);

  // Responsive check for 2-page spread (only active when screen >= 1024px)
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const effectiveSpread = prefs.layoutMode === 'spread' && viewportWidth >= 1024 && totalPages > 1;
  const pageStep = effectiveSpread ? 2 : 1;

  // Persist user preferences
  const updatePrefs = useCallback((patch: Partial<ReaderPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveReaderPrefs(next);
      return next;
    });
  }, []);

  // Persist per-book state (bookmarks, notes, reading progress)
  const updateBookData = useCallback(
    (updater: (prev: ReaderBookData) => ReaderBookData) => {
      setBookData((prev) => {
        const next = updater(prev);
        saveReaderBookData(bookId, next);
        return next;
      });
    },
    [bookId]
  );

  // Stop audio playback helper (both neural MP3 and browser fallback)
  const stopTts = useCallback(() => {
    speechSessionRef.current += 1;
    audioFetchAbortRef.current?.abort();
    audioFetchAbortRef.current = null;
    if (previewTimerRef.current !== null) {
      window.clearTimeout(previewTimerRef.current);
      previewTimerRef.current = null;
    }
    if (sleepTimerRef.current !== null) {
      window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.currentTime = 0;
    }
    if (browserSpeechSupported) {
      window.speechSynthesis.cancel();
    }
    setTtsState('idle');
    setTtsLoading(false);
    setIsPreviewPlaying(false);
    setAudioProgress({ current: 0, duration: 0 });
  }, [browserSpeechSupported]);

  // Apply playback speed changes live without restarting audio
  useEffect(() => {
    const audio = audioElRef.current;
    if (audio) {
      audio.playbackRate = prefs.ttsRate;
      const pitchAudio = audio as HTMLAudioElement & {
        preservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      if (typeof pitchAudio.preservesPitch !== 'undefined') {
        pitchAudio.preservesPitch = true;
      } else if (typeof pitchAudio.webkitPreservesPitch !== 'undefined') {
        pitchAudio.webkitPreservesPitch = true;
      }
    }
  }, [prefs.ttsRate]);

  // Arm / clear sleep timer when active
  useEffect(() => {
    if (sleepTimerRef.current !== null) {
      window.clearTimeout(sleepTimerRef.current);
      sleepTimerRef.current = null;
    }
    if (sleepMinutes > 0 && ttsState === 'speaking') {
      sleepTimerRef.current = window.setTimeout(() => {
        stopTts();
        setSleepMinutes(0);
        showToast('Sleep timer ended.');
      }, sleepMinutes * 60 * 1000);
    }
    return () => {
      if (sleepTimerRef.current !== null) {
        window.clearTimeout(sleepTimerRef.current);
        sleepTimerRef.current = null;
      }
    };
  }, [sleepMinutes, ttsState, stopTts, showToast]);

  // Extract PDF outline (Table of Contents)
  const extractPdfOutline = useCallback(async (doc: PDFDocumentProxy): Promise<OutlineEntry[]> => {
    try {
      const rawOutline = await doc.getOutline();
      if (!Array.isArray(rawOutline) || rawOutline.length === 0) return [];
      const entries: OutlineEntry[] = [];

      const walk = async (items: typeof rawOutline, depth: number) => {
        for (const item of items) {
          if (entries.length >= 120) break;
          let pageNum = 1;
          try {
            let dest = item.dest;
            if (typeof dest === 'string') {
              dest = await doc.getDestination(dest);
            }
            if (Array.isArray(dest) && dest[0]) {
              const pageIndex = await doc.getPageIndex(dest[0]);
              pageNum = Math.max(1, pageIndex + 1);
            }
          } catch {
            // Default to page 1 if destination cannot be resolved
          }
          entries.push({
            id: `ol-${entries.length}-${pageNum}`,
            title: String(item.title || `Section ${entries.length + 1}`).trim(),
            page: pageNum,
            depth: Math.min(2, depth),
          });
          if (Array.isArray(item.items) && item.items.length > 0) {
            await walk(item.items, depth + 1);
          }
        }
      };

      await walk(rawOutline, 0);
      return entries;
    } catch {
      return [];
    }
  }, []);

  // Load book metadata & PDF stream
  const loadBook = useCallback(async () => {
    if (!user) {
      setError('Sign in with Google to read in MeLibrary.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setOutline([]);
    pageTextCacheRef.current.clear();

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
          setPdfDoc(doc);
          setTotalPages(doc.numPages);
          const initial = Math.min(Math.max(1, loadReaderBookData(bookId).lastPage), doc.numPages);
          setCurrentPage(initial);
          setPageInput(String(initial));
          void extractPdfOutline(doc).then(setOutline);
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
  }, [bookId, user, extractPdfOutline]);

  useEffect(() => {
    void loadBook();
    return () => {
      searchCancelRef.current = true;
      primaryRenderTaskRef.current?.cancel();
      secondaryRenderTaskRef.current?.cancel();
      void loadingTaskRef.current?.destroy().catch(() => {});
      loadingTaskRef.current = null;
      stopTts();
    };
  }, [loadBook, stopTts]);

  // Track active reading time every 10 seconds while document is visible
  useEffect(() => {
    sessionStartRef.current = Date.now();
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      setSessionSeconds((s) => s + 10);
      updateBookData((prev) => ({
        ...prev,
        totalSecondsRead: prev.totalSecondsRead + 10,
      }));
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [updateBookData]);

  // Save page progress & unique pages visited
  useEffect(() => {
    setPageInput(String(currentPage));
    updateBookData((prev) => {
      const visited = prev.pagesRead.includes(currentPage)
        ? prev.pagesRead
        : [...prev.pagesRead, currentPage];
      if (prev.lastPage === currentPage && visited === prev.pagesRead) return prev;
      return {
        ...prev,
        lastPage: currentPage,
        pagesRead: visited,
      };
    });
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  }, [currentPage, updateBookData]);

  // Render PDF page(s) onto HiDPI protected canvas
  useEffect(() => {
    if (!pdfDoc || !primaryCanvasRef.current) return;

    let cancelled = false;
    setRenderingPage(true);

    const renderSingleCanvas = async (
      pageNum: number,
      canvas: HTMLCanvasElement,
      taskSlot: 'primary' | 'secondary'
    ) => {
      const ref = taskSlot === 'primary' ? primaryRenderTaskRef : secondaryRenderTaskRef;
      if (ref.current) {
        ref.current.cancel();
        ref.current = null;
      }

      const page = await pdfDoc.getPage(pageNum);
      if (cancelled) return;

      const availWidth = (scrollContainerRef.current?.clientWidth || 820) - 48;
      const targetWidth = effectiveSpread
        ? Math.max(280, Math.min(540, (availWidth - 20) / 2))
        : Math.max(300, Math.min(860, availWidth));
      const unscaled = page.getViewport({ scale: 1 });
      const fitScale = targetWidth / unscaled.width;
      const cssScale = Math.max(0.55, fitScale * prefs.zoom);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: cssScale * dpr });

      const ctx = canvas.getContext('2d');
      if (!ctx || cancelled) return;

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
      canvas.style.height = `${Math.floor(viewport.height / dpr)}px`;

      const task = page.render({ canvas, canvasContext: ctx, viewport });
      ref.current = task;
      await task.promise;
    };

    const runRender = async () => {
      try {
        await renderSingleCanvas(currentPage, primaryCanvasRef.current!, 'primary');
        if (
          effectiveSpread &&
          currentPage + 1 <= totalPages &&
          secondaryCanvasRef.current &&
          !cancelled
        ) {
          await renderSingleCanvas(currentPage + 1, secondaryCanvasRef.current, 'secondary');
        }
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

    void runRender();
    return () => {
      cancelled = true;
      primaryRenderTaskRef.current?.cancel();
      secondaryRenderTaskRef.current?.cancel();
    };
  }, [pdfDoc, currentPage, totalPages, prefs.zoom, effectiveSpread, sidebarOpen, viewportWidth]);

  // Extract text from a specific PDF page (cached for Search & Read Aloud)
  const getPagePlainText = useCallback(
    async (pageNum: number): Promise<string> => {
      const cached = pageTextCacheRef.current.get(pageNum);
      if (cached !== undefined) return cached;

      if (!pdfDoc) {
        const ch = payload?.chapters?.[Math.max(0, pageNum - 1)];
        const text = ch ? `${ch.title}. ${ch.paragraphs.join(' ')}` : '';
        pageTextCacheRef.current.set(pageNum, text);
        return text;
      }

      try {
        const page = await pdfDoc.getPage(pageNum);
        const content = await page.getTextContent();
        const text = content.items
          .map((item) => ('str' in item ? item.str : ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim();
        pageTextCacheRef.current.set(pageNum, text);
        return text;
      } catch {
        return '';
      }
    },
    [pdfDoc, payload]
  );

  // In-book full-text search
  const runInBookSearch = useCallback(
    async (e?: React.FormEvent) => {
      e?.preventDefault();
      const q = searchTerm.trim().toLowerCase();
      if (!q) {
        setSearchHits([]);
        return;
      }
      searchCancelRef.current = false;
      setSearching(true);
      setSearchProgress(0);
      setSearchHits([]);

      const hits: SearchHit[] = [];
      for (let p = 1; p <= totalPages; p += 1) {
        if (searchCancelRef.current) break;
        const text = await getPagePlainText(p);
        const lower = text.toLowerCase();
        const idx = lower.indexOf(q);
        if (idx !== -1) {
          const start = Math.max(0, idx - 45);
          const end = Math.min(text.length, idx + q.length + 75);
          const prefix = start > 0 ? '…' : '';
          const suffix = end < text.length ? '…' : '';
          hits.push({
            page: p,
            snippet: `${prefix}${text.slice(start, end).trim()}${suffix}`,
          });
          if (hits.length >= 60) break;
        }
        if (p % 5 === 0 || p === totalPages) {
          setSearchProgress(Math.round((p / totalPages) * 100));
          setSearchHits([...hits]);
        }
      }
      setSearchHits(hits);
      setSearching(false);
    },
    [searchTerm, totalPages, getPagePlainText]
  );

  // Fetch & cache studio neural MP3 for a specific page + voice
  const fetchNeuralPageAudio = useCallback(
    async (
      pageNum: number,
      voiceId: string,
      isPreview: boolean,
      signal?: AbortSignal
    ): Promise<string | null> => {
      if (!user) return null;
      const cacheKey = `${pageNum}:${voiceId}:${isPreview ? 'prev' : 'full'}`;
      const cached = audioBlobCacheRef.current.get(cacheKey);
      if (cached) return cached;

      const rawText = await getPagePlainText(pageNum);
      const cleaned = cleanPdfTextForAudio(rawText);
      if (!cleaned || cleaned.length < 4) return null;

      const idToken = await user.getIdToken();
      const res = await fetch('/api/audio/speak', {
        method: 'POST',
        signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          text: isPreview ? cleaned.slice(0, 260) : cleaned.slice(0, 4500),
          voiceId,
          preview: isPreview,
        }),
      });

      if (!res.ok) {
        if (res.status === 403) {
          throw new Error('AUDIO_SUBSCRIPTION_REQUIRED');
        }
        return null;
      }

      const blob = await res.blob();
      if (blob.size < 128) return null;
      const blobUrl = URL.createObjectURL(blob);
      audioBlobCacheRef.current.set(cacheKey, blobUrl);

      // Keep client blob cache bounded to 15 pages
      while (audioBlobCacheRef.current.size > 15) {
        const oldestKey = audioBlobCacheRef.current.keys().next().value;
        if (oldestKey && oldestKey !== cacheKey) {
          const oldestUrl = audioBlobCacheRef.current.get(oldestKey);
          if (oldestUrl) URL.revokeObjectURL(oldestUrl);
          audioBlobCacheRef.current.delete(oldestKey);
        } else {
          break;
        }
      }
      return blobUrl;
    },
    [user, getPagePlainText]
  );

  // Audio playback — Studio Neural MP3 (primary) with sentence-chunked browser fallback
  const speakPage = useCallback(
    async (pageNum: number, isPreview = false, overrideVoiceId?: string) => {
      speechSessionRef.current += 1;
      const sessionId = speechSessionRef.current;

      audioFetchAbortRef.current?.abort();
      const abortController = new AbortController();
      audioFetchAbortRef.current = abortController;

      if (previewTimerRef.current !== null) {
        window.clearTimeout(previewTimerRef.current);
        previewTimerRef.current = null;
      }
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      if (browserSpeechSupported) {
        window.speechSynthesis.cancel();
      }

      const chosenVoice = getStudioVoiceById(overrideVoiceId ?? prefs.ttsVoiceName);

      setAudioBarOpen(true);
      setIsPreviewPlaying(isPreview);
      setTtsLoading(true);
      setAudioProgress({ current: 0, duration: 0 });

      const rawText = await getPagePlainText(pageNum);
      if (speechSessionRef.current !== sessionId) return;

      const cleanedText = cleanPdfTextForAudio(rawText);
      if (!cleanedText || cleanedText.length < 4) {
        setTtsLoading(false);
        setTtsState('idle');
        setIsPreviewPlaying(false);
        showToast(`No text to play on page ${pageNum}.`);
        return;
      }

      const finishPreview = () => {
        if (speechSessionRef.current !== sessionId) return;
        stopTts();
        setAudioBarOpen(false);
        setAudioModalOpen(true);
        showToast('Preview ended. Subscribe to keep listening.');
      };

      const startPreviewCountdown = () => {
        if (!isPreview) return;
        setPreviewUsed(true);
        showToast(`Playing 15s preview (${chosenVoice.name})...`);
        previewTimerRef.current = window.setTimeout(finishPreview, 15_000);
      };

      // 1. Primary path: Studio Neural MP3 from backend
      try {
        const blobUrl = await fetchNeuralPageAudio(
          pageNum,
          chosenVoice.id,
          isPreview,
          abortController.signal
        );
        if (speechSessionRef.current !== sessionId) return;

        if (blobUrl) {
          playbackEngineRef.current = 'neural';
          if (!audioElRef.current) {
            audioElRef.current = new Audio();
          }
          const audio = audioElRef.current;
          audio.src = blobUrl;
          audio.playbackRate = prefs.ttsRate;
          const pitchAudio = audio as HTMLAudioElement & {
            preservesPitch?: boolean;
            webkitPreservesPitch?: boolean;
          };
          if (typeof pitchAudio.preservesPitch !== 'undefined') {
            pitchAudio.preservesPitch = true;
          } else if (typeof pitchAudio.webkitPreservesPitch !== 'undefined') {
            pitchAudio.webkitPreservesPitch = true;
          }

          audio.ontimeupdate = () => {
            if (speechSessionRef.current !== sessionId) return;
            setAudioProgress({
              current: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            });
          };
          audio.onloadedmetadata = () => {
            if (speechSessionRef.current !== sessionId) return;
            setAudioProgress({
              current: audio.currentTime || 0,
              duration: Number.isFinite(audio.duration) ? audio.duration : 0,
            });
          };
          audio.onended = () => {
            if (speechSessionRef.current !== sessionId) return;
            if (isPreview) {
              finishPreview();
              return;
            }
            if (prefs.ttsAutoNext && pageNum < totalPages) {
              setCurrentPage(pageNum + 1);
              void speakPage(pageNum + 1, false, chosenVoice.id);
            } else {
              setTtsState('idle');
            }
          };
          audio.onerror = () => {
            if (speechSessionRef.current !== sessionId) return;
            setTtsState('idle');
            setTtsLoading(false);
          };

          await audio.play();
          if (speechSessionRef.current !== sessionId) return;
          setTtsLoading(false);
          setTtsState('speaking');
          startPreviewCountdown();

          // Quietly prefetch next page in background for zero-gap page turns
          if (!isPreview && prefs.ttsAutoNext && pageNum < totalPages) {
            void fetchNeuralPageAudio(pageNum + 1, chosenVoice.id, false).catch(() => {
              // Ignore prefetch errors
            });
          }
          return;
        }
      } catch (err) {
        if (abortController.signal.aborted || speechSessionRef.current !== sessionId) return;
        if (err instanceof Error && err.message === 'AUDIO_SUBSCRIPTION_REQUIRED') {
          setTtsLoading(false);
          setTtsState('idle');
          setAudioBarOpen(false);
          setAudioModalOpen(true);
          return;
        }
        // Fall through to optimized browser voice
      }

      // 2. Graceful fallback: Sentence-chunked browser Web Speech matching Male/Female gender
      if (!browserSpeechSupported) {
        setTtsLoading(false);
        setTtsState('idle');
        showToast('Audio could not start right now. Please try again.');
        return;
      }

      playbackEngineRef.current = 'browser';
      const chunks = splitIntoSpeechChunks(isPreview ? cleanedText.slice(0, 260) : cleanedText, 220);
      const fallbackVoice = pickFallbackBrowserVoice(chosenVoice, availableVoices);
      setTtsLoading(false);

      const speakChunkAt = (idx: number) => {
        if (speechSessionRef.current !== sessionId) return;
        if (idx >= chunks.length) {
          if (isPreview) {
            finishPreview();
            return;
          }
          if (prefs.ttsAutoNext && pageNum < totalPages) {
            setCurrentPage(pageNum + 1);
            void speakPage(pageNum + 1, false, chosenVoice.id);
          } else {
            setTtsState('idle');
          }
          return;
        }

        const utterance = new SpeechSynthesisUtterance(chunks[idx]);
        utterance.rate = prefs.ttsRate;
        if (fallbackVoice) utterance.voice = fallbackVoice;
        utterance.onstart = () => {
          if (speechSessionRef.current === sessionId) setTtsState('speaking');
        };
        utterance.onpause = () => {
          if (speechSessionRef.current === sessionId) setTtsState('paused');
        };
        utterance.onresume = () => {
          if (speechSessionRef.current === sessionId) setTtsState('speaking');
        };
        utterance.onend = () => speakChunkAt(idx + 1);
        utterance.onerror = () => {
          if (speechSessionRef.current === sessionId) {
            setTtsState('idle');
            setIsPreviewPlaying(false);
          }
        };
        window.speechSynthesis.speak(utterance);
      };

      setTtsState('speaking');
      startPreviewCountdown();
      speakChunkAt(0);
    },
    [
      browserSpeechSupported,
      fetchNeuralPageAudio,
      getPagePlainText,
      prefs.ttsRate,
      prefs.ttsVoiceName,
      prefs.ttsAutoNext,
      availableVoices,
      totalPages,
      stopTts,
      showToast,
    ]
  );

  const toggleReadAloud = useCallback(() => {
    if (!hasActiveAudioPass) {
      if (ttsState !== 'idle') {
        stopTts();
        setAudioBarOpen(false);
      }
      setAudioModalOpen(true);
      return;
    }
    setAudioBarOpen(true);
    if (ttsState === 'speaking') {
      if (playbackEngineRef.current === 'neural' && audioElRef.current) {
        audioElRef.current.pause();
      } else if (browserSpeechSupported) {
        window.speechSynthesis.pause();
      }
      setTtsState('paused');
    } else if (ttsState === 'paused') {
      if (playbackEngineRef.current === 'neural' && audioElRef.current) {
        void audioElRef.current.play();
      } else if (browserSpeechSupported) {
        window.speechSynthesis.resume();
      }
      setTtsState('speaking');
    } else {
      void speakPage(currentPage, false);
    }
  }, [
    hasActiveAudioPass,
    ttsState,
    stopTts,
    browserSpeechSupported,
    speakPage,
    currentPage,
  ]);

  // Bookmark toggle for current page
  const isCurrentPageBookmarked = useMemo(
    () => bookData.bookmarks.some((b) => b.page === currentPage),
    [bookData.bookmarks, currentPage]
  );

  const toggleCurrentBookmark = useCallback(() => {
    if (isCurrentPageBookmarked) {
      updateBookData((prev) => ({
        ...prev,
        bookmarks: prev.bookmarks.filter((b) => b.page !== currentPage),
      }));
      showToast(`Removed bookmark on page ${currentPage}`);
    } else {
      updateBookData((prev) => ({
        ...prev,
        bookmarks: [
          ...prev.bookmarks,
          {
            page: currentPage,
            label: `Page ${currentPage}`,
            createdAt: new Date().toISOString(),
          },
        ].sort((a, b) => a.page - b.page),
      }));
      showToast(`Bookmarked page ${currentPage}`);
    }
  }, [isCurrentPageBookmarked, updateBookData, currentPage, showToast]);

  // Notes actions
  const currentPageNotes = useMemo(
    () => bookData.notes.filter((n) => n.page === currentPage),
    [bookData.notes, currentPage]
  );

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = noteDraft.trim();
    if (!cleaned) return;
    const newNote = {
      id: `note_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      page: currentPage,
      text: cleaned.slice(0, 1200),
      color: noteColor,
      createdAt: new Date().toISOString(),
    };
    updateBookData((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
    }));
    setNoteDraft('');
    showToast(`Saved note on page ${currentPage}`);
  };

  const handleDeleteNote = (noteId: string) => {
    updateBookData((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
  };

  // Fullscreen toggle
  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement && readerRootRef.current) {
        await readerRootRef.current.requestFullscreen();
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen browser restrictions
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Navigation helpers
  const goPrev = useCallback(() => {
    stopTts();
    setCurrentPage((p) => Math.max(1, p - pageStep));
  }, [pageStep, stopTts]);

  const goNext = useCallback(() => {
    stopTts();
    setCurrentPage((p) => Math.min(totalPages, p + pageStep));
  }, [pageStep, totalPages, stopTts]);

  const jumpToPage = useCallback(
    (pageNum: number) => {
      stopTts();
      const clamped = Math.min(totalPages, Math.max(1, Math.round(pageNum)));
      setCurrentPage(clamped);
    },
    [totalPages, stopTts]
  );

  // Keyboard shortcuts + content protection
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
      const inEditable =
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);

      if (e.key === 'Escape') {
        if (shortcutsOpen) setShortcutsOpen(false);
        else if (settingsOpen) setSettingsOpen(false);
        else if (sidebarOpen) setSidebarOpen(false);
        else onClose();
        return;
      }

      if (inEditable) return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        updatePrefs({ zoom: Math.min(2.2, Math.round((prefs.zoom + 0.15) * 100) / 100) });
      } else if (e.key === '-') {
        e.preventDefault();
        updatePrefs({ zoom: Math.max(0.6, Math.round((prefs.zoom - 0.15) * 100) / 100) });
      } else if (e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleCurrentBookmark();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setSidebarTab('notes');
        setSidebarOpen(true);
      } else if (e.key.toLowerCase() === 's' || e.key === '/') {
        e.preventDefault();
        setSidebarTab('search');
        setSidebarOpen(true);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key === ' ') {
        e.preventDefault();
        toggleReadAloud();
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    shortcutsOpen,
    settingsOpen,
    sidebarOpen,
    onClose,
    goNext,
    goPrev,
    prefs.zoom,
    updatePrefs,
    toggleCurrentBookmark,
    toggleFullscreen,
    toggleReadAloud,
    showToast,
  ]);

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
      jumpToPage(parsed);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const themeClasses: Record<
    ReaderTheme,
    { label: string; shell: string; bar: string; panel: string; muted: string; canvasFilter: string }
  > = {
    light: {
      label: 'Light',
      shell: 'bg-[#F5F5F7] text-[#1D1D1F]',
      bar: 'bg-white/95 border-black/[0.08] text-[#1D1D1F]',
      panel: 'bg-white border-black/[0.08] text-[#1D1D1F]',
      muted: 'text-[#6E6E73]',
      canvasFilter: 'none',
    },
    sepia: {
      label: 'Sepia',
      shell: 'bg-[#EFE6D5] text-[#2C241B]',
      bar: 'bg-[#F7EFE0]/95 border-[#D8CBB2] text-[#2C241B]',
      panel: 'bg-[#FAF4E8] border-[#D8CBB2] text-[#2C241B]',
      muted: 'text-[#73624D]',
      canvasFilter: 'sepia(0.24) contrast(0.97) brightness(0.98)',
    },
    slate: {
      label: 'Dim',
      shell: 'bg-[#262930] text-[#E6E8EE]',
      bar: 'bg-[#1F2228]/95 border-white/10 text-[#E6E8EE]',
      panel: 'bg-[#22252C] border-white/10 text-[#E6E8EE]',
      muted: 'text-[#9DA3B2]',
      canvasFilter: 'invert(0.84) hue-rotate(180deg) contrast(0.94)',
    },
    dark: {
      label: 'Night',
      shell: 'bg-[#111113] text-[#ECECF0]',
      bar: 'bg-[#18181C]/95 border-white/10 text-[#ECECF0]',
      panel: 'bg-[#18181C] border-white/10 text-[#ECECF0]',
      muted: 'text-[#9A9AA6]',
      canvasFilter: 'invert(0.92) hue-rotate(180deg)',
    },
  };

  const palette = themeClasses[prefs.theme];
  const progressPercent = totalPages > 0 ? Math.round((currentPage / totalPages) * 100) : 0;
  const remainingPages = Math.max(0, totalPages - currentPage);
  const estSecondsLeft = remainingPages * 85;
  const fallbackChapter =
    payload?.chapters?.[Math.max(0, currentPage - 1)] || payload?.chapters?.[0];

  const combinedCanvasFilter = [
    palette.canvasFilter !== 'none' ? palette.canvasFilter : '',
    prefs.brightness < 100 ? `brightness(${prefs.brightness / 100})` : '',
  ]
    .filter(Boolean)
    .join(' ') || 'none';

  return (
    <div
      ref={readerRootRef}
      data-reader-theme-root="true"
      className={`fixed inset-0 z-50 flex flex-col select-none ${palette.shell}`}
      onContextMenu={(e) => {
        e.preventDefault();
        showToast('Protected MeLibrary Web Reader');
      }}
      role="dialog"
      aria-modal="true"
      aria-label={`Web Reader: ${payload?.book.title || bookTitleFallback || 'Book'}`}
    >
      {/* Top Reader Studio Toolbar */}
      <header
        className={`px-3 sm:px-5 h-14 border-b flex items-center justify-between gap-2 shrink-0 backdrop-blur-md relative z-30 ${palette.bar}`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Exit Web Reader"
            title="Exit Web Reader (Esc)"
            className="w-9 h-9 rounded-xl border border-current/15 inline-flex items-center justify-center hover:opacity-80 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle reading tools drawer"
            title="Contents, Search, Bookmarks & Notes"
            className={`h-9 px-2.5 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 ${
              sidebarOpen
                ? 'bg-[#C40007] text-white border-[#C40007]'
                : 'border-current/15 hover:opacity-80'
            }`}
          >
            <List className="w-4 h-4" />
            <span className="hidden md:inline">Tools</span>
          </button>

          <div className="min-w-0 pl-1">
            <p className="font-serif text-sm sm:text-base font-semibold truncate">
              {payload?.book.title || bookTitleFallback || 'MeLibrary Web Reader'}
            </p>
            {payload && (
              <p className={`text-[11px] truncate tabular-nums ${palette.muted}`}>
                Page {currentPage}/{totalPages}
                {remainingPages > 0 ? ` · ~${formatReadingDuration(estSecondsLeft)} left` : ' · Finished'}
              </p>
            )}
          </div>
        </div>

        {/* Center/Right Tool Strip */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Quick Search */}
          <button
            type="button"
            onClick={() => {
              setSidebarTab('search');
              setSidebarOpen(true);
            }}
            aria-label="Search inside book"
            title="Search in book (/)"
            className="w-9 h-9 rounded-xl border border-current/15 inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>

          {/* Quick Bookmark */}
          <button
            type="button"
            onClick={toggleCurrentBookmark}
            aria-label={isCurrentPageBookmarked ? 'Remove page bookmark' : 'Bookmark this page'}
            title="Bookmark page (B)"
            className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center cursor-pointer ${
              isCurrentPageBookmarked
                ? 'bg-[#FFF0F0] border-[#F40009]/40 text-[#C40007]'
                : 'border-current/15 hover:opacity-80'
            }`}
          >
            <Bookmark
              className={`w-4 h-4 ${isCurrentPageBookmarked ? 'fill-[#C40007] text-[#C40007]' : ''}`}
            />
          </button>

          {/* Quick Notes */}
          <button
            type="button"
            onClick={() => {
              setSidebarTab('notes');
              setSidebarOpen(true);
            }}
            aria-label="Open page notes"
            title="Notes & Highlights (N)"
            className="relative w-9 h-9 rounded-xl border border-current/15 inline-flex items-center justify-center hover:opacity-80 cursor-pointer"
          >
            <StickyNote className="w-4 h-4" />
            {currentPageNotes.length > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-[#C40007] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                {currentPageNotes.length}
              </span>
            )}
          </button>

          {/* Listen (Audio Player Button) */}
          {ttsSupported && (
            <button
              type="button"
              disabled={ttsLoading}
              onClick={toggleReadAloud}
              aria-label={
                !hasActiveAudioPass
                  ? 'Listen to this book'
                  : ttsState === 'speaking'
                    ? 'Pause audio'
                    : 'Play audio'
              }
              title="Listen (Space)"
              className={`h-9 px-3 rounded-xl border inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
                ttsState === 'speaking'
                  ? 'bg-[#C40007] text-white border-[#C40007]'
                  : 'border-current/15 hover:opacity-80'
              }`}
            >
              {ttsLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : ttsState === 'speaking' ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Headphones className="w-3.5 h-3.5" />
              )}
              <span className="hidden lg:inline">
                {ttsState === 'speaking' ? 'Playing' : 'Listen'}
              </span>
            </button>
          )}

          {/* Display & Reading Comfort Settings */}
          <button
            type="button"
            onClick={() => {
              setSettingsOpen((v) => !v);
              setShortcutsOpen(false);
            }}
            aria-label="Display and reading settings"
            title="Themes, Zoom, Spread & Focus Guide"
            className={`w-9 h-9 rounded-xl border inline-flex items-center justify-center cursor-pointer ${
              settingsOpen
                ? 'bg-[#C40007] text-white border-[#C40007]'
                : 'border-current/15 hover:opacity-80'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {/* Fullscreen */}
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            title="Fullscreen (F)"
            className="hidden md:inline-flex w-9 h-9 rounded-xl border border-current/15 items-center justify-center hover:opacity-80 cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Keyboard Shortcuts Help */}
          <button
            type="button"
            onClick={() => {
              setShortcutsOpen((v) => !v);
              setSettingsOpen(false);
            }}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="hidden lg:inline-flex w-9 h-9 rounded-xl border border-current/15 items-center justify-center hover:opacity-80 cursor-pointer"
          >
            <Keyboard className="w-4 h-4" />
          </button>

          {/* Paid External PDF Export */}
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
                  <span className="hidden sm:inline">
                    {exporting ? 'Exporting...' : 'Export PDF'}
                  </span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    <span className="hidden sm:inline">Export PDF </span>(+
                    {formatBookAmount(payload.readerLicense.pdfExportFeeKes || PDF_EXPORT_FEE_KES)})
                  </span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Display & Comfort Popover */}
        {settingsOpen && (
          <div
            className={`absolute right-4 top-16 w-72 rounded-2xl border shadow-2xl p-4 space-y-4 z-40 ${palette.panel}`}
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold uppercase tracking-wider">Display &amp; Comfort</p>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="p-1 rounded-lg hover:bg-current/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 4 Eye-Comfort Themes */}
            <div className="space-y-1.5">
              <p className={`text-[11px] font-medium ${palette.muted}`}>Reading Theme</p>
              <div className="grid grid-cols-4 gap-1.5">
                {(['light', 'sepia', 'slate', 'dark'] as ReaderTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => updatePrefs({ theme: t })}
                    className={`py-2 px-1 rounded-xl text-[11px] font-semibold border transition-all cursor-pointer flex flex-col items-center gap-1 ${
                      prefs.theme === t
                        ? 'border-[#C40007] ring-1 ring-[#C40007]'
                        : 'border-current/15 opacity-80 hover:opacity-100'
                    }`}
                  >
                    {t === 'light' ? (
                      <Sun className="w-3.5 h-3.5" />
                    ) : t === 'dark' ? (
                      <Moon className="w-3.5 h-3.5" />
                    ) : (
                      <span className="font-serif text-xs font-bold">Aa</span>
                    )}
                    <span>{themeClasses[t].label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Zoom */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className={palette.muted}>Zoom</span>
                <span className="font-mono tabular-nums">{Math.round(prefs.zoom * 100)}%</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    updatePrefs({ zoom: Math.max(0.6, Math.round((prefs.zoom - 0.15) * 100) / 100) })
                  }
                  className="flex-1 h-8 rounded-lg border border-current/15 inline-flex items-center justify-center hover:bg-current/10 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ zoom: 1.0 })}
                  className="px-3 h-8 rounded-lg border border-current/15 text-[11px] font-medium hover:bg-current/10 cursor-pointer"
                >
                  Fit
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updatePrefs({ zoom: Math.min(2.2, Math.round((prefs.zoom + 0.15) * 100) / 100) })
                  }
                  className="flex-1 h-8 rounded-lg border border-current/15 inline-flex items-center justify-center hover:bg-current/10 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Brightness Dimmer */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className={palette.muted}>Page Brightness</span>
                <span className="font-mono tabular-nums">{prefs.brightness}%</span>
              </div>
              <input
                type="range"
                min={55}
                max={100}
                value={prefs.brightness}
                onChange={(e) => updatePrefs({ brightness: Number(e.target.value) })}
                aria-label="Adjust page brightness"
                className="w-full accent-[#C40007] cursor-pointer"
              />
            </div>

            {/* Page Layout Mode & Reading Focus Ruler */}
            <div className="space-y-2 pt-1 border-t border-current/10">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updatePrefs({ layoutMode: 'single' })}
                  className={`py-2 px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    prefs.layoutMode === 'single'
                      ? 'bg-[#C40007] text-white border-[#C40007]'
                      : 'border-current/15'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Single Page</span>
                </button>
                <button
                  type="button"
                  onClick={() => updatePrefs({ layoutMode: 'spread' })}
                  className={`py-2 px-2 rounded-xl border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    prefs.layoutMode === 'spread'
                      ? 'bg-[#C40007] text-white border-[#C40007]'
                      : 'border-current/15'
                  }`}
                >
                  <Columns2 className="w-3.5 h-3.5" />
                  <span>2-Page Spread</span>
                </button>
              </div>

              <label className="flex items-center justify-between gap-2 text-xs cursor-pointer py-1">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-[#C40007]" />
                  <span>Reading Focus Ruler</span>
                </span>
                <input
                  type="checkbox"
                  checked={prefs.focusRuler}
                  onChange={(e) => updatePrefs({ focusRuler: e.target.checked })}
                  className="w-4 h-4 accent-[#C40007] cursor-pointer"
                />
              </label>
            </div>

            {/* Session Stats */}
            <div
              className={`pt-2 border-t border-current/10 flex items-center justify-between text-[11px] ${palette.muted}`}
            >
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>Total time: {formatReadingDuration(bookData.totalSecondsRead)}</span>
              </span>
              <span className="tabular-nums">
                {bookData.pagesRead.length}/{totalPages} read
              </span>
            </div>
          </div>
        )}

        {/* Keyboard Shortcuts Popover */}
        {shortcutsOpen && (
          <div
            className={`absolute right-4 top-16 w-64 rounded-2xl border shadow-2xl p-4 space-y-2.5 z-40 text-xs ${palette.panel}`}
          >
            <div className="flex items-center justify-between pb-1 border-b border-current/10">
              <span className="font-semibold">Keyboard Shortcuts</span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1 rounded-lg hover:bg-current/10 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {[
              ['← / →', 'Previous / Next page'],
              ['+ / -', 'Zoom in / out'],
              ['B', 'Toggle bookmark'],
              ['N', 'Open notes'],
              ['/ or S', 'Search inside book'],
              ['Space', 'Play / Pause audio'],
              ['F', 'Toggle fullscreen'],
              ['Esc', 'Close panel / reader'],
            ].map(([k, desc]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className={palette.muted}>{desc}</span>
                <kbd className="px-1.5 py-0.5 rounded-md border border-current/20 font-mono text-[10px]">
                  {k}
                </kbd>
              </div>
            ))}
          </div>
        )}
      </header>

      {/* Hairline Reading Progress */}
      <div className="h-[3px] w-full bg-current/10 shrink-0">
        <div
          className="h-full bg-[#C40007] transition-all duration-300"
          style={{ width: `${progressPercent}%` }}
        />
      </div>

      {/* Main Workspace: Sidebar + Canvas */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Left Study Tools Drawer */}
        {sidebarOpen && (
          <aside
            aria-label="Reading tools panel"
            className={`w-72 sm:w-80 border-r flex flex-col shrink-0 z-20 ${palette.panel}`}
          >
            {/* 4 Tabs */}
            <div className="grid grid-cols-4 border-b border-current/10 p-1.5 gap-1">
              {(
                [
                  { id: 'toc', label: 'TOC', icon: List },
                  { id: 'search', label: 'Find', icon: Search },
                  { id: 'bookmarks', label: 'Marks', icon: Bookmark },
                  { id: 'notes', label: 'Notes', icon: StickyNote },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSidebarTab(id)}
                  className={`py-2 px-1 rounded-xl text-[11px] font-semibold flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                    sidebarTab === id
                      ? 'bg-[#C40007] text-white'
                      : 'hover:bg-current/10 opacity-80'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* TAB 1: TABLE OF CONTENTS & QUICK PAGE JUMP */}
              {sidebarTab === 'toc' && (
                <>
                  {outline.length > 0 ? (
                    <div className="space-y-1">
                      <p className={`text-[11px] font-semibold uppercase tracking-wider mb-2 ${palette.muted}`}>
                        Table of Contents
                      </p>
                      {outline.map((entry) => (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => jumpToPage(entry.page)}
                          style={{ paddingLeft: `${10 + entry.depth * 12}px` }}
                          className={`w-full pr-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                            currentPage === entry.page
                              ? 'bg-[#C40007] text-white font-semibold'
                              : 'hover:bg-current/10'
                          }`}
                        >
                          <span className="truncate">{entry.title}</span>
                          <span className="font-mono text-[10px] opacity-75 shrink-0 tabular-nums">
                            p.{entry.page}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className={`text-xs ${palette.muted}`}>
                      This edition has no embedded chapter outline. Use Quick Page Jump or Find below.
                    </p>
                  )}

                  <div className="space-y-2 pt-2 border-t border-current/10">
                    <p className={`text-[11px] font-semibold uppercase tracking-wider ${palette.muted}`}>
                      Quick Page Grid ({totalPages} pages)
                    </p>
                    <div className="grid grid-cols-5 gap-1.5">
                      {Array.from({ length: Math.min(totalPages, 60) }, (_, i) => i + 1).map((p) => {
                        const isBookmarked = bookData.bookmarks.some((b) => b.page === p);
                        return (
                          <button
                            key={p}
                            type="button"
                            onClick={() => jumpToPage(p)}
                            className={`h-8 rounded-lg text-xs font-mono tabular-nums border cursor-pointer relative ${
                              p === currentPage
                                ? 'bg-[#C40007] text-white border-[#C40007] font-semibold'
                                : 'border-current/15 hover:bg-current/10'
                            }`}
                          >
                            {p}
                            {isBookmarked && (
                              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-amber-400" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              {/* TAB 2: IN-BOOK SEARCH */}
              {sidebarTab === 'search' && (
                <div className="space-y-3">
                  <form onSubmit={(e) => void runInBookSearch(e)} className="flex gap-1.5">
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      placeholder="Search words in this book..."
                      aria-label="Search text inside book"
                      className="flex-1 min-w-0 h-9 px-3 rounded-xl border border-current/20 bg-transparent text-xs focus:outline-none focus:border-[#C40007]"
                    />
                    <button
                      type="submit"
                      disabled={searching || !searchTerm.trim()}
                      className="h-9 px-3 rounded-xl liquid-cta-blue text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {searching ? '...' : 'Go'}
                    </button>
                  </form>

                  {searching && (
                    <div className="space-y-1">
                      <p className={`text-[11px] tabular-nums ${palette.muted}`}>
                        Scanning pages... {searchProgress}%
                      </p>
                      <div className="h-1.5 rounded-full bg-current/10 overflow-hidden">
                        <div
                          className="h-full bg-[#C40007] transition-all"
                          style={{ width: `${searchProgress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {!searching && searchTerm.trim() && searchHits.length === 0 && (
                    <p className={`text-xs ${palette.muted}`}>
                      No matches found for &ldquo;{searchTerm}&rdquo;.
                    </p>
                  )}

                  <div className="space-y-2">
                    {searchHits.map((hit, idx) => (
                      <button
                        key={`${hit.page}-${idx}`}
                        type="button"
                        onClick={() => jumpToPage(hit.page)}
                        className="w-full p-2.5 rounded-xl border border-current/10 hover:bg-current/5 text-left space-y-1 cursor-pointer"
                      >
                        <span className="inline-block text-[10px] font-mono font-semibold text-[#C40007]">
                          Page {hit.page}
                        </span>
                        <p className="text-xs leading-relaxed line-clamp-3">{hit.snippet}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 3: BOOKMARKS */}
              {sidebarTab === 'bookmarks' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={toggleCurrentBookmark}
                    className="w-full py-2.5 px-3 rounded-xl liquid-cta-blue text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>
                      {isCurrentPageBookmarked
                        ? `Remove Page ${currentPage} Bookmark`
                        : `Bookmark Page ${currentPage}`}
                    </span>
                  </button>

                  {bookData.bookmarks.length === 0 ? (
                    <p className={`text-xs text-center py-6 ${palette.muted}`}>
                      No bookmarks yet. Press <strong>B</strong> anytime to bookmark a page.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bookData.bookmarks.map((bm) => (
                        <div
                          key={bm.page}
                          className="flex items-center justify-between gap-2 p-2.5 rounded-xl border border-current/12"
                        >
                          <button
                            type="button"
                            onClick={() => jumpToPage(bm.page)}
                            className="flex-1 text-left cursor-pointer min-w-0"
                          >
                            <p className="text-xs font-semibold truncate">Page {bm.page}</p>
                            <p className={`text-[10px] ${palette.muted}`}>
                              Saved {new Date(bm.createdAt).toLocaleDateString()}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              updateBookData((prev) => ({
                                ...prev,
                                bookmarks: prev.bookmarks.filter((b) => b.page !== bm.page),
                              }))
                            }
                            aria-label={`Delete bookmark on page ${bm.page}`}
                            className="p-1.5 rounded-lg hover:bg-current/10 opacity-70 hover:opacity-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: NOTES & HIGHLIGHTS */}
              {sidebarTab === 'notes' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddNote} className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Note for Page {currentPage}</span>
                      <div className="flex items-center gap-1.5">
                        {(['amber', 'emerald', 'sky', 'rose'] as NoteColor[]).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setNoteColor(c)}
                            title={NOTE_COLOR_STYLES[c].label}
                            aria-label={`Tag note as ${NOTE_COLOR_STYLES[c].label}`}
                            className={`w-5 h-5 rounded-full ${NOTE_COLOR_STYLES[c].dot} cursor-pointer ${
                              noteColor === c ? 'ring-2 ring-offset-1 ring-[#C40007]' : 'opacity-70'
                            }`}
                          />
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      maxLength={1200}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Write a key takeaway, reflection, or quote from this page..."
                      className="w-full p-2.5 rounded-xl border border-current/20 bg-transparent text-xs resize-none focus:outline-none focus:border-[#C40007]"
                    />
                    <button
                      type="submit"
                      disabled={!noteDraft.trim()}
                      className="w-full py-2 rounded-xl liquid-cta-blue text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Save Note ({NOTE_COLOR_STYLES[noteColor].label})
                    </button>
                  </form>

                  <div className="space-y-2 pt-2 border-t border-current/10">
                    <p className={`text-[11px] font-semibold uppercase tracking-wider ${palette.muted}`}>
                      All Saved Notes ({bookData.notes.length})
                    </p>
                    {bookData.notes.length === 0 ? (
                      <p className={`text-xs ${palette.muted}`}>
                        Your reading notes and study highlights will be saved here per book.
                      </p>
                    ) : (
                      bookData.notes.map((n) => (
                        <div
                          key={n.id}
                          className={`p-3 rounded-xl border space-y-1.5 ${NOTE_COLOR_STYLES[n.color].card}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => jumpToPage(n.page)}
                              className="text-[11px] font-mono font-semibold hover:underline cursor-pointer"
                            >
                              Page {n.page} · {NOTE_COLOR_STYLES[n.color].label}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(n.id)}
                              aria-label="Delete note"
                              className="p-1 rounded hover:bg-black/10 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-xs leading-relaxed whitespace-pre-wrap">{n.text}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Reading Canvas Surface */}
        <div
          ref={scrollContainerRef}
          onMouseMove={(e) => {
            if (!prefs.focusRuler) return;
            const rect = e.currentTarget.getBoundingClientRect();
            setRulerY(e.clientY - rect.top);
          }}
          onMouseLeave={() => setRulerY(null)}
          className="flex-1 overflow-auto px-3 sm:px-6 py-6 sm:py-8 flex flex-col items-center relative"
        >
          {/* Optional Reading Focus Guide Ruler */}
          {prefs.focusRuler && rulerY !== null && (
            <div
              aria-hidden="true"
              style={{ top: `${Math.max(0, rulerY - 18)}px` }}
              className="pointer-events-none fixed left-0 right-0 h-9 border-y border-[#C40007]/35 bg-[#F40009]/[0.06] z-20"
            />
          )}

          {loading ? (
            <div className="my-auto flex flex-col items-center justify-center gap-3 py-16">
              <Loader2 className="w-7 h-7 animate-spin text-[#C40007]" />
              <p className={`text-sm ${palette.muted}`}>Loading your secured reading studio...</p>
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
            <div className="flex flex-col items-center gap-4 w-full">
              <div className="flex items-start justify-center gap-4 max-w-full">
                <div className="relative rounded-xl overflow-hidden shadow-[0_20px_50px_-16px_rgba(15,23,42,0.3)] bg-white">
                  {renderingPage && (
                    <div className="absolute inset-0 bg-black/10 backdrop-blur-[1px] flex items-center justify-center z-10">
                      <Loader2 className="w-6 h-6 animate-spin text-[#C40007]" />
                    </div>
                  )}
                  <canvas
                    ref={primaryCanvasRef}
                    style={{ filter: combinedCanvasFilter }}
                    className="block max-w-full h-auto"
                  />
                </div>

                {effectiveSpread && currentPage + 1 <= totalPages && (
                  <div className="relative rounded-xl overflow-hidden shadow-[0_20px_50px_-16px_rgba(15,23,42,0.3)] bg-white">
                    <canvas
                      ref={secondaryCanvasRef}
                      style={{ filter: combinedCanvasFilter }}
                      className="block max-w-full h-auto"
                    />
                  </div>
                )}
              </div>

              {/* Current Page Notes Strip */}
              {currentPageNotes.length > 0 && (
                <div className="w-full max-w-2xl space-y-2 pt-1">
                  {currentPageNotes.map((n) => (
                    <div
                      key={n.id}
                      className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${NOTE_COLOR_STYLES[n.color].card}`}
                    >
                      <div>
                        <span className="font-semibold">{NOTE_COLOR_STYLES[n.color].label}: </span>
                        <span>{n.text}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteNote(n.id)}
                        aria-label="Delete page note"
                        className="p-1 rounded hover:bg-black/10 shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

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
                  <span className="tabular-nums">
                    Session: {formatReadingDuration(Math.max(60, sessionSeconds))}
                    {payload.readerLicense.accessCode
                      ? ` · Code: ${payload.readerLicense.accessCode}`
                      : ''}
                  </span>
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
      </div>

      {/* Familiar Bottom Audio Mini-Player (Spotify / Audible style) */}
      {ttsSupported && audioBarOpen && payload && !error && (
        <div className={`relative border-t shrink-0 ${palette.bar}`}>
          {/* Slim clickable Audio Progress Bar along top edge (Spotify style) */}
          {audioProgress.duration > 0 && (
            <div
              role="slider"
              aria-label="Audio progress"
              aria-valuemin={0}
              aria-valuemax={Math.round(audioProgress.duration)}
              aria-valuenow={Math.round(audioProgress.current)}
              tabIndex={0}
              onClick={(e) => {
                const audio = audioElRef.current;
                if (!audio || !audioProgress.duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                audio.currentTime = ratio * audioProgress.duration;
              }}
              className="w-full h-1.5 bg-current/10 cursor-pointer group"
            >
              <div
                className="h-full bg-[#C40007] transition-[width] duration-150"
                style={{
                  width: `${Math.min(100, (audioProgress.current / audioProgress.duration) * 100)}%`,
                }}
              />
            </div>
          )}

          <div className="px-4 sm:px-6 py-2.5">
          {/* Sleep Timer Popover */}
          {audioMenu === 'timer' && (
            <div
              className={`absolute right-4 sm:right-6 bottom-full mb-2 w-56 rounded-2xl border shadow-2xl p-3 space-y-2 z-40 ${palette.panel}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Sleep timer</span>
                <button
                  type="button"
                  onClick={() => setAudioMenu(null)}
                  className="p-1 rounded-lg hover:bg-current/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[0, 15, 30, 45].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setSleepMinutes(mins);
                      setAudioMenu(null);
                      showToast(mins === 0 ? 'Sleep timer off' : `Sleep timer: ${mins} min`);
                    }}
                    className={`py-1.5 px-2.5 rounded-xl text-xs font-medium border cursor-pointer ${
                      sleepMinutes === mins
                        ? 'bg-[#C40007] text-white border-[#C40007]'
                        : 'border-current/15 hover:bg-current/10'
                    }`}
                  >
                    {mins === 0 ? 'Off' : `${mins} min`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Voice (Male & Female Studio Voices) & Auto-play Popover */}
          {audioMenu === 'voice' && (
            <div
              className={`absolute right-4 sm:right-6 bottom-full mb-2 w-72 rounded-2xl border shadow-2xl p-3.5 space-y-3 z-40 ${palette.panel}`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Choose Voice</span>
                <button
                  type="button"
                  onClick={() => setAudioMenu(null)}
                  className="p-1 rounded-lg hover:bg-current/10 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* All / Male / Female filter pills */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-current/[0.06]">
                {(['all', 'male', 'female'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setVoiceGenderFilter(tab)}
                    className={`py-1 rounded-lg text-[11px] font-semibold capitalize cursor-pointer transition-colors ${
                      voiceGenderFilter === tab
                        ? 'bg-[#C40007] text-white shadow-xs'
                        : 'hover:bg-current/10'
                    }`}
                  >
                    {tab === 'all' ? 'All' : tab === 'male' ? 'Male' : 'Female'}
                  </button>
                ))}
              </div>

              {/* Clean Voice List */}
              <div className="max-h-52 overflow-y-auto space-y-1 pr-0.5">
                {STUDIO_AUDIO_VOICES.filter(
                  (v) => voiceGenderFilter === 'all' || v.gender === voiceGenderFilter
                ).map((voice) => {
                  const isSelected = activeStudioVoice.id === voice.id;
                  return (
                    <button
                      key={voice.id}
                      type="button"
                      onClick={() => {
                        updatePrefs({ ttsVoiceName: voice.id });
                        showToast(`Voice: ${voice.name} (${voice.accent})`);
                        if (hasActiveAudioPass && (ttsState === 'speaking' || ttsState === 'paused')) {
                          void speakPage(currentPage, false, voice.id);
                        }
                      }}
                      className={`w-full px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        isSelected
                          ? 'border-[#C40007] bg-[#C40007]/10'
                          : 'border-transparent hover:bg-current/[0.06]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold truncate">
                          {voice.name}
                          <span className={`ml-1.5 font-normal ${palette.muted}`}>
                            · {voice.accent}
                          </span>
                        </p>
                        <p className={`text-[10px] truncate ${palette.muted}`}>{voice.style}</p>
                      </div>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                          voice.gender === 'male'
                            ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                            : 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {voice.gender === 'male' ? 'Male' : 'Female'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <label className="pt-2 border-t border-current/10 flex items-center justify-between gap-2 text-xs cursor-pointer">
                <span>Auto-play next page</span>
                <input
                  type="checkbox"
                  checked={prefs.ttsAutoNext}
                  onChange={(e) => updatePrefs({ ttsAutoNext: e.target.checked })}
                  className="w-4 h-4 accent-[#C40007] cursor-pointer"
                />
              </label>

              {hasActiveAudioPass && (
                <div className="pt-2 border-t border-current/10 flex items-center justify-between text-[11px]">
                  <span className={palette.muted}>
                    Audio Plan · {audioSubscription.daysRemaining || payload.readerLicense.audioSubscription?.daysRemaining || 1}d left
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAudioMenu(null);
                      setAudioModalOpen(true);
                    }}
                    className="font-semibold text-[#C40007] hover:underline cursor-pointer"
                  >
                    Renew
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
            {/* Left: Now Playing info */}
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-xl bg-[#C40007]/12 text-[#C40007] flex items-center justify-center shrink-0">
                <Headphones className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold truncate">{payload.book.title}</p>
                <p className={`text-[11px] truncate ${palette.muted}`}>
                  {isPreviewPlaying
                    ? `Free preview · ${activeStudioVoice.name}`
                    : ttsLoading
                      ? `Loading ${activeStudioVoice.name}...`
                      : ttsState === 'speaking'
                        ? `${activeStudioVoice.name} · Page ${currentPage}/${totalPages}`
                        : ttsState === 'paused'
                          ? `Paused · ${activeStudioVoice.name}`
                          : `${activeStudioVoice.name} · Page ${currentPage}/${totalPages}`}
                </p>
              </div>
            </div>

            {/* Center: Universal Play/Pause & Skip Controls */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                disabled={currentPage <= 1 || isPreviewPlaying}
                onClick={() => {
                  const prevPage = Math.max(1, currentPage - 1);
                  setCurrentPage(prevPage);
                  if (hasActiveAudioPass) void speakPage(prevPage, false);
                }}
                aria-label="Previous page"
                title="Previous page"
                className="w-8 h-8 rounded-full hover:bg-current/10 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <SkipBack className="w-4 h-4" />
              </button>

              <button
                type="button"
                disabled={ttsLoading}
                onClick={toggleReadAloud}
                aria-label={ttsState === 'speaking' ? 'Pause' : 'Play'}
                title={ttsState === 'speaking' ? 'Pause (Space)' : 'Play (Space)'}
                className="w-10 h-10 rounded-full bg-[#C40007] hover:bg-[#A30006] text-white inline-flex items-center justify-center shadow-sm cursor-pointer disabled:opacity-60"
              >
                {ttsLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : ttsState === 'speaking' ? (
                  <Pause className="w-4 h-4 fill-current" />
                ) : (
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                )}
              </button>

              <button
                type="button"
                disabled={currentPage >= totalPages || isPreviewPlaying}
                onClick={() => {
                  const nextPage = Math.min(totalPages, currentPage + 1);
                  setCurrentPage(nextPage);
                  if (hasActiveAudioPass) void speakPage(nextPage, false);
                }}
                aria-label="Next page"
                title="Next page"
                className="w-8 h-8 rounded-full hover:bg-current/10 inline-flex items-center justify-center disabled:opacity-35 cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            {/* Right: Voice pill, Speed, Sleep Timer, Close */}
            <div className="flex items-center justify-end gap-1 sm:gap-1.5 flex-1">
              <button
                type="button"
                onClick={() => setAudioMenu((m) => (m === 'voice' ? null : 'voice'))}
                aria-label="Choose voice"
                title="Change voice (Male / Female)"
                className={`h-8 px-2.5 rounded-full border inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                  audioMenu === 'voice'
                    ? 'bg-[#C40007] text-white border-[#C40007]'
                    : 'border-current/15 hover:bg-current/10'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline max-w-[74px] truncate">
                  {activeStudioVoice.name}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const nextIdx = (TTS_RATES.indexOf(prefs.ttsRate) + 1) % TTS_RATES.length;
                  const nextRate = TTS_RATES[nextIdx] || 1;
                  updatePrefs({ ttsRate: nextRate });
                  showToast(`Speed: ${nextRate}x`);
                }}
                title="Playback speed"
                className="h-8 px-2.5 rounded-full border border-current/15 text-xs font-semibold tabular-nums hover:bg-current/10 cursor-pointer"
              >
                {prefs.ttsRate}x
              </button>

              <button
                type="button"
                onClick={() => setAudioMenu((m) => (m === 'timer' ? null : 'timer'))}
                aria-label="Sleep timer"
                title="Sleep timer"
                className={`h-8 px-2 rounded-full border inline-flex items-center gap-1 text-xs font-medium cursor-pointer ${
                  sleepMinutes > 0 || audioMenu === 'timer'
                    ? 'bg-[#C40007] text-white border-[#C40007]'
                    : 'border-current/15 hover:bg-current/10'
                }`}
              >
                <Timer className="w-3.5 h-3.5" />
                {sleepMinutes > 0 && <span className="tabular-nums">{sleepMinutes}m</span>}
              </button>

              <button
                type="button"
                onClick={() => {
                  stopTts();
                  setAudioMenu(null);
                  setAudioBarOpen(false);
                }}
                aria-label="Close audio player"
                title="Close player"
                className="w-8 h-8 rounded-full hover:bg-current/10 inline-flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
          </div>
        </div>
      )}

      {/* Bottom Interactive Scrubber & Page Controls */}
      {payload && !error && (
        <footer className={`px-4 sm:px-6 py-2.5 border-t space-y-2 shrink-0 ${palette.bar}`}>
          <div className="flex items-center gap-3">
            <span className={`text-[10px] font-mono tabular-nums ${palette.muted}`}>1</span>
            <input
              type="range"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => jumpToPage(Number(e.target.value))}
              aria-label="Scrub through book pages"
              className="flex-1 h-1.5 accent-[#C40007] cursor-pointer"
            />
            <span className={`text-[10px] font-mono tabular-nums ${palette.muted}`}>
              {totalPages}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={goPrev}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-current/15 text-xs font-medium disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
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
                className="w-14 h-7 px-2 text-center rounded-lg border border-current/20 bg-transparent font-mono tabular-nums focus:outline-none focus:border-[#C40007]"
              />
              <span className={`tabular-nums ${palette.muted}`}>
                of {totalPages} ({progressPercent}%)
              </span>
            </form>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={goNext}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-current/15 text-xs font-medium disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>Next</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </footer>
      )}
      <AudioPassModal
        open={audioModalOpen}
        onClose={() => setAudioModalOpen(false)}
        previewUsed={previewUsed}
        onTryPreview={() => {
          void speakPage(currentPage, true);
        }}
        onSelectPlan={(planId) => {
          setAudioModalOpen(false);
          stopTts();
          if (onSubscribeAudioPass) {
            onSubscribeAudioPass(planId);
          } else {
            showToast('Open Account or Checkout to get your Audio Plan.');
          }
        }}
      />
    </div>
  );
}
