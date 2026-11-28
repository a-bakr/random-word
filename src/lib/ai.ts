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

/** Play a model answer: Gemini's voice when allowed, else the browser's own voice. */
export async function playModelAnswer(text: string, lang: string, voice = 'Kore'): Promise<'gemini' | 'browser' | 'none'> {
  stopModelAnswer();
  try {
    const res = await fetch('/api/ai/speak', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, voice }) });
    if (res.ok && res.headers.get('Content-Type')?.includes('audio')) {
      const url = URL.createObjectURL(await res.blob());
      current = new Audio(url);
      current.onended = () => URL.revokeObjectURL(url);
      await current.play();
      return 'gemini';
    }
  } catch { /* fall through */ }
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
