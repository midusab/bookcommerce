import type { Request, Response } from 'express';
import { getAuthenticatedUser } from '../middleware/auth.ts';
import { generateSpeechAudio, STUDIO_AUDIO_VOICES } from '../services/audioTts.ts';
import { getActiveAudioSubscription } from '../services/ledger.ts';

const MAX_SUBSCRIBER_CHARS = 4500;
const MAX_PREVIEW_CHARS = 260;

export function listAudioVoices(_req: Request, res: Response): void {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.json({ voices: STUDIO_AUDIO_VOICES });
}

export async function synthesizeBookAudio(req: Request, res: Response): Promise<void> {
  const user = getAuthenticatedUser(res);
  if (!user) {
    res.status(401).json({ error: 'Sign in required.' });
    return;
  }

  const rawText = typeof req.body?.text === 'string' ? req.body.text : '';
  const voiceId = typeof req.body?.voiceId === 'string' ? req.body.voiceId : undefined;
  const isPreview = Boolean(req.body?.preview);

  if (!rawText.trim()) {
    res.status(400).json({ error: 'Text is required for audio synthesis.' });
    return;
  }

  const subscription = getActiveAudioSubscription(user.uid);
  if (!subscription.active && !isPreview) {
    res.status(403).json({
      code: 'AUDIO_SUBSCRIPTION_REQUIRED',
      error: 'An active Audio Plan is required to listen to full pages.',
    });
    return;
  }

  const maxChars = subscription.active && !isPreview ? MAX_SUBSCRIBER_CHARS : MAX_PREVIEW_CHARS;

  try {
    const { buffer, voice, cacheHit } = await generateSpeechAudio({
      voiceId,
      text: rawText,
      maxChars,
    });

    res.status(200);
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Audio-Voice', voice.id);
    res.setHeader('X-Audio-Cache', cacheHit ? 'HIT' : 'MISS');
    res.send(buffer);
  } catch (err) {
    console.error('[audio] Neural synthesis failed:', err instanceof Error ? err.message : err);
    res.status(503).json({
      error: 'Studio voice temporarily busy. Falling back to device voice.',
    });
  }
}
