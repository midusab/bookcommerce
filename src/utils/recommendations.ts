import { BOOKS, getBookById } from '../data/books';
import type {
  Book,
  BookCategory,
  BookFormat,
  CartItem,
  OrderRecord,
  WishlistItem,
} from '../types/bookstore';

export interface PurchasedBookSummary {
  bookId: string;
  title: string;
  author: string;
  category?: BookCategory;
  format: BookFormat;
  totalQuantity: number;
  lastPurchasedMs: number;
}

export interface PurchaseRecommendation {
  book: Book;
  reason: string;
  matchedPurchaseTitle: string | null;
  recommendedFormat: BookFormat;
  score: number;
}

export interface PurchaseRecommendationResult {
  recommendations: PurchaseRecommendation[];
  hasPurchaseHistory: boolean;
  purchasedSummaries: PurchasedBookSummary[];
  preferredFormat: BookFormat;
}

interface AffinityLink {
  targetId: string;
  weight: number;
  reason: string;
}

/**
 * Curatorial thematic affinity graph across Alder & Folio titles so every
 * purchased book produces rich, authentic companion recommendations even across
 * distinct literary and visual categories.
 */
const BOOK_AFFINITIES: Record<string, AffinityLink[]> = {
  'silent-tides': [
    {
      targetId: 'the-echoes-we-carry',
      weight: 10,
      reason: 'Shared meditations on memory, correspondence & quiet solitude',
    },
    {
      targetId: 'celestial-navigation',
      weight: 8,
      reason: 'Companion maritime theme — tidal charts & celestial reckoning',
    },
    {
      targetId: 'ferns-of-the-ancient-wood',
      weight: 6,
      reason: 'Explores the same misted Atlantic coastal ecosystems',
    },
  ],
  'brutal-architectures': [
    {
      targetId: 'celestial-navigation',
      weight: 10,
      reason: 'Shared rigor of measured geometry, form & crafted instruments',
    },
    {
      targetId: 'the-echoes-we-carry',
      weight: 7,
      reason: 'Quiet reflection on physical spaces & things built to endure',
    },
    {
      targetId: 'mediterranean-harvest',
      weight: 6,
      reason: 'Celebrates vernacular stonework, mills & tactile material craft',
    },
  ],
  'ferns-of-the-ancient-wood': [
    {
      targetId: 'mediterranean-harvest',
      weight: 10,
      reason: 'Continues from woodland botany to coastal agrarian harvests',
    },
    {
      targetId: 'celestial-navigation',
      weight: 8,
      reason: 'Pairs archival botanical plates with historical field science',
    },
    {
      targetId: 'silent-tides',
      weight: 6,
      reason: 'Rooted in the quiet observation of the North Atlantic coast',
    },
  ],
  'mediterranean-harvest': [
    {
      targetId: 'ferns-of-the-ancient-wood',
      weight: 10,
      reason: 'Field naturalism & botanical detail for lovers of agrarian craft',
    },
    {
      targetId: 'the-echoes-we-carry',
      weight: 8,
      reason: 'Intimate essays on family kitchens, memory & sensory detail',
    },
    {
      targetId: 'silent-tides',
      weight: 6,
      reason: 'Coastal storytelling with deep reverence for place & season',
    },
  ],
  'the-echoes-we-carry': [
    {
      targetId: 'silent-tides',
      weight: 10,
      reason: 'Parallel inquiry into vanished voices, letters & remembrance',
    },
    {
      targetId: 'mediterranean-harvest',
      weight: 8,
      reason: 'Linger-worthy prose celebrating memory & everyday ritual',
    },
    {
      targetId: 'brutal-architectures',
      weight: 6,
      reason: 'Thoughtful companion on permanence, quiet spaces & craft',
    },
  ],
  'celestial-navigation': [
    {
      targetId: 'silent-tides',
      weight: 10,
      reason: 'Follows maritime chart rooms into literary coastal fiction',
    },
    {
      targetId: 'brutal-architectures',
      weight: 8,
      reason: 'Appeals to collectors of precision plates, diagrams & form',
    },
    {
      targetId: 'ferns-of-the-ancient-wood',
      weight: 7,
      reason: 'Illustrated natural history with archival engraving rigor',
    },
  ],
};

export function formatLabel(fmt: BookFormat): string {
  if (fmt === 'ebook') return 'E-Book';
  return fmt === 'hardcover' ? 'Hardcover' : 'Paperback';
}

