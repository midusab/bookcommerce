import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import {
  auth,
  authPersistenceReady,
  db,
  googleProvider,
  handleFirestoreError,
  isOfflineFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  convertKesWithRates,
  DEFAULT_FX_RATES,
  EDITORIAL_REVIEWS,
  formatCurrency,
  BOOK_CATEGORIES,
  BOOKS,
  getBookById,
  getFlashSaleDeal,
  kesToUsd,
  normalizeBookFormat,
  setRuntimeCatalogData,
  type FlashSaleDeal,
} from '../data/books';
import {
  computeAlgorithmicBookPrice,
  CURRENT_POLICY_VERSION,
  MAX_ALGORITHMIC_DISCOUNT_PERCENT,
  MIN_DISCOUNTED_PRICE_KES,
  snapToBookPriceBand,
  type AlgorithmicPriceResult,
  type AudioPlanId,
} from '../utils/pricingEngine';
import {
  getPurchaseRecommendations,
  type PurchaseRecommendationResult,
} from '../utils/recommendations';
import {
  detectVisitorLocation,
  inferLocationFromBrowser,
  type VisitorLocation,
} from '../utils/geolocation';
import type {
  AudioSubscriptionStatusDto,
  Book,
  BookCategory,
  BookFormat,
  CartItem,
  CurrencyCode,
  CurrencyQuoteDto,
  ExchangeRatesResponse,
  FlutterwaveInlineConfig,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  PaymentGatewayConfig,
  PaymentMethod,
  PurchaseEntitlementDto,
  ReviewItem,
  ServerOrderDto,
  ServerOrderWithPaymentDto,
  ServerPaymentDto,
  UserProfile,
  ValidatedBookPriceDto,
  ValidatedPricesResponse,
  WishlistItem,
} from '../types/bookstore';

const GUEST_CART_KEY = 'af_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'af_guest_wishlist_v1';
const GUEST_RECENT_KEY = 'af_guest_recent_v1';
const GUEST_PREFS_KEY = 'af_guest_prefs_v1';
const THEME_STORAGE_KEY = 'melibrary_theme_v2';
export type AppTheme = 'light' | 'dark';
const NEWSLETTER_LOCAL_KEY = 'af_newsletter_emails_v1';
const BEHAVIOR_SIGNALS_KEY = 'melibrary_behavior_signals_v1';
const POLICY_ACCEPTANCE_KEY = 'melibrary_policy_acceptance_v1';

interface MpesaInitiationResponse {
  order: ServerOrderDto;
  payment: ServerPaymentDto;
  stkPrompt: {
    checkoutRequestId: string;
    merchantRequestId: string;
    customerMessage: string;
  };
}

interface FlutterwaveInitiationResponse {
  order: ServerOrderDto;
  payment: ServerPaymentDto;
  flutterwaveConfig: FlutterwaveInlineConfig;
}

interface FlutterwaveVerifyResponse {
  verified: boolean;
  alreadyFulfilled?: boolean;
  order?: ServerOrderDto | null;
  payment?: ServerPaymentDto | null;
  error?: string;
}

interface PaymentStatusPollResponse {
  order: ServerOrderDto | null;
  payment: ServerPaymentDto | null;
}

interface StoreContextValue {
  user: User | null;
  isAdmin: boolean;
  books: Book[];
  categories: BookCategory[];
  refreshCatalog: () => Promise<void>;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  profile: UserProfile | null;
  cart: CartItem[];
  wishlist: WishlistItem[];
  reviews: ReviewItem[];
  orders: OrderRecord[];
  serverEntitlements: PurchaseEntitlementDto[];
  recommendedBooks: Book[];
  purchaseRecommendations: PurchaseRecommendationResult;
  recentlyViewedIds: string[];
  favoriteCategories: BookCategory[];
  visitorLocation: VisitorLocation;
  selectedCurrency: CurrencyCode;
  merchantCurrencies: CurrencyCode[];
  currencyFallbackNotice: string | null;
  fxRates: Record<CurrencyCode, number>;
  fxSource: 'live' | 'fallback';
  roundingStep: number;
  gatewayConfig: PaymentGatewayConfig | null;
  toastMessage: string | null;
  clearToast: () => void;
  showToast: (msg: string) => void;
  setSelectedCurrency: (currency: CurrencyCode) => void;
  convertKesToSelected: (kesAmount: number) => number;
  formatBookAmount: (kesAmount: number) => string;
  formatAmountInCurrency: (amount: number, currency: CurrencyCode) => string;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  addToCart: (bookId: string, format: BookFormat) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
  clearCartAfterOrder: () => Promise<void>;
  toggleWishlist: (bookId: string, preferredFormat?: BookFormat) => Promise<void>;
  isInWishlist: (bookId: string) => boolean;
  getReviewsForBook: (bookId: string) => ReviewItem[];
  submitReview: (input: {
    bookId: string;
    rating: number;
    format: BookFormat;
    title: string;
    comment: string;
  }) => Promise<void>;
  updateReview: (
    reviewId: string,
    input: { rating: number; format: BookFormat; title: string; comment: string }
  ) => Promise<void>;
  deleteReview: (reviewId: string) => Promise<void>;
  refreshServerOrders: () => Promise<void>;
  createCheckoutQuote: (
    currencyOverride?: CurrencyCode,
    options?: {
      includePdfExport?: boolean;
      pdfExportUpgradeBookId?: string | null;
      audioSubscriptionPlanId?: AudioPlanId | null;
    }
  ) => Promise<CurrencyQuoteDto>;
  initiateMpesaCheckout: (input: {
    quoteId: string;
    customerName: string;
    customerEmail: string;
    phoneNumber: string;
    countryCode?: string;
    policyAccepted?: boolean;
  }) => Promise<MpesaInitiationResponse>;
  initiateFlutterwaveCheckout: (input: {
    quoteId: string;
    customerName: string;
    customerEmail: string;
    countryCode?: string;
    policyAccepted?: boolean;
  }) => Promise<FlutterwaveInitiationResponse>;
  verifyFlutterwaveCheckout: (input: {
    transactionId: string;
    txRef: string;
  }) => Promise<FlutterwaveVerifyResponse>;
  pollPaymentStatus: (txRef: string) => Promise<PaymentStatusPollResponse>;
  downloadPurchasedBook: (
    bookId: string,
    format: BookFormat,
    title: string,
    author: string
  ) => Promise<void>;
  getAlgorithmicPriceForBook: (book: Book, format: BookFormat) => AlgorithmicPriceResult;
  hasPdfExportForBook: (bookId: string) => boolean;
  policyAccepted: boolean;
  policyAcceptedAt: string | null;
  acceptLegalPolicy: () => Promise<void>;
  pdfExportUpgradeBookId: string | null;
  setPdfExportUpgradeBookId: (bookId: string | null) => void;
  audioSubscription: AudioSubscriptionStatusDto;
  audioSubscriptionPlanId: AudioPlanId | null;
  setAudioSubscriptionPlanId: (planId: AudioPlanId | null) => void;
  theme: AppTheme;
  setTheme: (next: AppTheme) => void;
  toggleTheme: () => void;
  toggleFavoriteCategory: (category: BookCategory) => Promise<void>;
  recordBookView: (bookId: string) => Promise<void>;
  subscribeToNewsletter: (
    email: string,
    source?: string
  ) => Promise<'subscribed' | 'resubscribed' | 'already-subscribed'>;
  unsubscribeFromNewsletter: (
    email: string
  ) => Promise<'unsubscribed' | 'already-unsubscribed' | 'not-found'>;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
}

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeLocalJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function readNormalizedGuestCart(): CartItem[] {
  const raw = readLocalJson<CartItem[]>(GUEST_CART_KEY, []);
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const normalized: CartItem[] = [];
  for (const item of raw) {
    if (!item?.bookId) continue;
    const format = normalizeBookFormat(item.format);
    const id = sanitizeId(`${item.bookId}_${format}`);
    if (seen.has(id)) continue;
    seen.add(id);
    normalized.push({ id, bookId: item.bookId, format, quantity: 1 });
  }
  return normalized;
}

