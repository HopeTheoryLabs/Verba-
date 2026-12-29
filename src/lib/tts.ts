import { getLanguageByCode, type PlaybackRate } from '../utils/languages';
import { authPostJson } from './apiClient';

const MAX_DEVICE_SPEECH_MS = 60_000;

/** Ends the current playback and settles its promise. Null when nothing is playing. */
let cancelActive: (() => void) | null = null;
/** Bumped by every start and stop, so audio that arrives late is dropped instead of played. */
let generation = 0;

export function stopActiveTts(): void {
  generation += 1;
  const cancel = cancelActive;
  cancelActive = null;
  cancel?.();
}

function speakOnDevice(
  text: string,
  bcp47: string,
  playbackRate: PlaybackRate = 1,
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!('speechSynthesis' in window)) {
      reject(new Error('This browser cannot read text aloud. Show the text on screen instead.'));
      return;
    }
    const synth = window.speechSynthesis;
    const language = bcp47.split('-')[0].toLowerCase();
    const voices = synth.getVoices();
    const voice = voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(language));
    // Without a matching voice browsers stay silent or misread the text, so say so instead.
    if (voices.length > 0 && !voice) {
      const { name } = getLanguageByCode(bcp47);
      reject(new Error(`This device has no ${name} voice. Show the text on screen instead.`));
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = bcp47;
    utterance.rate = playbackRate === 0.8 ? 0.76 : 0.96;
    if (voice) utterance.voice = voice;

    // Some browsers never fire `end`; do not leave the UI in its "playing" state forever.
    const timeout = window.setTimeout(() => cancel(), MAX_DEVICE_SPEECH_MS);
    const settle = (error?: Error) => {
      window.clearTimeout(timeout);
      if (cancelActive === cancel) cancelActive = null;
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => {
      settle();
      synth.cancel();
    };
    cancelActive = cancel;
    utterance.onend = () => settle();
    utterance.onerror = (event) => {
      const wasCancelled = event.error === 'canceled' || event.error === 'interrupted';
      settle(wasCancelled ? undefined : new Error('Voice playback failed on this device.'));
    };
    synth.speak(utterance);
  });
}

function playAudioFile(src: string, playbackRate: PlaybackRate = 1): Promise<void> {
  return new Promise((resolve, reject) => {
    const audio = new Audio(src);
    audio.playbackRate = playbackRate;
    const settle = (error?: Error) => {
      if (cancelActive === cancel) cancelActive = null;
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => {
      audio.pause();
      settle();
    };
    cancelActive = cancel;
    audio.onended = () => settle();
    audio.onerror = () => settle(new Error('Audio playback failed.'));
    audio.play().catch((cause) => settle(new Error('Audio playback failed.', { cause })));
  });
}

/** Reads a translation aloud: the cloud voice when available, otherwise the device's own voice. */
export async function playTravelTts(params: {
  text: string;
  bcp47: string;
  voice?: string;
  playbackRate?: PlaybackRate;
  preferOffline?: boolean;
  onStart?: () => void;
}): Promise<void> {
  stopActiveTts();
  const mine = generation;
  const rate = params.playbackRate ?? 1;

  if (!params.preferOffline && navigator.onLine) {
    try {
      const data = await authPostJson<{ audioBase64: string; mimeType: string }>('/api/tts', {
        text: params.text,
        bcp47: params.bcp47,
        voice: params.voice,
      });
      if (mine !== generation) return;
      params.onStart?.();
      await playAudioFile(`data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`, rate);
      return;
    } catch {
      if (mine !== generation) return;
      // Fall through to the device voice.
    }
  }

  params.onStart?.();
  await speakOnDevice(params.text, params.bcp47, rate);
}
