import type { Request, Response } from 'express';
import {
  isServiceAccountConfigured,
  listSignedUsers,
  verifyBearerFirebaseUser,
} from '../auth/firebaseAdmin.ts';
import { SERVER_CATALOG, syncRuntimeServerCatalog } from '../services/catalog.ts';
import { convertPdfToEpub } from '../services/converter.ts';
import { isEmailProviderConfigured } from '../services/emailService.ts';
import {
  deleteNewsletterSubscriber,
  getAllOrdersForAdmin,
  getNewsletterStats,
  listNewsletterSubscribers,
  updateNewsletterSubscriberStatus,
} from '../services/ledger.ts';
import { cacheDelete, cacheGetJson, cacheSetJson } from '../services/redisCache.ts';
import {
  BOOK_PRICE_STEP_KES,
  isValidBookPriceBand,
  MAX_ALGORITHMIC_DISCOUNT_PERCENT,
  MAX_BOOK_PRICE_KES,
  MIN_BOOK_PRICE_KES,
} from '../services/pricingEngine.ts';
import {
  createAdminBook,
  createAdminCategory,
  createAdminOffer,
  deleteAdminBook,
  deleteAdminCategory,
  deleteAdminOffer,
  isSupabaseConfigured,
  listAdminBooks,
  listAdminCategories,
  listAdminOffers,
  listBehaviorEvents,
  recordBehaviorEvent,
  slugify,
  updateAdminBook,
  updateAdminOffer,
  uploadFileToSupabaseBucket,
  type AdminBookRecord,
  type AdminOfferRecord,
} from '../services/supabase.ts';

export async function getAdminOverview(_req: Request, res: Response): Promise<void> {
  try {
    const [books, categories, offers, firebaseUsers, recentEvents] = await Promise.all([
      listAdminBooks(),
      listAdminCategories(),
      listAdminOffers(),
      listSignedUsers(200),
      listBehaviorEvents(200),
    ]);

    const orders = getAllOrdersForAdmin(200);
    const newsletterSubscribers = listNewsletterSubscribers(500).map((sub) => ({
      id: sub.id,
      email: sub.email,
      status: sub.status,
      source: sub.source,
      userId: sub.userId,
      subscribedAt: sub.subscribedAt,
      unsubscribedAt: sub.unsubscribedAt,
      createdAt: sub.createdAt,
      updatedAt: sub.updatedAt,
    }));
    const newsletterStats = getNewsletterStats();
    const paidOrders = orders.filter((o) => o.status === 'PAID');
    const pendingOrders = orders.filter((o) => o.status === 'PENDING');
    const totalRevenueKes = paidOrders.reduce((sum, o) => sum + Number(o.baseSubtotalKes || 0), 0);

    // Derive additional user entries from orders/events if Firebase Service Account isn't set
    const userMap = new Map(firebaseUsers.map((u) => [u.uid, u]));
    for (const order of orders) {
      if (!userMap.has(order.userId)) {
        userMap.set(order.userId, {
          uid: order.userId,
          email: order.customerEmail,
          displayName: order.customerName || 'Reader',
          photoURL: '',
          emailVerified: true,
          disabled: false,
          createdAt: order.createdAt,
          lastSignInAt: order.createdAt,
        });
      }
    }

    const eventBreakdown: Record<string, number> = {};
    const bookViewCounts: Record<string, { bookId: string; title: string; count: number }> = {};
    for (const ev of recentEvents) {
      eventBreakdown[ev.event_type] = (eventBreakdown[ev.event_type] || 0) + 1;
      if (ev.event_type === 'book_view' && ev.book_id) {
        const current = bookViewCounts[ev.book_id] || {
          bookId: ev.book_id,
          title: ev.book_title || ev.book_id,
          count: 0,
        };
        current.count += 1;
        bookViewCounts[ev.book_id] = current;
      }
    }

    const topViewedBooks = Object.values(bookViewCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    res.json({
      supabaseConfigured: isSupabaseConfigured(),
      serviceAccountConfigured: isServiceAccountConfigured(),
      emailProviderConfigured: isEmailProviderConfigured(),
      metrics: {
        totalRevenueKes,
        totalOrders: orders.length,
        paidOrders: paidOrders.length,
        pendingOrders: pendingOrders.length,
        totalUsers: userMap.size,
        totalBooks: books.length,
        totalCategories: categories.length,
        activeOffers: offers.filter((o) => o.active).length,
        newsletterSubscribers: newsletterStats.subscribed,
      },
      books,
      categories,
      offers,
      orders,
      users: Array.from(userMap.values()),
      newsletterSubscribers,
      newsletterStats,
      behavior: {
        totalEvents: recentEvents.length,
        eventBreakdown,
        topViewedBooks,
        recentEvents: recentEvents.slice(0, 50),
      },
    });
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load admin overview.',
    });
  }
}

