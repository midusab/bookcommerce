# MeLibrary Relational Database (Supabase / PostgreSQL)

## Schema Normalization & Relations
- **3NF Normalization:**
  - `books` stores core bibliographic metadata and references `categories(id)` via `category_id` (`ON DELETE SET NULL`).
  - `book_editions` separates repeating format attributes (`epub`, `pdf` prices, ISBNs, SKUs, file sizes) into a 1-to-many child table (`book_id -> books(id)` with `UNIQUE(book_id, format)`).
  - `offers` links promotional discounts to `books(id)` and/or `categories(id)`.
  - `orders`, `order_items`, `payments`, and `purchase_entitlements` model transactions, line items, gateway payments, and digital access grants with foreign-key integrity.
  - `wishlists` and `reviews` link `users(uid)` and `books(id)` with unique constraints preventing duplicates.
  - `user_events` records reader behavior analytics linked to `users(uid)` and `books(id)`.

## Running Migrations in Supabase
Run the migrations in order in **Supabase Dashboard → SQL Editor**:
1. `backend/database/migrations/001_initial_schema.sql`
2. `backend/database/migrations/002_views_triggers_rls.sql`
