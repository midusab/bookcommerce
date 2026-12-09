import type { Book, BookCategory, BookFormat, CurrencyCode, ReviewItem } from '../types/bookstore';

export const HERO_BOOKSTORE_IMAGE = '/src/assets/images/hero_bookstore_showcase_1795784402579.jpg';
export const ATELIER_CRAFT_IMAGE = '/src/assets/images/craft_binding_atelier_1795784402606.jpg';

export const KES_PER_USD = 130;

export const DEFAULT_FX_RATES: Record<CurrencyCode, number> = {
  KES: 1,
  USD: 1 / 130,
  GBP: 1 / 165,
  EUR: 1 / 141,
};

export function kesToUsd(kes: number): number {
  return Math.round((kes / KES_PER_USD) * 100) / 100;
}

export function usdToKes(usd: number): number {
  return Math.round(usd * KES_PER_USD);
}

export function convertKesWithRates(
  kesAmount: number,
  targetCurrency: CurrencyCode,
  rates: Record<CurrencyCode, number> = DEFAULT_FX_RATES,
  roundingStep = 0.01
): number {
  if (targetCurrency === 'KES') {
    return Math.round(kesAmount);
  }
  const rate = rates[targetCurrency] || DEFAULT_FX_RATES[targetCurrency];
  const raw = kesAmount * rate;
  const rounded = Math.round(raw / roundingStep) * roundingStep;
  return Math.max(roundingStep, Math.round(rounded * 100) / 100);
}

export function formatUSD(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatKES(amount: number): string {
  return `KES ${Math.round(amount).toLocaleString('en-KE')}`;
}

export function formatCurrency(amount: number, currency: CurrencyCode): string {
  if (currency === 'KES') {
    return formatKES(amount);
  }
  const locale = currency === 'GBP' ? 'en-GB' : currency === 'EUR' ? 'de-DE' : 'en-US';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function normalizeBookFormat(raw: unknown): BookFormat {
  if (raw === 'pdf' || raw === 'hardcover') return 'pdf';
  return 'epub';
}

export const BOOK_CATEGORIES: BookCategory[] = [];

export const BOOKS: Book[] = [];

export const EDITORIAL_REVIEWS: ReviewItem[] = [];

export interface FlashSaleDeal {
  bookId: string;
  format: BookFormat;
  discountPercent: number;
  flashKesPrice: number;
  itemsLeft: number;
  totalAllocation: number;
}

export const FLASH_SALE_DEALS: FlashSaleDeal[] = [];

export function setRuntimeCatalogData(
  nextBooks: Book[],
  nextCategories: BookCategory[],
  nextDeals: FlashSaleDeal[]
): void {
  BOOKS.splice(0, BOOKS.length, ...nextBooks);
  BOOK_CATEGORIES.splice(0, BOOK_CATEGORIES.length, ...nextCategories);
  FLASH_SALE_DEALS.splice(0, FLASH_SALE_DEALS.length, ...nextDeals);
}

export function getFlashSaleDeal(bookId: string, format: BookFormat): FlashSaleDeal | undefined {
  return FLASH_SALE_DEALS.find((deal) => deal.bookId === bookId && deal.format === format);
}

export function getEffectiveKesPrice(book: Book, format: BookFormat): number {
  const flash = getFlashSaleDeal(book.id, format);
  return flash ? flash.flashKesPrice : book.editions[format].kesPrice;
}

export function getBookById(id: string): Book | undefined {
  return BOOKS.find((b) => b.id === id);
}

export function getBookStartingPrice(book: Book): number {
  return Math.min(book.editions.epub.price, book.editions.pdf.price);
}