export async function addBook(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as Record<string, unknown>;
    const title = String(body?.title || '').trim();
    const author = String(body?.author || '').trim();
    const category = String(body?.category || 'General').trim();
    if (!title || !author) {
      res.status(400).json({ error: 'Book title and author are required.' });
      return;
    }
    const rawPrice = Number(body.kes_price ?? body.epub_kes_price ?? body.pdf_kes_price ?? 85);
    if (!isValidBookPriceBand(rawPrice)) {
      res.status(400).json({
        error: `Book price must be between KES ${MIN_BOOK_PRICE_KES} and KES ${MAX_BOOK_PRICE_KES} and divisible by ${BOOK_PRICE_STEP_KES}.`,
      });
      return;
    }
    const unifiedPrice = rawPrice;
    const created = await createAdminBook({
      title,
      subtitle: typeof body.subtitle === 'string' ? body.subtitle : '',
      author,
      category,
      published_year: Number(body.published_year || new Date().getFullYear()),
      publisher: typeof body.publisher === 'string' ? body.publisher : 'MeLibrary Press',
      pages: Number(body.pages || 200),
      language: typeof body.language === 'string' ? body.language : 'English',
      cover_image: typeof body.cover_image === 'string' ? body.cover_image : '',
      description: typeof body.description === 'string' ? body.description : '',
      epub_kes_price: unifiedPrice,
      epub_isbn: typeof body.epub_isbn === 'string' ? body.epub_isbn : '',
      epub_storage_path: typeof body.epub_storage_path === 'string' ? body.epub_storage_path : '',
      epub_file_size: typeof body.epub_file_size === 'string' ? body.epub_file_size : '',
      pdf_kes_price: unifiedPrice,
      pdf_isbn: typeof body.pdf_isbn === 'string' ? body.pdf_isbn : '',
      pdf_storage_path: typeof body.pdf_storage_path === 'string' ? body.pdf_storage_path : '',
      pdf_file_size: typeof body.pdf_file_size === 'string' ? body.pdf_file_size : '',
      featured: Boolean(body.featured),
      trending: Boolean(body.trending),
      new_arrival: body.new_arrival !== undefined ? Boolean(body.new_arrival) : true,
    });
    const books = await listAdminBooks();
    const offers = await listAdminOffers();
    syncRuntimeServerCatalog(books, offers);
    await cacheDelete('catalog:public:v1');
    res.status(201).json({ book: created });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to create book.',
    });
  }
}

export async function editBook(req: Request, res: Response): Promise<void> {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Book ID is required.' });
      return;
    }
    const rawBody = { ...(req.body as Record<string, unknown>) };
    if (rawBody.kes_price !== undefined) {
      const unified = Number(rawBody.kes_price);
      if (!isValidBookPriceBand(unified)) {
        res.status(400).json({
          error: `Book price must be between KES ${MIN_BOOK_PRICE_KES} and KES ${MAX_BOOK_PRICE_KES} and divisible by ${BOOK_PRICE_STEP_KES}.`,
        });
        return;
      }
      rawBody.epub_kes_price = unified;
      rawBody.pdf_kes_price = unified;
    }
    const updated = await updateAdminBook(id, rawBody);
    if (!updated) {
      res.status(404).json({ error: 'Book not found.' });
      return;
    }
    const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
    syncRuntimeServerCatalog(books, offers);
    await cacheDelete('catalog:public:v1');
    res.json({ book: updated });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update book.',
    });
  }
}

