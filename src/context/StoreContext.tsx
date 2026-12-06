import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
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
  db,
  googleProvider,
  handleFirestoreError,
  isOfflineFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  EDITORIAL_REVIEWS,
  getBookById,
  normalizeBookFormat,
} from '../data/books';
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
  Book,
  BookCategory,
  BookFormat,
  CartItem,
  CurrencyCode,
  OrderLineItem,
  OrderRecord,
  OrderStatus,
  PaymentMethod,
  ReviewItem,
  UserProfile,
  WishlistItem,
} from '../types/bookstore';

const GUEST_CART_KEY = 'af_guest_cart_v1';
const GUEST_WISHLIST_KEY = 'af_guest_wishlist_v1';
const GUEST_RECENT_KEY = 'af_guest_recent_v1';
const GUEST_PREFS_KEY = 'af_guest_prefs_v1';
const NEWSLETTER_LOCAL_KEY = 'af_newsletter_emails_v1';

interface PlaceOrderInput {
  customerName: string;
  customerEmail: string;
  paymentMethod: PaymentMethod;
  paymentLast4: string;
  countryCode?: string;
}

interface StoreContextValue {
  user: User | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  profile: UserProfile | null;
  cart: CartItem[];
  wishlist: WishlistItem[];
  reviews: ReviewItem[];
  orders: OrderRecord[];
  recommendedBooks: Book[];
  purchaseRecommendations: PurchaseRecommendationResult;
  recentlyViewedIds: string[];
  favoriteCategories: BookCategory[];
  visitorLocation: VisitorLocation;
  toastMessage: string | null;
  clearToast: () => void;
  showToast: (msg: string) => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  addToCart: (bookId: string, format: BookFormat) => Promise<void>;
  removeFromCart: (itemId: string) => Promise<void>;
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
  placeOrder: (input: PlaceOrderInput) => Promise<OrderRecord>;
  toggleFavoriteCategory: (category: BookCategory) => Promise<void>;
  recordBookView: (bookId: string) => Promise<void>;
  subscribeToNewsletter: (email: string) => Promise<'subscribed' | 'already-subscribed'>;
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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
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