export function extractPurchaseSummaries(orders: OrderRecord[]): {
  summaries: PurchasedBookSummary[];
  purchasedIds: Set<string>;
  preferredFormat: BookFormat;
} {
  const activeOrders = [...orders]
    .filter((o) => o.status !== 'Cancelled')
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  const byBook = new Map<string, PurchasedBookSummary>();
  const formatCounts: Record<BookFormat, number> = {
    hardcover: 0,
    paperback: 0,
    ebook: 0,
  };

  for (const order of activeOrders) {
    for (const item of order.items) {
      const qty = Math.max(1, item.quantity || 1);
      formatCounts[item.format] = (formatCounts[item.format] || 0) + qty;

      const existing = byBook.get(item.bookId);
      const catalogBook = getBookById(item.bookId);
      if (existing) {
        existing.totalQuantity += qty;
        if (order.createdAtMs > existing.lastPurchasedMs) {
          existing.lastPurchasedMs = order.createdAtMs;
          existing.format = item.format;
        }
      } else {
        byBook.set(item.bookId, {
          bookId: item.bookId,
          title: catalogBook?.title || item.title,
          author: catalogBook?.author || item.author,
          category: catalogBook?.category,
          format: item.format,
          totalQuantity: qty,
          lastPurchasedMs: order.createdAtMs,
        });
      }
    }
  }

  let preferredFormat: BookFormat = 'hardcover';
  let topCount = -1;
  for (const fmt of ['hardcover', 'paperback', 'ebook'] as BookFormat[]) {
    if (formatCounts[fmt] > topCount && formatCounts[fmt] > 0) {
      topCount = formatCounts[fmt];
      preferredFormat = fmt;
    }
  }

  const summaries = Array.from(byBook.values()).sort(
    (a, b) => b.lastPurchasedMs - a.lastPurchasedMs
  );

  return {
    summaries,
    purchasedIds: new Set(byBook.keys()),
    preferredFormat,
  };
}