export async function uploadBookAsset(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      kind?: 'cover' | 'epub' | 'pdf';
      bookSlug?: string;
      title?: string;
      author?: string;
      description?: string;
      isbn?: string;
      filename?: string;
      contentType?: string;
      base64Data?: string;
    };

    const kind = body?.kind;
    if (kind !== 'cover' && kind !== 'epub' && kind !== 'pdf') {
      res.status(400).json({ error: 'kind must be "cover", "epub", or "pdf".' });
      return;
    }

    const rawBase64 = String(body?.base64Data || '').trim();
    if (!rawBase64) {
      res.status(400).json({ error: 'File content is required.' });
      return;
    }

    const cleanBase64 = rawBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.byteLength === 0) {
      res.status(400).json({ error: 'Uploaded file is empty.' });
      return;
    }

    const rawName = String(body?.filename || `${kind}-${Date.now()}`).trim();
    const ext = rawName.includes('.') ? rawName.split('.').pop()!.toLowerCase() : kind;
    const safePrefix = slugify(body?.bookSlug || rawName.replace(/\.[^.]+$/, '')) || 'book';
    const stamp = Date.now();
    const uniqueName = `${safePrefix}-${stamp}.${ext.replace(/[^a-z0-9]/g, '') || 'bin'}`;

    const bucket = kind === 'cover' ? 'book-covers' : 'book-files';
    const objectPath = kind === 'cover' ? `covers/${uniqueName}` : `editions/${kind}/${uniqueName}`;
    const defaultMime =
      kind === 'cover'
        ? 'image/jpeg'
        : kind === 'pdf'
          ? 'application/pdf'
          : 'application/epub+zip';

    const uploaded = await uploadFileToSupabaseBucket({
      bucket,
      objectPath,
      buffer,
      contentType: String(body?.contentType || defaultMime),
    });

    if (kind === 'pdf') {
      const { epubBuffer, extractedParagraphs } = convertPdfToEpub({
        pdfBuffer: buffer,
        title: String(body?.title || safePrefix),
        author: String(body?.author || 'MeLibrary Author'),
        isbn: typeof body?.isbn === 'string' ? body.isbn : undefined,
        description: typeof body?.description === 'string' ? body.description : undefined,
      });

      const epubUploaded = await uploadFileToSupabaseBucket({
        bucket: 'book-files',
        objectPath: `editions/epub/${safePrefix}-${stamp}.epub`,
        buffer: epubBuffer,
        contentType: 'application/epub+zip',
      });

      res.status(201).json({
        ...uploaded,
        pdfStoragePath: uploaded.storagePath,
        pdfFileSize: uploaded.fileSize,
        epubStoragePath: epubUploaded.storagePath,
        epubFileSize: epubUploaded.fileSize,
        convertedToEpub: true,
        extractedParagraphs,
      });
      return;
    }

    res.status(201).json(uploaded);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to upload file to storage bucket.',
    });
  }
}

export async function removeBook(req: Request, res: Response): Promise<void> {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Book ID is required.' });
      return;
    }
    await deleteAdminBook(id);
    const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
    syncRuntimeServerCatalog(books, offers);
    await cacheDelete('catalog:public:v1');
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to delete book.',
    });
  }
}

export async function addCategory(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as { name?: string; description?: string };
    const category = await createAdminCategory({
      name: String(body?.name || ''),
      description: typeof body?.description === 'string' ? body.description : '',
    });
    await cacheDelete('catalog:public:v1');
    res.status(201).json({ category });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to create category.',
    });
  }
}

export async function removeCategory(req: Request, res: Response): Promise<void> {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Category ID is required.' });
      return;
    }
    await deleteAdminCategory(id);
    await cacheDelete('catalog:public:v1');
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to delete category.',
    });
  }
}

function getOfferScopeKey(offer: {
  book_id?: string | null;
  category?: string | null;
}): string {
  const bookId = String(offer.book_id || '').trim();
  if (bookId) return `book:${bookId}`;
  const cat = String(offer.category || '').trim().toLowerCase();
  if (cat && cat !== 'all') return `cat:${cat}`;
  return 'storewide';
}

function isOfferExpired(offer: { expires_at?: string | null }): boolean {
  if (!offer.expires_at) return false;
  const ms = Date.parse(offer.expires_at);
  return Number.isFinite(ms) && ms < Date.now();
}

function deduplicateActiveOffers(offers: AdminOfferRecord[]): AdminOfferRecord[] {
  const byScope = new Map<string, AdminOfferRecord>();
  for (const offer of offers) {
    if (!offer.active || isOfferExpired(offer)) continue;
    const key = getOfferScopeKey(offer);
    const existing = byScope.get(key);
    if (!existing || offer.discount_percent > existing.discount_percent) {
      byScope.set(key, offer);
    }
  }
  return Array.from(byScope.values());
}

