'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Play, Square, Volume2, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { SHAPES, type ShapeId } from '../lib/talk';
import { canSpeak, speakLines } from '../lib/speak';
import { track } from '../lib/track';

const EASE = [0.16, 1, 0.3, 1] as const;

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

/**
 * How a framework works, in one sheet: what it is, when to use it, its beats (sized by
 * time), one tip per beat and a worked example you can hear line by line.
 * The screen behind stays in place; "Try it" closes the sheet.
 */
export function LessonSheet({ shape, onClose }: { shape: ShapeId; onClose: () => void }) {
  const { lang } = useLanguage();
  const s = lang.labels.studio;
  const L = s.learn[shape];
  const name = lang.labels.talk.shapes[shape].name;
  const def = SHAPES[shape];
  const isRtl = lang.direction === 'rtl';
  const mono = isRtl ? 'font-sans' : 'font-mono';
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const [line, setLine] = useState<number | null>(null);
  const stopRef = useRef<(() => void) | null>(null);
  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => { stopRef.current?.(); setLine(null); }, [shape]);

  const hear = (from = 0, only = false) => {
    stopRef.current?.();
    const lines = only ? [L.example.lines[from]] : L.example.lines.slice(from);
    stopRef.current = speakLines(lines, lang.code, i => setLine(from + i), () => { setLine(null); stopRef.current = null; });
    track('lesson_heard', { shape, line: only ? from : null, language: lang.code });
  };
  const stopHearing = () => { stopRef.current?.(); };

  const close = () => { stopRef.current?.(); onClose(); };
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
                  onClick={e => { stop(e); if (canSpeak()) hear(i, true); }}
                  className={`group flex items-start gap-2 rounded-xl px-3 py-2 text-start text-[15px] leading-snug transition-colors ${line === i
                    ? 'bg-orange-50 text-zinc-900 ring-1 ring-orange-200 dark:bg-orange-950/40 dark:text-zinc-50 dark:ring-orange-900'
                    : 'bg-zinc-50 text-zinc-800 dark:bg-zinc-800/60 dark:text-zinc-100'}`}
                >
                  <span className="flex-1">“{L.example.lines[i]}”</span>
                  {canSpeak() && <Volume2 size={14} strokeWidth={2.2} className="mt-1 flex-none text-zinc-300 group-hover:text-zinc-500 dark:text-zinc-600" />}
                </button>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-6 flex items-center gap-2">
          {canSpeak() && (
            <button
              onClick={e => { stop(e); if (line != null) stopHearing(); else hear(0); }}
              className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2.5 text-sm text-zinc-700 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-200"
            >
              {line != null ? <Square size={12} strokeWidth={3} fill="currentColor" /> : <Play size={12} strokeWidth={2.6} fill="currentColor" />}
              {line != null ? s.stopHear : s.hear}
            </button>
          )}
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
