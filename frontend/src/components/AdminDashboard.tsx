import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart3,
  BookOpen,
  BookPlus,
  CheckCircle2,
  DollarSign,
  Download,
  Edit3,
  FolderPlus,
  Layers,
  Loader2,
  Mail,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Tag,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { formatKES } from '../data/books';
import { useStore } from '../context/StoreContext';
import {
  BehaviorBarChart,
  CategoryBreakdownChart,
  PaymentSplitDonut,
  RevenueTrendChart,
  TopViewedBooksChart,
} from './admin/AdminCharts';

type AdminTab =
  | 'overview'
  | 'books'
  | 'categories'
  | 'offers'
  | 'orders'
  | 'users'
  | 'subscribers'
  | 'behavior';

interface AdminBook {
  id: string;
  slug: string;
  title: string;
  subtitle: string;
  author: string;
  category: string;
  published_year: number;
  publisher: string;
  pages: number;
  language: string;
  cover_image: string;
  description: string;
  epub_kes_price: number;
  epub_isbn: string;
  epub_storage_path?: string;
  epub_file_size?: string;
  pdf_kes_price: number;
  pdf_isbn: string;
  pdf_storage_path?: string;
  pdf_file_size?: string;
  featured: boolean;
  trending: boolean;
  new_arrival: boolean;
  created_at: string;
}

interface AdminCategory {
  id: string;
  name: string;
  slug: string;
  description: string;
  created_at: string;
}

interface AdminOffer {
  id: string;
  title: string;
  book_id: string | null;
  category: string;
  discount_percent: number;
  promo_code: string;
  active: boolean;
  expires_at: string | null;
  created_at: string;
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  baseSubtotalKes: number;
  paymentCurrency: string;
  totalAmount: number;
  provider: string;
  status: string;
  items: { title: string; format: string }[];
  createdAt: string;
}

interface AdminUser {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  emailVerified: boolean;
  createdAt: string;
  lastSignInAt: string;
}

interface BehaviorEvent {
  id: string;
  user_id: string;
  user_email: string;
  event_type: string;
  book_id: string;
  book_title: string;
  created_at: string;
}

interface AdminNewsletterSubscriber {
  id: string;
  email: string;
  status: 'subscribed' | 'unsubscribed';
  source: string;
  userId: string;
  subscribedAt: string;
  unsubscribedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AdminOverviewData {
  supabaseConfigured: boolean;
  serviceAccountConfigured: boolean;
  emailProviderConfigured?: boolean;
  metrics: {
    totalRevenueKes: number;
    totalOrders: number;
    paidOrders: number;
    pendingOrders: number;
    totalUsers: number;
    totalBooks: number;
    totalCategories: number;
    activeOffers: number;
    newsletterSubscribers?: number;
  };
  books: AdminBook[];
  categories: AdminCategory[];
  offers: AdminOffer[];
  orders: AdminOrder[];
  users: AdminUser[];
  newsletterSubscribers?: AdminNewsletterSubscriber[];
  newsletterStats?: {
    total: number;
    subscribed: number;
    unsubscribed: number;
  };
  behavior: {
    totalEvents: number;
    eventBreakdown: Record<string, number>;
    topViewedBooks: { bookId: string; title: string; count: number }[];
    recentEvents: BehaviorEvent[];
  };
}

interface AdminDashboardProps {
  onBrowseCatalog: () => void;
}

const EMPTY_BOOK_FORM = {
  title: '',
  subtitle: '',
  author: '',
  category: '',
  published_year: new Date().getFullYear(),
  pages: 240,
  cover_image: '',
  description: '',
  epub_kes_price: 85,
  epub_isbn: '',
  epub_storage_path: '',
  epub_file_size: '',
  pdf_kes_price: 85,
  pdf_isbn: '',
  pdf_storage_path: '',
  pdf_file_size: '',
  featured: false,
  trending: false,
  new_arrival: true,
};

export function AdminDashboard({ onBrowseCatalog }: AdminDashboardProps) {
  const { user, isAdmin, signInWithGoogle, authLoading, showToast, refreshCatalog } = useStore();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [adminSearch, setAdminSearch] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AdminOverviewData | null>(null);

  // Book form state
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [bookForm, setBookForm] = useState(EMPTY_BOOK_FORM);
  const [savingBook, setSavingBook] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<'cover' | 'epub' | 'pdf' | null>(null);

  // Category form state
  const [categoryName, setCategoryName] = useState('');
  const [categoryDesc, setCategoryDesc] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);

  // Offer form state
  const [offerTitle, setOfferTitle] = useState('');
  const [offerBookId, setOfferBookId] = useState('');
  const [offerCategory, setOfferCategory] = useState('');
  const [offerDiscount, setOfferDiscount] = useState(20);
  const [offerPromoCode, setOfferPromoCode] = useState('');
  const [offerExpiresAt, setOfferExpiresAt] = useState('');
  const [savingOffer, setSavingOffer] = useState(false);

