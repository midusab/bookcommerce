-- Migration 002: Safe Triggers, Security-Invoker Views, and Row-Level Security (RLS)

-- 1. Automatic updated_at timestamp trigger (fixed search_path for Supabase Security Advisor)
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'users',
    'categories',
    'books',
    'book_editions',
    'offers',
    'orders',
    'payments',
    'reviews'
  ]
  loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I;', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.set_updated_at();',
      tbl,
      tbl
    );
  end loop;
end;
$$;

-- 2. Security-Invoker Read View for Storefront & Admin Queries
create or replace view public.books_catalog_view
with (security_invoker = true) as
select
  b.id,
  b.slug,
  b.title,
  b.subtitle,
  b.author,
  coalesce(c.name, 'General') as category,
  b.category_id,
  b.published_year,
  b.publisher,
  b.pages,
  b.language,
  b.cover_image,
  b.description,
  coalesce(epub.kes_price, 0) as epub_kes_price,
  coalesce(epub.isbn, '') as epub_isbn,
  coalesce(pdf.kes_price, 0) as pdf_kes_price,
  coalesce(pdf.isbn, '') as pdf_isbn,
  b.featured,
  b.trending,
  b.new_arrival,
  b.created_at,
  b.updated_at
from public.books b
left join public.categories c on c.id = b.category_id
left join public.book_editions epub on epub.book_id = b.id and epub.format = 'epub'
left join public.book_editions pdf on pdf.book_id = b.id and pdf.format = 'pdf';

-- 3. Security-Invoker Revenue Summary View (accessible to service_role only)
create or replace view public.revenue_summary_view
with (security_invoker = true) as
select
  count(*) as total_orders,
  count(*) filter (where status = 'PAID') as paid_orders,
  count(*) filter (where status = 'PENDING') as pending_orders,
  coalesce(sum(base_subtotal_kes) filter (where status = 'PAID'), 0) as total_revenue_kes
from public.orders;

-- 4. Row-Level Security (RLS) on all tables
alter table public.users enable row level security;
alter table public.categories enable row level security;
alter table public.books enable row level security;
alter table public.book_editions enable row level security;
alter table public.offers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.purchase_entitlements enable row level security;
alter table public.wishlists enable row level security;
alter table public.reviews enable row level security;
alter table public.user_events enable row level security;

-- Public read-only access for storefront catalog & published reviews
drop policy if exists "Public read categories" on public.categories;
create policy "Public read categories" on public.categories for select using (true);

drop policy if exists "Public read books" on public.books;
create policy "Public read books" on public.books for select using (true);

drop policy if exists "Public read book_editions" on public.book_editions;
create policy "Public read book_editions" on public.book_editions for select using (true);

drop policy if exists "Public read active offers" on public.offers;
create policy "Public read active offers" on public.offers for select using (active = true);

drop policy if exists "Public read published reviews" on public.reviews;
create policy "Public read published reviews" on public.reviews for select using (is_published = true);

-- All writes and private reads (users, orders, payments, entitlements, user_events)
-- are denied to anon/authenticated by default and executed exclusively by the backend
-- using SUPABASE_SERVICE_ROLE_KEY.

notify pgrst, 'reload schema';
