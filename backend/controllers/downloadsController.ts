import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import {
  getServerBookById,
  normalizeServerFormat,
  syncRuntimeServerCatalog,
} from '../services/catalog.ts';
import {
  buildVerifiedDownloadArtifact,
  issueSignedDownloadToken,
  verifySignedDownloadToken,
} from '../services/downloads.ts';
import {
  findAnyActiveBookEntitlement,
  getActiveAudioSubscription,
  getOrderById,
  hasPdfExportEntitlement,
} from '../services/ledger.ts';
import { getPdfExportFeeKes } from '../services/pricingEngine.ts';
import {
  downloadFileFromSupabaseBucket,
  getBookEditionStorageInfo,
  listAdminBooks,
  listAdminOffers,
} from '../services/supabase.ts';

export function authorizeDownloadToken(req: Request, res: Response): void {
  const authUser = getAuthenticatedUser(res);
  const body = req.body as { bookId?: string; format?: string };
  const bookId = String(body?.bookId || '').trim();
  const format = normalizeServerFormat(body?.format);

  if (!bookId) {
    res.status(400).json({ error: 'bookId is required.' });
    return;
  }

  try {
    const issued = issueSignedDownloadToken({
      uid: authUser.uid,
      bookId,
      format,
    });
    res.json({
      downloadUrl: `/api/downloads/file?token=${encodeURIComponent(issued.token)}`,
      expiresAtMs: issued.expiresAtMs,
      orderId: issued.entitlementOrderId,
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'NO_ENTITLEMENT') {
      res.status(403).json({
        code: 'NO_ENTITLEMENT',
        error: 'No verified paid purchase found for this digital edition.',
      });
      return;
    }
    if (err instanceof Error && err.message === 'PDF_EXPORT_UPGRADE_REQUIRED') {
      res.status(402).json({
        code: 'PDF_EXPORT_UPGRADE_REQUIRED',
        exportFeeKes: getPdfExportFeeKes(),
        error: `External PDF export requires a one-time PDF Export license (+KES ${getPdfExportFeeKes()}). You can read this book anytime inside the MeLibrary Web Reader.`,
      });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to authorize external PDF export.',
    });
  }
}

export async function getWebReaderBookContent(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);
  const bookId = String(req.params.bookId || '').trim();
  if (!bookId) {
    res.status(400).json({ error: 'bookId is required.' });
    return;
  }

  const entitlement = findAnyActiveBookEntitlement(authUser.uid, bookId);
  if (!entitlement) {
    res.status(403).json({
      code: 'NO_ENTITLEMENT',
      error: 'Purchase this title to unlock full access in the MeLibrary Web Reader.',
    });
    return;
  }

  let book = getServerBookById(bookId);
  if (!book) {
    try {
      const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
      syncRuntimeServerCatalog(books, offers);
      book = getServerBookById(bookId);
    } catch {
      // Ignore sync error and handle missing book below
    }
  }
  if (!book) {
    res.status(404).json({ error: 'Book not found in catalog.' });
    return;
  }

  const order = getOrderById(entitlement.orderId);
  const pdfExportUnlocked = hasPdfExportEntitlement(authUser.uid, bookId);
  const audioSubscription = getActiveAudioSubscription(authUser.uid);
  const storedPdf = await getBookEditionStorageInfo(bookId, 'pdf');

  const chapters: { id: string; title: string; paragraphs: string[] }[] = [
    {
      id: 'ch-overview',
      title: book.title,
      paragraphs: [
        book.description || `${book.title} by ${book.author}.`,
        ...(book.excerpt && book.excerpt !== book.description ? [book.excerpt] : []),
        `Published by ${book.publisher} (${book.publishedYear}) · ${book.pages} pages · ${book.category}.`,
      ].filter(Boolean),
    },
  ];
  if (book.tableOfContents.length > 0) {
    book.tableOfContents.forEach((entry, idx) => {
      chapters.push({
        id: `ch-toc-${idx + 1}`,
        title: entry,
        paragraphs: [
          `${entry} — ${book.title} by ${book.author}.`,
          book.description || 'Verified digital reading edition hosted in your MeLibrary Web Reader.',
        ],
      });
    });
  }

  res.setHeader('Cache-Control', 'no-store, private');
  res.json({
    book: {
      id: book.id,
      slug: book.slug,
      title: book.title,
      subtitle: book.subtitle,
      author: book.author,
      category: book.category,
      publisher: book.publisher,
      publishedYear: book.publishedYear,
      pages: book.pages,
      coverImage: book.coverImage,
    },
    hasPdfStream: true,
    hasUploadedPdf: Boolean(storedPdf?.storagePath),
    pdfStreamUrl: `/api/downloads/reader/${encodeURIComponent(book.id)}/stream`,
    chapters,
    readerLicense: {
      licensedTo: order?.customerEmail || authUser.email,
      orderNumber: order?.orderNumber || entitlement.orderId,
      accessCode: order?.accessCode || null,
      pdfExportUnlocked,
      pdfExportFeeKes: getPdfExportFeeKes(),
      audioSubscription,
    },
  });
}

