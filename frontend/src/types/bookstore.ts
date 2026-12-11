import type { Timestamp } from 'firebase/firestore';

export type BookFormat = 'epub' | 'pdf';

export type BookCategory =
  | 'Fiction'
  | 'Architecture'
  | 'Natural History'
  | 'Culinary'
  | 'Essays'
  | 'Science';

export interface BookEdition {
  format: BookFormat;
  label: string;
  price: number; // Default USD reference price
  kesPrice: number; // Canonical Kenyan Shillings price (60–120 KES)
  isbn: string;
  sku: string;
  fileSize: string;
  deliveryNote: string;
  specs: string;
}

export interface Book {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  authorBio: string;
  category: BookCategory;
  publishedYear: number;
  publisher: string;
  pages: number;
  language: string;
  coverImage: string;
  tagline: string;
  description: string;
  editorialNotes: string;
  curatorialNote: string;
  tableOfContents: string[];
  excerpt: string;
  featured?: boolean;
  trending?: boolean;
  newArrival?: boolean;
  editions: Record<BookFormat, BookEdition>;
}

export interface CartItem {
  id: string; // `${bookId}_${format}`
  bookId: string;
  format: BookFormat;
  quantity: number;
}

export interface WishlistItem {
  bookId: string;
  preferredFormat: BookFormat;
}

export interface ReviewItem {
  id: string;
  bookId: string;
  userId: string;
  authorName: string;
  rating: number;
  format: BookFormat;
  title: string;
  comment: string;
  isPublished: boolean;
  createdAtMs: number;
  isEditorial?: boolean;
}

export type CurrencyCode = 'KES' | 'USD' | 'GBP' | 'EUR';

export type PaymentMethod =
  | 'mpesa'
  | 'flutterwave_card'
  | 'card'
  | 'paypal'
  | 'express_wallet';

export type DeliveryMethod = 'digital';

export type OrderStatus =
  | 'PENDING'
  | 'PROCESSING'
  | 'PAID'
  | 'FAILED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'REFUNDED'
  | 'Completed'
  | 'Confirmed'
  | 'Delivered'
  | 'Cancelled';

export interface OrderLineItem {
  bookId: string;
  title: string;
  author: string;
  format: BookFormat;
  quantity: number;
  unitPrice: number;
  baseKesPrice?: number;
  coverImage: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  paymentMethod: PaymentMethod;
  paymentLast4: string;
  deliveryMethod: DeliveryMethod;
  currency: CurrencyCode;
  baseCurrency?: 'KES';
  baseSubtotalKes?: number;
  exchangeRate?: number;
  provider?: 'MPESA_DARAJA' | 'FLUTTERWAVE';
  transactionRef?: string;
  providerTransactionId?: string | null;
  statusReason?: string | null;
  isServerLedger?: boolean;
  countryCode?: string;
  status: OrderStatus;
  items: OrderLineItem[];
  subtotal: number;
  total: number;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  favoriteCategories: BookCategory[];
  recentlyViewed: string[];
}

export type BookAccessMode =
  | 'web_read'
  | 'web_read_plus_pdf'
  | 'pdf_export_upgrade'
  | 'audio_subscription';

export interface AudioSubscriptionStatusDto {
  active: boolean;
  planId: string | null;
  planName: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  daysRemaining: number;
}

export interface CurrencyQuoteItemDto {
  bookId: string;
  title: string;
  author: string;
  format: BookFormat;
  quantity: number;
  baseKesPrice: number;
  originalBaseKesPrice?: number;
  unitAmount: number;
  originalUnitAmount?: number;
  coverImage: string;
  accessMode?: BookAccessMode;
  discountPercent?: number;
  discountReasons?: string[];
  pdfExportFeeKes?: number;
}

export interface ValidatedBookPriceDto {
  bookId: string;
  format: BookFormat;
  baseKesPrice: number;
  finalKesPrice: number;
  regionalBaseKesPrice: number;
  regionalFinalKesPrice: number;
  displayBaseAmount: number;
  displayFinalAmount: number;
  currency: CurrencyCode;
  discountPercent: number;
  savingsKes: number;
  promoDiscountPercent: number;
  reasons: string[];
}

export interface ValidatedPricesResponse {
  currency: CurrencyCode;
  countryCode: string;
  pricingMultiplier: number;
  exchangeRate: number;
  rates: Record<CurrencyCode, number>;
  roundingStep: number;
  verifiedPaidOrderCount: number;
  verifiedPurchasedCategories: string[];
  prices: Record<string, ValidatedBookPriceDto>;
}

export interface CurrencyQuoteDto {
  id: string;
  quoteRef: string;
  userId: string;
  cartHash: string;
  baseCurrency: 'KES';
  paymentCurrency: CurrencyCode;
  exchangeRate: number;
  roundingPolicy: string;
  baseAmountKes: number;
  convertedAmount: number;
  merchantSupported: boolean;
  fallbackNotice: string | null;
  items: CurrencyQuoteItemDto[];
  expiresAtMs: number;
  consumedOrderId: string | null;
  createdAt: string;
}

export interface ExchangeRatesResponse {
  baseCurrency: 'KES';
  rates: Record<CurrencyCode, number>;
  source: 'live' | 'fallback';
  fetchedAtMs: number;
  roundingPolicy: string;
  roundingStep: number;
  merchantCurrencies: CurrencyCode[];
}

export interface PaymentGatewayConfig {
  mpesaConfigured: boolean;
  flutterwaveConfigured: boolean;
  flwPublicKey: string | null;
  merchantCurrencies: CurrencyCode[];
  settlementNote: string;
  missingMpesaConfig: string[];
  missingFlutterwaveConfig: string[];
}

export interface ServerOrderDto {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  countryCode: string;
  baseCurrency: 'KES';
  baseSubtotalKes: number;
  paymentCurrency: CurrencyCode;
  totalAmount: number;
  provider: 'MPESA_DARAJA' | 'FLUTTERWAVE';
  status: 'PENDING' | 'PROCESSING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'EXPIRED' | 'REFUNDED';
  quoteId: string;
  items: CurrencyQuoteItemDto[];
  accessCode?: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServerPaymentDto {
  id: string;
  orderId: string;
  provider: 'MPESA_DARAJA' | 'FLUTTERWAVE';
  transactionRef: string;
  providerTransactionId: string | null;
  merchantRequestId: string | null;
  amount: number;
  currency: CurrencyCode;
  paymentLast4: string;
  status: 'INITIATED' | 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED';
  statusReason: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ServerOrderWithPaymentDto {
  order: ServerOrderDto;
  payment: ServerPaymentDto | null;
  quote: CurrencyQuoteDto | null;
}

export interface PurchaseEntitlementDto {
  id: string;
  orderId: string;
  userId: string;
  bookId: string;
  format: BookFormat;
  status: 'ACTIVE' | 'REVOKED';
  pdfExportUnlocked?: boolean;
  grantedAt: string;
}

export interface FlutterwaveInlineConfig {
  public_key: string;
  tx_ref: string;
  amount: number;
  currency: CurrencyCode;
  payment_options: string;
  customer: {
    email: string;
    name: string;
  };
  meta: {
    orderId: string;
    orderNumber: string;
    quoteId: string;
    userId: string;
  };
  customizations: {
    title: string;
    description: string;
  };
}
