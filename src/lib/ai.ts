'use client';

// Client helpers for the AI routes (/api/ai/*). Audio goes up as base64 WAV
// (16 kHz mono from the speech meter, ~32 KB per second).

export type AiError = 'sign_in' | 'premium' | 'limit' | 'ai_off' | 'busy' | 'ai_failed' | 'bad_audio' | 'network';

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(bin);
}

export async function aiPost<T>(path: string, body: unknown): Promise<{ ok: true; data: T } | { ok: false; error: AiError }> {
  try {
    const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, error: (json?.error as AiError) ?? 'ai_failed' };
    return { ok: true, data: json as T };
  } catch {
    return { ok: false, error: 'network' };
  }
}

let current: HTMLAudioElement | null = null;

/** Gemini speech per (voice, text): a blob URL, or null when Gemini could not speak it. */
const speech = new Map<string, Promise<string | null>>();

function geminiSpeech(text: string, voice: string): Promise<string | null> {
  const key = `${voice}|${text}`;
  let p = speech.get(key);
  if (!p) {
    p = fetch('/api/ai/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice }) })
      .then(async res => (res.ok && res.headers.get('Content-Type')?.includes('audio') ? URL.createObjectURL(await res.blob()) : null))
      .catch(() => null);
    speech.set(key, p);
    // A failure may be temporary: let the next tap try again.
    void p.then(url => { if (!url) speech.delete(key); });
  }
  return p;
}

/** Start making a model answer's speech now, so the tap plays it at once. */
export function prefetchModelAnswer(text: string, voice = 'Kore'): void {
  if (text.trim()) void geminiSpeech(text, voice);
}

/** Play a model answer in Gemini's voice; the browser's own voice only if Gemini fails. */
export async function playModelAnswer(text: string, lang: string, voice = 'Kore'): Promise<'gemini' | 'browser' | 'none'> {
  stopModelAnswer();
  const url = await geminiSpeech(text, voice);
  if (url) {
    current = new Audio(url);
    try { await current.play(); return 'gemini'; } catch { /* fall through */ }
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = lang === 'ar' ? 'ar-SA' : 'en-US';
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
    return 'browser';
  }
  return 'none';
}

export function stopModelAnswer() {
  if (current) { current.pause(); current = null; }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
}
