import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';
import { cacheGetBuffer, cacheSetBuffer } from './redisCache.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AUDIO_CACHE_DIR = path.resolve(__dirname, '../.data/audio-cache');

export type AudioVoiceGender = 'male' | 'female';

export interface StudioAudioVoice {
  id: string;
  name: string;
  gender: AudioVoiceGender;
  accent: string;
  style: string;
  neuralName: string;
  lang: string;
}

export const DEFAULT_AUDIO_VOICE_ID = 'andrew';

export const STUDIO_AUDIO_VOICES: StudioAudioVoice[] = [
  {
    id: 'andrew',
    name: 'Andrew',
    gender: 'male',
    accent: 'US',
    style: 'Warm & natural',
    neuralName: 'en-US-AndrewNeural',
    lang: 'en-US',
  },
  {
    id: 'chilemba',
    name: 'Chilemba',
    gender: 'male',
    accent: 'Kenyan',
    style: 'Clear & steady',
    neuralName: 'en-KE-ChilembaNeural',
    lang: 'en-KE',
  },
  {
    id: 'ryan',
    name: 'Ryan',
    gender: 'male',
    accent: 'British',
    style: 'Crisp narrator',
    neuralName: 'en-GB-RyanNeural',
    lang: 'en-GB',
  },
  {
    id: 'guy',
    name: 'Guy',
    gender: 'male',
    accent: 'US',
    style: 'Deep & calm',
    neuralName: 'en-US-GuyNeural',
    lang: 'en-US',
  },
  {
    id: 'asilia',
    name: 'Asilia',
    gender: 'female',
    accent: 'Kenyan',
    style: 'Clear & warm',
    neuralName: 'en-KE-AsiliaNeural',
    lang: 'en-KE',
  },
  {
    id: 'aria',
    name: 'Aria',
    gender: 'female',
    accent: 'US',
    style: 'Expressive',
    neuralName: 'en-US-AriaNeural',
    lang: 'en-US',
  },
  {
    id: 'sonia',
    name: 'Sonia',
    gender: 'female',
    accent: 'British',
    style: 'Calm narrator',
    neuralName: 'en-GB-SoniaNeural',
    lang: 'en-GB',
  },
  {
    id: 'jenny',
    name: 'Jenny',
    gender: 'female',
    accent: 'US',
    style: 'Soft & clear',
    neuralName: 'en-US-JennyNeural',
    lang: 'en-US',
  },
];

export function resolveStudioVoice(voiceId?: string): StudioAudioVoice {
  if (!voiceId) return STUDIO_AUDIO_VOICES[0];
  const normalized = voiceId.trim().toLowerCase();
  return (
    STUDIO_AUDIO_VOICES.find(
      (v) => v.id === normalized || v.neuralName.toLowerCase() === normalized
    ) || STUDIO_AUDIO_VOICES[0]
  );
}

/**
 * Sanitizes and optimizes PDF-extracted text for crisp, natural neural narration.
 */
export function cleanTextForNeuralSpeech(raw: string, maxChars: number): string {
  const cleaned = String(raw || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\u00AD/g, '')
    .replace(/([A-Za-z])-\s+([a-z])/g, '$1$2')
    .replace(/\.{3,}/g, '… ')
    .replace(/[_=~*#|]{2,}/g, ' ')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s*[\u2014\u2013]\s*/g, ', ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])([A-Za-z])/g, '$1 $2')
    .replace(/[<>]/g, ' ') // Prevent any accidental XML/SSML tag syntax
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= maxChars) return cleaned;
  // Cut cleanly on a word/sentence boundary
  const sliced = cleaned.slice(0, maxChars);
  const lastSpace = sliced.lastIndexOf(' ');
  return lastSpace > maxChars * 0.65 ? sliced.slice(0, lastSpace).trim() : sliced.trim();
}

const MAX_MEMORY_CACHE_ENTRIES = 60;
const MAX_DISK_CACHE_FILES = 300;
const memoryCache = new Map<string, Buffer>();
const inFlightSyntheses = new Map<string, Promise<Buffer>>();

function ensureCacheDir(): void {
  if (!fs.existsSync(AUDIO_CACHE_DIR)) {
    fs.mkdirSync(AUDIO_CACHE_DIR, { recursive: true });
  }
}

function setMemoryCache(key: string, buf: Buffer): void {
  if (memoryCache.has(key)) {
    memoryCache.delete(key);
  }
  memoryCache.set(key, buf);
  while (memoryCache.size > MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey !== undefined) {
      memoryCache.delete(oldestKey);
    } else {
      break;
    }
  }
}