  const [firestoreReviews, setFirestoreReviews] = useState<ReviewItem[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [visitorLocation, setVisitorLocation] = useState<VisitorLocation>(inferLocationFromBrowser);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  const clearToast = () => setToastMessage(null);

  useEffect(() => {
    let active = true;
    void detectVisitorLocation().then((detected) => {
      if (active) setVisitorLocation(detected);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3200);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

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

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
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
        setOrders([]);
        setCart(readNormalizedGuestCart());
        setWishlist(readNormalizedGuestWishlist());
      }
    });
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Public Reviews listener (only after authReady)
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

  // Authenticated User listeners (Profile, Cart, Wishlist, Orders)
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
        setCart(items);
      },
      (err) => {
        if (isOfflineFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/cart`);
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
        setWishlist(items);
      },
      (err) => {
        if (isOfflineFirestoreError(err)) return;
        handleFirestoreError(err, OperationType.LIST, `users/${uid}/wishlist`);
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
              rawPayment === 'card' || rawPayment === 'paypal' || rawPayment === 'express_wallet'
                ? rawPayment
                : 'mpesa';

            const currency: CurrencyCode = data.currency === 'USD' ? 'USD' : 'KES';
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
            };
          })
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setOrders(list);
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

  const signInWithGoogle = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const res = await signInWithPopup(auth, googleProvider);
      showToast(`Signed in as ${res.user.displayName || res.user.email}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (!msg.includes('popup-closed-by-user')) {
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
    const book = getBookById(bookId);
    if (!book) return;
    const format = normalizeBookFormat(rawFormat);
    const itemId = sanitizeId(`${bookId}_${format}`);
    const existing = cart.find((c) => c.id === itemId);

    if (existing) {
      showToast(`"${book.title}" (${book.editions[format].label}) is already in your bag`);
      return;
    }

    if (user) {
      const ready = await ensureUserProfile(user);
      if (!ready) {
        showToast('Reconnecting to your account — please try again in a moment.');
        return;
      }
      const path = `users/${user.uid}/cart/${itemId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'cart', itemId), {
          userId: user.uid,
          bookId: sanitizeId(bookId),
          format,
          quantity: 1,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          showToast('Connection interrupted — please try adding to bag again.');
          return;
        }
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else {
      const next = [...cart, { id: itemId, bookId, format, quantity: 1 }];
      setCart(next);
      writeLocalJson(GUEST_CART_KEY, next);
    }
    showToast(`Added "${book.title}" (${book.editions[format].label}) to bag`);
  };

  const removeFromCart = async (itemId: string) => {
    if (user) {
      const path = `users/${user.uid}/cart/${itemId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'cart', itemId));
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          showToast('Connection interrupted — unable to remove item right now.');
          return;
        }
        handleFirestoreError(err, OperationType.DELETE, path);
      }
    } else {
      const next = cart.filter((c) => c.id !== itemId);
      setCart(next);
      writeLocalJson(GUEST_CART_KEY, next);
    }
  };

  const isInWishlist = (bookId: string) => wishlist.some((w) => w.bookId === bookId);

  const toggleWishlist = async (bookId: string, preferredFormat: BookFormat = 'epub') => {
    const book = getBookById(bookId);
    if (!book) return;
    const safeFormat = normalizeBookFormat(preferredFormat);
    const exists = isInWishlist(bookId);

    if (user) {
      const ready = await ensureUserProfile(user);
      if (!ready) {
        showToast('Reconnecting to your account — please try again in a moment.');
        return;
      }
      const cleanId = sanitizeId(bookId);
      const path = `users/${user.uid}/wishlist/${cleanId}`;
      try {
        if (exists) {
          await deleteDoc(doc(db, 'users', user.uid, 'wishlist', cleanId));
          showToast(`Removed "${book.title}" from wishlist`);
        } else {
          await setDoc(doc(db, 'users', user.uid, 'wishlist', cleanId), {
            userId: user.uid,
            bookId: cleanId,
            preferredFormat: safeFormat,
            createdAt: serverTimestamp(),
          });
          showToast(`Saved "${book.title}" to wishlist`);
        }
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          showToast('Connection interrupted — please try saving again.');
          return;
        }
        handleFirestoreError(err, OperationType.WRITE, path);
      }
    } else {
      const next = exists
        ? wishlist.filter((w) => w.bookId !== bookId)
        : [...wishlist, { bookId, preferredFormat: safeFormat }];
      setWishlist(next);
      writeLocalJson(GUEST_WISHLIST_KEY, next);
      showToast(exists ? `Removed "${book.title}" from wishlist` : `Saved "${book.title}" to wishlist`);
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

  const placeOrder = async (input: PlaceOrderInput): Promise<OrderRecord> => {
    if (!user) {
      throw new Error('Sign in with Google to complete checkout and unlock your downloads.');
    }
    if (cart.length === 0) {
      throw new Error('Your bag is empty.');
    }

    const ready = await ensureUserProfile(user);
    if (!ready) {
      throw new Error('Unable to reach your account right now. Please check your connection and try again.');
    }

    const lineItems: OrderLineItem[] = cart
      .map((item) => {
        const book = getBookById(item.bookId);
        if (!book) return null;
        const safeFormat = normalizeBookFormat(item.format);
        return {
          bookId: book.id,
          title: book.title,
          author: book.author,
          format: safeFormat,
          quantity: 1,
          unitPrice: book.editions[safeFormat].price,
          coverImage: book.coverImage,
        };
      })
      .filter((x): x is OrderLineItem => x !== null)
      .slice(0, 20);

    if (lineItems.length === 0) {
      throw new Error('Your bag has no valid items.');
    }

    const rawSubtotal = lineItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
    const subtotal = Math.round(rawSubtotal * 100) / 100;
    const total = subtotal;

    const orderId = sanitizeId(`ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    const orderNumber = `ML-${String(Math.floor(100000 + Math.random() * 900000))}`;
    const safeCountryCode =
      (input.countryCode || visitorLocation.countryCode || 'US')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 8) || 'US';

    const orderPayload = {
      orderNumber,
      userId: user.uid,
      customerName: input.customerName.trim().slice(0, 120),
      customerEmail: input.customerEmail.trim().slice(0, 254),
      paymentMethod: input.paymentMethod,
      paymentLast4: input.paymentLast4.slice(0, 4),
      deliveryMethod: 'digital' as const,
      currency: 'USD' as const,
      countryCode: safeCountryCode,
      status: 'Completed' as OrderStatus,
      items: lineItems,
      subtotal,
      total,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const path = `orders/${orderId}`;
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'orders', orderId), orderPayload);
      for (const item of cart) {
        batch.delete(doc(db, 'users', user.uid, 'cart', item.id));
      }
      await batch.commit();
      showToast(`Order ${orderNumber} complete — downloads unlocked in My Library`);
      return {
        ...orderPayload,
        id: orderId,
        createdAt: null,
        updatedAt: null,
        createdAtMs: Date.now(),
      };
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        throw new Error('Unable to complete checkout while offline. Please check your connection and try again.');
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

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

    if (user) {
      const ready = await ensureUserProfile(user);
      if (!ready) {
        showToast('Reconnecting to your account — please try again in a moment.');
        return;
      }
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          favoriteCategories: next,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (isOfflineFirestoreError(err)) {
          showToast('Connection interrupted — preference update queued for retry.');
          return;
        }
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      }
    } else {
      setGuestPrefs(next);
      writeLocalJson(GUEST_PREFS_KEY, next);
    }
  };

  const recordBookView = async (bookId: string) => {
    const cleanId = sanitizeId(bookId);
    const next = [cleanId, ...recentlyViewedIds.filter((id) => id !== cleanId)].slice(0, 10);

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
    } else {
      setGuestRecent(next);
      writeLocalJson(GUEST_RECENT_KEY, next);
    }
  };

  const subscribeToNewsletter = async (
    rawEmail: string
  ): Promise<'subscribed' | 'already-subscribed'> => {
    const email = rawEmail.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || email.length < 5 || email.length > 254 || !emailRegex.test(email)) {
      throw new Error('Please enter a valid email address.');
    }

    const existingLocal = readLocalJson<string[]>(NEWSLETTER_LOCAL_KEY, []);
    if (existingLocal.includes(email)) {
      showToast('This email is already subscribed to the MeLibrary Dispatch');
      return 'already-subscribed';
    }

    const subId = sanitizeId(`sub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
    const path = `newsletter_subscribers/${subId}`;
    const payload: Record<string, unknown> = {
      email,
      source: 'footer',
      status: 'subscribed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (user) {
      payload.userId = user.uid;
    }

    try {
      await setDoc(doc(db, 'newsletter_subscribers', subId), payload);
      writeLocalJson(NEWSLETTER_LOCAL_KEY, [email, ...existingLocal.slice(0, 19)]);
      showToast('Subscribed to the MeLibrary Dispatch');
      return 'subscribed';
    } catch (err) {
      if (isOfflineFirestoreError(err)) {
        throw new Error('Unable to reach the server right now. Please try again in a moment.');
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  };

  // Personalized recommendations derived from purchase history, favorite categories, wishlist, and recent history
  const purchaseRecommendations = useMemo(
    () =>
      getPurchaseRecommendations({
        orders,
        wishlist,
        recentlyViewedIds,
        favoriteCategories,
        limit: 4,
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
        authReady,
        authLoading,
        authError,
        profile,
        cart,
        wishlist,
        reviews,
        orders,
        recommendedBooks,
        purchaseRecommendations,
        recentlyViewedIds,
        favoriteCategories,
        visitorLocation,
        toastMessage,
        clearToast,
        showToast,
        signInWithGoogle,
        signOutUser,
        addToCart,
        removeFromCart,
        toggleWishlist,
        isInWishlist,
        getReviewsForBook,
        submitReview,
        updateReview,
        deleteReview,
        placeOrder,
        toggleFavoriteCategory,
        recordBookView,
        subscribeToNewsletter,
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
