'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Play, Square, Volume2, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { SHAPES, type ShapeId } from '../lib/talk';
import { speakLines } from '../lib/speak';
import { lessonClipUrl } from '../lib/lessonAudio';
import { track } from '../lib/track';

const EASE = [0.16, 1, 0.3, 1] as const;

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

/**
 * How a framework works, in one sheet: what it is, when to use it, its beats (sized by
 * time), one tip per beat and a worked example you can hear line by line, in Gemini's
 * voice (clips are fetched when the sheet opens; the phone's voice only if Gemini fails).
 * The screen behind stays in place; "Try it" closes the sheet.
 */
export function LessonSheet({ shape, onClose }: { shape: ShapeId; onClose: () => void }) {
  const { lang } = useLanguage();
  const s = lang.labels.guide;
  const L = s.learn[shape];
  const name = lang.labels.talk.shapes[shape].name;
  const def = SHAPES[shape];
  const isRtl = lang.direction === 'rtl';
  const mono = isRtl ? 'font-sans' : 'font-mono';
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const lines = L.example.lines;
  const urls = useMemo(() => lines.map((t, i) => lessonClipUrl(shape, lang.code, i, t)), [shape, lang.code, lines]);
  const [line, setLine] = useState<number | null>(null);
  /** Per line: a ready blob URL, null when Gemini failed, undefined while loading. */
  const clipsRef = useRef<(string | null | undefined)[]>([]);
  const playerRef = useRef<HTMLAudioElement | null>(null);
  const browserStopRef = useRef<(() => void) | null>(null);

  const stopAll = () => {
    const p = playerRef.current;
    if (p) { p.onended = null; p.onerror = null; p.pause(); }
    browserStopRef.current?.();
    browserStopRef.current = null;
    setLine(null);
  };

  // Fetch the clips as soon as the sheet opens, so a tap plays at once.
  useEffect(() => {
    let alive = true;
    const made: string[] = [];
    clipsRef.current = urls.map(() => undefined);
    urls.forEach((u, i) => {
      fetch(u)
        .then(r => (r.ok && r.headers.get('Content-Type')?.includes('audio') ? r.blob() : null))
        .then(b => {
          if (!alive) return;
          if (!b) { clipsRef.current[i] = null; return; }
          const url = URL.createObjectURL(b);
          made.push(url);
          clipsRef.current[i] = url;
        })
        .catch(() => { if (alive) clipsRef.current[i] = null; });
    });
    return () => { alive = false; stopAll(); made.forEach(u => URL.revokeObjectURL(u)); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urls]);

  /** Play line `i`, then the next ones up to `last`. One audio element, so iOS keeps playing. */
  const playLine = (i: number, last: number) => {
    const clip = clipsRef.current[i];
    if (clip === null) {
      // Gemini is unavailable: the phone's own voice for the rest.
      browserStopRef.current = speakLines(lines.slice(i, last + 1), lang.code, k => setLine(i + k), () => { setLine(null); browserStopRef.current = null; });
      return;
    }
    const p = playerRef.current ?? (playerRef.current = new Audio());
    setLine(i);
    p.src = clip ?? urls[i];
    p.onended = () => { if (i < last) playLine(i + 1, last); else setLine(null); };
    p.onerror = () => { clipsRef.current[i] = null; playLine(i, last); };
    p.play().catch(() => { /* failures arrive through onerror */ });
  };

  const hear = (from = 0, only = false) => {
    stopAll();
    playLine(from, only ? from : lines.length - 1);
    track('lesson_heard', { shape, line: only ? from : null, language: lang.code });
  };
  const stopHearing = () => stopAll();

  const close = () => { stopAll(); onClose(); };
  const total = def.weights.reduce((a, b) => a + b, 0);

  return (
    <div
      dir={lang.direction}
      className="pointer-events-auto fixed inset-0 z-30"
      onPointerDown={stop}
      onPointerUp={stop}
      onPointerMove={stop}
      onClick={stop}
    >
      <motion.div
        className="absolute inset-0 bg-zinc-900/25 dark:bg-black/50"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.25 }}
        onClick={close}
      />
      <motion.div
        role="dialog"
        aria-label={`${s.how} · ${name}`}
        className="absolute inset-x-0 bottom-0 mx-auto flex max-h-[84dvh] w-full max-w-lg flex-col overflow-y-auto rounded-t-[28px] border-t border-zinc-200 bg-white px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-3 shadow-2xl dark:border-zinc-800 dark:bg-zinc-900"
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        exit={{ y: '100%' }}
        transition={{ duration: 0.45, ease: EASE }}
      >
        <span className="mx-auto mb-4 h-1 w-10 flex-none rounded-full bg-zinc-200 dark:bg-zinc-700" aria-hidden="true" />

        <div className="flex items-start justify-between gap-4">
          <div>
            <p className={`${mono} text-[10px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400`}>{s.how}</p>
            <p className="mt-1 text-3xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">
              {name}
              <span dir="ltr" className="ms-2 font-mono text-sm font-normal text-zinc-400">{def.seconds}{lang.labels.talk.seconds}</span>
            </p>
          </div>
          <button onClick={close} aria-label={s.close} className="-me-2 rounded-full p-2 text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100">
            <X size={18} strokeWidth={2.2} />
          </button>
        </div>

        <p className="mt-2 text-[15px] leading-snug text-zinc-700 dark:text-zinc-200">{L.what}</p>
        <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
          <span className="text-zinc-400 dark:text-zinc-500">{s.useFor}:</span> {L.when}
        </p>

        {/* The beats, sized by how much of the time each one gets */}
        {L.beats.length > 1 && (
          <div className="mt-5 flex gap-1" aria-hidden="true">
            {def.weights.map((w, i) => (
              <div key={i} className="flex min-w-0 flex-col gap-1.5" style={{ flex: `${w / total} 1 0` }}>
                <span className={`h-1.5 rounded-full transition-colors duration-300 ${line === i ? 'bg-orange-500' : 'bg-orange-200 dark:bg-orange-900/60'}`} />
                <span className={`${mono} truncate text-[10px] uppercase tracking-wider ${line === i ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400 dark:text-zinc-500'}`}>{L.beats[i]}</span>
              </div>
            ))}
          </div>
        )}

        <p className={`${mono} mb-2 mt-5 text-[10px] uppercase tracking-[0.18em] text-zinc-400 dark:text-zinc-500`}>
          {s.example} · <span className="normal-case tracking-normal">{L.example.topic}</span>
        </p>
        <ol className="flex flex-col gap-3">
          {L.steps.map((tip, i) => (
            <li key={i} className="flex gap-3">
              <span
                className={`mt-0.5 flex h-6 w-6 flex-none items-center justify-center rounded-full border text-xs font-semibold tabular-nums transition-colors ${line === i
                  ? 'border-orange-500 bg-orange-500 text-white'
                  : 'border-zinc-300 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400'}`}
              >
                {i + 1}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="text-sm leading-snug">
                  <span className="font-semibold text-zinc-900 dark:text-zinc-50">{L.beats[i]}</span>
                  <span className="text-zinc-500 dark:text-zinc-400"> · {tip}</span>
                </p>
                <button
                  onClick={e => { stop(e); hear(i, true); }}
                  className={`group flex items-start gap-2 rounded-xl px-3 py-2 text-start text-[15px] leading-snug transition-colors ${line === i
                    ? 'bg-orange-50 text-zinc-900 ring-1 ring-orange-200 dark:bg-orange-950/40 dark:text-zinc-50 dark:ring-orange-900'
                    : 'bg-zinc-50 text-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-100'}`}
                >
                  <span className="flex-1">“{L.example.lines[i]}”</span>
                  <Volume2 size={14} strokeWidth={2.2} className={`mt-1 flex-none ${line === i ? 'text-orange-500' : 'text-zinc-300 group-hover:text-zinc-500 dark:text-zinc-600'}`} />
                </button>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex items-center gap-2">
          <button
            onClick={e => { stop(e); if (line != null) stopHearing(); else hear(0); }}
            className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2.5 text-sm text-zinc-700 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-200"
          >
            {line != null ? <Square size={12} strokeWidth={3} fill="currentColor" /> : <Play size={12} strokeWidth={2.6} fill="currentColor" />}
            {line != null ? s.stopHear : s.hear}
          </button>
          <button
            onClick={e => { stop(e); track('lesson_try', { shape, language: lang.code }); close(); }}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
          >
            {s.tryIt} <Arrow size={15} strokeWidth={2.4} />
          </button>
        </div>
      </motion.div>
    </div>
  );
}
