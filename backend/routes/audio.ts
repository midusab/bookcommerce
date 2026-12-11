import { Router } from 'express';
import { listAudioVoices, synthesizeBookAudio } from '../controllers/audioController.ts';
import { requireAuth } from '../middleware/auth.ts';

export function createAudioRouter(): Router {
  const router = Router();
  router.get('/voices', listAudioVoices);
  router.post(
    '/speak',
    requireAuth('Sign in to listen to your books.'),
    synthesizeBookAudio
  );
  return router;
}
