import crypto from 'node:crypto';
import process from 'node:process';

export interface AdminBookRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: string;
  category_id?: string | null;
  published_year: number;
  publisher: string;
  pages: number;
  language: string;
  cover_image: string;
  description: string;
  epub_kes_price: number;
  epub_isbn: string;
  epub_storage_path?: string;
  epub_file_size?: string;
  pdf_kes_price: number;
  pdf_isbn: string;
  pdf_storage_path?: string;
  pdf_file_size?: string;
  featured: boolean;
  trending: boolean;
  new_arrival: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminCategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string;
  created_at: string;
}

export interface AdminOfferRecord {
  id: string;
  title: string;
  book_id: string | null;
  category: string;
  category_id?: string | null;
  discount_percent: number;
  promo_code: string;
  active: boolean;
  expires_at: string | null;
  created_at: string;
}

export interface UserBehaviorEventRecord {
  id: string;
  user_id: string;
  user_email: string;
  event_type: string;
  book_id: string;
  book_title: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

function getSupabaseConfig(): { url: string; serviceKey: string } | null {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceKey) return null;
  if (serviceKey.startsWith('sb_publishable_')) {
    console.warn(
      'SUPABASE_SERVICE_ROLE_KEY is a publishable key; replace it with the Supabase secret/service_role key so backend admin writes bypass RLS.'
    );
  }
  return { url, serviceKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseConfig() !== null;
}

async function supabaseRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
    body?: unknown;
    prefer?: string;
  } = {}
): Promise<T> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }

  if (cfg.serviceKey.startsWith('sb_publishable_')) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY in backend/.env is a publishable key (sb_publishable_...). Replace it with your Supabase Secret key (sb_secret_... or legacy service_role JWT) from Supabase Dashboard -> Project Settings -> API Keys, then restart the backend.'
    );
  }

  const headers: Record<string, string> = {
    apikey: cfg.serviceKey,
    'Content-Type': 'application/json',
  };
  // Legacy service_role keys are JWTs (eyJ...); new sb_secret_ keys authenticate via apikey header
  if (cfg.serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cfg.serviceKey}`;
  }
  if (options.prefer) {
    headers.Prefer = options.prefer;
  }

  const res = await fetch(`${cfg.url}/rest/v1/${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase error (${res.status}): ${errText || res.statusText}`);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

// In-memory fallback store when Supabase keys are not yet configured
const fallbackBooks: AdminBookRecord[] = [];
const fallbackCategories: AdminCategoryRecord[] = [];
const fallbackOffers: AdminOfferRecord[] = [];
const fallbackEvents: UserBehaviorEventRecord[] = [];

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function resolveOrCreateCategoryId(categoryName: string): Promise<string | null> {
  const name = categoryName.trim();
  const slug = slugify(name);
  if (!name || !slug) return null;

  const existing = await supabaseRequest<AdminCategoryRecord[]>(
    `categories?slug=eq.${encodeURIComponent(slug)}&select=*`
  );
  if (existing.length > 0) {
    return existing[0].id;
  }
  const created = await supabaseRequest<AdminCategoryRecord[]>('categories', {
    method: 'POST',
    prefer: 'return=representation',
    body: { name, slug, description: '' },
  });
  return created[0]?.id || null;
}

// --- Books (Normalized across books, categories, and book_editions) ---
export async function listAdminBooks(): Promise<AdminBookRecord[]> {
  if (!isSupabaseConfigured()) {
    return [...fallbackBooks].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return supabaseRequest<AdminBookRecord[]>('books_catalog_view?select=*&order=created_at.desc');
}

export async function createAdminBook(
  input: Partial<AdminBookRecord> & { title: string; author: string; category: string }
): Promise<AdminBookRecord> {
  const now = new Date().toISOString();
  const slug = slugify(input.slug || input.title) || `book-${Date.now()}`;
  const id = input.id?.trim() || slug;
  const epubPrice = Math.max(0, Number(input.epub_kes_price ?? 100));
  const pdfPrice = Math.max(0, Number(input.pdf_kes_price ?? 150));

  const record: AdminBookRecord = {
    id,
    slug,
    title: input.title.trim(),
    subtitle: (input.subtitle || '').trim(),
    author: input.author.trim(),
    category: input.category.trim(),
    published_year: Number(input.published_year || new Date().getFullYear()),
    publisher: (input.publisher || 'MeLibrary Press').trim(),
    pages: Math.max(1, Number(input.pages || 200)),
    language: (input.language || 'English').trim(),
    cover_image: (input.cover_image || '').trim(),
    description: (input.description || '').trim(),
    epub_kes_price: epubPrice,
    epub_isbn: (input.epub_isbn || '').trim(),
    epub_storage_path: (input.epub_storage_path || '').trim(),
    epub_file_size: (input.epub_file_size || '').trim(),
    pdf_kes_price: pdfPrice,
    pdf_isbn: (input.pdf_isbn || '').trim(),
    pdf_storage_path: (input.pdf_storage_path || '').trim(),
    pdf_file_size: (input.pdf_file_size || '').trim(),
    featured: Boolean(input.featured),
    trending: Boolean(input.trending),
    new_arrival: input.new_arrival !== undefined ? Boolean(input.new_arrival) : true,
    created_at: now,
    updated_at: now,
  };

  if (!isSupabaseConfigured()) {
    fallbackBooks.unshift(record);
    return record;
  }

  const categoryId = await resolveOrCreateCategoryId(record.category);
  await supabaseRequest('books', {
    method: 'POST',
    prefer: 'return=minimal',
    body: {
      id: record.id,
      slug: record.slug,
      title: record.title,
      subtitle: record.subtitle,
      author: record.author,
      category_id: categoryId,
      published_year: record.published_year,
      publisher: record.publisher,
      pages: record.pages,
      language: record.language,
      cover_image: record.cover_image,
      description: record.description,
      featured: record.featured,
      trending: record.trending,
      new_arrival: record.new_arrival,
    },
  });

  await supabaseRequest('book_editions?on_conflict=book_id,format', {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: [
      {
        book_id: record.id,
        format: 'epub',
        kes_price: record.epub_kes_price,
        isbn: record.epub_isbn,
        storage_path: record.epub_storage_path || '',
        file_size: record.epub_file_size || '',
      },
      {
        book_id: record.id,
        format: 'pdf',
        kes_price: record.pdf_kes_price,
        isbn: record.pdf_isbn,
        storage_path: record.pdf_storage_path || '',
        file_size: record.pdf_file_size || '',
      },
    ],
  });

  const rows = await supabaseRequest<AdminBookRecord[]>(
    `books_catalog_view?id=eq.${encodeURIComponent(record.id)}`
  );
  return rows[0] || record;
}

export async function updateAdminBook(
  id: string,
  updates: Partial<AdminBookRecord>
): Promise<AdminBookRecord | null> {
  if (!isSupabaseConfigured()) {
    const idx = fallbackBooks.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    fallbackBooks[idx] = {
      ...fallbackBooks[idx],
      ...updates,
      updated_at: new Date().toISOString(),
    };
    return fallbackBooks[idx];
  }

  const bookPatch: Record<string, unknown> = {};
  if (typeof updates.title === 'string') bookPatch.title = updates.title.trim();
  if (typeof updates.subtitle === 'string') bookPatch.subtitle = updates.subtitle.trim();
  if (typeof updates.author === 'string') bookPatch.author = updates.author.trim();
  if (typeof updates.category === 'string' && updates.category.trim()) {
    bookPatch.category_id = await resolveOrCreateCategoryId(updates.category);
  }
  if (updates.published_year !== undefined) bookPatch.published_year = Number(updates.published_year);
  if (typeof updates.publisher === 'string') bookPatch.publisher = updates.publisher.trim();
  if (updates.pages !== undefined) bookPatch.pages = Math.max(1, Number(updates.pages));
  if (typeof updates.language === 'string') bookPatch.language = updates.language.trim();
  if (typeof updates.cover_image === 'string') bookPatch.cover_image = updates.cover_image.trim();
  if (typeof updates.description === 'string') bookPatch.description = updates.description.trim();
  if (updates.featured !== undefined) bookPatch.featured = Boolean(updates.featured);
  if (updates.trending !== undefined) bookPatch.trending = Boolean(updates.trending);
  if (updates.new_arrival !== undefined) bookPatch.new_arrival = Boolean(updates.new_arrival);

  if (Object.keys(bookPatch).length > 0) {
    await supabaseRequest(`books?id=eq.${encodeURIComponent(id)}`, {
      method: 'PATCH',
      prefer: 'return=minimal',
      body: bookPatch,
    });
  }

  const editionUpserts: Record<string, unknown>[] = [];
  if (
    updates.epub_kes_price !== undefined ||
    updates.epub_isbn !== undefined ||
    updates.epub_storage_path !== undefined ||
    updates.epub_file_size !== undefined
  ) {
    editionUpserts.push({
      book_id: id,
      format: 'epub',
      ...(updates.epub_kes_price !== undefined
        ? { kes_price: Math.max(0, Number(updates.epub_kes_price)) }
        : {}),
      ...(updates.epub_isbn !== undefined ? { isbn: String(updates.epub_isbn).trim() } : {}),
      ...(updates.epub_storage_path !== undefined
        ? { storage_path: String(updates.epub_storage_path).trim() }
        : {}),
      ...(updates.epub_file_size !== undefined
        ? { file_size: String(updates.epub_file_size).trim() }
        : {}),
    });
  }
  if (
    updates.pdf_kes_price !== undefined ||
    updates.pdf_isbn !== undefined ||
    updates.pdf_storage_path !== undefined ||
    updates.pdf_file_size !== undefined
  ) {
    editionUpserts.push({
      book_id: id,
      format: 'pdf',
      ...(updates.pdf_kes_price !== undefined
        ? { kes_price: Math.max(0, Number(updates.pdf_kes_price)) }
        : {}),
      ...(updates.pdf_isbn !== undefined ? { isbn: String(updates.pdf_isbn).trim() } : {}),
      ...(updates.pdf_storage_path !== undefined
        ? { storage_path: String(updates.pdf_storage_path).trim() }
        : {}),
      ...(updates.pdf_file_size !== undefined
        ? { file_size: String(updates.pdf_file_size).trim() }
        : {}),
    });
  }
  if (editionUpserts.length > 0) {
    await supabaseRequest('book_editions?on_conflict=book_id,format', {
      method: 'POST',
      prefer: 'resolution=merge-duplicates,return=minimal',
      body: editionUpserts,
    });
  }

  const rows = await supabaseRequest<AdminBookRecord[]>(
    `books_catalog_view?id=eq.${encodeURIComponent(id)}`
  );
  return rows[0] || null;
}

export async function deleteAdminBook(id: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    const idx = fallbackBooks.findIndex((b) => b.id === id);
    if (idx !== -1) fallbackBooks.splice(idx, 1);
    return;
  }
  await supabaseRequest<void>(`books?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Categories ---
export async function listAdminCategories(): Promise<AdminCategoryRecord[]> {
  if (!isSupabaseConfigured()) {
    return [...fallbackCategories].sort((a, b) => a.name.localeCompare(b.name));
  }
  return supabaseRequest<AdminCategoryRecord[]>('categories?select=*&order=name.asc');
}

export async function createAdminCategory(input: {
  name: string;
  description?: string;
}): Promise<AdminCategoryRecord> {
  const name = input.name.trim();
  const slug = slugify(name);
  if (!name || !slug) {
    throw new Error('Category name is required.');
  }

  const record: AdminCategoryRecord = {
    id: crypto.randomUUID(),
    name,
    slug,
    description: (input.description || '').trim(),
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured()) {
    if (fallbackCategories.some((c) => c.slug === slug)) {
      throw new Error(`Category "${name}" already exists.`);
    }
    fallbackCategories.push(record);
    return record;
  }

  const rows = await supabaseRequest<AdminCategoryRecord[]>('categories', {
    method: 'POST',
    prefer: 'return=representation',
    body: {
      name: record.name,
      slug: record.slug,
      description: record.description,
    },
  });
  return rows[0] || record;
}

export async function deleteAdminCategory(id: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    const idx = fallbackCategories.findIndex((c) => c.id === id);
    if (idx !== -1) fallbackCategories.splice(idx, 1);
    return;
  }
  await supabaseRequest<void>(`categories?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- Offers ---
export async function listAdminOffers(): Promise<AdminOfferRecord[]> {
  if (!isSupabaseConfigured()) {
    return [...fallbackOffers].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const rows = await supabaseRequest<
    (Omit<AdminOfferRecord, 'category'> & { categories?: { name?: string } | null })[]
  >('offers?select=*,categories(name)&order=created_at.desc');

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    book_id: row.book_id,
    category: row.categories?.name || '',
    category_id: row.category_id,
    discount_percent: row.discount_percent,
    promo_code: row.promo_code,
    active: row.active,
    expires_at: row.expires_at,
    created_at: row.created_at,
  }));
}

export async function createAdminOffer(input: {
  title: string;
  book_id?: string | null;
  category?: string;
  discount_percent: number;
  promo_code?: string;
  active?: boolean;
  expires_at?: string | null;
}): Promise<AdminOfferRecord> {
  const discount = Math.min(30, Math.max(1, Math.round(Number(input.discount_percent || 10))));
  const cleanBookId = input.book_id?.trim() || null;
  const cleanCategory = cleanBookId ? '' : (input.category || '').trim();
  const record: AdminOfferRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    book_id: cleanBookId,
    category: cleanCategory,
    discount_percent: discount,
    promo_code: (input.promo_code || '').trim().toUpperCase(),
    active: input.active !== undefined ? Boolean(input.active) : true,
    expires_at: input.expires_at ? input.expires_at.trim() : null,
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured()) {
    fallbackOffers.unshift(record);
    return record;
  }

  const categoryId = record.category ? await resolveOrCreateCategoryId(record.category) : null;
  const rows = await supabaseRequest<AdminOfferRecord[]>('offers', {
    method: 'POST',
    prefer: 'return=representation',
    body: {
      title: record.title,
      book_id: record.book_id,
      category_id: categoryId,
      discount_percent: record.discount_percent,
      promo_code: record.promo_code,
      active: record.active,
      expires_at: record.expires_at,
    },
  });
  return { ...(rows[0] || record), category: record.category };
}

export async function updateAdminOffer(
  id: string,
  updates: Partial<AdminOfferRecord>
): Promise<AdminOfferRecord | null> {
  const patch: Record<string, unknown> = { ...updates };
  delete patch.id;
  delete patch.created_at;
  if (patch.discount_percent !== undefined) {
    patch.discount_percent = Math.min(
      30,
      Math.max(1, Math.round(Number(patch.discount_percent || 10)))
    );
  }
  const categoryName = typeof updates.category === 'string' ? updates.category.trim() : undefined;
  delete patch.category;

  if (!isSupabaseConfigured()) {
    const idx = fallbackOffers.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    fallbackOffers[idx] = {
      ...fallbackOffers[idx],
      ...updates,
      ...(patch.discount_percent !== undefined
        ? { discount_percent: Number(patch.discount_percent) }
        : {}),
    };
    return fallbackOffers[idx];
  }

  if (categoryName !== undefined) {
    patch.category_id = categoryName ? await resolveOrCreateCategoryId(categoryName) : null;
  }

  const rows = await supabaseRequest<AdminOfferRecord[]>(
    `offers?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      prefer: 'return=representation',
      body: patch,
    }
  );
  return rows[0] || null;
}

