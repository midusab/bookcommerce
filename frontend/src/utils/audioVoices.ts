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

export function getStudioVoiceById(voiceId: string | undefined): StudioAudioVoice {
  if (!voiceId) return STUDIO_AUDIO_VOICES[0];
  return (
    STUDIO_AUDIO_VOICES.find((v) => v.id === voiceId || v.neuralName === voiceId) ||
    STUDIO_AUDIO_VOICES[0]
  );
}

/**
 * Cleans raw PDF-extracted text so audio narration sounds natural and crisp:
 * - Fixes line-break hyphenation (e.g. "inter- national" -> "international")
 * - Strips decorative dot leaders, repeated underscores, and isolated page numbers
 * - Normalizes smart quotes, dashes, and spacing around punctuation
 */
export function cleanPdfTextForAudio(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/\u00AD/g, '') // soft hyphen
    .replace(/([A-Za-z])-\s+([a-z])/g, '$1$2') // broken word hyphenation
    .replace(/\.{3,}/g, '… ') // dot leaders (TOC) -> brief pause
    .replace(/[_=~*#|]{2,}/g, ' ') // decorative divider lines
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s*[\u2014\u2013]\s*/g, ', ') // em/en dashes -> natural pause
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?])([A-Za-z])/g, '$1 $2')
    .replace(/^\s*\d{1,4}\s+(?=[A-Z])/g, '') // leading standalone page number
    .replace(/\s+\d{1,4}\s*$/g, '') // trailing standalone page number
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits long text into natural sentence chunks for reliable fallback playback.
 */
export function splitIntoSpeechChunks(text: string, maxLen = 220): string[] {
  const cleaned = cleanPdfTextForAudio(text);
  if (!cleaned) return [];
  const sentences = cleaned.match(/[^.!?…]+[.!?…]*/g) || [cleaned];
  const chunks: string[] = [];
  let buffer = '';

  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (buffer.length + trimmed.length + 1 <= maxLen) {
      buffer = buffer ? `${buffer} ${trimmed}` : trimmed;
    } else {
      if (buffer) chunks.push(buffer);
      if (trimmed.length <= maxLen) {
        buffer = trimmed;
      } else {
        // Split very long sentences by comma or spaces
        const words = trimmed.split(' ');
        let sub = '';
        for (const w of words) {
          if (sub.length + w.length + 1 <= maxLen) {
            sub = sub ? `${sub} ${w}` : w;
          } else {
            if (sub) chunks.push(sub);
            sub = w;
          }
        }
        buffer = sub;
      }
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks;
}

/**
 * Picks the closest browser SpeechSynthesisVoice matching a StudioAudioVoice gender/accent
 * when falling back to offline browser speech.
 */
export function pickFallbackBrowserVoice(
  studioVoice: StudioAudioVoice,
  browserVoices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!browserVoices.length) return null;
  const english = browserVoices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  const pool = english.length ? english : browserVoices;

  const maleHints = /\b(david|mark|george|ryan|guy|andrew|daniel|james|alex|richard|male|chilemba|chris|eric|brian)\b/i;
  const femaleHints = /\b(zira|susan|hazel|aria|jenny|sonia|samantha|victoria|karen|female|asilia|emma|ava|libby)\b/i;

  const targetHints = studioVoice.gender === 'male' ? maleHints : femaleHints;

  // Prefer natural/neural browser voices matching gender
  const naturalMatch = pool.find((v) => /natural|neural|google/i.test(v.name) && targetHints.test(v.name));
  if (naturalMatch) return naturalMatch;

  // Any browser voice matching gender
  const genderMatch = pool.find((v) => targetHints.test(v.name));
  if (genderMatch) return genderMatch;

  return pool[0] || null;
}
