import type { ActiveView } from '../components/Navbar';
import { BOOKS } from '../data/books';
import type { Book, ReviewItem } from '../types/bookstore';

interface PageSeoOptions {
  activeView: ActiveView;
  selectedBook: Book | null;
  reviewsForSelectedBook?: ReviewItem[];
}

function buildBookTitle(book: Book): string {
  const full = `${book.title} by ${book.author} — MeLibrary`;
  if (full.length <= 60) {
    return full;
  }
  return `${book.title} — MeLibrary`;
}

function buildBookDescription(book: Book): string {
  const base = `Read ${book.title} by ${book.author} in DRM-free EPUB and PDF formats. ${book.description}`;
  if (base.length <= 160) {
    return base;
  }
  const sliced = base.slice(0, 157);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 110 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed}...`;
}

function upsertMetaTag(
  attrName: 'name' | 'property',
  attrValue: string,
  content: string
): void {
  const selector = `meta[${attrName}="${attrValue}"]`;
  const existingNodes = Array.from(document.head.querySelectorAll(selector));
  let primary = existingNodes[0] as HTMLMetaElement | undefined;
  for (let i = 1; i < existingNodes.length; i += 1) {
    existingNodes[i].remove();
  }
  if (!primary) {
    primary = document.createElement('meta');
    primary.setAttribute(attrName, attrValue);
    document.head.appendChild(primary);
  }
  primary.setAttribute('content', content);
}

function upsertCanonicalLink(href: string): void {
  const existingNodes = Array.from(document.head.querySelectorAll('link[rel="canonical"]'));
  let primary = existingNodes[0] as HTMLLinkElement | undefined;
  for (let i = 1; i < existingNodes.length; i += 1) {
    existingNodes[i].remove();
  }
  if (!primary) {
    primary = document.createElement('link');
    primary.setAttribute('rel', 'canonical');
    document.head.appendChild(primary);
  }
  primary.setAttribute('href', href);
}

function upsertJsonLd(data: Record<string, unknown> | null): void {
  const existing = document.getElementById('melibrary-seo-jsonld');
  if (!data) {
    existing?.remove();
    return;
  }
  const scriptEl =
    existing instanceof HTMLScriptElement ? existing : document.createElement('script');
  scriptEl.id = 'melibrary-seo-jsonld';
  scriptEl.type = 'application/ld+json';
  scriptEl.textContent = JSON.stringify(data);
  if (!existing) {
    document.head.appendChild(scriptEl);
  }
}

export function applyPageSeo({
  activeView,
  selectedBook,
  reviewsForSelectedBook = [],
}: PageSeoOptions): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const origin = window.location.origin;
  const defaultImage = `${origin}/src/assets/images/hero_bookstore_showcase_1795784402579.jpg`;

  if (activeView === 'book' && selectedBook) {
    const canonicalUrl = `${origin}/books/${encodeURIComponent(selectedBook.slug)}`;
    const imageUrl = selectedBook.coverImage.startsWith('http')
      ? selectedBook.coverImage
      : `${origin}${selectedBook.coverImage}`;
    const title = buildBookTitle(selectedBook);
    const description = buildBookDescription(selectedBook);
    const reviewCount = reviewsForSelectedBook.length;
    const avgRating =
      reviewCount > 0
        ? (
            reviewsForSelectedBook.reduce((sum, item) => sum + item.rating, 0) / reviewCount
          ).toFixed(1)
        : undefined;

    document.title = title;
    upsertMetaTag('name', 'robots', 'index, follow, max-image-preview:large');
    upsertMetaTag('name', 'description', description);
    upsertCanonicalLink(canonicalUrl);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:type', 'book');
    upsertMetaTag('property', 'og:url', canonicalUrl);
    upsertMetaTag('property', 'og:image', imageUrl);
    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
    upsertMetaTag('name', 'twitter:image', imageUrl);

    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'Book',
      '@id': canonicalUrl,
      name: selectedBook.title,
      alternateName: selectedBook.subtitle,
      url: canonicalUrl,
      image: imageUrl,
      description,
      genre: selectedBook.category,
      inLanguage: 'en',
      datePublished: String(selectedBook.publishedYear),
      numberOfPages: selectedBook.pages,
      isbn: selectedBook.editions.epub.isbn,
      bookFormat: 'https://schema.org/EBook',
      author: {
        '@type': 'Person',
        name: selectedBook.author,
      },
      publisher: {
        '@type': 'Organization',
        name: selectedBook.publisher,
        url: `${origin}/`,
      },
      workExample: [
        {
          '@type': 'Book',
          bookFormat: 'https://schema.org/EBook',
          encodingFormat: 'application/epub+zip',
          isbn: selectedBook.editions.epub.isbn,
          name: `${selectedBook.title} (EPUB Edition)`,
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            price: String(selectedBook.editions.epub.kesPrice),
            priceCurrency: 'KES',
            availability: 'https://schema.org/InStock',
          },
        },
        {
          '@type': 'Book',
          bookFormat: 'https://schema.org/EBook',
          encodingFormat: 'application/pdf',
          isbn: selectedBook.editions.pdf.isbn,
          name: `${selectedBook.title} (PDF Edition)`,
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            price: String(selectedBook.editions.pdf.kesPrice),
            priceCurrency: 'KES',
            availability: 'https://schema.org/InStock',
          },
        },
      ],
    };

    if (avgRating && reviewCount > 0) {
      jsonLd.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: avgRating,
        reviewCount: String(reviewCount),
      };
    }

    upsertJsonLd(jsonLd);
    return;
  }

  if (
    activeView === 'checkout' ||
    activeView === 'orders' ||
    activeView === 'wishlist' ||
    activeView === 'account' ||
    activeView === 'admin'
  ) {
    const privateTitles: Record<Exclude<ActiveView, 'home' | 'book'>, string> = {
      checkout: 'Checkout — MeLibrary',
      orders: 'My Library — MeLibrary',
      wishlist: 'Reading Wishlist — MeLibrary',
      account: 'Reader Account — MeLibrary',
      admin: 'Admin Dashboard — MeLibrary',
    };
    const title = privateTitles[activeView];
    const description =
      'Private reader account, saved wishlist, library downloads, or checkout page on MeLibrary.';
    const privateUrl = `${origin}/${activeView}`;

    document.title = title;
    upsertMetaTag('name', 'robots', 'noindex, nofollow');
    upsertMetaTag('name', 'description', description);
    upsertCanonicalLink(privateUrl);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:type', 'website');
    upsertMetaTag('property', 'og:url', privateUrl);
    upsertMetaTag('property', 'og:image', defaultImage);
    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
    upsertMetaTag('name', 'twitter:image', defaultImage);
    upsertJsonLd(null);
    return;
  }

  const homeUrl = `${origin}/`;
  const homeTitle = 'MeLibrary — Digital Editions & Independent Bookshop';
  const homeDescription =
    'Browse fiction, architecture, natural history, culinary, essays, and science editions in DRM-free EPUB and print-grade PDF formats at MeLibrary.';

  document.title = homeTitle;
  upsertMetaTag('name', 'robots', 'index, follow, max-image-preview:large');
  upsertMetaTag('name', 'description', homeDescription);
  upsertCanonicalLink(homeUrl);
  upsertMetaTag('property', 'og:title', homeTitle);
  upsertMetaTag('property', 'og:description', homeDescription);
  upsertMetaTag('property', 'og:type', 'website');
  upsertMetaTag('property', 'og:url', homeUrl);
  upsertMetaTag('property', 'og:image', defaultImage);
  upsertMetaTag('name', 'twitter:card', 'summary_large_image');
  upsertMetaTag('name', 'twitter:title', homeTitle);
  upsertMetaTag('name', 'twitter:description', homeDescription);
  upsertMetaTag('name', 'twitter:image', defaultImage);

  upsertJsonLd({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BookStore',
        '@id': `${homeUrl}#bookstore`,
        name: 'MeLibrary',
        url: homeUrl,
        description: homeDescription,
        image: defaultImage,
      },
      {
        '@type': 'ItemList',
        name: 'MeLibrary Digital Editions',
        numberOfItems: BOOKS.length,
        itemListElement: BOOKS.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          url: `${origin}/books/${item.slug}`,
          name: `${item.title} by ${item.author}`,
        })),
      },
    ],
  });
}