function pruneDiskCacheIfNeeded(): void {
  try {
    const files = fs
      .readdirSync(AUDIO_CACHE_DIR)
      .filter((f) => f.endsWith('.mp3'))
      .map((name) => {
        const full = path.join(AUDIO_CACHE_DIR, name);
        const stat = fs.statSync(full);
        return { full, mtimeMs: stat.mtimeMs };
      });
    if (files.length <= MAX_DISK_CACHE_FILES) return;
    files.sort((a, b) => a.mtimeMs - b.mtimeMs);
    const toRemove = files.slice(0, files.length - MAX_DISK_CACHE_FILES);
    for (const entry of toRemove) {
      fs.unlinkSync(entry.full);
    }
  } catch {
    // Non-fatal cleanup error
  }
}

async function synthesizeWithEdgeNeural(voice: StudioAudioVoice, text: string): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice.neuralName, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(text);
    const chunks: Buffer[] = [];
    for await (const chunk of audioStream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const audio = Buffer.concat(chunks);
    if (audio.length < 128) {
      throw new Error('Neural audio engine returned an empty stream.');
    }
    return audio;
  } finally {
    try {
      tts.close();
    } catch {
      // Ignore close error
    }
  }
}

export async function generateSpeechAudio(params: {
  voiceId?: string;
  text: string;
  maxChars: number;
}): Promise<{ buffer: Buffer; voice: StudioAudioVoice; cacheHit: boolean }> {
  const voice = resolveStudioVoice(params.voiceId);
  const cleanedText = cleanTextForNeuralSpeech(params.text, params.maxChars);

  if (cleanedText.length < 2) {
    throw new Error('No readable text found on this page.');
  }

  const cacheKey = crypto
    .createHash('sha256')
    .update(`v1:${voice.neuralName}:${cleanedText}`)
    .digest('hex');

  const redisKey = `audio:mp3:${cacheKey}`;

  // 1. Redis / L1 memory cache (sub-millisecond)
  const redisOrMem = await cacheGetBuffer(redisKey);
  if (redisOrMem.data && redisOrMem.data.length >= 128) {
    setMemoryCache(cacheKey, redisOrMem.data);
    return { buffer: redisOrMem.data, voice, cacheHit: true };
  }

  // 2. Local hot memory LRU fallback
  const memHit = memoryCache.get(cacheKey);
  if (memHit) {
    setMemoryCache(cacheKey, memHit); // refresh LRU position
    return { buffer: memHit, voice, cacheHit: true };
  }

  // 3. Persistent disk cache (re-hydrates Redis)
  ensureCacheDir();
  const diskPath = path.join(AUDIO_CACHE_DIR, `${cacheKey}.mp3`);
  if (fs.existsSync(diskPath)) {
    try {
      const diskBuf = fs.readFileSync(diskPath);
      if (diskBuf.length >= 128) {
        setMemoryCache(cacheKey, diskBuf);
        void cacheSetBuffer(redisKey, diskBuf, 86_400);
        return { buffer: diskBuf, voice, cacheHit: true };
      }
    } catch {
      // Fall through to fresh synthesis
    }
  }

  // 4. Single-flight deduplication for concurrent synthesis of the same page/voice
  let pending = inFlightSyntheses.get(cacheKey);
  if (!pending) {
    pending = synthesizeWithEdgeNeural(voice, cleanedText)
      .then((buf) => {
        setMemoryCache(cacheKey, buf);
        void cacheSetBuffer(redisKey, buf, 86_400);
        try {
          fs.writeFileSync(diskPath, buf);
          pruneDiskCacheIfNeeded();
        } catch {
          // Non-fatal disk cache write error
        }
        return buf;
      })
      .finally(() => {
        inFlightSyntheses.delete(cacheKey);
      });
    inFlightSyntheses.set(cacheKey, pending);
  }

  const buffer = await pending;
  return { buffer, voice, cacheHit: false };
}
