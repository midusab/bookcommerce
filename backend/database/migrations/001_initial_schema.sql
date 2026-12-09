-- Migration 001: Normalized Relational Schema (3NF) for MeLibrary (Supabase / PostgreSQL)
-- Entities, Foreign Keys, Constraints, and Indexes

create extension if not exists "pgcrypto";

-- 1. Users (synced from Firebase Authentication UID)
create table if not exists public.users (
  uid text primary key,
  email text not null unique,
  display_name text not null default 'Reader',
  photo_url text not null default '',
  email_verified boolean not null default false,
  role text not null default 'reader' check (role in ('reader', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_sign_in_at timestamptz
);

-- 2. Categories (normalized book categories)
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Books (core catalog entity; references categories)
create table if not exists public.books (
  id text primary key,
  slug text not null unique,
  title text not null,
  subtitle text not null default '',
  author text not null,
  category_id uuid references public.categories(id) on delete set null,
  published_year integer not null default 2026 check (published_year >= 1400 and published_year <= 2100),
  publisher text not null default 'MeLibrary Press',
  pages integer not null default 200 check (pages > 0),
  language text not null default 'English',
  cover_image text not null default '',
  description text not null default '',
  featured boolean not null default false,
  trending boolean not null default false,
  new_arrival boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_books_category_id on public.books (category_id);
create index if not exists idx_books_created_at on public.books (created_at desc);

-- 4. Book Editions (1-to-Many normalized formats per book: EPUB & PDF)
create table if not exists public.book_editions (
  id uuid primary key default gen_random_uuid(),
  book_id text not null references public.books(id) on delete cascade,
  format text not null check (format in ('epub', 'pdf')),
  kes_price integer not null default 0 check (kes_price >= 0),
  isbn text not null default '',
  sku text not null default '',
  file_size text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_book_editions_book_format unique (book_id, format)
);

create index if not exists idx_book_editions_book_id on public.book_editions (book_id);

-- 5. Promotional Offers (references books and/or categories)
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  book_id text references public.books(id) on delete cascade,
  category_id uuid references public.categories(id) on delete set null,
  discount_percent integer not null check (discount_percent between 1 and 95),
  promo_code text not null default '',
  active boolean not null default true,
  starts_at timestamptz not null default now(),
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_offers_active on public.offers (active, expires_at);
create index if not exists idx_offers_book_id on public.offers (book_id);
create index if not exists idx_offers_category_id on public.offers (category_id);

-- 6. Orders (customer orders linked to users)
create table if not exists public.orders (
  id text primary key,
  order_number text not null unique,
  user_uid text not null references public.users(uid) on delete restrict,
  customer_name text not null,
  customer_email text not null,
  country_code text not null default 'KE',
  base_currency text not null default 'KES',
  base_subtotal_kes integer not null check (base_subtotal_kes >= 0),
  payment_currency text not null default 'KES',
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  provider text not null check (provider in ('MPESA_DARAJA', 'FLUTTERWAVE')),
  status text not null default 'PENDING' check (status in ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user_uid on public.orders (user_uid, created_at desc);
create index if not exists idx_orders_status on public.orders (status);

-- 7. Order Items (1-to-Many line items linking orders -> books)
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  book_id text references public.books(id) on delete set null,
  format text not null check (format in ('epub', 'pdf')),
  title_snapshot text not null,
  author_snapshot text not null,
  unit_kes_price integer not null check (unit_kes_price >= 0),
  quantity integer not null default 1 check (quantity > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_order_items_order_id on public.order_items (order_id);
create index if not exists idx_order_items_book_id on public.order_items (book_id);

-- 8. Payments (1-to-Many payment attempts per order)
create table if not exists public.payments (
  id text primary key,
  order_id text not null references public.orders(id) on delete cascade,
  provider text not null check (provider in ('MPESA_DARAJA', 'FLUTTERWAVE')),
  transaction_ref text not null unique,
  provider_transaction_id text,
  amount numeric(12, 2) not null check (amount >= 0),
  currency text not null default 'KES',
  status text not null default 'INITIATED' check (status in ('INITIATED', 'PENDING', 'SUCCESS', 'FAILED', 'CANCELLED')),
  status_reason text,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_payments_order_id on public.payments (order_id);

-- 9. Purchase Entitlements (verified digital access grants)
create table if not exists public.purchase_entitlements (
  id uuid primary key default gen_random_uuid(),
  order_id text not null references public.orders(id) on delete cascade,
  user_uid text not null references public.users(uid) on delete cascade,
  book_id text not null references public.books(id) on delete cascade,
  format text not null check (format in ('epub', 'pdf')),
  status text not null default 'ACTIVE' check (status in ('ACTIVE', 'REVOKED')),
  granted_at timestamptz not null default now(),
  constraint uq_entitlement_user_book_format unique (user_uid, book_id, format)
);

-- 10. Wishlists (Many-to-Many junction between users and books)
create table if not exists public.wishlists (
  id uuid primary key default gen_random_uuid(),
  user_uid text not null references public.users(uid) on delete cascade,
  book_id text not null references public.books(id) on delete cascade,
  preferred_format text not null default 'epub' check (preferred_format in ('epub', 'pdf')),
  created_at timestamptz not null default now(),
  constraint uq_wishlist_user_book unique (user_uid, book_id)
);

-- 11. Reviews (Reader reviews linked to books and users)
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  book_id text not null references public.books(id) on delete cascade,
  user_uid text not null references public.users(uid) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  format text not null check (format in ('epub', 'pdf')),
  title text not null,
  comment text not null,
  is_published boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_review_user_book unique (user_uid, book_id)
);

create index if not exists idx_reviews_book_id on public.reviews (book_id, is_published);

-- 12. User Behavior Events (Analytics & Reader Activity)
create table if not exists public.user_events (
  id uuid primary key default gen_random_uuid(),
  user_uid text references public.users(uid) on delete set null,
  user_email text not null default '',
  event_type text not null,
  book_id text references public.books(id) on delete set null,
  book_title text not null default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_events_created_at on public.user_events (created_at desc);
create index if not exists idx_user_events_event_type on public.user_events (event_type);
create index if not exists idx_user_events_book_id on public.user_events (book_id);
