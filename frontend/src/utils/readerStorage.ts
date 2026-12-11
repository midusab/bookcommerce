export type ReaderTheme = 'light' | 'sepia' | 'slate' | 'dark';
export type NoteColor = 'amber' | 'emerald' | 'sky' | 'rose';
export type ReaderLayoutMode = 'single' | 'spread';

export interface ReaderBookmark {
  page: number;
  label: string;
  createdAt: string;
}

export interface ReaderNote {
  id: string;
  page: number;
  text: string;
  color: NoteColor;
  createdAt: string;
}

export interface ReaderBookData {
  lastPage: number;
  bookmarks: ReaderBookmark[];
  notes: ReaderNote[];
  totalSecondsRead: number;
  pagesRead: number[];
  updatedAt: string;
}

export interface ReaderPreferences {
  theme: ReaderTheme;
  zoom: number;
  brightness: number;
  layoutMode: ReaderLayoutMode;
  focusRuler: boolean;
  ttsRate: number;
  ttsAutoNext: boolean;
  ttsVoiceName: string;
}

const BOOK_DATA_KEY = 'melibrary_reader_studio_books_v1';
const LEGACY_PAGE_KEY = 'melibrary_reader_page_v1';
const PREFS_KEY = 'melibrary_reader_studio_prefs_v1';

const DEFAULT_PREFS: ReaderPreferences = {
  theme: 'sepia',
  zoom: 1.15,
  brightness: 100,
  layoutMode: 'single',
  focusRuler: false,
  ttsRate: 1.0,
  ttsAutoNext: true,
  ttsVoiceName: 'andrew',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadReaderPrefs(): ReaderPreferences {
  const saved = readJson<Partial<ReaderPreferences>>(PREFS_KEY, {});
  return {
    ...DEFAULT_PREFS,
    ...saved,
  };
}

export function saveReaderPrefs(prefs: ReaderPreferences): void {
  writeJson(PREFS_KEY, prefs);
}

export function loadReaderBookData(bookId: string): ReaderBookData {
  const all = readJson<Record<string, ReaderBookData>>(BOOK_DATA_KEY, {});
  if (all[bookId]) {
    return {
      lastPage: Math.max(1, Number(all[bookId].lastPage || 1)),
      bookmarks: Array.isArray(all[bookId].bookmarks) ? all[bookId].bookmarks : [],
      notes: Array.isArray(all[bookId].notes) ? all[bookId].notes : [],
      totalSecondsRead: Math.max(0, Number(all[bookId].totalSecondsRead || 0)),
      pagesRead: Array.isArray(all[bookId].pagesRead) ? all[bookId].pagesRead : [1],
      updatedAt: all[bookId].updatedAt || new Date().toISOString(),
    };
  }

  // Migrate legacy last-read page if present
  const legacy = readJson<Record<string, number>>(LEGACY_PAGE_KEY, {});
  const legacyPage = typeof legacy[bookId] === 'number' && legacy[bookId] >= 1 ? legacy[bookId] : 1;

  return {
    lastPage: legacyPage,
    bookmarks: [],
    notes: [],
    totalSecondsRead: 0,
    pagesRead: [legacyPage],
    updatedAt: new Date().toISOString(),
  };
}

export function saveReaderBookData(bookId: string, data: ReaderBookData): void {
  const all = readJson<Record<string, ReaderBookData>>(BOOK_DATA_KEY, {});
  all[bookId] = {
    ...data,
    updatedAt: new Date().toISOString(),
  };
  writeJson(BOOK_DATA_KEY, all);
}

export function formatReadingDuration(totalSeconds: number): string {
  const mins = Math.max(1, Math.round(totalSeconds / 60));
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}