export function getPurchaseRecommendations(params: {
  orders: OrderRecord[];
  wishlist: WishlistItem[];
  recentlyViewedIds: string[];
  favoriteCategories: BookCategory[];
  focusPurchaseBookId?: string | null;
  limit?: number;
}): PurchaseRecommendationResult {
  const {
    orders,
    wishlist,
    recentlyViewedIds,
    favoriteCategories,
    focusPurchaseBookId = null,
    limit = 3,
  } = params;

  const { summaries, purchasedIds, preferredFormat } = extractPurchaseSummaries(orders);
  const hasPurchaseHistory = summaries.length > 0;

  const wishlistCategories = wishlist
    .map((w) => getBookById(w.bookId)?.category)
    .filter((c): c is BookCategory => Boolean(c));
  const recentCategories = recentlyViewedIds
    .map((id) => getBookById(id)?.category)
    .filter((c): c is BookCategory => Boolean(c));

  const focusSummaries =
    focusPurchaseBookId && summaries.some((s) => s.bookId === focusPurchaseBookId)
      ? summaries.filter((s) => s.bookId === focusPurchaseBookId)
      : summaries;

  const unpurchasedPool = BOOKS.filter((b) => !purchasedIds.has(b.id));
  const candidatePool =
    unpurchasedPool.length >= limit
      ? unpurchasedPool
      : BOOKS.filter((b) => b.id !== focusPurchaseBookId);

  const scored: PurchaseRecommendation[] = candidatePool.map((book) => {
    let score = 0;
    let bestPurchaseScore = -1;
    let matchedPurchaseTitle: string | null = null;
    let bestAffinityReason: string | null = null;

    if (hasPurchaseHistory) {
      focusSummaries.forEach((purchase, idx) => {
        const recencyBoost = Math.max(1, 3 - idx * 0.5);
        const qtyBoost = Math.min(1.5, 1 + (purchase.totalQuantity - 1) * 0.25);
        let pairScore = 0;
        let pairReason: string | null = null;

        if (purchase.category && purchase.category === book.category) {
          pairScore += 12 * recencyBoost * qtyBoost;
          pairReason = `Same subject (${book.category}) as ${purchase.title}`;
        }

        const affinity = BOOK_AFFINITIES[purchase.bookId]?.find((a) => a.targetId === book.id);
        if (affinity) {
          pairScore += affinity.weight * recencyBoost * qtyBoost;
          pairReason = affinity.reason;
        }

        if (pairScore > bestPurchaseScore && pairReason) {
          bestPurchaseScore = pairScore;
          matchedPurchaseTitle = purchase.title;
          bestAffinityReason = pairReason;
        }
        score += pairScore;
      });
    }

    if (favoriteCategories.includes(book.category)) score += 4;
    if (wishlistCategories.includes(book.category)) score += 3;
    if (recentCategories.includes(book.category)) score += 2;
    if (book.featured) score += 1.5;
    if (book.trending) score += 1;
    if (purchasedIds.has(book.id)) score -= 50;
    if (wishlist.some((w) => w.bookId === book.id)) score -= 0.5;

    let reason = 'Curated from the Alder & Folio catalog';
    if (hasPurchaseHistory) {
      if (matchedPurchaseTitle && bestAffinityReason) {
        reason = `Because you bought ${matchedPurchaseTitle} · ${bestAffinityReason}`;
      } else if (summaries[0]) {
        matchedPurchaseTitle = summaries[0].title;
        reason = `Curated companion to ${summaries[0].title}`;
      }
    } else if (favoriteCategories.includes(book.category)) {
      reason = `Matches your ${book.category} reading interest`;
    } else if (wishlistCategories.includes(book.category)) {
      reason = `Pairs with your saved ${book.category} edition`;
    } else if (recentCategories.includes(book.category)) {
      reason = `From your recent ${book.category} browsing`;
    }

    return {
      book,
      reason,
      matchedPurchaseTitle,
      recommendedFormat: preferredFormat,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);

  return {
    recommendations: scored.slice(0, limit),
    hasPurchaseHistory,
    purchasedSummaries: summaries,
    preferredFormat,
  };
}

export function getProductPairings(
  currentBook: Book,
  orders: OrderRecord[],
  cart: CartItem[],
  limit = 3
): PurchaseRecommendation[] {
  const { summaries, purchasedIds, preferredFormat } = extractPurchaseSummaries(orders);
  const cartIds = new Set(cart.map((c) => c.bookId));

  const candidates = BOOKS.filter((b) => b.id !== currentBook.id);
  const scored: PurchaseRecommendation[] = candidates.map((candidate) => {
    let score = 0;
    let reason = `Pairs well with ${currentBook.title}`;
    let matchedPurchaseTitle: string | null = null;

    const directAffinity = BOOK_AFFINITIES[currentBook.id]?.find(
      (a) => a.targetId === candidate.id
    );
    if (directAffinity) {
      score += directAffinity.weight;
      reason = directAffinity.reason;
    }

    for (const purchase of summaries) {
      const purchaseAffinity = BOOK_AFFINITIES[purchase.bookId]?.find(
        (a) => a.targetId === candidate.id
      );
      if (purchaseAffinity) {
        score += purchaseAffinity.weight * 0.6;
        if (!directAffinity) {
          reason = `Because you bought ${purchase.title}`;
        }
        matchedPurchaseTitle = purchase.title;
      }
    }

    if (purchasedIds.has(candidate.id)) score -= 30;
    if (cartIds.has(candidate.id)) score -= 12;
    if (candidate.featured) score += 1;

    return {
      book: candidate,
      reason,
      matchedPurchaseTitle,
      recommendedFormat: preferredFormat,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}

export function getCartUpsells(
  cart: CartItem[],
  orders: OrderRecord[],
  limit = 2
): PurchaseRecommendation[] {
  const { summaries, purchasedIds, preferredFormat } = extractPurchaseSummaries(orders);
  const cartIds = new Set(cart.map((c) => c.bookId));

  const pool = BOOKS.filter((b) => !cartIds.has(b.id) && !purchasedIds.has(b.id));
  const candidates = pool.length >= limit ? pool : BOOKS.filter((b) => !cartIds.has(b.id));

  const scored: PurchaseRecommendation[] = candidates.map((candidate) => {
    let score = candidate.featured ? 1 : 0;
    let reason = `${candidate.category} · ${formatLabel(preferredFormat)}`;
    let matchedPurchaseTitle: string | null = null;

    for (const item of cart) {
      const link = BOOK_AFFINITIES[item.bookId]?.find((a) => a.targetId === candidate.id);
      if (link) {
        score += link.weight;
        const bagBook = getBookById(item.bookId);
        if (bagBook) {
          reason = `Pairs with ${bagBook.title}`;
        }
      }
    }

    for (const purchase of summaries) {
      const link = BOOK_AFFINITIES[purchase.bookId]?.find((a) => a.targetId === candidate.id);
      if (link) {
        score += link.weight * 0.8;
        matchedPurchaseTitle = purchase.title;
        if (cart.length === 0 || score === link.weight * 0.8 + (candidate.featured ? 1 : 0)) {
          reason = `Based on ${purchase.title}`;
        }
      }
    }

    return {
      book: candidate,
      reason,
      matchedPurchaseTitle,
      recommendedFormat: cart[0]?.format || preferredFormat,
      score,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit);
}
