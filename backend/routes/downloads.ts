import { Router } from 'express';
import {
  authorizeDownloadToken,
  serveVerifiedDownloadFile,
} from '../controllers/downloadsController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createDownloadsRouter(): Router {
  const router = Router();
  router.post('/token', requireAuth('Sign in with Google to download your books.'), authorizeDownloadToken);
  router.get('/file', serveVerifiedDownloadFile);
  return router;
}
