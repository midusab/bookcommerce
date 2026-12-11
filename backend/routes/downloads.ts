import { Router } from 'express';
import {
  authorizeDownloadToken,
  getWebReaderBookContent,
  serveVerifiedDownloadFile,
} from '../controllers/downloadsController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createDownloadsRouter(): Router {
  const router = Router();
  router.get(
    '/reader/:bookId',
    requireAuth('Sign in with Google to open the MeLibrary Web Reader.'),
    getWebReaderBookContent
  );
  router.post(
    '/token',
    requireAuth('Sign in with Google to export your licensed PDF.'),
    authorizeDownloadToken
  );
  router.get('/file', serveVerifiedDownloadFile);
  return router;
}
