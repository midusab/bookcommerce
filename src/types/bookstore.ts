import type { Timestamp } from 'firebase/firestore';

export type BookFormat = 'hardcover' | 'paperback' | 'ebook';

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
  price: number;
  originalPrice?: number;
  isbn: string;
  sku: string;
  stockStatus: 'In Stock' | 'Low Stock' | 'Instant Download';
  stockCount: number;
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
  dimensions: string;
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

export type OrderStatus = 'Confirmed' | 'Packed' | 'In Transit' | 'Delivered' | 'Cancelled';
export type PaymentMethod = 'mpesa' | 'card' | 'express_wallet' | 'cod';
export type DeliveryMethod = 'standard' | 'express' | 'digital';

export interface OrderLineItem {
  bookId: string;
  title: string;
  author: string;
  format: BookFormat;
  quantity: number;
  unitPrice: number;
  coverImage: string;
}

export interface ShippingAddress {
  street: string;
  city: string;
  postalCode: string;
  country: string;
  phone?: string;
}

export interface OrderRecord {
  id: string;
  orderNumber: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: ShippingAddress;
  paymentMethod: PaymentMethod;
  paymentLast4: string;
  deliveryMethod: DeliveryMethod;
  status: OrderStatus;
  trackingNumber: string;
  carrier: string;
  estimatedDelivery: string;
  items: OrderLineItem[];
  subtotal: number;
  shippingCost: number;
  total: number;
  hasPhysicalItems: boolean;
  hasDigitalItems: boolean;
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