export async function deleteAdminOffer(id: string): Promise<void> {
  if (!isSupabaseConfigured()) {
    const idx = fallbackOffers.findIndex((o) => o.id === id);
    if (idx !== -1) fallbackOffers.splice(idx, 1);
    return;
  }
  await supabaseRequest<void>(`offers?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

// --- User Behavior Events ---
export async function recordBehaviorEvent(input: {
  user_id?: string;
  user_email?: string;
  event_type: string;
  book_id?: string;
  book_title?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const record: UserBehaviorEventRecord = {
    id: crypto.randomUUID(),
    user_id: (input.user_id || 'guest').trim().slice(0, 128),
    user_email: (input.user_email || '').trim().slice(0, 254),
    event_type: input.event_type.trim().slice(0, 64),
    book_id: (input.book_id || '').trim().slice(0, 128),
    book_title: (input.book_title || '').trim().slice(0, 200),
    metadata: input.metadata || {},
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured()) {
    fallbackEvents.unshift(record);
    if (fallbackEvents.length > 500) fallbackEvents.pop();
    return;
  }

  await supabaseRequest<void>('user_events', {
    method: 'POST',
    body: {
      user_uid: null,
      user_email: record.user_email,
      event_type: record.event_type,
      book_id: record.book_id || null,
      book_title: record.book_title,
      metadata: { ...record.metadata, raw_user_id: record.user_id },
    },
  });
}

export async function listBehaviorEvents(limit = 150): Promise<UserBehaviorEventRecord[]> {
  if (!isSupabaseConfigured()) {
    return fallbackEvents.slice(0, limit);
  }
  const rows = await supabaseRequest<
    (Omit<UserBehaviorEventRecord, 'user_id'> & {
      user_uid?: string | null;
      metadata?: { raw_user_id?: string };
    })[]
  >(`user_events?select=*&order=created_at.desc&limit=${Math.min(500, Math.max(1, limit))}`);

  return rows.map((row) => ({
    id: row.id,
    user_id: row.user_uid || row.metadata?.raw_user_id || 'guest',
    user_email: row.user_email,
    event_type: row.event_type,
    book_id: row.book_id || '',
    book_title: row.book_title,
    metadata: row.metadata || {},
    created_at: row.created_at,
  }));
}

// --- Supabase Storage Buckets (book-covers & book-files) ---
function formatFileSizeLabel(byteLength: number): string {
  if (byteLength >= 1024 * 1024) {
    return `${(byteLength / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(byteLength / 1024))} KB`;
}

export async function uploadFileToSupabaseBucket(params: {
  bucket: 'book-covers' | 'book-files';
  objectPath: string;
  buffer: Buffer;
  contentType: string;
}): Promise<{ publicUrl: string | null; storagePath: string; fileSize: string }> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error(
      'Supabase is not configured. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in backend/.env.'
    );
  }
  if (cfg.serviceKey.startsWith('sb_publishable_')) {
    throw new Error(
      'SUPABASE_SERVICE_ROLE_KEY in backend/.env is a publishable key (sb_publishable_...). Replace it with your Supabase Secret key.'
    );
  }

  const encodedPath = params.objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const headers: Record<string, string> = {
    apikey: cfg.serviceKey,
    'Content-Type': params.contentType || 'application/octet-stream',
    'x-upsert': 'true',
  };
  if (cfg.serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cfg.serviceKey}`;
  }

  const res = await fetch(`${cfg.url}/storage/v1/object/${params.bucket}/${encodedPath}`, {
    method: 'POST',
    headers,
    body: new Uint8Array(params.buffer),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Supabase Storage upload failed (${res.status}): ${errText || res.statusText}`);
  }

  const publicUrl =
    params.bucket === 'book-covers'
      ? `${cfg.url}/storage/v1/object/public/${params.bucket}/${encodedPath}`
      : null;

  return {
    publicUrl,
    storagePath: params.objectPath,
    fileSize: formatFileSizeLabel(params.buffer.byteLength),
  };
}

export async function downloadFileFromSupabaseBucket(params: {
  bucket: 'book-files' | 'book-covers';
  objectPath: string;
}): Promise<Buffer> {
  const cfg = getSupabaseConfig();
  if (!cfg) {
    throw new Error('SUPABASE_NOT_CONFIGURED');
  }
  const encodedPath = params.objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');

  const headers: Record<string, string> = {
    apikey: cfg.serviceKey,
  };
  if (cfg.serviceKey.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${cfg.serviceKey}`;
  }

  const res = await fetch(`${cfg.url}/storage/v1/object/${params.bucket}/${encodedPath}`, {
    method: 'GET',
    headers,
  });
  if (!res.ok) {
    throw new Error(`Unable to fetch file from storage (${res.status}).`);
  }
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

export async function getBookEditionStorageInfo(
  bookId: string,
  format: 'epub' | 'pdf'
): Promise<{ storagePath: string; title: string } | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const rows = await supabaseRequest<
      {
        title: string;
        epub_storage_path?: string;
        pdf_storage_path?: string;
      }[]
    >(`books_catalog_view?id=eq.${encodeURIComponent(bookId)}&select=title,epub_storage_path,pdf_storage_path`);
    const row = rows[0];
    if (!row) return null;
    const storagePath =
      format === 'pdf' ? row.pdf_storage_path || '' : row.epub_storage_path || '';
    if (!storagePath) return null;
    return { storagePath, title: row.title || bookId };
  } catch {
    return null;
  }
}
