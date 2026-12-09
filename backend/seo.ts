import type { Request } from 'express';
import { SERVER_CATALOG, type ServerBook } from './catalog.ts';

export interface ResolvedSeoPayload {
  indexable: boolean;
  robots: string;
  xRobotsTag: string;
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'book';
  imageUrl: string;
  jsonLd: Record<string, unknown> | null;
}

const RESTRICTED_PATH_RE =
  /^\/(checkout|account|orders|wishlist|admin|login|auth|cart|library|profile)(\/|$)/i;

const RESTRICTED_TITLES: Record<string, string> = {
  checkout: 'Checkout — MeLibrary',
  orders: 'My Library & Downloads — MeLibrary',
  wishlist: 'Reading Wishlist — MeLibrary',
  account: 'Reader Account — MeLibrary',
  admin: 'Admin — MeLibrary',
};

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function serializeJsonLd(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function buildBookSeoTitle(book: ServerBook): string {
  const full = `${book.title} by ${book.author} — MeLibrary`;
  if (full.length <= 60) {
    return full;
  }
  return `${book.title} — MeLibrary`;
}

export function buildBookSeoDescription(book: ServerBook): string {
  const base = `Read ${book.title} by ${book.author} in DRM-free EPUB and PDF formats. ${book.description}`;
  if (base.length <= 160) {
    return base;
  }
  const sliced = base.slice(0, 157);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > 110 ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed}...`;
}

export function getOriginFromRequest(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const rawProto = Array.isArray(forwardedProto)
    ? forwardedProto[0]
    : typeof forwardedProto === 'string'
      ? forwardedProto.split(',')[0]
      : '';

  const forwardedHost = req.headers['x-forwarded-host'];
  const rawHost = Array.isArray(forwardedHost)
    ? forwardedHost[0]
    : typeof forwardedHost === 'string'
      ? forwardedHost.split(',')[0]
      : '';
  const host = (rawHost || req.get('host') || '').trim();
  const isLocalHost = !host || /^(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?$/i.test(host);

  if (!isLocalHost) {
    const proto = rawProto.trim() || (req.protocol === 'https' ? 'https' : 'https');
    return `${proto}://${host}`;
  }

  const configured = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }

  const fallbackProto = rawProto.trim() || req.protocol || 'http';
  return `${fallbackProto}://${host || 'localhost:3000'}`;
}

function formatSlugTitle(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function resolveBookFromRequest(req: Request): {
  matchedRoute: boolean;
  slug: string;
  book: ServerBook | undefined;
} {
  const pathname = req.path || '/';
  const pathMatch = pathname.match(/^\/books\/([^/]+)\/?$/i);
  if (pathMatch && pathMatch[1]) {
    const slug = decodeURIComponent(pathMatch[1]).trim().toLowerCase();
    return {
      matchedRoute: true,
      slug,
      book: SERVER_CATALOG.find(
        (b) => b.slug.toLowerCase() === slug || b.id.toLowerCase() === slug
      ),
    };
  }

  const queryBook = typeof req.query.book === 'string' ? req.query.book.trim().toLowerCase() : '';
  if (queryBook) {
    return {
      matchedRoute: true,
      slug: queryBook,
      book: SERVER_CATALOG.find(
        (b) => b.slug.toLowerCase() === queryBook || b.id.toLowerCase() === queryBook
      ),
    };
  }

  return { matchedRoute: false, slug: '', book: undefined };
}

export function resolveSeoPayloadForRequest(req: Request): ResolvedSeoPayload {
  const origin = getOriginFromRequest(req);
  const pathname = (req.path || '/').replace(/\/+$/, '') || '/';
  const defaultImage = `${origin}/src/assets/images/hero_bookstore_showcase_1795784402579.jpg`;

  if (pathname.startsWith('/api') || RESTRICTED_PATH_RE.test(pathname)) {
    const section = pathname.replace(/^\//, '').split('/')[0].toLowerCase();
    return {
      indexable: false,
      robots: 'noindex, nofollow',
      xRobotsTag: 'noindex, nofollow',
      title: RESTRICTED_TITLES[section] || 'Private Page — MeLibrary',
      description: 'Private reader account, wishlist, library, or checkout page on MeLibrary.',
      canonicalUrl: `${origin}${pathname}`,
      ogType: 'website',
      imageUrl: defaultImage,
      jsonLd: null,
    };
  }

  const { matchedRoute, slug, book } = resolveBookFromRequest(req);
  if (matchedRoute && book) {
    const canonicalUrl = `${origin}/books/${encodeURIComponent(book.slug)}`;
    const imageUrl = `${origin}${book.coverImage}`;
    const title = buildBookSeoTitle(book);
    const description = buildBookSeoDescription(book);

    return {
      indexable: true,
      robots: 'index, follow, max-image-preview:large',
      xRobotsTag: 'index, follow',
      title,
      description,
      canonicalUrl,
      ogType: 'book',
      imageUrl,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Book',
        '@id': canonicalUrl,
        name: book.title,
        alternateName: book.subtitle,
        url: canonicalUrl,
        image: imageUrl,
        description,
        genre: book.category,
        inLanguage: 'en',
        datePublished: String(book.publishedYear),
        numberOfPages: book.pages,
        isbn: book.editions.epub.isbn,
        bookFormat: 'https://schema.org/EBook',
        author: {
          '@type': 'Person',
          name: book.author,
        },
        publisher: {
          '@type': 'Organization',
          name: book.publisher,
          url: `${origin}/`,
        },
        workExample: [
          {
            '@type': 'Book',
            bookFormat: 'https://schema.org/EBook',
            encodingFormat: 'application/epub+zip',
            isbn: book.editions.epub.isbn,
            name: `${book.title} (EPUB Edition)`,
            offers: {
              '@type': 'Offer',
              url: canonicalUrl,
              price: String(book.editions.epub.kesPrice),
              priceCurrency: 'KES',
              availability: 'https://schema.org/InStock',
            },
          },
          {
            '@type': 'Book',
            bookFormat: 'https://schema.org/EBook',
            encodingFormat: 'application/pdf',
            isbn: book.editions.pdf.isbn,
            name: `${book.title} (PDF Edition)`,
            offers: {
              '@type': 'Offer',
              url: canonicalUrl,
              price: String(book.editions.pdf.kesPrice),
              priceCurrency: 'KES',
              availability: 'https://schema.org/InStock',
            },
          },
        ],
      },
    };
  }

  if (matchedRoute && !book) {
    const readableTitle = formatSlugTitle(slug) || 'Digital Edition';
    const canonicalUrl = `${origin}/books/${encodeURIComponent(slug)}`;
    const title = `${readableTitle} — MeLibrary`;
    const description = `Read ${readableTitle} in DRM-free EPUB and print-grade PDF formats at MeLibrary.`;

    return {
      indexable: true,
      robots: 'index, follow, max-image-preview:large',
      xRobotsTag: 'index, follow',
      title,
      description,
      canonicalUrl,
      ogType: 'book',
      imageUrl: defaultImage,
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Book',
        '@id': canonicalUrl,
        name: readableTitle,
        url: canonicalUrl,
        image: defaultImage,
        description,
        bookFormat: 'https://schema.org/EBook',
        publisher: {
          '@type': 'Organization',
          name: 'MeLibrary Press',
          url: `${origin}/`,
        },
      },
    };
  }

  const homeUrl = `${origin}/`;
  const homeTitle = 'MeLibrary — Digital Editions & Independent Bookshop';
  const homeDescription =
    'Browse fiction, architecture, natural history, culinary, essays, and science editions in DRM-free EPUB and print-grade PDF formats at MeLibrary.';

  return {
    indexable: true,
    robots: 'index, follow, max-image-preview:large',
    xRobotsTag: 'index, follow',
    title: homeTitle,
    description: homeDescription,
    canonicalUrl: homeUrl,
    ogType: 'website',
    imageUrl: defaultImage,
    jsonLd: {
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
          numberOfItems: SERVER_CATALOG.length,
          itemListElement: SERVER_CATALOG.map((item, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: `${origin}/books/${item.slug}`,
            name: `${item.title} by ${item.author}`,
          })),
        },
      ],
    },
  };
}