function readNormalizedGuestWishlist(): WishlistItem[] {
  const raw = readLocalJson<WishlistItem[]>(GUEST_WISHLIST_KEY, []);
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((w) => Boolean(w?.bookId))
    .map((w) => ({
      bookId: w.bookId,
      preferredFormat: normalizeBookFormat(w.preferredFormat),
    }));
}

function timestampToMs(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as Timestamp).toMillis === 'function') {
    return (ts as Timestamp).toMillis();
  }
  return Date.now();
}

function mapServerOrderToOrderRecord(entry: ServerOrderWithPaymentDto): OrderRecord {
  const { order, payment, quote } = entry;
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    userId: order.userId,
    customerName: order.customerName,
    customerEmail: order.customerEmail,
    paymentMethod: order.provider === 'MPESA_DARAJA' ? 'mpesa' : 'flutterwave_card',
    paymentLast4: payment?.paymentLast4 || '',
    deliveryMethod: 'digital',
    currency: order.paymentCurrency,
    baseCurrency: 'KES',
    baseSubtotalKes: order.baseSubtotalKes,
    exchangeRate: quote?.exchangeRate,
    provider: order.provider,
    transactionRef: payment?.transactionRef,
    providerTransactionId: payment?.providerTransactionId ?? null,
    statusReason: payment?.statusReason ?? null,
    isServerLedger: true,
    countryCode: order.countryCode,
    status: order.status,
    items: order.items.map((it) => ({
      bookId: it.bookId,
      title: it.title,
      author: it.author,
      format: normalizeBookFormat(it.format),
      quantity: it.quantity || 1,
      unitPrice: it.unitAmount,
      baseKesPrice: it.baseKesPrice,
      coverImage: it.coverImage,
    })),
    subtotal: order.totalAmount,
    total: order.totalAmount,
    createdAtMs: Date.parse(order.createdAt) || Date.now(),
  };
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [catalogBooks, setCatalogBooks] = useState<Book[]>(() => [...BOOKS]);
  const [catalogCategories, setCatalogCategories] = useState<BookCategory[]>(() => [
    ...BOOK_CATEGORIES,
  ]);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<CartItem[]>(readNormalizedGuestCart);
  const [wishlist, setWishlist] = useState<WishlistItem[]>(readNormalizedGuestWishlist);
  const [guestRecent, setGuestRecent] = useState<string[]>(() =>
    readLocalJson<string[]>(GUEST_RECENT_KEY, [])
  );
  const [guestPrefs, setGuestPrefs] = useState<BookCategory[]>(() =>
    readLocalJson<BookCategory[]>(GUEST_PREFS_KEY, [])
  );
  const [behaviorClicks, setBehaviorClicks] = useState<{
    bookClicks: Record<string, number>;
    categoryClicks: Record<string, number>;
  }>(() =>
    readLocalJson<{ bookClicks: Record<string, number>; categoryClicks: Record<string, number> }>(
      BEHAVIOR_SIGNALS_KEY,
      { bookClicks: {}, categoryClicks: {} }
    )
  );
  const [policyState, setPolicyState] = useState<{ accepted: boolean; acceptedAt: string | null }>(
    () => {
      const saved = readLocalJson<{ version?: string; acceptedAt?: string } | null>(
        POLICY_ACCEPTANCE_KEY,
        null
      );
      if (saved && saved.version === CURRENT_POLICY_VERSION && saved.acceptedAt) {
        return { accepted: true, acceptedAt: saved.acceptedAt };
      }
      return { accepted: false, acceptedAt: null };
    }
  );
  const [pdfExportUpgradeBookId, setPdfExportUpgradeBookId] = useState<string | null>(null);
  const [audioSubscriptionPlanId, setAudioSubscriptionPlanId] = useState<AudioPlanId | null>(null);
  const [theme, setThemeState] = useState<AppTheme>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return 'dark';
    } catch {
      // Ignore storage access errors
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  }, [theme]);

  const setTheme = useCallback((next: AppTheme) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, next);
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);
  const [audioSubscription, setAudioSubscription] = useState<AudioSubscriptionStatusDto>({
    active: false,
    planId: null,
    planName: null,
    startedAt: null,
    expiresAt: null,
    daysRemaining: 0,
  });

  const [firestoreReviews, setFirestoreReviews] = useState<ReviewItem[]>([]);
  const [firestoreOrders, setFirestoreOrders] = useState<OrderRecord[]>([]);
  const [serverOrders, setServerOrders] = useState<OrderRecord[]>([]);
  const [serverEntitlements, setServerEntitlements] = useState<PurchaseEntitlementDto[]>([]);

  const [visitorLocation, setVisitorLocation] = useState<VisitorLocation>(inferLocationFromBrowser);
  const [selectedCurrency, setSelectedCurrencyState] = useState<CurrencyCode>(
    () => inferLocationFromBrowser().defaultCurrency
  );
  const manualCurrencyOverrideRef = useRef(false);

  const [fxRates, setFxRates] = useState<Record<CurrencyCode, number>>(DEFAULT_FX_RATES);
  const [fxSource, setFxSource] = useState<'live' | 'fallback'>('fallback');
  const [roundingStep, setRoundingStep] = useState<number>(0.01);
  const [merchantCurrencies, setMerchantCurrencies] = useState<CurrencyCode[]>([
    'KES',
    'USD',
    'GBP',
    'EUR',
  ]);
  const [currencyFallbackNotice, setCurrencyFallbackNotice] = useState<string | null>(null);
  const [gatewayConfig, setGatewayConfig] = useState<PaymentGatewayConfig | null>(null);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [validatedPrices, setValidatedPrices] = useState<Record<string, ValidatedBookPriceDto>>({});
  const [validatedPriceCurrency, setValidatedPriceCurrency] = useState<CurrencyCode | null>(null);
  const [verifiedOrderStats, setVerifiedOrderStats] = useState<{
    paidOrderCount: number;
    purchasedCategories: string[];
  } | null>(null);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const refreshCatalog = useCallback(async () => {
    try {
      const res = await fetch('/api/catalog');
      if (!res.ok) return;
      const data = (await res.json()) as {
        books?: {
          id: string;
          slug: string;
          title: string;
          subtitle?: string;
          author: string;
          category?: string;
          published_year?: number;
          publisher?: string;
          pages?: number;
          language?: string;
          cover_image?: string;
          description?: string;
          epub_kes_price?: number;
          epub_isbn?: string;
          epub_file_size?: string;
          pdf_kes_price?: number;
          pdf_isbn?: string;
          pdf_file_size?: string;
          featured?: boolean;
          trending?: boolean;
          new_arrival?: boolean;
        }[];
        categories?: { name: string }[];
        offers?: {
          book_id?: string | null;
          category?: string;
          discount_percent: number;
          active?: boolean;
          expires_at?: string | null;
        }[];
      };

      const mappedBooks: Book[] = (data.books || []).map((b) => {
        const epubKes = snapToBookPriceBand(Number(b.epub_kes_price ?? b.pdf_kes_price ?? 85));
        const pdfKes = snapToBookPriceBand(Number(b.pdf_kes_price ?? b.epub_kes_price ?? 85));
        const slug = b.slug || b.id;
        return {
          id: b.id,
          slug,
          title: b.title,
          subtitle: b.subtitle || '',
          author: b.author,
          authorBio: '',
          category: (b.category || 'General') as BookCategory,
          publishedYear: Number(b.published_year || new Date().getFullYear()),
          publisher: b.publisher || 'MeLibrary Press',
          pages: Number(b.pages || 200),
          language: b.language || 'English',
          coverImage: b.cover_image || '',
          tagline: b.subtitle || b.description?.slice(0, 120) || '',
          description: b.description || '',
          editorialNotes: '',
          curatorialNote: '',
          tableOfContents: [],
          excerpt: b.description?.slice(0, 240) || '',
          featured: Boolean(b.featured),
          trending: Boolean(b.trending),
          newArrival: b.new_arrival !== undefined ? Boolean(b.new_arrival) : true,
          editions: {
            epub: {
              format: 'epub',
              label: 'EPUB',
              kesPrice: epubKes,
              price: kesToUsd(epubKes),
              isbn: b.epub_isbn || '',
              sku: `ML-${slug.toUpperCase()}-EPUB`,
              fileSize: b.epub_file_size || '2.0 MB',
              specs: 'EPUB 3.0 · Reflowable',
              deliveryNote: 'Instant DRM-free EPUB 3.0 download unlocked after checkout.',
            },
            pdf: {
              format: 'pdf',
              label: 'PDF',
              kesPrice: pdfKes,
              price: kesToUsd(pdfKes),
              isbn: b.pdf_isbn || '',
              sku: `ML-${slug.toUpperCase()}-PDF`,
              fileSize: b.pdf_file_size || '4.0 MB',
              specs: 'PDF · Print-Grade Layout',
              deliveryNote: 'Instant print-grade PDF download unlocked after checkout.',
            },
          },
        };
      });

      const categoryNames = Array.from(
        new Set([
          ...(data.categories || []).map((c) => c.name).filter(Boolean),
          ...mappedBooks.map((b) => b.category).filter(Boolean),
        ])
      ) as BookCategory[];

      const dealMap = new Map<string, FlashSaleDeal>();
      const nowMs = Date.now();
      for (const offer of data.offers || []) {
        if (offer.active === false) continue;
        if (offer.expires_at) {
          const expiresMs = Date.parse(offer.expires_at);
          if (Number.isFinite(expiresMs) && expiresMs < nowMs) continue;
        }
        const cleanDiscount = Math.min(
          MAX_ALGORITHMIC_DISCOUNT_PERCENT,
          Math.max(0, Math.round(Number(offer.discount_percent || 0)))
        );
        if (cleanDiscount <= 0) continue;

        const normalizedCategory = String(offer.category || '').trim().toLowerCase();
        const targets = offer.book_id
          ? mappedBooks.filter((b) => b.id === offer.book_id)
          : normalizedCategory && normalizedCategory !== 'all'
            ? mappedBooks.filter((b) => b.category.toLowerCase() === normalizedCategory)
            : mappedBooks;

        for (const book of targets) {
          for (const format of ['epub', 'pdf'] as BookFormat[]) {
            const key = `${book.id}:${format}`;
            const existing = dealMap.get(key);
            if (existing && existing.discountPercent >= cleanDiscount) continue;
            const baseKes = book.editions[format].kesPrice;
            const flashKesPrice = Math.max(
              MIN_DISCOUNTED_PRICE_KES,
              Math.round(baseKes * (1 - cleanDiscount / 100))
            );
            dealMap.set(key, {
              bookId: book.id,
              format,
              discountPercent: cleanDiscount,
              flashKesPrice,
              itemsLeft: 10,
              totalAllocation: 25,
            });
          }
        }
      }

      setRuntimeCatalogData(mappedBooks, categoryNames, Array.from(dealMap.values()));
      setCatalogBooks(mappedBooks);
      setCatalogCategories(categoryNames);
      setCatalogRevision((prev) => prev + 1);
    } catch {
      // Keep current catalog if backend is unreachable
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const clearToast = useCallback(() => setToastMessage(null), []);

  // Load IP geolocation, FX rates, and gateway readiness on boot
  useEffect(() => {
    let active = true;

    void detectVisitorLocation().then((detected) => {
      if (!active) return;
      setVisitorLocation(detected);
      if (detected.merchantCurrencies.length > 0) {
        setMerchantCurrencies(detected.merchantCurrencies);
      }
      if (!manualCurrencyOverrideRef.current) {
        setSelectedCurrencyState(detected.defaultCurrency);
        if (detected.currencyFallbackNotice) {
          setCurrencyFallbackNotice(detected.currencyFallbackNotice);
        }
      }
    });

    void fetch('/api/currency/rates')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ExchangeRatesResponse | null) => {
        if (!active || !data?.rates) return;
        setFxRates(data.rates);
        setFxSource(data.source === 'live' ? 'live' : 'fallback');
        if (typeof data.roundingStep === 'number' && data.roundingStep > 0) {
          setRoundingStep(data.roundingStep);
        }
        if (Array.isArray(data.merchantCurrencies) && data.merchantCurrencies.length > 0) {
          setMerchantCurrencies(data.merchantCurrencies);
        }
      })
      .catch(() => {
        // Keep safe default fallback FX rates
      });

    void fetch('/api/payments/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((cfg: PaymentGatewayConfig | null) => {
        if (!active || !cfg) return;
        setGatewayConfig(cfg);
        if (Array.isArray(cfg.merchantCurrencies) && cfg.merchantCurrencies.length > 0) {
          setMerchantCurrencies(cfg.merchantCurrencies);
        }
      })
      .catch(() => {
        // Ignore config lookup failure
      });

    return () => {
      active = false;
    };
  }, []);

  const setSelectedCurrency = useCallback(
    (requested: CurrencyCode) => {
      manualCurrencyOverrideRef.current = true;
      if (merchantCurrencies.includes(requested)) {
        setSelectedCurrencyState(requested);
        setCurrencyFallbackNotice(null);
        return;
      }
      const fallback: CurrencyCode = merchantCurrencies.includes('USD')
        ? 'USD'
        : merchantCurrencies[0] || 'KES';
      setSelectedCurrencyState(fallback);
      setCurrencyFallbackNotice(
        `${requested} is not enabled on the merchant account. Switched to ${fallback} (${merchantCurrencies.join(', ')} supported).`
      );
    },
    [merchantCurrencies]
  );

  const convertKesToSelected = useCallback(
    (kesAmount: number) => {
      const multiplier = visitorLocation.pricingMultiplier || 1;
      const regionalKes = Math.max(1, Math.round(kesAmount * multiplier));
      return convertKesWithRates(regionalKes, selectedCurrency, fxRates, roundingStep);
    },
    [visitorLocation.pricingMultiplier, selectedCurrency, fxRates, roundingStep]
  );

  const formatBookAmount = useCallback(
    (kesAmount: number) => formatCurrency(convertKesToSelected(kesAmount), selectedCurrency),
    [convertKesToSelected, selectedCurrency]
  );

  const formatAmountInCurrency = useCallback(
    (amount: number, currency: CurrencyCode) => formatCurrency(amount, currency),
    []
  );

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3400);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const getBearerHeaders = useCallback(
    async (withJson = true): Promise<Record<string, string>> => {
      if (!user) {
        throw new Error('Please sign in with Google first.');
      }
      const idToken = await user.getIdToken();
      const headers: Record<string, string> = {
        Authorization: `Bearer ${idToken}`,
      };
      if (withJson) {
        headers['Content-Type'] = 'application/json';
      }
      return headers;
    },
    [user]
  );

  const refreshServerOrders = useCallback(async () => {
    if (!user) {
      setServerOrders([]);
      setServerEntitlements([]);
      setAudioSubscription({
        active: false,
        planId: null,
        planName: null,
        startedAt: null,
        expiresAt: null,
        daysRemaining: 0,
      });
      return;
    }
    try {
      const headers = await getBearerHeaders(false);
      const res = await fetch('/api/orders', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as {
        orders?: ServerOrderWithPaymentDto[];
        entitlements?: PurchaseEntitlementDto[];
        audioSubscription?: AudioSubscriptionStatusDto;
      };
      if (Array.isArray(data.orders)) {
        setServerOrders(data.orders.map(mapServerOrderToOrderRecord));
      }
      if (Array.isArray(data.entitlements)) {
        setServerEntitlements(data.entitlements);
      }
      if (data.audioSubscription) {
        setAudioSubscription(data.audioSubscription);
      }
    } catch {
      // Non-fatal if Express API is temporarily restarting
    }
  }, [user, getBearerHeaders]);

  const ensureUserProfile = async (firebaseUser: User): Promise<boolean> => {
    const userPath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        const displayName = (firebaseUser.displayName || 'Reader').trim().slice(0, 120) || 'Reader';
        const rawEmail = (firebaseUser.email || '').trim().slice(0, 254);
        const email = rawEmail.length >= 3 ? rawEmail : 'reader@melibrary.local';
        const safeCategories = guestPrefs
          .filter((c): c is BookCategory => typeof c === 'string' && c.length > 0 && c.length <= 60)
          .slice(0, 6);
        const safeRecent = guestRecent
          .map((id) => sanitizeId(String(id)))
          .filter((id) => id.length >= 1)
          .slice(0, 10);
        const payload: Record<string, unknown> = {
          uid: firebaseUser.uid,
          displayName,
          email,
          favoriteCategories: safeCategories,
          recentlyViewed: safeRecent,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (firebaseUser.photoURL && firebaseUser.photoURL.length <= 1000) {
          payload.photoURL = firebaseUser.photoURL;
        }
        await setDoc(userRef, payload);
      }
      return true;
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        return false;
      }
      handleFirestoreError(err, OperationType.WRITE, userPath);
    }
  };

  const mergeGuestData = async (firebaseUser: User): Promise<void> => {
    const localCart = readNormalizedGuestCart();
    const localWishlist = readNormalizedGuestWishlist();
    if (localCart.length === 0 && localWishlist.length === 0) return;

    try {
      const batch = writeBatch(db);
      let hasWrites = false;

      for (const item of localCart.slice(0, 20)) {
        if (!item?.bookId) continue;
        const format = normalizeBookFormat(item.format);
        const itemId = sanitizeId(`${item.bookId}_${format}`);
        const ref = doc(db, 'users', firebaseUser.uid, 'cart', itemId);
        const existingSnap = await getDoc(ref);

        if (!existingSnap.exists()) {
          batch.set(ref, {
            userId: firebaseUser.uid,
            bookId: sanitizeId(item.bookId),
            format,
            quantity: 1,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          hasWrites = true;
        }
      }

      for (const wish of localWishlist.slice(0, 20)) {
        if (!wish?.bookId) continue;
        const bookId = sanitizeId(wish.bookId);
        const ref = doc(db, 'users', firebaseUser.uid, 'wishlist', bookId);
        const existingSnap = await getDoc(ref);
        const preferredFormat = normalizeBookFormat(wish.preferredFormat);

        if (existingSnap.exists()) {
          if (existingSnap.data().preferredFormat !== preferredFormat) {
            batch.update(ref, { preferredFormat });
            hasWrites = true;
          }
        } else {
          batch.set(ref, {
            userId: firebaseUser.uid,
            bookId,
            preferredFormat,
            createdAt: serverTimestamp(),
          });
          hasWrites = true;
        }
      }

      if (hasWrites) {
        await batch.commit();
      }
      localStorage.removeItem(GUEST_CART_KEY);
      localStorage.removeItem(GUEST_WISHLIST_KEY);
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `users/${firebaseUser.uid}/cart`);
    }
  };

  // Auth listener & redirect fallback result (supports non-Firebase-Hosting origins)
  useEffect(() => {
    void authPersistenceReady.then(() =>
      getRedirectResult(auth).catch((err) => {
        const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
        if (code && code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
          setAuthError(err instanceof Error ? err.message : 'Unable to complete Google sign-in.');
        }
      })
    );

    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        try {
          const idToken = await firebaseUser.getIdToken();
          const sessionRes = await fetch('/api/auth/session', {
            headers: {
              Authorization: `Bearer ${idToken}`,
            },
          });
          if (sessionRes.status === 401) {
            await signOut(auth);
            setUser(null);
            setIsAdmin(false);
            setAuthReady(true);
            setAuthError('Session could not be verified by the server. Please sign in again.');
            return;
          }
          if (sessionRes.ok) {
            const sessionData = (await sessionRes.json()) as {
              user?: { isAdmin?: boolean };
            };
            setIsAdmin(Boolean(sessionData?.user?.isAdmin));
          } else {
            console.warn(`Backend /api/auth/session returned ${sessionRes.status}. Ensure backend server is running.`);
            setIsAdmin(false);
          }
        } catch {
          console.warn(
            'Backend /api/auth/session unreachable. Start the backend server (cd backend && npm run dev) for admin verification.'
          );
          setIsAdmin(false);
        }
      } else {
        setIsAdmin(false);
      }

      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        try {
          const ready = await ensureUserProfile(firebaseUser);
          if (ready) {
            await mergeGuestData(firebaseUser);
          }
        } catch (err) {
          console.error('Failed to initialize user profile:', err);
        }
      } else {
        setProfile(null);
        setFirestoreOrders([]);
        setServerOrders([]);
        setServerEntitlements([]);
        setCart(readNormalizedGuestCart());
        setWishlist(readNormalizedGuestWishlist());
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (authReady && user) {
      void refreshServerOrders();
    }
  }, [authReady, user, refreshServerOrders]);

  // Public Reviews listener
  useEffect(() => {
    if (!authReady) return;
    const path = 'reviews';
    const q = query(collection(db, 'reviews'), where('isPublished', '==', true));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: ReviewItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            bookId: String(data.bookId || ''),
            userId: String(data.userId || ''),
            authorName: String(data.authorName || 'Reader'),
            rating: Number(data.rating || 5),
            format: normalizeBookFormat(data.format),
            title: String(data.title || ''),
            comment: String(data.comment || ''),
            isPublished: Boolean(data.isPublished),
            createdAtMs: timestampToMs(data.createdAt),
          };
        });
        setFirestoreReviews(list);
      },
      (err) => {
        if (isOfflineFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );
    return () => unsub();
  }, [authReady]);

  // Authenticated User listeners (Profile, Cart, Wishlist, Legacy Orders)
  useEffect(() => {
    if (!authReady || !user) return;

    const uid = user.uid;

    const unsubProfile = onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setProfile({
            uid: String(data.uid || uid),
            displayName: String(data.displayName || user.displayName || 'Reader'),
            email: String(data.email || user.email || ''),
            photoURL: data.photoURL ? String(data.photoURL) : undefined,
            favoriteCategories: Array.isArray(data.favoriteCategories)
              ? (data.favoriteCategories as BookCategory[])
              : [],
            recentlyViewed: Array.isArray(data.recentlyViewed)
              ? (data.recentlyViewed as string[])
              : [],
          });
        } else if (!snap.metadata.fromCache) {
          void ensureUserProfile(user).then((ready) => {
            if (ready) void mergeGuestData(user);
          });
        }
      },
      (err) => {
        if (isOfflineFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.GET, `users/${uid}`);
      }
    );

    const cartQuery = query(collection(db, 'users', uid, 'cart'), where('userId', '==', uid));
    const unsubCart = onSnapshot(
      cartQuery,
      (snap) => {
        const items: CartItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            bookId: String(data.bookId),
            format: normalizeBookFormat(data.format),
            quantity: 1,
          };
        });
        if (items.length > 0) {
          setCart(items);
          writeLocalJson(GUEST_CART_KEY, items);
        }
      },
      (err) => {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Firestore cart listener skipped:', err);
        }
      }
    );

    const wishlistQuery = query(
      collection(db, 'users', uid, 'wishlist'),
      where('userId', '==', uid)
    );
    const unsubWishlist = onSnapshot(
      wishlistQuery,
      (snap) => {
        const items: WishlistItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            bookId: String(data.bookId),
            preferredFormat: normalizeBookFormat(data.preferredFormat),
          };
        });
        if (items.length > 0) {
          setWishlist(items);
          writeLocalJson(GUEST_WISHLIST_KEY, items);
        }
      },
      (err) => {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Firestore wishlist listener skipped:', err);
        }
      }
    );

    const ordersQuery = query(collection(db, 'orders'), where('userId', '==', uid));
    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list: OrderRecord[] = snap.docs
          .map((d) => {
            const data = d.data();
            const rawItems = Array.isArray(data.items) ? data.items : [];
            const items: OrderLineItem[] = rawItems.map((it: Record<string, unknown>) => ({
              bookId: String(it.bookId || ''),
              title: String(it.title || ''),
              author: String(it.author || ''),
              format: normalizeBookFormat(it.format),
              quantity: Math.max(1, Number(it.quantity || 1)),
              unitPrice: Number(it.unitPrice || 0),
              coverImage: String(it.coverImage || ''),
            }));

            const rawPayment = String(data.paymentMethod || 'mpesa');
            const paymentMethod: PaymentMethod =
              rawPayment === 'flutterwave_card' ||
              rawPayment === 'card' ||
              rawPayment === 'paypal' ||
              rawPayment === 'express_wallet'
                ? rawPayment
                : 'mpesa';

            const rawCurrency = String(data.currency || 'USD').toUpperCase();
            const currency: CurrencyCode =
              rawCurrency === 'KES' ||
              rawCurrency === 'GBP' ||
              rawCurrency === 'EUR' ||
              rawCurrency === 'USD'
                ? rawCurrency
                : 'USD';

            const countryCode =
              typeof data.countryCode === 'string' && data.countryCode.length >= 2
                ? data.countryCode
                : undefined;

            const rawStatus = String(data.status || 'Completed');
            const status: OrderStatus =
              rawStatus === 'Cancelled'
                ? 'Cancelled'
                : rawStatus === 'Confirmed'
                  ? 'Confirmed'
                  : rawStatus === 'Delivered'
                    ? 'Delivered'
                    : 'Completed';

            return {
              id: d.id,
              orderNumber: String(data.orderNumber || ''),
              userId: String(data.userId || uid),
              customerName: String(data.customerName || ''),
              customerEmail: String(data.customerEmail || ''),
              paymentMethod,
              paymentLast4: String(data.paymentLast4 || ''),
              deliveryMethod: 'digital' as const,
              currency,
              countryCode,
              status,
              items,
              subtotal: Number(data.subtotal || 0),
              total: Number(data.total || 0),
              createdAt: data.createdAt,
              updatedAt: data.updatedAt,
              createdAtMs: timestampToMs(data.createdAt),
              isServerLedger: false,
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setFirestoreOrders(list);
      },
      (err) => {
        if (isOfflineFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, 'orders');
      }
    );

    return () => {
      unsubProfile();
      unsubCart();
      unsubWishlist();
      unsubOrders();
    };
  }, [authReady, user]);

  // Merge server ledger orders (authoritative) + legacy Firestore receipts cleanly
  const orders = useMemo(() => {
    const merged = [...serverOrders];
    const seen = new Set(serverOrders.map((o) => o.orderNumber || o.id));
    for (const legacy of firestoreOrders) {
      const key = legacy.orderNumber || legacy.id;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(legacy);
      }
    }
    return merged.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [serverOrders, firestoreOrders]);

  const signInWithGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await authPersistenceReady;
      const res = await signInWithPopup(auth, googleProvider);
      showToast(`Signed in as ${res.user.displayName || res.user.email}`);
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setAuthError(
            redirectErr instanceof Error ? redirectErr.message : 'Unable to sign in with Google.'
          );
          return;
        }
      }
      if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        setAuthError(
          `Domain "${host}" is not authorized in Firebase Authentication. Add it under Firebase Console → Authentication → Settings → Authorized domains.`
        );
        return;
      }
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (
        code !== 'auth/popup-closed-by-user' &&
        code !== 'auth/cancelled-popup-request' &&
        !msg.includes('popup-closed-by-user')
      ) {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const signOutUser = async () => {
    await signOut(auth);
    showToast('Signed out');
  };

  const addToCart = async (bookId: string, rawFormat: BookFormat) => {
    const book = catalogBooks.find((b) => b.id === bookId) ?? getBookById(bookId);
    if (!book) return;
    const format = normalizeBookFormat(rawFormat);
    const itemId = sanitizeId(`${bookId}_${format}`);
    const existing = cart.find((c) => c.id === itemId);

    if (existing) {
      showToast(`"${book.title}" (${book.editions[format].label}) is already in your bag`);
      return;
    }

    const next = [...cart, { id: itemId, bookId, format, quantity: 1 }];
    setCart(next);
    writeLocalJson(GUEST_CART_KEY, next);
    showToast(`Added "${book.title}" (${book.editions[format].label}) to bag`);

    // Track behavior event non-blocking
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: 'add_to_cart',
        book_id: book.id,
        book_title: book.title,
        metadata: { format },
      }),
    }).catch(() => {});

    if (user) {
      try {
        const ready = await ensureUserProfile(user);
        if (!ready) return;
        await setDoc(doc(db, 'users', user.uid, 'cart', itemId), {
          userId: user.uid,
          bookId: sanitizeId(bookId),
          format,
          quantity: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Firestore cart sync skipped:', err);
        }
      }
    }
  };

  const removeFromCart = async (itemId: string) => {
    const next = cart.filter((c) => c.id !== itemId);
    setCart(next);
    writeLocalJson(GUEST_CART_KEY, next);

    if (user) {
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'cart', itemId));
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Firestore cart removal sync skipped:', err);
        }
      }
    }
  };

  const clearCartAfterOrder = useCallback(async () => {
    if (user && cart.length > 0) {
      try {
        const batch = writeBatch(db);
        for (const item of cart) {
          batch.delete(doc(db, 'users', user.uid, 'cart', item.id));
        }
        await batch.commit();
      } catch {
        // Ignore non-fatal cart cleanup errors
      }
    }
    setCart([]);
    localStorage.removeItem(GUEST_CART_KEY);
  }, [user, cart]);

  const isInWishlist = (bookId: string) => wishlist.some((w) => w.bookId === bookId);

  const toggleWishlist = async (bookId: string, preferredFormat: BookFormat = 'epub') => {
    const book = catalogBooks.find((b) => b.id === bookId) ?? getBookById(bookId);
    if (!book) return;
    const safeFormat = normalizeBookFormat(preferredFormat);
    const exists = isInWishlist(bookId);

    const next = exists
      ? wishlist.filter((w) => w.bookId !== bookId)
      : [...wishlist, { bookId, preferredFormat: safeFormat }];
    setWishlist(next);
    writeLocalJson(GUEST_WISHLIST_KEY, next);
    showToast(exists ? `Removed "${book.title}" from wishlist` : `Saved "${book.title}" to wishlist`);

    if (!exists) {
      void fetch('/api/analytics/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'wishlist_add',
          book_id: book.id,
          book_title: book.title,
          metadata: { format: safeFormat },
        }),
      }).catch(() => {});
    }

    if (user) {
      try {
        const ready = await ensureUserProfile(user);
        if (!ready) return;
        const cleanId = sanitizeId(bookId);
        if (exists) {
          await deleteDoc(doc(db, 'users', user.uid, 'wishlist', cleanId));
        } else {
          await setDoc(doc(db, 'users', user.uid, 'wishlist', cleanId), {
            userId: user.uid,
            bookId: cleanId,
            preferredFormat: safeFormat,
            createdAt: serverTimestamp(),
          });
        }
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Firestore wishlist sync skipped:', err);
        }
      }
    }
  };

  const reviews = useMemo(() => {
    const combined = [...firestoreReviews, ...EDITORIAL_REVIEWS];
    return combined.sort((a, b) => b.createdAtMs - a.createdAtMs);
  }, [firestoreReviews]);

  const getReviewsForBook = (bookId: string) => reviews.filter((r) => r.bookId === bookId);

  const submitReview = async (input: {
    bookId: string;
    rating: number;
    format: BookFormat;
    title: string;
    comment: string;
  }) => {
    if (!user) throw new Error('Please sign in with Google to publish a review.');
    const reviewId = sanitizeId(`rev_${user.uid.slice(0, 8)}_${Date.now()}`);
    const path = `reviews/${reviewId}`;
    const cleanTitle = input.title.trim().slice(0, 120);
    const cleanComment = input.comment.trim().slice(0, 2000);
    const authorName = (user.displayName || 'Reader').trim().slice(0, 80) || 'Reader';

    try {
      await setDoc(doc(db, 'reviews', reviewId), {
        bookId: sanitizeId(input.bookId),
        userId: user.uid,
        authorName,
        rating: Math.min(5, Math.max(1, Math.round(input.rating))),
        format: normalizeBookFormat(input.format),
        title: cleanTitle,
        comment: cleanComment,
        isPublished: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast('Your review is live');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  const updateReview = async (
    reviewId: string,
    input: { rating: number; format: BookFormat; title: string; comment: string }
  ) => {
    if (!user) return;
    const path = `reviews/${reviewId}`;
    try {
      await updateDoc(doc(db, 'reviews', reviewId), {
        rating: Math.min(5, Math.max(1, Math.round(input.rating))),
        format: normalizeBookFormat(input.format),
        title: input.title.trim().slice(0, 120),
        comment: input.comment.trim().slice(0, 2000),
        updatedAt: serverTimestamp(),
      });
      showToast('Review updated');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const deleteReview = async (reviewId: string) => {
    if (!user) return;
    const path = `reviews/${reviewId}`;
    try {
      await deleteDoc(doc(db, 'reviews', reviewId));
      showToast('Review deleted');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const createCheckoutQuote = useCallback(
    async (
      currencyOverride?: CurrencyCode,
      options?: {
        includePdfExport?: boolean;
        pdfExportUpgradeBookId?: string | null;
        audioSubscriptionPlanId?: AudioPlanId | null;
      }
    ): Promise<CurrencyQuoteDto> => {
      const audioPlanId = options?.audioSubscriptionPlanId ?? audioSubscriptionPlanId;
      const upgradeId = options?.pdfExportUpgradeBookId ?? pdfExportUpgradeBookId;
      if (!audioPlanId && !upgradeId && cart.length === 0) {
        throw new Error('Your reading bag is empty.');
      }
      const headers = await getBearerHeaders(true);
      const quoteItems = audioPlanId
        ? [{ bookId: audioPlanId, format: 'epub', accessMode: 'audio_subscription' as const }]
        : upgradeId
          ? [{ bookId: upgradeId, format: 'pdf', accessMode: 'pdf_export_upgrade' as const }]
          : cart.map((item) => ({
              bookId: item.bookId,
              format: item.format,
              accessMode: options?.includePdfExport
                ? ('web_read_plus_pdf' as const)
                : ('web_read' as const),
              includePdfExport: Boolean(options?.includePdfExport),
            }));

      const res = await fetch('/api/currency/quote', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: quoteItems,
          currency: currencyOverride || selectedCurrency,
          countryCode: visitorLocation.countryCode,
          behaviorSignals: {
            bookClicks: behaviorClicks.bookClicks,
            categoryClicks: behaviorClicks.categoryClicks,
            wishlistBookIds: wishlist.map((w) => w.bookId),
          },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        quote?: CurrencyQuoteDto;
        error?: string;
      };
      if (!res.ok || !data.quote) {
        throw new Error(data.error || 'Unable to lock a currency quote.');
      }
      if (data.quote.fallbackNotice) {
        setCurrencyFallbackNotice(data.quote.fallbackNotice);
        setSelectedCurrencyState(data.quote.paymentCurrency);
      }
      return data.quote;
    },
    [
      cart,
      audioSubscriptionPlanId,
      pdfExportUpgradeBookId,
      getBearerHeaders,
      selectedCurrency,
      visitorLocation.countryCode,
      behaviorClicks,
      wishlist,
    ]
  );

  const initiateMpesaCheckout = useCallback(
    async (input: {
      quoteId: string;
      customerName: string;
      customerEmail: string;
      phoneNumber: string;
      countryCode?: string;
      policyAccepted?: boolean;
    }): Promise<MpesaInitiationResponse> => {
      const headers = await getBearerHeaders(true);
      const res = await fetch('/api/payments/mpesa/initiate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          quoteId: input.quoteId,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          phoneNumber: input.phoneNumber,
          countryCode: input.countryCode || visitorLocation.countryCode,
          policyAccepted: Boolean(input.policyAccepted ?? policyState.accepted),
          policyVersion: CURRENT_POLICY_VERSION,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<MpesaInitiationResponse> & {
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.order || !data.payment || !data.stkPrompt) {
        const err = new Error(data.error || 'Unable to send M-Pesa STK Push.');
        if (data.code) (err as Error & { code?: string }).code = data.code;
        throw err;
      }
      void refreshServerOrders();
      return data as MpesaInitiationResponse;
    },
    [getBearerHeaders, visitorLocation.countryCode, refreshServerOrders, policyState.accepted]
  );

  const initiateFlutterwaveCheckout = useCallback(
    async (input: {
      quoteId: string;
      customerName: string;
      customerEmail: string;
      countryCode?: string;
      policyAccepted?: boolean;
    }): Promise<FlutterwaveInitiationResponse> => {
      const headers = await getBearerHeaders(true);
      const res = await fetch('/api/payments/flutterwave/initiate', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          quoteId: input.quoteId,
          customerName: input.customerName,
          customerEmail: input.customerEmail,
          countryCode: input.countryCode || visitorLocation.countryCode,
          policyAccepted: Boolean(input.policyAccepted ?? policyState.accepted),
          policyVersion: CURRENT_POLICY_VERSION,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<FlutterwaveInitiationResponse> & {
        error?: string;
        code?: string;
      };
      if (!res.ok || !data.order || !data.payment || !data.flutterwaveConfig) {
        const err = new Error(data.error || 'Unable to start Flutterwave checkout.');
        if (data.code) (err as Error & { code?: string }).code = data.code;
        throw err;
      }
      void refreshServerOrders();
      return data as FlutterwaveInitiationResponse;
    },
    [getBearerHeaders, visitorLocation.countryCode, refreshServerOrders, policyState.accepted]
  );

  const verifyFlutterwaveCheckout = useCallback(
    async (input: {
      transactionId: string;
      txRef: string;
    }): Promise<FlutterwaveVerifyResponse> => {
      const headers = await getBearerHeaders(true);
      const res = await fetch('/api/payments/flutterwave/verify', {
        method: 'POST',
        headers,
        body: JSON.stringify(input),
      });
      const data = (await res.json().catch(() => ({}))) as FlutterwaveVerifyResponse;
      if (data.verified && data.order?.status === 'PAID') {
        if (!pdfExportUpgradeBookId && !audioSubscriptionPlanId) {
          void clearCartAfterOrder();
        }
        setPdfExportUpgradeBookId(null);
        setAudioSubscriptionPlanId(null);
        void refreshServerOrders();
      } else {
        void refreshServerOrders();
      }
      return data;
    },
    [
      getBearerHeaders,
      clearCartAfterOrder,
      refreshServerOrders,
      pdfExportUpgradeBookId,
      audioSubscriptionPlanId,
    ]
  );

  const pollPaymentStatus = useCallback(
    async (txRef: string): Promise<PaymentStatusPollResponse> => {
      const headers = await getBearerHeaders(false);
      const res = await fetch(`/api/payments/${encodeURIComponent(txRef)}/status`, {
        headers,
      });
      if (!res.ok) {
        throw new Error('Unable to check payment verification status.');
      }
      const data = (await res.json()) as PaymentStatusPollResponse;
      if (data.order?.status === 'PAID') {
        if (!pdfExportUpgradeBookId && !audioSubscriptionPlanId) {
          void clearCartAfterOrder();
        }
        setPdfExportUpgradeBookId(null);
        setAudioSubscriptionPlanId(null);
        void refreshServerOrders();
      }
      return data;
    },
    [
      getBearerHeaders,
      clearCartAfterOrder,
      refreshServerOrders,
      pdfExportUpgradeBookId,
      audioSubscriptionPlanId,
    ]
  );

  const downloadPurchasedBook = useCallback(
    async (bookId: string, format: BookFormat, title: string, _author: string) => {
      if (!user) {
        throw new Error('Sign in with Google to export licensed PDFs.');
      }

      const headers = await getBearerHeaders(true);
      const tokenRes = await fetch('/api/downloads/token', {
        method: 'POST',
        headers,
        body: JSON.stringify({ bookId, format: 'pdf' }),
      });

      if (tokenRes.ok) {
        const data = (await tokenRes.json()) as { downloadUrl?: string };
        if (data.downloadUrl) {
          const fileRes = await fetch(data.downloadUrl);
          if (!fileRes.ok) {
            const errJson = (await fileRes.json().catch(() => ({}))) as { error?: string };
            throw new Error(errJson.error || 'Verified PDF export failed.');
          }
          const blob = await fileRes.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${bookId}-melibrary.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
          showToast(`Exporting licensed PDF for "${title}"`);
          return;
        }
      }

      const errData = (await tokenRes.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
      };
      const err = new Error(
        errData.error ||
          'External PDF export requires a PDF Export license. You can read this edition anytime in the Web Reader.'
      );
      if (errData.code) (err as Error & { code?: string }).code = errData.code;
      throw err;
    },
    [user, getBearerHeaders, showToast]
  );

  // Sync policy acceptance status with backend when user signs in
  useEffect(() => {
    if (!user) return;
    let active = true;
    void (async () => {
      try {
        const headers = await getBearerHeaders(false);
        const res = await fetch('/api/auth/policy', { headers });
        if (!res.ok || !active) return;
        const data = (await res.json()) as { accepted?: boolean; acceptedAt?: string | null };
        if (data.accepted && data.acceptedAt) {
          setPolicyState({ accepted: true, acceptedAt: data.acceptedAt });
          writeLocalJson(POLICY_ACCEPTANCE_KEY, {
            version: CURRENT_POLICY_VERSION,
            acceptedAt: data.acceptedAt,
          });
        }
      } catch {
        // Keep local policy state
      }
    })();
    return () => {
      active = false;
    };
  }, [user, getBearerHeaders]);

  const acceptLegalPolicy = useCallback(async () => {
    const nowIso = new Date().toISOString();
    setPolicyState({ accepted: true, acceptedAt: nowIso });
    writeLocalJson(POLICY_ACCEPTANCE_KEY, {
      version: CURRENT_POLICY_VERSION,
      acceptedAt: nowIso,
    });
    if (user) {
      try {
        const headers = await getBearerHeaders(true);
        const res = await fetch('/api/auth/policy/accept', {
          method: 'POST',
          headers,
          body: JSON.stringify({ version: CURRENT_POLICY_VERSION, accepted: true }),
        });
        if (res.ok) {
          const data = (await res.json()) as { acceptedAt?: string };
          if (data.acceptedAt) {
            setPolicyState({ accepted: true, acceptedAt: data.acceptedAt });
            writeLocalJson(POLICY_ACCEPTANCE_KEY, {
              version: CURRENT_POLICY_VERSION,
              acceptedAt: data.acceptedAt,
            });
          }
        }
      } catch {
        // Local record persists; checkout also re-records server-side
      }
    }
    showToast('Legal & Digital Reading Policy accepted');
  }, [user, getBearerHeaders, showToast]);

  // Keep storefront prices & discounts strictly synchronized with backend validation
  useEffect(() => {
    if (!authReady) return;
    let active = true;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const headers: Record<string, string> = { 'Content-Type': 'application/json' };
          if (user) {
            try {
              const idToken = await user.getIdToken();
              headers.Authorization = `Bearer ${idToken}`;
            } catch {
              // Proceed with guest validation if token fetch temporarily fails
            }
          }
          const res = await fetch('/api/currency/validate-prices', {
            method: 'POST',
            headers,
            signal: controller.signal,
            body: JSON.stringify({
              currency: selectedCurrency,
              countryCode: visitorLocation.countryCode,
              cartSize: cart.length,
              behaviorSignals: {
                bookClicks: behaviorClicks.bookClicks,
                categoryClicks: behaviorClicks.categoryClicks,
                wishlistBookIds: wishlist.map((w) => w.bookId),
              },
            }),
          });
          if (!res.ok || !active) return;
          const data = (await res.json()) as ValidatedPricesResponse;
          if (!active || !data?.prices) return;

          setValidatedPrices(data.prices);
          setValidatedPriceCurrency(data.currency);
          setVerifiedOrderStats({
            paidOrderCount: Number(data.verifiedPaidOrderCount || 0),
            purchasedCategories: Array.isArray(data.verifiedPurchasedCategories)
              ? data.verifiedPurchasedCategories
              : [],
          });
          if (data.rates) {
            setFxRates(data.rates);
          }
          if (typeof data.roundingStep === 'number' && data.roundingStep > 0) {
            setRoundingStep(data.roundingStep);
          }
          if (
            typeof data.pricingMultiplier === 'number' &&
            data.pricingMultiplier > 0 &&
            data.pricingMultiplier !== visitorLocation.pricingMultiplier
          ) {
            setVisitorLocation((prev) => ({
              ...prev,
              countryCode: data.countryCode || prev.countryCode,
              pricingMultiplier: data.pricingMultiplier,
            }));
          }
        } catch {
          // Fallback remains deterministic with identical pricing math
        }
      })();
    }, 90);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    authReady,
    user,
    catalogBooks.length,
    catalogRevision,
    selectedCurrency,
    visitorLocation.countryCode,
    visitorLocation.pricingMultiplier,
    cart.length,
    wishlist,
    serverOrders.length,
    behaviorClicks,
  ]);

  // Match backend authoritative loyalty calculation: verified SQLite PAID orders only
  const paidOrdersCount = useMemo(() => {
    if (verifiedOrderStats !== null) {
      return verifiedOrderStats.paidOrderCount;
    }
    return serverOrders.filter((o) => o.status === 'PAID').length;
  }, [verifiedOrderStats, serverOrders]);

  const purchasedCategories = useMemo(() => {
    if (verifiedOrderStats !== null) {
      return verifiedOrderStats.purchasedCategories;
    }
    const cats = new Set<string>();
    for (const o of serverOrders) {
      if (o.status !== 'PAID') continue;
      for (const item of o.items) {
        const found = catalogBooks.find((b) => b.id === item.bookId) ?? getBookById(item.bookId);
        if (found?.category) cats.add(found.category);
      }
    }
    return Array.from(cats);
  }, [verifiedOrderStats, serverOrders, catalogBooks]);

  const getAlgorithmicPriceForBook = useCallback(
    (book: Book, format: BookFormat): AlgorithmicPriceResult => {
      const serverPrice = validatedPrices[`${book.id}:${format}`];
      if (serverPrice && validatedPriceCurrency === selectedCurrency) {
        return {
          baseKesPrice: serverPrice.baseKesPrice,
          finalKesPrice: serverPrice.finalKesPrice,
          discountPercent: serverPrice.discountPercent,
          savingsKes: serverPrice.savingsKes,
          badgeLabel:
            serverPrice.discountPercent > 0 ? `-${serverPrice.discountPercent}% For You` : null,
          reasons: serverPrice.reasons,
          displayBaseAmount: serverPrice.displayBaseAmount,
          displayFinalAmount: serverPrice.displayFinalAmount,
          validatedByServer: true,
        };
      }
      const flash = getFlashSaleDeal(book.id, format);
      return computeAlgorithmicBookPrice({
        bookId: book.id,
        category: book.category,
        rawBaseKesPrice: book.editions[format].kesPrice,
        promoDiscountPercent: flash?.discountPercent || 0,
        signals: {
          bookClicks: behaviorClicks.bookClicks,
          categoryClicks: behaviorClicks.categoryClicks,
          wishlistBookIds: wishlist.map((w) => w.bookId),
          purchasedOrderCount: paidOrdersCount,
          purchasedCategories,
          cartSize: cart.length,
        },
      });
    },
    [
      validatedPrices,
      validatedPriceCurrency,
      selectedCurrency,
      behaviorClicks,
      wishlist,
      paidOrdersCount,
      purchasedCategories,
      cart.length,
    ]
  );

  const hasPdfExportForBook = useCallback(
    (bookId: string): boolean => {
      return serverEntitlements.some(
        (ent) => ent.bookId === bookId && ent.status === 'ACTIVE' && Boolean(ent.pdfExportUnlocked)
      );
    },
    [serverEntitlements]
  );

  const favoriteCategories = useMemo(
    () => (user && profile ? profile.favoriteCategories : guestPrefs),
    [user, profile, guestPrefs]
  );

  const recentlyViewedIds = useMemo(
    () => (user && profile ? profile.recentlyViewed : guestRecent),
    [user, profile, guestRecent]
  );

  const toggleFavoriteCategory = async (category: BookCategory) => {
    const exists = favoriteCategories.includes(category);
    const next = exists
      ? favoriteCategories.filter((c) => c !== category)
      : [...favoriteCategories, category].slice(0, 6);

    setGuestPrefs(next);
    writeLocalJson(GUEST_PREFS_KEY, next);
    if (profile) {
      setProfile({ ...profile, favoriteCategories: next });
    }

    if (user) {
      try {
        const ready = await ensureUserProfile(user);
        if (!ready) return;
        await updateDoc(doc(db, 'users', user.uid), {
          favoriteCategories: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (!isOfflineFirestoreError(err)) {
          console.warn('Firestore preference sync skipped:', err);
        }
      }
    }
  };

  const recordBookView = async (bookId: string) => {
    const cleanId = sanitizeId(bookId);
    const next = [cleanId, ...recentlyViewedIds.filter((id) => id !== cleanId)].slice(0, 10);

    setGuestRecent(next);
    writeLocalJson(GUEST_RECENT_KEY, next);
    if (profile) {
      setProfile({ ...profile, recentlyViewed: next });
    }

    const viewedBook = catalogBooks.find((b) => b.id === bookId) ?? getBookById(bookId);
    setBehaviorClicks((prev) => {
      const nextBookClicks = {
        ...prev.bookClicks,
        [bookId]: Math.min(20, (prev.bookClicks[bookId] || 0) + 1),
      };
      const cat = viewedBook?.category;
      const nextCategoryClicks = cat
        ? { ...prev.categoryClicks, [cat]: Math.min(50, (prev.categoryClicks[cat] || 0) + 1) }
        : prev.categoryClicks;
      const updated = { bookClicks: nextBookClicks, categoryClicks: nextCategoryClicks };
      writeLocalJson(BEHAVIOR_SIGNALS_KEY, updated);
      return updated;
    });
    void fetch('/api/analytics/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: 'book_view',
        book_id: bookId,
        book_title: viewedBook?.title || bookId,
      }),
    }).catch(() => {});

    if (user) {
      try {
        const ready = await ensureUserProfile(user);
        if (!ready) return;
        await updateDoc(doc(db, 'users', user.uid), {
          recentlyViewed: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Unable to sync recently viewed book:', err);
      }
    }
  };

  const subscribeToNewsletter = async (
    rawEmail: string,
    source = 'footer'
  ): Promise<'subscribed' | 'resubscribed' | 'already-subscribed'> => {
    const email = rawEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
    if (!email || email.length < 5 || email.length > 254 || !emailRegex.test(email)) {
      throw new Error('Please enter a valid email address.');
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (user) {
      try {
        const token = await user.getIdToken();
        if (token) headers.Authorization = `Bearer ${token}`;
      } catch {
        // Proceed as guest subscription if token refresh fails
      }
    }

    let response: Response;
    try {
      response = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email, source }),
      });
    } catch {
      throw new Error('Unable to reach the server right now. Please try again in a moment.');
    }

    const data = (await response.json().catch(() => ({}))) as {
      status?: 'subscribed' | 'resubscribed' | 'already-subscribed';
      message?: string;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || 'Unable to complete subscription right now.');
    }

    const outcome = data.status || 'subscribed';
    const existingLocal = readLocalJson<string[]>(NEWSLETTER_LOCAL_KEY, []);
    const nextLocal = [email, ...existingLocal.filter((e) => e !== email)].slice(0, 20);
    writeLocalJson(NEWSLETTER_LOCAL_KEY, nextLocal);

    if (outcome === 'already-subscribed') {
      showToast('This email is already subscribed to the MeLibrary Dispatch');
    } else if (outcome === 'resubscribed') {
      showToast('Welcome back! Re-subscribed to the MeLibrary Dispatch');
    } else {
      showToast('Subscribed to the MeLibrary Dispatch');
    }

    return outcome;
  };

  const unsubscribeFromNewsletter = async (
    rawEmail: string
  ): Promise<'unsubscribed' | 'already-unsubscribed' | 'not-found'> => {
    const email = rawEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/;
    if (!email || email.length < 5 || email.length > 254 || !emailRegex.test(email)) {
      throw new Error('Please enter a valid email address.');
    }

    let response: Response;
    try {
      response = await fetch('/api/newsletter/unsubscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
    } catch {
      throw new Error('Unable to reach the server right now. Please try again in a moment.');
    }

    const data = (await response.json().catch(() => ({}))) as {
      status?: 'unsubscribed' | 'already-unsubscribed' | 'not-found';
      message?: string;
      error?: string;
    };

    if (!response.ok) {
      throw new Error(data.error || 'Unable to process unsubscribe request right now.');
    }

    const outcome = data.status || 'unsubscribed';
    const existingLocal = readLocalJson<string[]>(NEWSLETTER_LOCAL_KEY, []);
    writeLocalJson(
      NEWSLETTER_LOCAL_KEY,
      existingLocal.filter((e) => e !== email)
    );

    if (outcome === 'unsubscribed') {
      showToast('Unsubscribed from the MeLibrary Dispatch');
    } else if (outcome === 'already-unsubscribed') {
      showToast('This email is already unsubscribed');
    } else {
      showToast('No active subscription found for that email');
    }

    return outcome;
  };

  const purchaseRecommendations = useMemo(
    () =>
      getPurchaseRecommendations({
        orders,
        wishlist,
        recentlyViewedIds,
        favoriteCategories,
        limit: 5,
      }),
    [orders, favoriteCategories, wishlist, recentlyViewedIds]
  );

  const recommendedBooks = useMemo(
    () => purchaseRecommendations.recommendations.map((rec) => rec.book),
    [purchaseRecommendations]
  );

  return (
    <StoreContext.Provider
      value={{
        user,
        isAdmin,
        books: catalogBooks,
        categories: catalogCategories,
        refreshCatalog,
        authReady,
        authLoading,
        authError,
        profile,
        cart,
        wishlist,
        reviews,
        orders,
        serverEntitlements,
        recommendedBooks,
        purchaseRecommendations,
        recentlyViewedIds,
        favoriteCategories,
        visitorLocation,
        selectedCurrency,
        merchantCurrencies,
        currencyFallbackNotice,
        fxRates,
        fxSource,
        roundingStep,
        gatewayConfig,
        toastMessage,
        clearToast,
        showToast,
        setSelectedCurrency,
        convertKesToSelected,
        formatBookAmount,
        formatAmountInCurrency,
        signInWithGoogle,
        signOutUser,
        addToCart,
        removeFromCart,
        clearCartAfterOrder,
        toggleWishlist,
        isInWishlist,
        getReviewsForBook,
        submitReview,
        updateReview,
        deleteReview,
        refreshServerOrders,
        createCheckoutQuote,
        initiateMpesaCheckout,
        initiateFlutterwaveCheckout,
        verifyFlutterwaveCheckout,
        pollPaymentStatus,
        downloadPurchasedBook,
        getAlgorithmicPriceForBook,
        hasPdfExportForBook,
        policyAccepted: policyState.accepted,
        policyAcceptedAt: policyState.acceptedAt,
        acceptLegalPolicy,
        pdfExportUpgradeBookId,
        setPdfExportUpgradeBookId,
        audioSubscription,
        audioSubscriptionPlanId,
        setAudioSubscriptionPlanId,
        theme,
        setTheme,
        toggleTheme,
        toggleFavoriteCategory,
        recordBookView,
        subscribeToNewsletter,
        unsubscribeFromNewsletter,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
