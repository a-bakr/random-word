'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Play, Square } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useRecorder } from '../hooks/useRecorder';
import { RecordButton } from './RecordButton';
import { pausesPerMinute, wordsPerMinute } from '../lib/speechMeter';
import { formatClock } from '../lib/talk';
import { dayKey, daysBetween } from '../lib/gym';
import { loadIntroAudio, saveIntroAudio } from '../lib/introStore';
import type { Gym, IntroStats } from '../hooks/useGym';
import { track } from '../lib/track';

/** Record a one-minute intro on Day 1, then again later, and compare. Audio stays on the phone. */
export function IntroPanel({ gym, onBack }: { gym: Gym; onBack: () => void }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const t = lang.labels.talk;
  const Back = lang.direction === 'rtl' ? ArrowRight : ArrowLeft;
  const rec = useRecorder();

  const [urls, setUrls] = useState<{ first?: string; latest?: string }>({});
  const [playing, setPlaying] = useState<'first' | 'latest' | null>(null);
  const [audio] = useState(() => (typeof Audio !== 'undefined' ? new Audio() : null));
  const [justSaved, setJustSaved] = useState(false);

  const refresh = async () => {
    const [f, l] = await Promise.all([loadIntroAudio('first'), loadIntroAudio('latest')]);
    setUrls({ first: f ? URL.createObjectURL(f) : undefined, latest: l ? URL.createObjectURL(l) : undefined });
  };
  useEffect(() => { void refresh(); return () => { audio?.pause(); }; // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = async () => {
    if (!rec.recording) { setJustSaved(false); await rec.start(); return; }
    const out = rec.stop();
    if (!out || !out.m.heardVoice || out.m.durationMs < 5000) return;
    const stats: IntroStats = {
      date: dayKey(),
      durationMs: Math.round(out.m.durationMs),
      wpm: wordsPerMinute(out.m, '', lang.syllablesPerWord)?.wpm ?? null,
      pausesPerMin: pausesPerMinute(out.m),
      melody: out.m.melody,
    };
    const which = gym.saveIntro(stats);
    if (out.wav) await saveIntroAudio(which, out.wav);
    track('intro_recorded', { which, ...stats });
    setJustSaved(true);
    void refresh();
  };

  const play = (which: 'first' | 'latest') => {
    if (!audio) return;
    if (playing === which) { audio.pause(); setPlaying(null); return; }
    const url = urls[which];
    if (!url) return;
    audio.src = url;
    audio.onended = () => setPlaying(null);
    void audio.play();
    setPlaying(which);
  };

  const { first, latest } = gym.intro;
  const nextDay = first ? daysBetween(first.date, dayKey()) < 30 ? 31 : null : null;
  const rows: { label: string; f: string; l: string }[] = first ? [
    { label: t.pausesPerMin, f: fmt(first.pausesPerMin), l: fmt(latest?.pausesPerMin) },
    { label: t.melody, f: fmt(first.melody), l: fmt(latest?.melody) },
    { label: t.pace, f: first.wpm == null ? '–' : `≈${first.wpm}`, l: latest?.wpm == null ? '–' : `≈${latest.wpm}` },
    { label: t.time, f: formatClock(first.durationMs), l: latest ? formatClock(latest.durationMs) : '–' },
  ] : [];

  return (
    <div dir={lang.direction} className="absolute inset-0 overflow-y-auto bg-zinc-50 dark:bg-zinc-950" onClick={e => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-7 pb-10 pt-24">
        <button onClick={onBack} className="mb-6 flex items-center gap-1.5 self-start text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
          <Back size={15} strokeWidth={2.2} /> {g.back}
        </button>
        <div className="flex flex-1 flex-col justify-center gap-6">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">{g.introTitle}</p>
          <p className="text-[clamp(22px,6vw,28px)] font-semibold leading-snug tracking-tight text-zinc-900 dark:text-zinc-50">{g.introPrompt}</p>

          {first && (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-[1fr_72px_72px] items-center font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                <span />
                <button onClick={() => play('first')} className="flex items-center justify-center gap-1 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
                  {playing === 'first' ? <Square size={10} fill="currentColor" /> : <Play size={10} fill="currentColor" />}{g.introFirst}
                </button>
                <button onClick={() => play('latest')} disabled={!urls.latest} className="flex items-center justify-center gap-1 text-zinc-500 hover:text-zinc-900 disabled:opacity-40 dark:hover:text-zinc-100">
                  {playing === 'latest' ? <Square size={10} fill="currentColor" /> : <Play size={10} fill="currentColor" />}{g.introNow}
                </button>
              </div>
              {rows.map(r => (
                <div key={r.label} className="grid grid-cols-[1fr_72px_72px] items-baseline border-t border-zinc-200 pt-2 text-sm dark:border-zinc-800">
                  <span className="text-zinc-500 dark:text-zinc-400">{r.label}</span>
                  <span dir="ltr" className="text-center tabular-nums text-zinc-400">{r.f}</span>
                  <span dir="ltr" className="text-center font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{r.l}</span>
                </div>
              ))}
            </div>
          )}

          {justSaved && <p className="text-sm text-emerald-600 dark:text-emerald-400">{g.introSaved}</p>}
          {nextDay && !justSaved && <p className="text-xs text-zinc-400">{g.introNext.replace('{n}', String(nextDay))}</p>}
        </div>

        <div className="mt-8 flex flex-col items-center gap-3">
          {rec.status === 'blocked' && <p className="text-xs text-orange-600">{g.micBlocked}</p>}
          <RecordButton recording={rec.recording} startedAt={rec.startedAt} level={rec.level} onToggle={() => void toggle()} label={first ? g.introAgain : g.introCta} />
        </div>
      </div>
    </div>
  );
}

function fmt(n: number | null | undefined) {
  return n == null ? '–' : String(n);
}