export async function addOffer(req: Request, res: Response): Promise<void> {
  try {
    const body = req.body as {
      title?: string;
      book_id?: string | null;
      category?: string;
      discount_percent?: number;
      promo_code?: string;
      active?: boolean;
      expires_at?: string | null;
    };
    const title = String(body?.title || '').trim();
    if (!title) {
      res.status(400).json({ error: 'Offer title is required.' });
      return;
    }
    const rawDiscount = Math.round(Number(body?.discount_percent ?? 15));
    if (!Number.isFinite(rawDiscount) || rawDiscount < 1 || rawDiscount > MAX_ALGORITHMIC_DISCOUNT_PERCENT) {
      res.status(400).json({
        error: `Offer discount must be between 1% and ${MAX_ALGORITHMIC_DISCOUNT_PERCENT}%.`,
      });
      return;
    }

    const cleanBookId = typeof body?.book_id === 'string' && body.book_id.trim() ? body.book_id.trim() : null;
    const cleanCategory = cleanBookId ? '' : typeof body?.category === 'string' ? body.category.trim() : '';
    const isActive = body?.active !== undefined ? Boolean(body.active) : true;
    const expiresAt = typeof body?.expires_at === 'string' && body.expires_at.trim() ? body.expires_at.trim() : null;

    if (expiresAt) {
      const expiresMs = Date.parse(expiresAt);
      if (!Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
        res.status(400).json({ error: 'Offer expiry date must be in the future.' });
        return;
      }
    }

    if (isActive) {
      const existingOffers = await listAdminOffers();
      const targetScope = getOfferScopeKey({ book_id: cleanBookId, category: cleanCategory });
      const duplicate = existingOffers.find(
        (o) => o.active && !isOfferExpired(o) && getOfferScopeKey(o) === targetScope
      );
      if (duplicate) {
        res.status(409).json({
          error: `An active offer ("${duplicate.title}") already applies to this target. Pause or delete it first to avoid duplicate discounts.`,
        });
        return;
      }
    }

    const offer = await createAdminOffer({
      title,
      book_id: cleanBookId,
      category: cleanCategory,
      discount_percent: rawDiscount,
      promo_code: typeof body?.promo_code === 'string' ? body.promo_code : '',
      active: isActive,
      expires_at: expiresAt,
    });
    const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
    syncRuntimeServerCatalog(books, deduplicateActiveOffers(offers));
    await cacheDelete('catalog:public:v1');
    res.status(201).json({ offer });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to create offer.',
    });
  }
}

export async function editOffer(req: Request, res: Response): Promise<void> {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Offer ID is required.' });
      return;
    }
    const patch = req.body as Partial<AdminOfferRecord>;
    if (patch.discount_percent !== undefined) {
      const rawDiscount = Math.round(Number(patch.discount_percent));
      if (!Number.isFinite(rawDiscount) || rawDiscount < 1 || rawDiscount > MAX_ALGORITHMIC_DISCOUNT_PERCENT) {
        res.status(400).json({
          error: `Offer discount must be between 1% and ${MAX_ALGORITHMIC_DISCOUNT_PERCENT}%.`,
        });
        return;
      }
      patch.discount_percent = rawDiscount;
    }

    const allBefore = await listAdminOffers();
    const target = allBefore.find((o) => o.id === id);
    if (!target) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }
    const nextActive = patch.active !== undefined ? Boolean(patch.active) : target.active;
    if (nextActive) {
      const nextScope = getOfferScopeKey({
        book_id: patch.book_id !== undefined ? patch.book_id : target.book_id,
        category: patch.category !== undefined ? patch.category : target.category,
      });
      const duplicate = allBefore.find(
        (o) => o.id !== id && o.active && !isOfferExpired(o) && getOfferScopeKey(o) === nextScope
      );
      if (duplicate) {
        res.status(409).json({
          error: `Cannot activate: "${duplicate.title}" is already active for this same target.`,
        });
        return;
      }
    }

    const offer = await updateAdminOffer(id, patch);
    if (!offer) {
      res.status(404).json({ error: 'Offer not found.' });
      return;
    }
    const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
    syncRuntimeServerCatalog(books, deduplicateActiveOffers(offers));
    await cacheDelete('catalog:public:v1');
    res.json({ offer });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to update offer.',
    });
  }
}

export async function removeOffer(req: Request, res: Response): Promise<void> {
  try {
    const id = String(req.params.id || '').trim();
    if (!id) {
      res.status(400).json({ error: 'Offer ID is required.' });
      return;
    }
    await deleteAdminOffer(id);
    const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
    syncRuntimeServerCatalog(books, deduplicateActiveOffers(offers));
    await cacheDelete('catalog:public:v1');
    res.json({ deleted: true, id });
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to delete offer.',
    });
  }
}

