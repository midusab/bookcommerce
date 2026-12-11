import type { Book } from '../types/bookstore';

interface IndexedBook {
  title: string;
  subtitle: string;
  author: string;
  category: string;
  description: string;
  publisher: string;
  year: string;
  isbnDigits: string;
  titleWords: string[];
  authorWords: string[];
  allWords: string[];
  fullText: string;
}

const indexCache = new WeakMap<Book, IndexedBook>();

function normalizeText(value: string | undefined | null): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function tokenize(normalized: string): string[] {
  return normalized.split(/[^a-z0-9]+/).filter(Boolean);
}

function getIndexedBook(book: Book): IndexedBook {
  const cached = indexCache.get(book);
  if (cached) return cached;

  const title = normalizeText(book.title);
  const subtitle = normalizeText(book.subtitle);
  const author = normalizeText(book.author);
  const category = normalizeText(book.category);
  const description = normalizeText(book.description);
  const publisher = normalizeText(book.publisher);
  const year = String(book.publishedYear || '');
  const isbnDigits = `${book.editions.epub.isbn} ${book.editions.pdf.isbn}`.replace(/[^0-9xX]/g, '').toLowerCase();

  const titleWords = tokenize(title);
  const authorWords = tokenize(author);
  const fullText = [
    title,
    subtitle,
    author,
    category,
    publisher,
    year,
    book.editions.epub.isbn.toLowerCase(),
    book.editions.pdf.isbn.toLowerCase(),
    'epub pdf',
    description,
  ].join(' ');
  const allWords = tokenize(fullText);

  const entry: IndexedBook = {
    title,
    subtitle,
    author,
    category,
    description,
    publisher,
    year,
    isbnDigits,
    titleWords,
    authorWords,
    allWords,
    fullText,
  };
  indexCache.set(book, entry);
  return entry;
}

/** Fast bounded edit-distance <= 1 check for single-character typo tolerance */
function isWithinEditDistanceOne(queryToken: string, word: string): boolean {
  const qLen = queryToken.length;
  const wLen = word.length;
  if (qLen < 4 || Math.abs(qLen - wLen) > 1) return false;
  if (queryToken[0] !== word[0]) return false;

  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < qLen && j < wLen) {
    if (queryToken[i] === word[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (qLen > wLen) {
        i += 1;
      } else if (wLen > qLen) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
  }
  return true;
}

function scoreBook(book: Book, normalizedQuery: string, tokens: string[], queryDigits: string): number {
  const idx = getIndexedBook(book);
  let score = 0;

  // Full phrase boosts
  if (idx.title === normalizedQuery) {
    score += 200;
  } else if (idx.title.startsWith(normalizedQuery)) {
    score += 130;
  } else if (idx.title.includes(normalizedQuery)) {
    score += 90;
  }

  if (idx.author.startsWith(normalizedQuery)) {
    score += 85;
  } else if (idx.author.includes(normalizedQuery)) {
    score += 60;
  }

  if (queryDigits.length >= 4 && idx.isbnDigits.includes(queryDigits)) {
    score += 120;
  }

  // Every token must match at least one field (exact, prefix, substring, or 1-char typo)
  for (const token of tokens) {
    let tokenScore = 0;

    if (idx.titleWords.some((w) => w === token)) {
      tokenScore = Math.max(tokenScore, 48);
    } else if (idx.titleWords.some((w) => w.startsWith(token))) {
      tokenScore = Math.max(tokenScore, 36);
    } else if (idx.title.includes(token)) {
      tokenScore = Math.max(tokenScore, 26);
    }

    if (idx.authorWords.some((w) => w === token)) {
      tokenScore = Math.max(tokenScore, 40);
    } else if (idx.authorWords.some((w) => w.startsWith(token))) {
      tokenScore = Math.max(tokenScore, 30);
    } else if (idx.author.includes(token)) {
      tokenScore = Math.max(tokenScore, 22);
    }

    if (idx.category.startsWith(token)) {
      tokenScore = Math.max(tokenScore, 24);
    } else if (idx.category.includes(token)) {
      tokenScore = Math.max(tokenScore, 16);
    }

    if (idx.year === token || idx.isbnDigits.includes(token)) {
      tokenScore = Math.max(tokenScore, 28);
    }

    if (tokenScore === 0 && idx.fullText.includes(token)) {
      tokenScore = 10;
    }

    // Typo tolerance fallback for >= 4 char tokens
    if (tokenScore === 0 && token.length >= 4) {
      if (idx.titleWords.some((w) => isWithinEditDistanceOne(token, w))) {
        tokenScore = 18;
      } else if (idx.authorWords.some((w) => isWithinEditDistanceOne(token, w))) {
        tokenScore = 14;
      } else if (idx.allWords.some((w) => isWithinEditDistanceOne(token, w))) {
        tokenScore = 6;
      }
    }

    if (tokenScore === 0) {
      return 0;
    }

    score += tokenScore;
  }

  return score;
}

export function searchBooks(books: Book[], rawQuery: string, limit?: number): Book[] {
  const normalizedQuery = normalizeText(rawQuery);
  if (!normalizedQuery) {
    return typeof limit === 'number' ? books.slice(0, limit) : books;
  }

  const tokens = tokenize(normalizedQuery);
  if (tokens.length === 0) {
    return typeof limit === 'number' ? books.slice(0, limit) : books;
  }

  const queryDigits = normalizedQuery.replace(/[^0-9x]/g, '');
  const scored: { book: Book; score: number }[] = [];

  for (const book of books) {
    const score = scoreBook(book, normalizedQuery, tokens, queryDigits);
    if (score > 0) {
      scored.push({ book, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const results = scored.map((s) => s.book);
  return typeof limit === 'number' ? results.slice(0, limit) : results;
}