export function injectSeoIntoHtml(rawHtml: string, seo: ResolvedSeoPayload): string {
  const cleaned = rawHtml
    .replace(/<title>[\s\S]*?<\/title>\s*/gi, '')
    .replace(/<meta\s+name=["']description["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+name=["']robots["'][^>]*>\s*/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+property=["']og:(?:title|description|type|url|image)["'][^>]*>\s*/gi, '')
    .replace(/<meta\s+name=["']twitter:(?:card|title|description|image)["'][^>]*>\s*/gi, '')
    .replace(/<script\s+id=["']melibrary-seo-jsonld["'][\s\S]*?<\/script>\s*/gi, '');

  const headTags = [
    `    <title>${escapeHtmlText(seo.title)}</title>`,
    `    <meta name="description" content="${escapeHtmlAttr(seo.description)}" />`,
    `    <meta name="robots" content="${escapeHtmlAttr(seo.robots)}" />`,
    `    <link rel="canonical" href="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
    `    <meta property="og:title" content="${escapeHtmlAttr(seo.title)}" />`,
    `    <meta property="og:description" content="${escapeHtmlAttr(seo.description)}" />`,
    `    <meta property="og:type" content="${escapeHtmlAttr(seo.ogType)}" />`,
    `    <meta property="og:url" content="${escapeHtmlAttr(seo.canonicalUrl)}" />`,
    `    <meta property="og:image" content="${escapeHtmlAttr(seo.imageUrl)}" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${escapeHtmlAttr(seo.title)}" />`,
    `    <meta name="twitter:description" content="${escapeHtmlAttr(seo.description)}" />`,
    `    <meta name="twitter:image" content="${escapeHtmlAttr(seo.imageUrl)}" />`,
  ];

  if (seo.jsonLd) {
    headTags.push(
      `    <script id="melibrary-seo-jsonld" type="application/ld+json">${serializeJsonLd(seo.jsonLd)}</script>`
    );
  }

  return cleaned.replace(/<\/head>/i, `${headTags.join('\n')}\n  </head>`);
}

export function renderRobotsTxt(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Allow: /books/',
    'Disallow: /checkout',
    'Disallow: /account',
    'Disallow: /orders',
    'Disallow: /wishlist',
    'Disallow: /admin',
    'Disallow: /api/',
    '',
    `Sitemap: ${cleanOrigin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function renderSitemapXml(origin: string): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const urls = [
    {
      loc: `${cleanOrigin}/`,
      changefreq: 'daily',
      priority: '1.0',
    },
    ...SERVER_CATALOG.map((book) => ({
      loc: `${cleanOrigin}/books/${encodeURIComponent(book.slug)}`,
      changefreq: 'weekly',
      priority: '0.9',
    })),
  ];

  const entries = urls
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeHtmlText(entry.loc)}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    )
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    entries,
    '</urlset>',
    '',
  ].join('\n');
}