export async function getPublicCatalog(_req: Request, res: Response): Promise<void> {
  try {
    const cached = await cacheGetJson<{
      books: AdminBookRecord[];
      categories: unknown[];
      offers: AdminOfferRecord[];
    }>('catalog:public:v1');
    if (cached.data) {
      if (SERVER_CATALOG.length === 0 && Array.isArray(cached.data.books)) {
        syncRuntimeServerCatalog(cached.data.books, cached.data.offers || []);
      }
      res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.setHeader('X-Cache', cached.tier);
      res.json(cached.data);
      return;
    }

    const [books, categories, offers] = await Promise.all([
      listAdminBooks(),
      listAdminCategories(),
      listAdminOffers(),
    ]);
    const activeUniqueOffers = deduplicateActiveOffers(offers);
    syncRuntimeServerCatalog(books, activeUniqueOffers);
    const payload = {
      books,
      categories,
      offers: activeUniqueOffers,
    };
    await cacheSetJson('catalog:public:v1', payload, 300);
    res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    res.setHeader('X-Cache', 'MISS');
    res.json(payload);
  } catch (err) {
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Unable to load catalog.',
    });
  }
}

export async function trackBehaviorEvent(req: Request, res: Response): Promise<void> {
  try {
    const authUser = await verifyBearerFirebaseUser(req);
    const body = req.body as {
      event_type?: string;
      book_id?: string;
      book_title?: string;
      metadata?: Record<string, unknown>;
    };
    const eventType = String(body?.event_type || '').trim();
    if (!eventType) {
      res.status(400).json({ error: 'event_type is required.' });
      return;
    }
    await recordBehaviorEvent({
      user_id: authUser?.uid || 'guest',
      user_email: authUser?.email || '',
      event_type: eventType,
      book_id: typeof body?.book_id === 'string' ? body.book_id : '',
      book_title: typeof body?.book_title === 'string' ? body.book_title : '',
      metadata: body?.metadata && typeof body.metadata === 'object' ? body.metadata : {},
    });
    res.status(201).json({ recorded: true });
  } catch {
    res.status(202).json({ recorded: false });
  }
}

export function listAdminNewsletterSubscribers(req: Request, res: Response): void {
  const statusParam = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const statusFilter =
    statusParam === 'subscribed' || statusParam === 'unsubscribed' ? statusParam : undefined;
  const subscribers = listNewsletterSubscribers(1000, statusFilter).map((sub) => ({
    id: sub.id,
    email: sub.email,
    status: sub.status,
    source: sub.source,
    userId: sub.userId,
    subscribedAt: sub.subscribedAt,
    unsubscribedAt: sub.unsubscribedAt,
    createdAt: sub.createdAt,
    updatedAt: sub.updatedAt,
  }));
  res.json({
    stats: getNewsletterStats(),
    subscribers,
  });
}

export function patchAdminNewsletterSubscriber(req: Request, res: Response): void {
  const id = String(req.params.id || '').trim();
  const body = (req.body || {}) as { status?: string };
  const status = body.status === 'unsubscribed' ? 'unsubscribed' : body.status === 'subscribed' ? 'subscribed' : null;
  if (!id || !status) {
    res.status(400).json({ error: 'Valid subscriber id and status ("subscribed" or "unsubscribed") are required.' });
    return;
  }
  const updated = updateNewsletterSubscriberStatus(id, status);
  if (!updated) {
    res.status(404).json({ error: 'Subscriber not found.' });
    return;
  }
  res.json({
    subscriber: {
      id: updated.id,
      email: updated.email,
      status: updated.status,
      source: updated.source,
      userId: updated.userId,
      subscribedAt: updated.subscribedAt,
      unsubscribedAt: updated.unsubscribedAt,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    },
  });
}

export function removeAdminNewsletterSubscriber(req: Request, res: Response): void {
  const id = String(req.params.id || '').trim();
  if (!id) {
    res.status(400).json({ error: 'Subscriber id is required.' });
    return;
  }
  const deleted = deleteNewsletterSubscriber(id);
  if (!deleted) {
    res.status(404).json({ error: 'Subscriber not found.' });
    return;
  }
  res.json({ deleted: true, id });
}