  // Newsletter filter state
  const [subscriberFilter, setSubscriberFilter] = useState<'all' | 'subscribed' | 'unsubscribed'>('all');
  const [updatingSubscriberId, setUpdatingSubscriberId] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    if (!user || !isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = (await res.json()) as AdminOverviewData & { error?: string };
      if (!res.ok) {
        throw new Error(json.error || 'Failed to load admin dashboard.');
      }
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin data.');
    } finally {
      setLoading(false);
    }
  }, [user, isAdmin]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const adminFetch = async (url: string, init: RequestInit) => {
    if (!user) throw new Error('Authentication required.');
    const token = await user.getIdToken();
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers || {}),
      },
    });
    const json = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      throw new Error(json.error || `Request failed (${res.status})`);
    }
    return json;
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookForm.title.trim() || !bookForm.author.trim()) {
      showToast('Title and author are required');
      return;
    }
    setSavingBook(true);
    try {
      if (editingBookId) {
        await adminFetch(`/api/admin/books/${encodeURIComponent(editingBookId)}`, {
          method: 'PUT',
          body: JSON.stringify(bookForm),
        });
        showToast('Book updated');
      } else {
        await adminFetch('/api/admin/books', {
          method: 'POST',
          body: JSON.stringify({
            ...bookForm,
            category: bookForm.category.trim() || data?.categories[0]?.name || 'General',
          }),
        });
        showToast('Book added to catalog');
      }
      setEditingBookId(null);
      setBookForm(EMPTY_BOOK_FORM);
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save book');
    } finally {
      setSavingBook(false);
    }
  };

  const handleEditBookClick = (book: AdminBook) => {
    setEditingBookId(book.id);
    setBookForm({
      title: book.title,
      subtitle: book.subtitle,
      author: book.author,
      category: book.category,
      published_year: book.published_year,
      pages: book.pages,
      cover_image: book.cover_image,
      description: book.description,
      epub_kes_price: book.epub_kes_price,
      epub_isbn: book.epub_isbn,
      epub_storage_path: book.epub_storage_path || '',
      epub_file_size: book.epub_file_size || '',
      pdf_kes_price: book.pdf_kes_price,
      pdf_isbn: book.pdf_isbn,
      pdf_storage_path: book.pdf_storage_path || '',
      pdf_file_size: book.pdf_file_size || '',
      featured: book.featured,
      trending: book.trending,
      new_arrival: book.new_arrival,
    });
    setTab('books');
  };

  const handleUploadAsset = async (kind: 'cover' | 'epub' | 'pdf', file: File) => {
    setUploadingAsset(kind);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read selected file.'));
        reader.readAsDataURL(file);
      });

      const uploaded = (await adminFetch('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({
          kind,
          bookSlug: bookForm.title || file.name,
          title: bookForm.title || file.name.replace(/\.[^.]+$/, ''),
          author: bookForm.author || 'MeLibrary Author',
          description: bookForm.description,
          isbn: bookForm.pdf_isbn || bookForm.epub_isbn,
          filename: file.name,
          contentType: file.type,
          base64Data,
        }),
      })) as {
        publicUrl?: string | null;
        storagePath?: string;
        fileSize?: string;
        pdfStoragePath?: string;
        pdfFileSize?: string;
        epubStoragePath?: string;
        epubFileSize?: string;
        convertedToEpub?: boolean;
      };

      if (kind === 'cover' && uploaded.publicUrl) {
        setBookForm((prev) => ({ ...prev, cover_image: uploaded.publicUrl! }));
        showToast('Cover image uploaded to bucket');
      } else if (kind === 'pdf' && (uploaded.pdfStoragePath || uploaded.storagePath)) {
        setBookForm((prev) => ({
          ...prev,
          pdf_storage_path: uploaded.pdfStoragePath || uploaded.storagePath!,
          pdf_file_size: uploaded.pdfFileSize || uploaded.fileSize || prev.pdf_file_size,
          epub_storage_path: uploaded.epubStoragePath || prev.epub_storage_path,
          epub_file_size: uploaded.epubFileSize || prev.epub_file_size,
        }));
        showToast(
          uploaded.convertedToEpub
            ? 'PDF uploaded & converted to EPUB automatically'
            : 'PDF file uploaded to private bucket'
        );
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to upload file');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleDeleteBook = async (id: string) => {
    try {
      await adminFetch(`/api/admin/books/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showToast('Book removed');
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete book');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryName.trim()) return;
    setSavingCategory(true);
    try {
      await adminFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: categoryName.trim(), description: categoryDesc.trim() }),
      });
      setCategoryName('');
      setCategoryDesc('');
      showToast('Category added');
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to add category');
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = async (id: string) => {
    try {
      await adminFetch(`/api/admin/categories/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showToast('Category deleted');
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete category');
    }
  };

  const handleCreateOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offerTitle.trim()) return;
    setSavingOffer(true);
    try {
      await adminFetch('/api/admin/offers', {
        method: 'POST',
        body: JSON.stringify({
          title: offerTitle.trim(),
          book_id: offerBookId || null,
          category: offerCategory.trim(),
          discount_percent: Number(offerDiscount),
          promo_code: offerPromoCode.trim(),
          expires_at: offerExpiresAt ? new Date(offerExpiresAt).toISOString() : null,
          active: true,
        }),
      });
      setOfferTitle('');
      setOfferBookId('');
      setOfferCategory('');
      setOfferDiscount(20);
      setOfferPromoCode('');
      setOfferExpiresAt('');
      showToast('Offer created');
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create offer');
    } finally {
      setSavingOffer(false);
    }
  };

  const handleToggleOffer = async (offer: AdminOffer) => {
    try {
      await adminFetch(`/api/admin/offers/${encodeURIComponent(offer.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !offer.active }),
      });
      showToast(offer.active ? 'Offer paused' : 'Offer activated');
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update offer');
    }
  };

  const handleDeleteOffer = async (id: string) => {
    try {
      await adminFetch(`/api/admin/offers/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showToast('Offer deleted');
      await Promise.all([fetchOverview(), refreshCatalog()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete offer');
    }
  };

  if (!user || !isAdmin) {
    return (
      <div className="w-full px-4 sm:px-6 lg:px-10 py-14 flex justify-center">
        <div className="w-full max-w-md rounded-2xl bg-white border border-black/[0.08] p-8 text-center space-y-5 shadow-[0_14px_34px_-14px_rgba(15,23,42,0.1)]">
          <div className="w-12 h-12 rounded-xl bg-[#EAF4FF] border border-[#1E90FF]/25 flex items-center justify-center text-[#1873CC] mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-serif text-2xl font-semibold text-[#1D1D1F]">
              Admin Access Restricted
            </h1>
            <p className="text-sm text-[#515154]">
              {user
                ? 'This account does not have administrator privileges.'
                : 'Sign in with the authorized administrator account to continue.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            {!user && (
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signInWithGoogle()}
                className="px-5 py-2.5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
              >
                {authLoading ? 'Signing in...' : 'Sign in with Google'}
              </button>
            )}
            <button
              type="button"
              onClick={onBrowseCatalog}
              className="px-5 py-2.5 bg-[#F5F5F7] hover:bg-[#EBEBEF] text-sm font-medium text-[#1D1D1F] rounded-xl cursor-pointer"
            >
              Return to Catalog
            </button>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTab; label: string; count?: number; icon: typeof BarChart3 }[] = [
    { id: 'overview', label: 'Overview', icon: BarChart3 },
    { id: 'books', label: 'Books', count: data?.books.length ?? 0, icon: BookOpen },
    { id: 'categories', label: 'Categories', count: data?.categories.length ?? 0, icon: Layers },
    { id: 'offers', label: 'Offers', count: data?.offers.length ?? 0, icon: Tag },
    { id: 'orders', label: 'Orders', count: data?.orders.length ?? 0, icon: Package },
    { id: 'users', label: 'Users', count: data?.users.length ?? 0, icon: Users },
    {
      id: 'subscribers',
      label: 'Subscribers',
      count: data?.newsletterStats?.subscribed ?? data?.newsletterSubscribers?.length ?? 0,
      icon: Mail,
    },
    { id: 'behavior', label: 'Behavior', count: data?.behavior.totalEvents ?? 0, icon: Activity },
  ];

  const handleToggleSubscriberStatus = async (sub: AdminNewsletterSubscriber) => {
    const nextStatus = sub.status === 'subscribed' ? 'unsubscribed' : 'subscribed';
    setUpdatingSubscriberId(sub.id);
    try {
      await adminFetch(`/api/admin/newsletter/${encodeURIComponent(sub.id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(
        nextStatus === 'subscribed' ? `Re-subscribed ${sub.email}` : `Unsubscribed ${sub.email}`
      );
      await fetchOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update subscriber.');
    } finally {
      setUpdatingSubscriberId(null);
    }
  };

  const handleDeleteSubscriber = async (sub: AdminNewsletterSubscriber) => {
    setUpdatingSubscriberId(sub.id);
    try {
      await adminFetch(`/api/admin/newsletter/${encodeURIComponent(sub.id)}`, {
        method: 'DELETE',
      });
      showToast(`Removed ${sub.email}`);
      await fetchOverview();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete subscriber.');
    } finally {
      setUpdatingSubscriberId(null);
    }
  };

  const handleExportSubscribersCsv = (list: AdminNewsletterSubscriber[]) => {
    const header = ['email', 'status', 'source', 'subscribed_at', 'unsubscribed_at'];
    const rows = list.map((s) => [
      s.email,
      s.status,
      s.source,
      s.subscribedAt,
      s.unsubscribedAt || '',
    ]);
    const csv = [header, ...rows]
      .map((cols) => cols.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `melibrary-subscribers-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const normalizedQuery = adminSearch.trim().toLowerCase();
  const filteredOrders = data
    ? data.orders.filter(
        (o) =>
          !normalizedQuery ||
          o.orderNumber.toLowerCase().includes(normalizedQuery) ||
          o.customerName.toLowerCase().includes(normalizedQuery) ||
          o.customerEmail.toLowerCase().includes(normalizedQuery)
      )
    : [];
  const filteredUsers = data
    ? data.users.filter(
        (u) =>
          !normalizedQuery ||
          (u.displayName || '').toLowerCase().includes(normalizedQuery) ||
          (u.email || '').toLowerCase().includes(normalizedQuery)
      )
    : [];
  const filteredSubscribers = (data?.newsletterSubscribers || []).filter((s) => {
    if (subscriberFilter !== 'all' && s.status !== subscriberFilter) return false;
    if (!normalizedQuery) return true;
    return (
      s.email.toLowerCase().includes(normalizedQuery) ||
      s.source.toLowerCase().includes(normalizedQuery)
    );
  });

  return (
    <div className="w-full px-4 sm:px-6 lg:px-10 py-6 sm:py-8 space-y-6 bg-[#FAFAFC] min-h-[calc(100vh-4rem)]">
      {/* Executive Command Header */}
      <div className="rounded-2xl border border-black/[0.08] bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.12)]">
        <div className="flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#EAF4FF] to-[#FFE1E2] border border-[#1E90FF]/20 flex items-center justify-center text-[#1873CC] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold text-[#1D1D1F] tracking-tight">
              {new Date().toLocaleDateString('en-US', {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
                year: 'numeric',
              })}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 sm:w-56">
            <Search className="w-3.5 h-3.5 text-[#86868B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={adminSearch}
              onChange={(e) => setAdminSearch(e.target.value)}
              placeholder="Search orders, users..."
              aria-label="Search admin records"
              className="w-full h-9 pl-8 pr-3 rounded-xl bg-[#F5F5F7] border border-black/[0.08] text-xs text-[#1D1D1F] placeholder:text-[#86868B] focus:outline-none focus:bg-white focus:border-[#1873CC]/40"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setEditingBookId(null);
              setBookForm(EMPTY_BOOK_FORM);
              setTab('books');
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 liquid-cta-blue rounded-xl text-xs font-medium cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Book</span>
          </button>

          <button
            type="button"
            onClick={() => void fetchOverview()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#F5F5F7] hover:bg-[#EBEBEF] border border-black/[0.08] rounded-xl text-xs font-medium text-[#1D1D1F] cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Supabase setup banner if not yet configured */}
      {data && !data.supabaseConfigured && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <div>
            <span className="font-semibold">Supabase keys not configured yet:</span> Add{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">SUPABASE_URL</code> and{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">SUPABASE_SERVICE_ROLE_KEY</code>{' '}
            in <code className="font-mono bg-amber-100 px-1 rounded">backend/.env</code> and run{' '}
            <code className="font-mono bg-amber-100 px-1 rounded">backend/config/supabase_schema.sql</code>{' '}
            in Supabase SQL Editor to persist books, categories, offers, and behavior events.
          </div>
        </div>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {error}
        </div>
      )}

      {/* Mobile Horizontal Tabs */}
      <div className="flex lg:hidden items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'liquid-cta-blue'
                  : 'bg-white border border-black/[0.08] text-[#515154] hover:text-[#1D1D1F]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
              {typeof item.count === 'number' && (
                <span className={`px-1.5 py-0.5 rounded-full text-[10px] tabular-nums ${active ? 'bg-white/20 text-white' : 'bg-[#F5F5F7] text-[#6E6E73]'}`}>
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[232px_1fr] gap-6 items-start">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden lg:flex flex-col gap-4 sticky top-20">
          <nav
            aria-label="Admin sections"
            className="rounded-2xl border border-black/[0.08] bg-white p-2.5 space-y-1 shadow-[0_8px_24px_-16px_rgba(15,23,42,0.08)]"
          >
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#EAF4FF] text-[#1873CC] font-semibold'
                      : 'text-[#515154] hover:bg-[#F5F5F7] hover:text-[#1D1D1F]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-[#1873CC]' : 'text-[#86868B]'}`} />
                    <span>{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] tabular-nums ${
                        active
                          ? 'bg-[#1873CC] text-white'
                          : 'bg-[#F5F5F7] text-[#6E6E73]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {data && (
            <div className="rounded-2xl border border-black/[0.08] bg-white p-4 space-y-2.5 text-xs">
              <p className="font-semibold text-[#1D1D1F]">System Status</p>
              <div className="flex items-center justify-between text-[#515154]">
                <span>Supabase DB</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${data.supabaseConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {data.supabaseConfigured ? 'Connected' : 'Local Mode'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#515154]">
                <span>Firebase Admin</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${data.serviceAccountConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-[#F5F5F7] text-[#6E6E73]'}`}>
                  {data.serviceAccountConfigured ? 'Ready' : 'Basic'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[#515154]">
                <span>Email Delivery</span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${data.emailProviderConfigured ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                  {data.emailProviderConfigured ? 'Resend' : 'Log Only'}
                </span>
              </div>
            </div>
          )}
        </aside>

        {/* Main Content Area */}
        <div className="min-w-0 space-y-6">
          {loading && !data ? (
            <div className="rounded-2xl border border-black/[0.08] bg-white py-20 flex items-center justify-center gap-2 text-sm text-[#6E6E73]">
              <Loader2 className="w-4 h-4 animate-spin text-[#1873CC]" />
              <span>Loading admin workspace...</span>
            </div>
          ) : data ? (
            <>
              {/* Overview & Revenue */}
              {tab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-2 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.12)]">
                      <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                        <span className="font-medium">Revenue Generated</span>
                        <span className="w-8 h-8 rounded-xl bg-[#EAF4FF] text-[#1873CC] inline-flex items-center justify-center">
                          <DollarSign className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="font-serif text-2xl font-semibold text-[#1D1D1F] tabular-nums">
                        {formatKES(data.metrics.totalRevenueKes)}
                      </p>
                      <p className="text-xs text-[#515154] tabular-nums">
                        Avg order{' '}
                        {formatKES(
                          data.metrics.paidOrders > 0
                            ? Math.round(data.metrics.totalRevenueKes / data.metrics.paidOrders)
                            : 0
                        )}
                      </p>
                    </div>

                    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-2 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.12)]">
                      <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                        <span className="font-medium">Total Orders</span>
                        <span className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-700 inline-flex items-center justify-center">
                          <Package className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="font-serif text-2xl font-semibold text-[#1D1D1F] tabular-nums">
                        {data.metrics.totalOrders}
                      </p>
                      <p className="text-xs text-[#515154] tabular-nums">
                        {data.metrics.paidOrders} paid · {data.metrics.pendingOrders} pending
                      </p>
                    </div>

                    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-2 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.12)]">
                      <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                        <span className="font-medium">Signed Users</span>
                        <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-700 inline-flex items-center justify-center">
                          <Users className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="font-serif text-2xl font-semibold text-[#1D1D1F] tabular-nums">
                        {data.metrics.totalUsers}
                      </p>
                      <p className="text-xs text-[#515154] tabular-nums">
                        {data.users.filter((u) => u.emailVerified).length} verified accounts
                      </p>
                    </div>

                    <div className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-2 shadow-[0_8px_20px_-16px_rgba(15,23,42,0.12)]">
                      <div className="flex items-center justify-between text-xs text-[#6E6E73]">
                        <span className="font-medium">Catalog &amp; Offers</span>
                        <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-700 inline-flex items-center justify-center">
                          <Tag className="w-4 h-4" />
                        </span>
                      </div>
                      <p className="font-serif text-2xl font-semibold text-[#1D1D1F] tabular-nums">
                        {data.metrics.totalBooks} books
                      </p>
                      <p className="text-xs text-[#515154] tabular-nums">
                        {data.metrics.totalCategories} categories · {data.metrics.activeOffers} active offers
                      </p>
                    </div>
                  </div>

                  {/* Quick Actions Strip */}
                  <div className="rounded-2xl border border-black/[0.08] bg-white p-4 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#1D1D1F]">Quick Actions</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setTab('books')}
                        className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] text-xs font-medium text-[#1D1D1F] cursor-pointer"
                      >
                        Manage Books
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('offers')}
                        className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] text-xs font-medium text-[#1D1D1F] cursor-pointer"
                      >
                        Create Promo Offer
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] text-xs font-medium text-[#1D1D1F] cursor-pointer"
                      >
                        Inspect Orders ({data.metrics.pendingOrders} pending)
                      </button>
                    </div>
                  </div>

                  {/* Charts Row 1 */}
                  <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                    <div className="xl:col-span-7">
                      <RevenueTrendChart orders={data.orders} />
                    </div>
                    <div className="xl:col-span-5">
                      <PaymentSplitDonut orders={data.orders} />
                    </div>
                  </div>

                  {/* Charts Row 2 */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    <CategoryBreakdownChart books={data.books} />
                    <BehaviorBarChart eventBreakdown={data.behavior.eventBreakdown} />
                  </div>

                  {/* Recent Orders Snapshot */}
                  <div className="rounded-2xl border border-black/[0.08] bg-white overflow-hidden">
                    <div className="px-5 py-4 border-b border-black/[0.06] flex items-center justify-between">
                      <h2 className="font-serif text-lg font-semibold text-[#1D1D1F]">Recent Orders</h2>
                      <button
                        type="button"
                        onClick={() => setTab('orders')}
                        className="text-xs font-medium text-[#1873CC] hover:underline cursor-pointer"
                      >
                        View all →
                      </button>
                    </div>
                    {data.orders.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#6E6E73]">No orders recorded yet.</div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-[#F5F5F7] text-[#515154]">
                            <tr>
                              <th className="px-4 py-2.5 font-medium">Order</th>
                              <th className="px-4 py-2.5 font-medium">Customer</th>
                              <th className="px-4 py-2.5 font-medium">Amount</th>
                              <th className="px-4 py-2.5 font-medium">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-black/[0.06]">
                            {data.orders.slice(0, 5).map((order) => (
                              <tr key={order.id} className="hover:bg-[#FAFAFC]">
                                <td className="px-4 py-2.5 font-mono font-medium text-[#1D1D1F]">{order.orderNumber}</td>
                                <td className="px-4 py-2.5 text-[#515154]">{order.customerName}</td>
                                <td className="px-4 py-2.5 font-medium text-[#1D1D1F] tabular-nums">{formatKES(order.baseSubtotalKes)}</td>
                                <td className="px-4 py-2.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                      order.status === 'PAID'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-amber-50 text-amber-700'
                                    }`}
                                  >
                                    {order.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

          {/* Books Management */}
          {tab === 'books' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => void handleSaveBook(e)}
                className="lg:col-span-5 rounded-2xl border border-black/[0.08] bg-white p-5 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-serif text-lg font-semibold text-[#1D1D1F] flex items-center gap-2">
                    <BookPlus className="w-4 h-4 text-[#1873CC]" />
                    <span>{editingBookId ? 'Edit Book' : 'Add New Book'}</span>
                  </h2>
                  {editingBookId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBookId(null);
                        setBookForm(EMPTY_BOOK_FORM);
                      }}
                      className="text-xs text-[#1873CC] hover:underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <input
                  type="text"
                  required
                  value={bookForm.title}
                  onChange={(e) => setBookForm({ ...bookForm, title: e.target.value })}
                  placeholder="Book Title *"
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />
                <input
                  type="text"
                  value={bookForm.subtitle}
                  onChange={(e) => setBookForm({ ...bookForm, subtitle: e.target.value })}
                  placeholder="Subtitle"
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    required
                    value={bookForm.author}
                    onChange={(e) => setBookForm({ ...bookForm, author: e.target.value })}
                    placeholder="Author *"
                    className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                  />
                  <input
                    type="text"
                    list="admin-category-options"
                    value={bookForm.category}
                    onChange={(e) => setBookForm({ ...bookForm, category: e.target.value })}
                    placeholder="Category"
                    className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                  />
                  <datalist id="admin-category-options">
                    {data.categories.map((c) => (
                      <option key={c.id} value={c.name} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#515154] mb-1">
                    Web Reading Price (KES 70–110, divisible by 5)
                  </label>
                  <input
                    type="number"
                    min={70}
                    max={110}
                    step={5}
                    required
                    value={bookForm.pdf_kes_price}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setBookForm({
                        ...bookForm,
                        epub_kes_price: val,
                        pdf_kes_price: val,
                      });
                    }}
                    placeholder="70, 75, 80, ..., 110"
                    className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                  />
                  <p className="text-[11px] text-[#6E6E73] mt-1">
                    Allowed base prices: KES 70, 75, 80, 85, 90, 95, 100, 105, 110. Algorithmic behavioral discounts apply automatically.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={bookForm.epub_isbn}
                    onChange={(e) => setBookForm({ ...bookForm, epub_isbn: e.target.value })}
                    placeholder="EPUB ISBN"
                    className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                  />
                  <input
                    type="text"
                    value={bookForm.pdf_isbn}
                    onChange={(e) => setBookForm({ ...bookForm, pdf_isbn: e.target.value })}
                    placeholder="PDF ISBN"
                    className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                  />
                </div>

                {/* Cover Image Bucket Upload + URL */}
                <div className="space-y-2 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-[#1D1D1F]">
                      Cover Image (book-covers bucket)
                    </span>
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#1D1D1F] hover:bg-[#EBEBEF] cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#1873CC]" />
                      <span>{uploadingAsset === 'cover' ? 'Uploading...' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingAsset !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadAsset('cover', file);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={bookForm.cover_image}
                    onChange={(e) => setBookForm({ ...bookForm, cover_image: e.target.value })}
                    placeholder="Cover Image URL (auto-filled on upload)"
                    className="w-full px-3 py-2 liquid-glass-input rounded-xl text-xs"
                  />
                  {bookForm.cover_image && (
                    <img
                      src={bookForm.cover_image}
                      alt="Cover preview"
                      className="h-20 w-14 object-cover rounded-md border border-black/10"
                    />
                  )}
                </div>

                {/* Single PDF Upload -> Auto-converts to PDF & EPUB in private bucket */}
                <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7]/60 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-medium text-[#1D1D1F] block">
                        Book PDF (Auto-converts to PDF &amp; EPUB)
                      </span>
                      <span className="text-[11px] text-[#6E6E73]">
                        Stored securely in private bucket
                      </span>
                    </div>
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-black/10 text-xs font-medium text-[#1D1D1F] hover:bg-[#EBEBEF] cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5 text-[#1873CC]" />
                      <span>
                        {uploadingAsset === 'pdf' ? 'Converting...' : 'Upload PDF'}
                      </span>
                      <input
                        type="file"
                        accept=".pdf,application/pdf"
                        disabled={uploadingAsset !== null}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadAsset('pdf', file);
                          e.target.value = '';
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] text-[#515154]">
                    <span>
                      PDF:{' '}
                      <strong className="text-[#1D1D1F]">
                        {bookForm.pdf_storage_path
                          ? `Ready (${bookForm.pdf_file_size || 'stored'})`
                          : 'Pending'}
                      </strong>
                    </span>
                    <span>·</span>
                    <span>
                      EPUB:{' '}
                      <strong className="text-[#1D1D1F]">
                        {bookForm.epub_storage_path
                          ? `Converted (${bookForm.epub_file_size || 'stored'})`
                          : 'Auto-generated on PDF upload'}
                      </strong>
                    </span>
                  </div>
                </div>

                <textarea
                  rows={3}
                  value={bookForm.description}
                  onChange={(e) => setBookForm({ ...bookForm, description: e.target.value })}
                  placeholder="Book Description"
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />

                <div className="flex flex-wrap gap-4 text-xs text-[#515154]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookForm.featured}
                      onChange={(e) => setBookForm({ ...bookForm, featured: e.target.checked })}
                    />
                    Featured
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookForm.trending}
                      onChange={(e) => setBookForm({ ...bookForm, trending: e.target.checked })}
                    />
                    Trending
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={bookForm.new_arrival}
                      onChange={(e) => setBookForm({ ...bookForm, new_arrival: e.target.checked })}
                    />
                    New Arrival
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={savingBook}
                  className="w-full py-2.5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
                >
                  {savingBook
                    ? 'Saving...'
                    : editingBookId
                      ? 'Update Book'
                      : 'Add Book'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {data.books.length === 0 ? (
                  <div className="rounded-2xl border border-black/[0.08] bg-white p-8 text-center text-sm text-[#6E6E73]">
                    No books in catalog yet. Add your first book using the form.
                  </div>
                ) : (
                  data.books.map((book) => (
                    <div
                      key={book.id}
                      className="rounded-2xl border border-black/[0.08] bg-white p-4 flex items-center justify-between gap-4"
                    >
                      <div className="min-w-0">
                        <h3 className="font-serif font-semibold text-[#1D1D1F] truncate">
                          {book.title}
                        </h3>
                        <p className="text-xs text-[#515154]">
                          {book.author} · {book.category} · EPUB {formatKES(book.epub_kes_price)} ·
                          PDF {formatKES(book.pdf_kes_price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditBookClick(book)}
                          aria-label={`Edit ${book.title}`}
                          className="p-2 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] text-[#1D1D1F] cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBook(book.id)}
                          aria-label={`Delete ${book.title}`}
                          className="p-2 rounded-lg bg-[#EAF4FF] hover:bg-red-100 text-[#1873CC] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Categories */}
          {tab === 'categories' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => void handleAddCategory(e)}
                className="lg:col-span-5 rounded-2xl border border-black/[0.08] bg-white p-5 space-y-3"
              >
                <h2 className="font-serif text-lg font-semibold text-[#1D1D1F] flex items-center gap-2">
                  <FolderPlus className="w-4 h-4 text-[#1873CC]" />
                  <span>Add Book Category</span>
                </h2>
                <input
                  type="text"
                  required
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  placeholder="Category Name *"
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />
                <input
                  type="text"
                  value={categoryDesc}
                  onChange={(e) => setCategoryDesc(e.target.value)}
                  placeholder="Short description (optional)"
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="w-full py-2.5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
                >
                  {savingCategory ? 'Adding...' : 'Add Category'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {data.categories.length === 0 ? (
                  <div className="rounded-2xl border border-black/[0.08] bg-white p-8 text-center text-sm text-[#6E6E73]">
                    No categories added yet.
                  </div>
                ) : (
                  data.categories.map((cat) => (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-black/[0.08] bg-white p-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <h3 className="font-medium text-[#1D1D1F]">{cat.name}</h3>
                        {cat.description && (
                          <p className="text-xs text-[#6E6E73]">{cat.description}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(cat.id)}
                        className="p-2 rounded-lg bg-[#EAF4FF] hover:bg-red-100 text-[#1873CC] cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Offers */}
          {tab === 'offers' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={(e) => void handleCreateOffer(e)}
                className="lg:col-span-5 rounded-2xl border border-black/[0.08] bg-white p-5 space-y-3"
              >
                <h2 className="font-serif text-lg font-semibold text-[#1D1D1F] flex items-center gap-2">
                  <Tag className="w-4 h-4 text-[#1873CC]" />
                  <span>Create Promotional Offer</span>
                </h2>
                <input
                  type="text"
                  required
                  value={offerTitle}
                  onChange={(e) => setOfferTitle(e.target.value)}
                  placeholder="Offer Title (e.g. Weekend Reader Sale) *"
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={offerDiscount}
                      onChange={(e) => setOfferDiscount(Math.min(30, Math.max(1, Number(e.target.value) || 1)))}
                      placeholder="Discount % (1–30)"
                      className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                    />
                    <p className="text-[11px] text-[#6E6E73] mt-1">1%–30% max (floor KES 50)</p>
                  </div>
                  <input
                    type="text"
                    value={offerPromoCode}
                    onChange={(e) => setOfferPromoCode(e.target.value)}
                    placeholder="Promo Code (optional)"
                    className="w-full h-[38px] px-3 py-2 liquid-glass-input rounded-xl text-sm uppercase"
                  />
                </div>
                <select
                  value={offerBookId}
                  onChange={(e) => {
                    setOfferBookId(e.target.value);
                    if (e.target.value) setOfferCategory('');
                  }}
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                >
                  <option value="">All Books / By Category</option>
                  {data.books.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
                <select
                  value={offerCategory}
                  disabled={Boolean(offerBookId)}
                  onChange={(e) => setOfferCategory(e.target.value)}
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm disabled:opacity-50"
                >
                  <option value="">
                    {offerBookId ? 'Specific book selected above' : 'Storewide (All Categories)'}
                  </option>
                  {data.categories.map((c) => (
                    <option key={c.id} value={c.name}>
                      Category: {c.name}
                    </option>
                  ))}
                </select>
                <input
                  type="datetime-local"
                  value={offerExpiresAt}
                  onChange={(e) => setOfferExpiresAt(e.target.value)}
                  className="w-full px-3 py-2 liquid-glass-input rounded-xl text-sm"
                />
                <button
                  type="submit"
                  disabled={savingOffer}
                  className="w-full py-2.5 liquid-cta-blue text-sm font-medium rounded-xl cursor-pointer"
                >
                  {savingOffer ? 'Creating...' : 'Create Offer'}
                </button>
              </form>

              <div className="lg:col-span-7 space-y-3">
                {data.offers.length === 0 ? (
                  <div className="rounded-2xl border border-black/[0.08] bg-white p-8 text-center text-sm text-[#6E6E73]">
                    No promotional offers created yet.
                  </div>
                ) : (
                  data.offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="rounded-2xl border border-black/[0.08] bg-white p-4 flex items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="font-medium text-[#1D1D1F]">{offer.title}</h3>
                          <span
                            className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                              offer.active
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-[#F5F5F7] text-[#6E6E73]'
                            }`}
                          >
                            {offer.active ? `${offer.discount_percent}% OFF` : 'Paused'}
                          </span>
                        </div>
                        <p className="text-xs text-[#6E6E73] mt-0.5">
                          {offer.promo_code ? `Code: ${offer.promo_code} · ` : ''}
                          {offer.book_id
                            ? data.books.find((b) => b.id === offer.book_id)?.title || offer.book_id
                            : offer.category || 'Storewide'}
                          {offer.expires_at ? ` · Ends ${new Date(offer.expires_at).toLocaleDateString()}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleOffer(offer)}
                          className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] text-xs font-medium text-[#1D1D1F] cursor-pointer"
                        >
                          {offer.active ? 'Pause' : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteOffer(offer.id)}
                          className="p-2 rounded-lg bg-[#EAF4FF] hover:bg-red-100 text-[#1873CC] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Orders */}
          {tab === 'orders' && (
            <div className="rounded-2xl border border-black/[0.08] bg-white overflow-x-auto">
              {filteredOrders.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#6E6E73]">
                  No matching orders found.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F5F5F7] text-[#515154]">
                    <tr>
                      <th className="px-4 py-3 font-medium">Order #</th>
                      <th className="px-4 py-3 font-medium">Customer</th>
                      <th className="px-4 py-3 font-medium">Items</th>
                      <th className="px-4 py-3 font-medium">Provider</th>
                      <th className="px-4 py-3 font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                      <th className="px-4 py-3 font-medium">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.06]">
                    {filteredOrders.map((order) => (
                      <tr key={order.id}>
                        <td className="px-4 py-3 font-mono font-medium text-[#1D1D1F]">
                          {order.orderNumber}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-medium text-[#1D1D1F]">{order.customerName}</div>
                          <div className="text-[#6E6E73]">{order.customerEmail}</div>
                        </td>
                        <td className="px-4 py-3 text-[#515154]">
                          {order.items.map((i) => `${i.title} (${i.format.toUpperCase()})`).join(', ')}
                        </td>
                        <td className="px-4 py-3 text-[#515154]">{order.provider}</td>
                        <td className="px-4 py-3 font-medium text-[#1D1D1F]">
                          {formatKES(order.baseSubtotalKes)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${
                              order.status === 'PAID'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {order.status === 'PAID' && <CheckCircle2 className="w-3 h-3" />}
                            {order.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[#6E6E73]">
                          {new Date(order.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* Signed Users */}
          {tab === 'users' && (
            <div className="space-y-3">
              {!data.serviceAccountConfigured && (
                <div className="rounded-xl border border-black/[0.08] bg-[#F5F5F7] px-4 py-3 text-xs text-[#515154]">
                  To list all Firebase Auth users (beyond users with orders), add your Firebase{' '}
                  <code className="font-mono">FIREBASE_CLIENT_EMAIL</code> and{' '}
                  <code className="font-mono">FIREBASE_PRIVATE_KEY</code> service account
                  credentials in <code className="font-mono">backend/.env</code>.
                </div>
              )}
              <div className="rounded-2xl border border-black/[0.08] bg-white divide-y divide-black/[0.06]">
                {filteredUsers.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#6E6E73]">
                    No matching users found.
                  </div>
                ) : (
                  filteredUsers.map((u) => (
                    <div key={u.uid} className="p-4 flex items-center justify-between gap-4">
                      <div className="flex items-center gap-3 min-w-0">
                        {u.photoURL ? (
                          <img
                            src={u.photoURL}
                            alt={u.displayName}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border border-black/10"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-[#EAF4FF] text-[#1873CC] flex items-center justify-center text-xs font-semibold">
                            {(u.displayName || u.email || 'R')[0].toUpperCase()}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1D1D1F] truncate">
                            {u.displayName}
                          </p>
                          <p className="text-xs text-[#6E6E73] truncate">{u.email}</p>
                        </div>
                      </div>
                      <div className="text-right text-xs text-[#6E6E73] shrink-0">
                        <p>{u.emailVerified ? 'Verified' : 'Unverified'}</p>
                        {u.lastSignInAt && (
                          <p>Last seen {new Date(u.lastSignInAt).toLocaleDateString()}</p>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* User Behavior */}
          {tab === 'subscribers' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-black/[0.08] bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-lg font-semibold text-[#1D1D1F] flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#1873CC]" />
                    <span>Newsletter Subscribers ({filteredSubscribers.length})</span>
                  </h2>
                  <p className="text-xs text-[#6E6E73] mt-0.5">
                    {data.newsletterStats?.subscribed ?? 0} active · {data.newsletterStats?.unsubscribed ?? 0} unsubscribed
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(['all', 'subscribed', 'unsubscribed'] as const).map((statusKey) => (
                    <button
                      key={statusKey}
                      type="button"
                      onClick={() => setSubscriberFilter(statusKey)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize cursor-pointer ${
                        subscriberFilter === statusKey
                          ? 'bg-[#EAF4FF] text-[#1873CC] font-semibold'
                          : 'bg-[#F5F5F7] text-[#515154] hover:text-[#1D1D1F]'
                      }`}
                    >
                      {statusKey}
                    </button>
                  ))}

                  <button
                    type="button"
                    disabled={filteredSubscribers.length === 0}
                    onClick={() => handleExportSubscribersCsv(filteredSubscribers)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] disabled:opacity-50 text-xs font-medium text-[#1D1D1F] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-white divide-y divide-black/[0.06]">
                {filteredSubscribers.length === 0 ? (
                  <div className="p-10 text-center text-sm text-[#6E6E73]">
                    No newsletter subscribers match your current filter.
                  </div>
                ) : (
                  filteredSubscribers.map((sub) => (
                    <div
                      key={sub.id}
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-[#1D1D1F] truncate">{sub.email}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                              sub.status === 'subscribed'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-[#F5F5F7] text-[#6E6E73]'
                            }`}
                          >
                            {sub.status === 'subscribed' ? 'Active' : 'Unsubscribed'}
                          </span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] bg-[#F5F5F7] text-[#6E6E73]">
                            {sub.source}
                          </span>
                        </div>
                        <p className="text-[#6E6E73]">
                          Joined {new Date(sub.subscribedAt).toLocaleDateString()}
                          {sub.unsubscribedAt
                            ? ` · Unsubscribed ${new Date(sub.unsubscribedAt).toLocaleDateString()}`
                            : ''}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={updatingSubscriberId === sub.id}
                          onClick={() => void handleToggleSubscriberStatus(sub)}
                          className="px-3 py-1.5 rounded-lg bg-[#F5F5F7] hover:bg-[#EBEBEF] text-xs font-medium text-[#1D1D1F] cursor-pointer disabled:opacity-50"
                        >
                          {sub.status === 'subscribed' ? 'Unsubscribe' : 'Re-subscribe'}
                        </button>
                        <button
                          type="button"
                          disabled={updatingSubscriberId === sub.id}
                          onClick={() => void handleDeleteSubscriber(sub)}
                          aria-label={`Remove ${sub.email}`}
                          className="p-1.5 rounded-lg text-[#DC2626] hover:bg-red-50 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {tab === 'behavior' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                <BehaviorBarChart eventBreakdown={data.behavior.eventBreakdown} />
                <TopViewedBooksChart books={data.behavior.topViewedBooks} />
              </div>

              <div className="rounded-2xl border border-black/[0.08] bg-white divide-y divide-black/[0.06]">
                <div className="p-4 flex items-center justify-between gap-2">
                  <h2 className="font-serif text-lg font-semibold text-[#1D1D1F] flex items-center gap-2">
                    <Activity className="w-4 h-4 text-[#1873CC]" />
                    <span>Recent Reader Activity ({data.behavior.totalEvents})</span>
                  </h2>
                </div>
                {data.behavior.recentEvents.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#6E6E73]">
                    No reader events recorded yet.
                  </div>
                ) : (
                  data.behavior.recentEvents.map((ev) => (
                    <div key={ev.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-[#1873CC]">
                          {ev.event_type}
                        </span>
                        {ev.book_title && (
                          <span className="text-[#1D1D1F]"> · {ev.book_title}</span>
                        )}
                        <p className="text-[#6E6E73] truncate">
                          {ev.user_email || ev.user_id}
                        </p>
                      </div>
                      <span className="text-[#6E6E73] shrink-0">
                        {new Date(ev.created_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
