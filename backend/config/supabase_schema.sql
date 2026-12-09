-- Run this SQL in your Supabase SQL Editor to create the MeLibrary Admin & Catalog tables

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  description text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.books (
  id text primary key,
  slug text not null unique,
  title text not null,
  subtitle text default '',
  author text not null,
  category text not null,
  published_year integer not null default 2026,
  publisher text not null default 'MeLibrary Press',
  pages integer not null default 200,
  language text not null default 'English',
  cover_image text default '',
  description text default '',
  epub_kes_price integer not null default 100,
  epub_isbn text default '',
  pdf_kes_price integer not null default 150,
  pdf_isbn text default '',
  featured boolean not null default false,
  trending boolean not null default false,
  new_arrival boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  book_id text references public.books(id) on delete set null,
  category text default '',
  discount_percent integer not null check (discount_percent > 0 and discount_percent <= 95),
  promo_code text default '',
  active boolean not null default true,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.user_events (
  id uuid primary key default gen_random_uuid(),
  user_id text default 'guest',
  user_email text default '',
  event_type text not null,
  book_id text default '',
  book_title text default '',
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_user_events_created_at on public.user_events (created_at desc);
create index if not exists idx_user_events_event_type on public.user_events (event_type);
