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
  price: number; // USD display & checkout price
  kesPrice: number; // Base Kenyan Shillings price (60–120 KES)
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

export type OrderStatus = 'Completed' | 'Confirmed' | 'Delivered' | 'Cancelled';
export type PaymentMethod = 'mpesa' | 'card' | 'paypal' | 'express_wallet';
export type DeliveryMethod = 'digital';
export type CurrencyCode = 'USD' | 'KES';

export interface OrderLineItem {
  bookId: string;
  title: string;
  author: string;
  format: BookFormat;
  quantity: number;
  unitPrice: number;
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
