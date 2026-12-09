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
