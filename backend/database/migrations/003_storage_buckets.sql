-- Migration 003: Supabase Storage Buckets & Book Edition Storage Paths

-- 1. Add storage_path to book_editions for the actual EPUB/PDF file in private bucket
alter table public.book_editions
  add column if not exists storage_path text not null default '';

-- 2. Refresh books_catalog_view to include storage_path and file_size for each edition
drop view if exists public.books_catalog_view;
create view public.books_catalog_view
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
  coalesce(epub.storage_path, '') as epub_storage_path,
  coalesce(epub.file_size, '') as epub_file_size,
  coalesce(pdf.kes_price, 0) as pdf_kes_price,
  coalesce(pdf.isbn, '') as pdf_isbn,
  coalesce(pdf.storage_path, '') as pdf_storage_path,
  coalesce(pdf.file_size, '') as pdf_file_size,
  b.featured,
  b.trending,
  b.new_arrival,
  b.created_at,
  b.updated_at
from public.books b
left join public.categories c on c.id = b.category_id
left join public.book_editions epub on epub.book_id = b.id and epub.format = 'epub'
left join public.book_editions pdf on pdf.book_id = b.id and pdf.format = 'pdf';

-- 3. Create Supabase Storage Buckets
-- Public bucket for book cover images
insert into storage.buckets (id, name, public)
values ('book-covers', 'book-covers', true)
on conflict (id) do update set public = true;

-- Private bucket for actual EPUB & PDF book files (served only via backend signed download tokens)
insert into storage.buckets (id, name, public)
values ('book-files', 'book-files', false)
on conflict (id) do update set public = false;

-- 4. Storage RLS Policies
drop policy if exists "Public read book covers" on storage.objects;
create policy "Public read book covers"
  on storage.objects for select
  using (bucket_id = 'book-covers');

notify pgrst, 'reload schema';