export async function streamWebReaderPdf(req: Request, res: Response): Promise<void> {
  const authUser = getAuthenticatedUser(res);
  const bookId = String(req.params.bookId || '').trim();
  if (!bookId) {
    res.status(400).json({ error: 'bookId is required.' });
    return;
  }

  const entitlement = findAnyActiveBookEntitlement(authUser.uid, bookId);
  if (!entitlement) {
    res.status(403).json({
      code: 'NO_ENTITLEMENT',
      error: 'Purchase this title to read inside the MeLibrary Web Reader.',
    });
    return;
  }

  let book = getServerBookById(bookId);
  if (!book) {
    try {
      const [books, offers] = await Promise.all([listAdminBooks(), listAdminOffers()]);
      syncRuntimeServerCatalog(books, offers);
      book = getServerBookById(bookId);
    } catch {
      // Handled below
    }
  }

  try {
    const storedPdf = await getBookEditionStorageInfo(bookId, 'pdf');
    if (storedPdf?.storagePath) {
      const pdfBuffer = await downloadFileFromSupabaseBucket({
        bucket: 'book-files',
        objectPath: storedPdf.storagePath,
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'no-store, private');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(pdfBuffer);
      return;
    }

    if (!book) {
      res.status(404).json({ error: 'Book file not found.' });
      return;
    }

    const artifact = buildVerifiedDownloadArtifact({
      uid: authUser.uid,
      orderId: entitlement.orderId,
      bookId: book.id,
      format: 'pdf',
      exp: Date.now() + 60_000,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(artifact.buffer);
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to stream book into Web Reader.',
    });
  }
}

export async function serveVerifiedDownloadFile(req: Request, res: Response): Promise<void> {
  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Download token missing.' });
    return;
  }

  try {
    const payload = verifySignedDownloadToken(token);
    const stored = await getBookEditionStorageInfo(payload.bookId, payload.format);
    if (stored?.storagePath) {
      const fileBuffer = await downloadFileFromSupabaseBucket({
        bucket: 'book-files',
        objectPath: stored.storagePath,
      });
      const mimeType =
        payload.format === 'pdf' ? 'application/pdf' : 'application/epub+zip';
      const safeName = `${payload.bookId}-melibrary.${payload.format}`;
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
      res.setHeader('Cache-Control', 'no-store, private');
      res.send(fileBuffer);
      return;
    }

    const artifact = buildVerifiedDownloadArtifact(payload);
    res.setHeader('Content-Type', artifact.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${artifact.filename}"`);
    res.setHeader('Cache-Control', 'no-store, private');
    res.send(artifact.buffer);
  } catch (err) {
    res.status(403).json({
      error: err instanceof Error ? err.message : 'Unauthorized digital download.',
    });
  }
}
