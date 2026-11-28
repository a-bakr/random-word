'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronUp, Lock, Play, Square, RotateCcw, ArrowRight, ArrowLeft } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { SHAPES, beatProgress, fillStarter, formatClock, roundSeconds, type CueLevel, type ShapeId } from '../lib/talk';
import type { TalkPhase, TalkResult, TalkNotice } from '../hooks/useTalk';

const EASE = [0.16, 1, 0.3, 1] as const;

export interface TalkStageProps {
  words: string[];
  wordKey: number;
  shape: ShapeId;
  cue: CueLevel;
  phase: TalkPhase;
  round: number;
  seconds: number;
  startedAt: number | null;
  locked: boolean;
  level: () => number;
  result: TalkResult | null;
  dailyCount: number;
  offerShape: ShapeId | null;
  notice: TalkNotice;
  micReady: boolean;
  isPlaying: boolean;
  onCycleShape: () => void;
  onAcceptOffer: () => void;
  onAgain: () => void;
  onTogglePlay: () => void;
  onDone: () => void;
  /** Hide the bottom row (e.g. while the onboarding tour sits on top). */
  hideFooter?: boolean;
}

/** Elapsed ms + live voice level while talking, at animation-frame rate. */
function useTalkClock(startedAt: number | null, level: () => number) {
  const [state, setState] = useState({ elapsed: 0, level: 0 });
  const levelRef = useRef(level);
  levelRef.current = level;
  useEffect(() => {
    if (startedAt == null) { setState({ elapsed: 0, level: 0 }); return; }
    let raf = 0;
    const loop = () => {
      setState({ elapsed: performance.now() - startedAt, level: levelRef.current() });
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [startedAt]);
  return state;
}

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

export function TalkStage(p: TalkStageProps) {
  const { lang } = useLanguage();
  const t = lang.labels.talk;
  const isRtl = lang.direction === 'rtl';
  // Monospace labels suit Latin text only; Arabic stays in the regular face.
  const mono = isRtl ? 'font-sans' : 'font-mono';
  const lower = lang.code === 'en';
  const shapeLabels = t.shapes[p.shape];
  const def = SHAPES[p.shape];
  const starters = shapeLabels.starters.map(s => fillStarter(s, p.words, lower));

  const { elapsed, level } = useTalkClock(p.phase === 'talking' ? p.startedAt : null, p.level);
  const beats = beatProgress(def.weights, p.seconds * 1000, elapsed);

  // A light tap on each beat change, where the device supports it.
  const lastBeatRef = useRef(-1);
  useEffect(() => {
    if (p.phase !== 'talking') { lastBeatRef.current = -1; return; }
    if (lastBeatRef.current !== -1 && beats.active !== lastBeatRef.current) {
      try { navigator.vibrate?.(12); } catch { /* unsupported */ }
    }
    lastBeatRef.current = beats.active;
  }, [beats.active, p.phase]);

  const talking = p.phase === 'talking';
  const showResult = p.phase === 'result' && p.result;
  const secs = (n: number) => `${n}${t.seconds}`;
  const Arrow = isRtl ? ArrowLeft : ArrowRight;

  const wordSize = talking || showResult
    ? 'text-[clamp(28px,8vw,40px)]'
    : p.words.length > 1 ? 'text-[clamp(36px,10vw,60px)]' : 'text-[clamp(44px,13vw,84px)]';

  return (
    <div dir={lang.direction} className="absolute inset-0 pointer-events-none select-none">
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-16">
        <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">

          {/* Round eyebrow (Again rounds) */}
          {p.round > 1 && p.phase !== 'result' && (
            <p className={`${mono} text-[11px] tracking-[0.2em] uppercase text-orange-600 dark:text-orange-400`}>
              {t.round} {p.round} · {secs(p.seconds)}
            </p>
          )}
          {showResult && p.result!.round > 1 && (
            <p className={`${mono} text-[11px] tracking-[0.2em] uppercase text-orange-600 dark:text-orange-400`}>
              {t.round} {p.result!.round} · {secs(p.result!.seconds)}
            </p>
          )}

          {/* Word(s) */}
          <AnimatePresence mode="popLayout">
            <motion.div
              key={p.wordKey}
              layout="position"
              className="flex flex-col items-center"
              initial={{ opacity: 0, filter: 'blur(16px)', scale: 0.9 }}
              animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
              exit={{ opacity: 0, filter: 'blur(16px)', scale: 1.05 }}
              transition={{ duration: 0.6, ease: EASE }}
            >
              {p.words.map((w, i) => (
                <div key={i} className="flex flex-col items-center">
                  {i > 0 && <span className="my-1 font-mono text-sm text-zinc-400 dark:text-zinc-500">&amp;</span>}
                  <h1 className={`${wordSize} leading-none font-medium tracking-tight capitalize text-zinc-900 dark:text-zinc-50 transition-[font-size] duration-500`}>
                    {w}
                  </h1>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>

          {/* Idle: first starter + shape pill + next-shape offer */}
          {p.phase === 'idle' && (
            <>
              {p.cue !== 'dots' && (
                <p className={p.cue === 'full'
                  ? 'text-lg text-zinc-500 dark:text-zinc-400'
                  : 'text-sm text-zinc-400 dark:text-zinc-500'}>
                  {starters[0]}
                </p>
              )}
              <button
                onClick={e => { stop(e); p.onCycleShape(); }}
                className="pointer-events-auto mt-1 flex items-center gap-2 rounded-full border border-dashed border-zinc-300 dark:border-zinc-700 px-3.5 py-1.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:border-zinc-400 transition-colors"
                aria-label={`${shapeLabels.name} · ${secs(p.seconds)}`}
              >
                <span className="flex gap-[3px]" aria-hidden="true">
                  {def.weights.map((_, i) => <span key={i} className="h-1 w-1 rounded-full bg-orange-500" />)}
                </span>
                <span className={isRtl ? 'font-sans text-xs' : ''}>{shapeLabels.name} · <span dir="ltr">{secs(p.seconds)}</span></span>
              </button>
              {p.offerShape && (
                <button
                  onClick={e => { stop(e); p.onAcceptOffer(); }}
                  className="pointer-events-auto flex items-center gap-1.5 text-sm font-medium text-orange-600 dark:text-orange-400 hover:underline underline-offset-4"
                >
                  {t.readyFor.replace('{shape}', t.shapes[p.offerShape].name)}
                  <Arrow size={14} strokeWidth={2.4} />
                </button>
              )}
            </>
          )}

          {/* Talking: beat bar + starters */}
          {talking && (
            <div className="flex w-full flex-col items-center gap-4">
              <div className="flex w-56 gap-1" aria-hidden="true">
                {def.weights.map((w, i) => (
                  <span key={i} className="relative h-[3px] overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" style={{ flex: `${w} 1 0` }}>
                    <span
                      className="absolute inset-y-0 start-0 rounded-full bg-orange-500"
                      style={{ width: `${beats.fills[i] * 100}%` }}
                    />
                  </span>
                ))}
              </div>
              {p.cue !== 'dots' && (
                <AnimatePresence mode="wait">
                  <motion.p
                    key={beats.active}
                    initial={{ opacity: 0, y: 6, filter: 'blur(4px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    exit={{ opacity: 0, y: -6, filter: 'blur(4px)' }}
                    transition={{ duration: 0.3, ease: EASE }}
                    className={p.cue === 'full'
                      ? 'text-[clamp(22px,6vw,30px)] font-semibold leading-tight tracking-tight text-zinc-900 dark:text-zinc-50'
                      : 'text-base text-zinc-400 dark:text-zinc-500'}
                  >
                    {starters[beats.active]}
                  </motion.p>
                </AnimatePresence>
              )}
              {p.cue === 'full' && starters[beats.active + 1] && (
                <p className="-mt-2 text-sm text-zinc-400 dark:text-zinc-500">{starters[beats.active + 1]}</p>
              )}
            </div>
          )}

          {/* Result */}
          {showResult && (
            <ResultCard
              result={p.result!}
              words={p.words}
              isPlaying={p.isPlaying}
              againSeconds={roundSeconds(p.shape, p.result!.round + 1)}
              onAgain={p.onAgain}
              onTogglePlay={p.onTogglePlay}
            />
          )}
        </div>
      </div>

      {/* Bottom row */}
      <div className={`absolute bottom-6 inset-x-6 flex items-center justify-between ${p.hideFooter ? 'invisible' : ''}`}>
        <div className="w-16 flex justify-start">
          {talking ? (
            <span dir="ltr" className="flex items-center gap-2 font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-200">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              {formatClock(elapsed)}
            </span>
          ) : (
            <span className="flex gap-1.5" aria-label={`${Math.min(p.dailyCount, 3)} / 3`}>
              {[0, 1, 2].map(i => (
                <span
                  key={i}
                  className={`h-1.5 w-1.5 rounded-full border ${i < p.dailyCount
                    ? 'border-orange-500 bg-orange-500'
                    : 'border-zinc-300 dark:border-zinc-700'}`}
                />
              ))}
            </span>
          )}
        </div>

        <div className="flex flex-1 justify-center text-center">
          {talking && p.locked ? (
            <button
              onClick={e => { stop(e); p.onDone(); }}
              className="pointer-events-auto flex items-center gap-2 rounded-full bg-zinc-900 dark:bg-zinc-50 px-5 py-2.5 text-sm font-semibold text-zinc-50 dark:text-zinc-900"
            >
              <Square size={12} strokeWidth={3} fill="currentColor" />
              {t.done}
            </button>
          ) : talking ? (
            <span
              className="block h-12 w-12 rounded-full border-[1.5px] border-orange-500 bg-orange-500/10 transition-transform duration-75"
              style={{ transform: `scale(${1 + level * 0.45})` }}
              aria-hidden="true"
            />
          ) : (
            <AnimatePresence mode="wait">
              <motion.p
                key={p.notice ?? p.phase}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className={`${mono} text-[11px] tracking-wide ${p.notice ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400 dark:text-zinc-500'}`}
              >
                {p.notice === 'micBlocked' ? t.micBlocked
                  : p.notice === 'holdLonger' ? t.holdLonger
                  : p.phase === 'result' ? t.newWord
                  : <>
                      {t.hold}
                      {!p.micReady && <span className="mt-1 block text-zinc-300 dark:text-zinc-600">{t.micFirst}</span>}
                    </>}
              </motion.p>
            </AnimatePresence>
          )}
        </div>

        <div className="w-16 flex justify-end">
          {talking && (
            <span
              className={`flex flex-col items-center gap-0.5 transition-colors ${p.locked ? 'text-orange-500' : 'text-zinc-400 dark:text-zinc-500'}`}
              title={t.slideToLock}
              aria-label={t.slideToLock}
            >
              {!p.locked && <ChevronUp size={16} strokeWidth={2.4} className="animate-bounce" />}
              <Lock size={16} strokeWidth={2.2} />
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

function ResultCard({
  result,
  words,
  isPlaying,
  againSeconds,
  onAgain,
  onTogglePlay,
}: {
  result: TalkResult;
  words: string[];
  isPlaying: boolean;
  againSeconds: number;
  onAgain: () => void;
  onTogglePlay: () => void;
}) {
  const { lang } = useLanguage();
  const t = lang.labels.talk;
  const d = result.delta;
  const mono = lang.direction === 'rtl' ? 'font-sans' : 'font-mono';

  const stats: { value: string; label: string; delta?: { text: string; good: boolean } }[] = [
    { value: formatClock(result.durationMs), label: t.time },
    {
      value: result.wpm == null ? '–' : `${result.estimated ? '≈' : ''}${result.wpm}`,
      label: t.pace,
      delta: d?.wpm != null && d.wpm !== 0 ? { text: `${d.wpm > 0 ? '+' : '−'}${Math.abs(d.wpm)}`, good: d.wpm > 0 } : undefined,
    },
    {
      value: String(result.pauses),
      label: result.pauses === 1 ? t.pause : t.pauses,
      delta: d && d.pauses !== 0 ? { text: `${d.pauses > 0 ? '+' : '−'}${Math.abs(d.pauses)}`, good: d.pauses < 0 } : undefined,
    },
  ];

  return (
    <motion.div
      className="flex w-full flex-col items-center gap-4"
      initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      <div className="grid w-full max-w-xs grid-cols-3 gap-2">
        {stats.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-0.5">
            <span dir="ltr" className="text-2xl font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50">{s.value}</span>
            <span className={`${mono} text-[10px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500`}>{s.label}</span>
            {s.delta && (
              <span dir="ltr" className={`font-mono text-[11px] tabular-nums ${s.delta.good ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500'}`}>
                {s.delta.text}
              </span>
            )}
          </div>
        ))}
      </div>

      {result.cheer && (
        <p className="text-base font-medium text-zinc-800 dark:text-zinc-100">{t[result.cheer]}</p>
      )}

      {result.transcript && !result.cheer && (
        <p className="line-clamp-3 max-w-xs text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
          “<Highlight text={result.transcript} words={words} />”
        </p>
      )}

      <div className="pointer-events-auto flex items-center gap-2">
        {result.recordingId != null && (
          <button
            onClick={e => { stop(e); onTogglePlay(); }}
            className="flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors"
          >
            {isPlaying ? <Square size={12} strokeWidth={3} fill="currentColor" /> : <Play size={12} strokeWidth={2.6} fill="currentColor" />}
            {isPlaying ? t.stop : t.play}
          </button>
        )}
        <button
          onClick={e => { stop(e); onAgain(); }}
          className="flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-semibold text-zinc-50 dark:text-zinc-900"
        >
          <RotateCcw size={13} strokeWidth={2.6} />
          {t.again} · {againSeconds}{t.seconds}
        </button>
      </div>
    </motion.div>
  );
}

/** Underline the practice word(s) wherever they appear in the transcript. */
function Highlight({ text, words }: { text: string; words: string[] }) {
  const clean = text.length > 160 ? text.slice(0, 160).trimEnd() + '…' : text;
  const terms = words.map(w => w.trim()).filter(Boolean).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!terms.length) return <>{clean}</>;
  const parts = clean.split(new RegExp(`(${terms.join('|')})`, 'gi'));
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1
          ? <span key={i} className="text-zinc-900 dark:text-zinc-50 underline decoration-orange-500 decoration-2 underline-offset-4">{part}</span>
          : <span key={i}>{part}</span>,
      )}
    </>
  );
}
