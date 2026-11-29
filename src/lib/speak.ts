'use client';

// Read lines aloud with the browser's own voice (free, offline-friendly). Used for the
// framework examples. All lines are queued inside the tap, so iOS allows them.

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

/** Speak `lines` in order; `onLine(i)` fires as each starts, `onEnd` once at the end or on stop. */
export function speakLines(lines: string[], lang: string, onLine: (i: number) => void, onEnd: () => void): () => void {
  if (!canSpeak() || !lines.length) { onEnd(); return () => {}; }
  const synth = window.speechSynthesis;
  synth.cancel();
  let done = false;
  const finish = () => { if (!done) { done = true; onEnd(); } };
  const code = lang === 'ar' ? 'ar-SA' : 'en-US';
  const voice = synth.getVoices().find(v => v.lang.replace('_', '-').startsWith(lang === 'ar' ? 'ar' : 'en-US'));
  lines.forEach((text, i) => {
    const u = new SpeechSynthesisUtterance(text);
    u.lang = code;
    if (voice) u.voice = voice;
    u.rate = 0.92;
    u.onstart = () => { if (!done) onLine(i); };
    if (i === lines.length - 1) { u.onend = finish; u.onerror = finish; }
    synth.speak(u);
  });
  return () => { synth.cancel(); finish(); };
}
