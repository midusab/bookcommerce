import crypto from 'node:crypto';
import process from 'node:process';

export interface AdminBookRecord {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: string;
  published_year: number;
  publisher: string;
  pages: number;
  language: string;
  cover_image: string;
  description: string;
  epub_kes_price: number;
  epub_isbn: string;
  pdf_kes_price: number;
  pdf_isbn: string;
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

  const headers: Record<string, string> = {
    apikey: cfg.serviceKey,
    Authorization: `Bearer ${cfg.serviceKey}`,
    'Content-Type': 'application/json',
  };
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

// --- Books ---
export async function listAdminBooks(): Promise<AdminBookRecord[]> {
  if (!isSupabaseConfigured()) {
    return [...fallbackBooks].sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  return supabaseRequest<AdminBookRecord[]>('books?select=*&order=created_at.desc');
}

export async function createAdminBook(
  input: Partial<AdminBookRecord> & { title: string; author: string; category: string }
): Promise<AdminBookRecord> {
  const now = new Date().toISOString();
  const slug = slugify(input.slug || input.title) || `book-${Date.now()}`;
  const record: AdminBookRecord = {
    id: input.id?.trim() || slug,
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
    epub_kes_price: Math.max(0, Number(input.epub_kes_price ?? 100)),
    epub_isbn: (input.epub_isbn || '').trim(),
    pdf_kes_price: Math.max(0, Number(input.pdf_kes_price ?? 150)),
    pdf_isbn: (input.pdf_isbn || '').trim(),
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

  const rows = await supabaseRequest<AdminBookRecord[]>('books', {
    method: 'POST',
    prefer: 'return=representation',
    body: record,
  });
  return rows[0] || record;
}

export async function updateAdminBook(
  id: string,
  updates: Partial<AdminBookRecord>
): Promise<AdminBookRecord | null> {
  const patch: Partial<AdminBookRecord> = {
    ...updates,
    updated_at: new Date().toISOString(),
  };
  delete patch.id;
  delete patch.created_at;

  if (!isSupabaseConfigured()) {
    const idx = fallbackBooks.findIndex((b) => b.id === id);
    if (idx === -1) return null;
    fallbackBooks[idx] = { ...fallbackBooks[idx], ...patch };
    return fallbackBooks[idx];
  }

  const rows = await supabaseRequest<AdminBookRecord[]>(
    `books?id=eq.${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      prefer: 'return=representation',
      body: patch,
    }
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
  return supabaseRequest<AdminOfferRecord[]>('offers?select=*&order=created_at.desc');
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
  const discount = Math.min(95, Math.max(1, Math.round(Number(input.discount_percent || 10))));
  const record: AdminOfferRecord = {
    id: crypto.randomUUID(),
    title: input.title.trim(),
    book_id: input.book_id?.trim() || null,
    category: (input.category || '').trim(),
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

  const rows = await supabaseRequest<AdminOfferRecord[]>('offers', {
    method: 'POST',
    prefer: 'return=representation',
    body: {
      title: record.title,
      book_id: record.book_id,
      category: record.category,
      discount_percent: record.discount_percent,
      promo_code: record.promo_code,
      active: record.active,
      expires_at: record.expires_at,
    },
  });
  return rows[0] || record;
}

export async function updateAdminOffer(
  id: string,
  updates: Partial<AdminOfferRecord>
): Promise<AdminOfferRecord | null> {
  const patch = { ...updates };
  delete patch.id;
  delete patch.created_at;

  if (!isSupabaseConfigured()) {
    const idx = fallbackOffers.findIndex((o) => o.id === id);
    if (idx === -1) return null;
    fallbackOffers[idx] = { ...fallbackOffers[idx], ...patch };
    return fallbackOffers[idx];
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
      user_id: record.user_id,
      user_email: record.user_email,
      event_type: record.event_type,
      book_id: record.book_id,
      book_title: record.book_title,
      metadata: record.metadata,
    },
  });
}

export async function listBehaviorEvents(limit = 150): Promise<UserBehaviorEventRecord[]> {
  if (!isSupabaseConfigured()) {
    return fallbackEvents.slice(0, limit);
  }
  return supabaseRequest<UserBehaviorEventRecord[]>(
    `user_events?select=*&order=created_at.desc&limit=${Math.min(500, Math.max(1, limit))}`
  );
}
