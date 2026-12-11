import type { AdminBookRecord, AdminOfferRecord } from './supabase.ts';
import { snapToBookPriceBand } from './pricingEngine.ts';

export type ServerBookFormat = 'epub' | 'pdf';

export interface ServerBookEdition {
  format: ServerBookFormat;
  label: string;
  kesPrice: number;
  isbn: string;
  sku: string;
  fileSize: string;
}

export interface ServerBook {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: string;
  publishedYear: number;
  publisher: string;
  pages: number;
  language: string;
  coverImage: string;
  description: string;
  tableOfContents: string[];
  excerpt: string;
  editions: Record<ServerBookFormat, ServerBookEdition>;
}

export const SERVER_CATALOG: ServerBook[] = [];

export interface ServerFlashDeal {
  bookId: string;
  format: ServerBookFormat;
  discountPercent: number;
  flashKesPrice: number;
}

export const SERVER_FLASH_SALES: ServerFlashDeal[] = [];

export function syncRuntimeServerCatalog(
  books: AdminBookRecord[],
  offers: AdminOfferRecord[] = []
): void {
  const mappedBooks: ServerBook[] = books.map((b) => ({
    id: b.id,
    slug: b.slug,
    title: b.title,
    subtitle: b.subtitle || '',
    author: b.author,
    category: b.category || 'General',
    publishedYear: b.published_year || new Date().getFullYear(),
    publisher: b.publisher || 'MeLibrary Press',
    pages: b.pages || 200,
    language: b.language || 'English',
    coverImage: b.cover_image || '',
    description: b.description || '',
    tableOfContents: [],
    excerpt: b.description ? b.description.slice(0, 240) : '',
    editions: {
      epub: {
        format: 'epub',
        label: 'EPUB',
        kesPrice: snapToBookPriceBand(Number(b.epub_kes_price ?? b.pdf_kes_price ?? 85)),
        isbn: b.epub_isbn || '',
        sku: `ML-${b.slug.toUpperCase()}-EPUB`,
        fileSize: b.epub_file_size || '2.0 MB',
      },
      pdf: {
        format: 'pdf',
        label: 'PDF',
        kesPrice: snapToBookPriceBand(Number(b.pdf_kes_price ?? b.epub_kes_price ?? 85)),
        isbn: b.pdf_isbn || '',
        sku: `ML-${b.slug.toUpperCase()}-PDF`,
        fileSize: b.pdf_file_size || '4.0 MB',
      },
    },
  }));

  SERVER_CATALOG.splice(0, SERVER_CATALOG.length, ...mappedBooks);

  const mappedDeals: ServerFlashDeal[] = [];
  for (const offer of offers) {
    if (!offer.active) continue;
    const targets = offer.book_id
      ? mappedBooks.filter((b) => b.id === offer.book_id)
      : offer.category
        ? mappedBooks.filter(
            (b) => b.category.toLowerCase() === offer.category.toLowerCase()
          )
        : [];
    for (const book of targets) {
      for (const format of ['epub', 'pdf'] as ServerBookFormat[]) {
        const baseKes = book.editions[format].kesPrice;
        const discounted = Math.max(
          1,
          Math.round(baseKes * (1 - offer.discount_percent / 100))
        );
        mappedDeals.push({
          bookId: book.id,
          format,
          discountPercent: offer.discount_percent,
          flashKesPrice: discounted,
        });
      }
    }
  }

  SERVER_FLASH_SALES.splice(0, SERVER_FLASH_SALES.length, ...mappedDeals);
}

export function getServerFlashDeal(
  bookId: string,
  format: ServerBookFormat
): ServerFlashDeal | undefined {
  return SERVER_FLASH_SALES.find((d) => d.bookId === bookId && d.format === format);
}

export function getEffectiveServerKesPrice(
  bookId: string,
  format: ServerBookFormat
): number {
  const book = getServerBookById(bookId);
  if (!book) return 0;
  const flash = getServerFlashDeal(bookId, format);
  return flash ? flash.flashKesPrice : book.editions[format].kesPrice;
}

export function getServerBookById(id: string): ServerBook | undefined {
  return SERVER_CATALOG.find((b) => b.id === id);
}

export function normalizeServerFormat(raw: unknown): ServerBookFormat {
  return raw === 'pdf' ? 'pdf' : 'epub';
}
