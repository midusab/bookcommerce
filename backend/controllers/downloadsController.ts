import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { normalizeServerFormat } from '../services/catalog.ts';
import {
  buildVerifiedDownloadArtifact,
  issueSignedDownloadToken,
  verifySignedDownloadToken,
} from '../services/downloads.ts';
import {
  downloadFileFromSupabaseBucket,
  getBookEditionStorageInfo,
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
        error: 'No verified paid purchase found for this digital edition.',
      });
      return;
    }
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Unable to authorize download.',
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
