'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, Square } from 'lucide-react';
import { formatClock } from '../lib/talk';

/** Big round tap-to-record button with a live voice ring and a timer. */
export function RecordButton({
  recording,
  startedAt,
  level,
  onToggle,
  label,
  disabled = false,
}: {
  recording: boolean;
  startedAt: number | null;
  level: () => number;
  onToggle: () => void;
  label: string;
  disabled?: boolean;
}) {
  const [tick, setTick] = useState({ ms: 0, lvl: 0 });
  const levelRef = useRef(level);
  levelRef.current = level;
  useEffect(() => {
    if (!recording || startedAt == null) { setTick({ ms: 0, lvl: 0 }); return; }
    let raf = 0;
    const loop = () => { setTick({ ms: performance.now() - startedAt, lvl: levelRef.current() }); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [recording, startedAt]);

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        onClick={e => { e.stopPropagation(); onToggle(); }}
        disabled={disabled}
        aria-label={label}
        className={`relative flex h-[72px] w-[72px] items-center justify-center rounded-full transition-colors disabled:opacity-40 ${
          recording ? 'bg-red-500 text-white' : 'bg-zinc-900 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900'
        }`}
      >
        {recording && (
          <span
            className="absolute inset-0 rounded-full border-2 border-red-400 transition-transform duration-75"
            style={{ transform: `scale(${1.08 + tick.lvl * 0.5})` }}
            aria-hidden="true"
          />
        )}
        {recording ? <Square size={20} strokeWidth={3} fill="currentColor" /> : <Mic size={26} strokeWidth={2.2} />}
      </button>
      <span dir="ltr" className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">
        {recording ? formatClock(tick.ms) : label}
      </span>
    </div>
  );
}
