import type { ActiveView } from '../components/Navbar';
import { BOOKS } from '../data/books';
import type { Book, ReviewItem } from '../types/bookstore';

interface PageSeoOptions {
  activeView: ActiveView;
  selectedBook: Book | null;
  reviewsForSelectedBook?: ReviewItem[];
  catalogBooks?: Book[];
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
  catalogBooks,
}: PageSeoOptions): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return;
  }

  const origin = window.location.origin;
  const defaultImage = `${origin}/src/assets/images/hero_bookstore_showcase_1795784402579.jpg`;
  const liveBooks = catalogBooks && catalogBooks.length > 0 ? catalogBooks : BOOKS;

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
    const lowPrice = Math.min(
      selectedBook.editions.epub.kesPrice,
      selectedBook.editions.pdf.kesPrice
    );
    const highPrice = Math.max(
      selectedBook.editions.epub.kesPrice,
      selectedBook.editions.pdf.kesPrice
    );
    const gtin13 = selectedBook.editions.epub.isbn.replace(/\D/g, '');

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

    const productNode: Record<string, unknown> = {
      '@type': ['Book', 'Product'],
      '@id': `${canonicalUrl}#product`,
      name: selectedBook.title,
      alternateName: selectedBook.subtitle,
      url: canonicalUrl,
      image: [imageUrl],
      description,
      sku: selectedBook.slug,
      ...(gtin13.length === 13 ? { gtin13 } : {}),
      isbn: selectedBook.editions.epub.isbn,
      genre: selectedBook.category,
      category: selectedBook.category,
      inLanguage: 'en',
      datePublished: String(selectedBook.publishedYear),
      numberOfPages: selectedBook.pages,
      bookFormat: 'https://schema.org/EBook',
      brand: {
        '@type': 'Brand',
        name: selectedBook.publisher || 'MeLibrary Press',
      },
      author: {
        '@type': 'Person',
        name: selectedBook.author,
      },
      publisher: {
        '@type': 'Organization',
        name: selectedBook.publisher || 'MeLibrary Press',
        url: `${origin}/`,
      },
      offers: {
        '@type': 'AggregateOffer',
        url: canonicalUrl,
        priceCurrency: 'KES',
        lowPrice: String(lowPrice),
        highPrice: String(highPrice),
        offerCount: 2,
        availability: 'https://schema.org/InStock',
        offers: [
          {
            '@type': 'Offer',
            name: `${selectedBook.title} (EPUB Edition)`,
            url: canonicalUrl,
            sku: `${selectedBook.slug}-epub`,
            price: String(selectedBook.editions.epub.kesPrice),
            priceCurrency: 'KES',
            availability: 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: {
              '@type': 'Organization',
              name: 'MeLibrary',
            },
          },
          {
            '@type': 'Offer',
            name: `${selectedBook.title} (PDF Edition)`,
            url: canonicalUrl,
            sku: `${selectedBook.slug}-pdf`,
            price: String(selectedBook.editions.pdf.kesPrice),
            priceCurrency: 'KES',
            availability: 'https://schema.org/InStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: {
              '@type': 'Organization',
              name: 'MeLibrary',
            },
          },
        ],
      },
      workExample: [
        {
          '@type': 'Book',
          bookFormat: 'https://schema.org/EBook',
          encodingFormat: 'application/epub+zip',
          isbn: selectedBook.editions.epub.isbn,
          name: `${selectedBook.title} (EPUB Edition)`,
        },
        {
          '@type': 'Book',
          bookFormat: 'https://schema.org/EBook',
          encodingFormat: 'application/pdf',
          isbn: selectedBook.editions.pdf.isbn,
          name: `${selectedBook.title} (PDF Edition)`,
        },
      ],
    };

    if (avgRating && reviewCount > 0) {
      productNode.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: avgRating,
        reviewCount: String(reviewCount),
        bestRating: '5',
        worstRating: '1',
      };
      productNode.review = reviewsForSelectedBook.slice(0, 5).map((rev) => ({
        '@type': 'Review',
        author: {
          '@type': 'Person',
          name: rev.authorName,
        },
        name: rev.title,
        reviewBody: rev.comment,
        reviewRating: {
          '@type': 'Rating',
          ratingValue: String(rev.rating),
          bestRating: '5',
          worstRating: '1',
        },
      }));
    }

    upsertJsonLd({
      '@context': 'https://schema.org',
      '@graph': [
        productNode,
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Catalog',
              item: `${origin}/`,
            },
            {
              '@type': 'ListItem',
              position: 2,
              name: selectedBook.title,
              item: canonicalUrl,
            },
          ],
        },
      ],
    });
    return;
  }

  if (
    activeView === 'checkout' ||
    activeView === 'orders' ||
    activeView === 'wishlist' ||
    activeView === 'account' ||
    activeView === 'admin'
  ) {
    const sectionMeta: Record<
      Exclude<ActiveView, 'home' | 'book'>,
      { title: string; description: string }
    > = {
      checkout: {
        title: 'Secure Checkout — MeLibrary',
        description:
          'Complete your digital book order securely via M-Pesa STK Push or international card with instant EPUB and PDF access on MeLibrary.',
      },
      orders: {
        title: 'My Digital Library & Orders — MeLibrary',
        description:
          'Access your purchased DRM-free EPUB and print-grade PDF editions, order receipts, and instant downloads in your MeLibrary account.',
      },
      wishlist: {
        title: 'Saved Reading Wishlist — MeLibrary',
        description:
          'Review and manage your saved digital editions across fiction, architecture, natural history, culinary, essays, and science on MeLibrary.',
      },
      account: {
        title: 'Reader Account & Reading Interests — MeLibrary',
        description:
          'Personalize your reading interests, manage your synced shelf, and explore tailored digital book recommendations on MeLibrary.',
      },
      admin: {
        title: 'Catalog Management — MeLibrary',
        description:
          'Manage MeLibrary digital catalog editions, categories, promotional offers, and storefront insights.',
      },
    };
    const { title, description } = sectionMeta[activeView];
    const pageUrl = `${origin}/${activeView}`;

    document.title = title;
    upsertMetaTag('name', 'robots', 'index, follow, max-image-preview:large');
    upsertMetaTag('name', 'description', description);
    upsertCanonicalLink(pageUrl);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', description);
    upsertMetaTag('property', 'og:type', 'website');
    upsertMetaTag('property', 'og:url', pageUrl);
    upsertMetaTag('property', 'og:image', defaultImage);
    upsertMetaTag('name', 'twitter:card', 'summary_large_image');
    upsertMetaTag('name', 'twitter:title', title);
    upsertMetaTag('name', 'twitter:description', description);
    upsertMetaTag('name', 'twitter:image', defaultImage);
    upsertJsonLd({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: title,
      description,
      url: pageUrl,
    });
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
        '@type': 'WebSite',
        '@id': `${homeUrl}#website`,
        name: 'MeLibrary',
        url: homeUrl,
        description: homeDescription,
      },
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
        numberOfItems: liveBooks.length,
        itemListElement: liveBooks.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          item: {
            '@type': ['Book', 'Product'],
            name: item.title,
            url: `${origin}/books/${item.slug}`,
            image: item.coverImage.startsWith('http')
              ? item.coverImage
              : `${origin}${item.coverImage}`,
            author: {
              '@type': 'Person',
              name: item.author,
            },
            offers: {
              '@type': 'Offer',
              price: String(
                Math.min(item.editions.epub.kesPrice, item.editions.pdf.kesPrice)
              ),
              priceCurrency: 'KES',
              availability: 'https://schema.org/InStock',
              url: `${origin}/books/${item.slug}`,
            },
          },
        })),
      },
    ],
  });
}
