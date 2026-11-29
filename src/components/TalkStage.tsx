'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, ChevronUp, Circle, HelpCircle, Lock, Play, RotateCcw, Share2, Sparkles, Square } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { SHAPES, beatProgress, fillStarter, formatClock, roundSeconds, type ShapeId } from '../lib/talk';
import { PATH_DAYS, PATH_IDS, isPathId } from '../lib/paths';
import type { Talk, TalkContext, TalkResult } from '../hooks/useTalk';
import type { CoachState } from '../hooks/useCoach';
import type { Gym } from '../hooks/useGym';
import { LessonSheet } from './LessonSheet';
import { track } from '../lib/track';

const EASE = [0.16, 1, 0.3, 1] as const;
const SEEN_KEY = 'learnSeen';
const CONTEXTS: TalkContext[] = ['words', ...PATH_IDS];

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

function readSeen(): ShapeId[] {
  try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}

export interface TalkStageProps {
  talk: Talk;
  pathStatus: Gym['pathStatus'];
  /** A context chip: Words or a real-life path. */
  onContext: (ctx: TalkContext) => void;
  onNext: () => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onDone: () => void;
  hideFooter?: boolean;
  coach: CoachState;
  onCoach: () => void;
  onAgainFix: () => void;
  onHearBetter: () => void;
  onUpgrade: () => void;
  onFlagCoach: () => void;
  fixNote: string | null;
  onShare: () => void;
}

/**
 * The Talk screen. Pick what to talk about (a word, or a real-life context), see the
 * framework as numbered steps, open its lesson in place, hold to talk while the steps
 * guide you, then Again, coach, or Next — which stays in the same context.
 */
export function TalkStage(p: TalkStageProps) {
  const { talk } = p;
  const { lang } = useLanguage();
  const t = lang.labels.talk;
  const s = lang.labels.guide;
  const g = lang.labels.gym;
  const isRtl = lang.direction === 'rtl';
  const mono = isRtl ? 'font-sans' : 'font-mono';
  const lower = lang.code === 'en';
  const Arrow = isRtl ? ArrowLeft : ArrowRight;
  const entry = talk.entry!;
  const shape = talk.shape;
  const def = SHAPES[shape];
  const learn = s.learn[shape];
  const starters = t.shapes[shape].starters.map(x => fillStarter(x, entry.words, lower));

  const talking = talk.phase === 'talking';
  const showResult = talk.phase === 'result' && talk.result;
  const secs = (n: number) => `${n}${t.seconds}`;

  const [picker, setPicker] = useState(false);
  const [lesson, setLesson] = useState<ShapeId | null>(null);

  // Meet each framework with its lesson, once.
  useEffect(() => {
    setPicker(false);
    if (p.hideFooter || talk.phase !== 'idle') return;
    const seen = readSeen();
    if (seen.includes(shape)) return;
    try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, shape])); } catch { /* ignore */ }
    if (talk.roundsOn(shape) > 0) return;
    setLesson(shape);
    track('lesson_opened', { shape, auto: true, screen: 'studio', language: lang.code });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  const openLesson = () => {
    setLesson(shape);
    track('lesson_opened', { shape, auto: false, screen: 'studio', language: lang.code });
  };

  const { elapsed, level } = useTalkClock(talking ? talk.startedAt : null, talk.level);
  const beats = beatProgress(def.weights, talk.seconds * 1000, elapsed);

  // A light tap on each beat change, where the device supports it.
  const lastBeatRef = useRef(-1);
  useEffect(() => {
    if (!talking) { lastBeatRef.current = -1; return; }
    if (lastBeatRef.current !== -1 && beats.active !== lastBeatRef.current) {
      try { navigator.vibrate?.(12); } catch { /* unsupported */ }
    }
    lastBeatRef.current = beats.active;
  }, [beats.active, talking]);

  // Keep the chosen context chip in view.
  const chipRefs = useRef<Partial<Record<TalkContext, HTMLButtonElement | null>>>({});
  useEffect(() => {
    chipRefs.current[talk.context]?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
  }, [talk.context]);

  const ctxName = (c: TalkContext) => (c === 'words' ? s.words : g.pathNames[c]);
  const path = isPathId(talk.context) ? p.pathStatus(talk.context) : null;
  const daysDone = path ? (path.completed ? PATH_DAYS : path.doneToday ? path.day : path.day - 1) : 0;

  // Eyebrow over the prompt: Again round, today's path day, or the word of the day.
  const eyebrowRound = talking || talk.phase === 'idle' ? (talk.round > 1 ? talk.round : null) : showResult && talk.result!.round > 1 ? talk.result!.round : null;
  const eyebrowSecs = showResult ? talk.result!.seconds : talk.seconds;

  const promptSize = talking || showResult ? 'text-[clamp(17px,4.6vw,21px)]' : 'text-[clamp(22px,6.2vw,30px)]';
  const wordSize = talking || showResult
    ? 'text-[clamp(28px,8vw,40px)]'
    : entry.words.length > 1 ? 'text-[clamp(34px,9vw,54px)]' : 'text-[clamp(40px,12vw,72px)]';

  return (
    <div dir={lang.direction} className="absolute inset-0 pointer-events-none select-none">

      {/* What to talk about */}
      <div
        className={`absolute inset-x-0 top-[78px] z-10 overflow-x-auto touch-pan-x [scrollbar-width:none] [&::-webkit-scrollbar]:hidden transition-opacity duration-500 ${talking ? 'pointer-events-none opacity-25' : 'pointer-events-auto'}`}
        onPointerDown={stop}
        onClick={stop}
      >
        <div className="mx-auto flex w-max gap-1.5 px-5 py-1">
          {CONTEXTS.map(c => {
            const active = c === talk.context;
            const st = isPathId(c) ? p.pathStatus(c) : null;
            return (
              <button
                key={c}
                ref={el => { chipRefs.current[c] = el; }}
                onClick={() => { if (!active) p.onContext(c); }}
                aria-pressed={active}
                className={`flex items-center gap-1 whitespace-nowrap rounded-full px-3.5 py-1.5 text-[13px] transition-colors duration-200 ${active
                  ? 'bg-zinc-900 font-medium text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900'
                  : 'border border-zinc-200 text-zinc-500 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100'}`}
              >
                {ctxName(c)}
                {st?.completed && <Check size={12} strokeWidth={3} className={active ? '' : 'text-emerald-600'} />}
              </button>
            );
          })}
        </div>
      </div>

      {/* The path's 7 days, for real-life contexts */}
      {path && !talking && (
        <div className="absolute inset-x-0 top-[124px] flex items-center justify-center gap-2" aria-label={g.dayOf.replace('{d}', String(path.day)).replace('{n}', String(PATH_DAYS))}>
          <span className="flex gap-1" aria-hidden="true">
            {Array.from({ length: PATH_DAYS }, (_, i) => (
              <span
                key={i}
                className={`h-1 w-4 rounded-full ${i < daysDone
                  ? 'bg-orange-500'
                  : i === daysDone && !path.completed && !path.doneToday ? 'bg-orange-200 dark:bg-orange-900/70' : 'bg-zinc-200 dark:bg-zinc-800'}`}
              />
            ))}
          </span>
          <span dir="ltr" className="font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500">{daysDone}/{PATH_DAYS}</span>
        </div>
      )}

      <div className="absolute inset-x-0 top-[140px] bottom-[84px] flex flex-col items-center justify-center px-6">
        <div className="flex w-full max-w-md flex-col items-center gap-4 text-center">

          {eyebrowRound != null ? (
            <p className={`${mono} text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400`}>
              {t.round} {eyebrowRound} · <span dir="ltr">{secs(eyebrowSecs)}</span>
            </p>
          ) : entry.pathDay ? (
            <p className={`${mono} text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400`}>
              {g.dayOf.replace('{d}', String(entry.pathDay)).replace('{n}', String(PATH_DAYS))}{entry.pathDay === PATH_DAYS ? ` · ${g.boss}` : ''}
            </p>
          ) : entry.daily != null ? (
            <p className={`${mono} text-[11px] uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-500`}>
              {g.wordOfDay} <span dir="ltr">#{entry.daily}</span>
            </p>
          ) : null}

          {/* The prompt or word */}
          <AnimatePresence mode="popLayout">
            <motion.div
              key={entry.key}
              layout="position"
              className="flex flex-col items-center"
              initial={{ opacity: 0, filter: 'blur(14px)', scale: 0.94 }}
              animate={{ opacity: 1, filter: 'blur(0px)', scale: 1 }}
              exit={{ opacity: 0, filter: 'blur(14px)', scale: 1.04 }}
              transition={{ duration: 0.55, ease: EASE }}
            >
              {entry.prompt ? (
                <p className={`${promptSize} max-w-sm font-semibold leading-snug tracking-tight text-zinc-900 dark:text-zinc-50 transition-[font-size] duration-500`}>
                  {entry.prompt}
                </p>
              ) : entry.words.map((w, i) => (
                <div key={i} className="flex flex-col items-center">
                  {i > 0 && <span className="my-1 font-mono text-sm text-zinc-400 dark:text-zinc-500">&amp;</span>}
                  <h1 className={`${wordSize} font-medium capitalize leading-none tracking-tight text-zinc-900 dark:text-zinc-50 transition-[font-size] duration-500`}>{w}</h1>
                </div>
              ))}
            </motion.div>
          </AnimatePresence>

          {!showResult && p.fixNote && <FixNote text={p.fixNote} label={lang.labels.coach.thisTime} />}

          {/* The framework: numbered steps (idle), the live guide (talking) */}
          {!showResult && (
            <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white/70 px-4 py-3 text-start dark:border-zinc-800 dark:bg-zinc-900/50">
              {talking ? (
                <div className="mb-2.5 mt-1 flex gap-1" aria-hidden="true">
                  {def.weights.map((w, i) => (
                    <span key={i} className="relative h-[3px] overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800" style={{ flex: `${w} 1 0` }}>
                      <span className="absolute inset-y-0 start-0 rounded-full bg-orange-500" style={{ width: `${beats.fills[i] * 100}%` }} />
                    </span>
                  ))}
                </div>
              ) : (
                <div className="pointer-events-auto -mx-1 mb-1.5 flex items-center justify-between" onPointerDown={stop}>
                  <button
                    onClick={e => { stop(e); setPicker(v => !v); }}
                    aria-expanded={picker}
                    className="flex items-center gap-2 rounded-full px-1 py-1 text-sm text-zinc-900 dark:text-zinc-50"
                  >
                    <span className="flex gap-[3px]" aria-hidden="true">
                      {def.weights.map((_, i) => <span key={i} className="h-1 w-1 rounded-full bg-orange-500" />)}
                    </span>
                    <span className="font-semibold">{t.shapes[shape].name}</span>
                    <span dir="ltr" className="font-mono text-[11px] text-zinc-400">{secs(talk.seconds)}</span>
                    {picker ? <ChevronUp size={14} className="text-zinc-400" /> : <ChevronDown size={14} className="text-zinc-400" />}
                  </button>
                  <button
                    onClick={e => { stop(e); openLesson(); }}
                    className="flex items-center gap-1 rounded-full px-1 py-1 text-xs font-medium text-orange-600 dark:text-orange-400"
                  >
                    <HelpCircle size={13} strokeWidth={2.2} /> {s.how}
                  </button>
                </div>
              )}

              {picker && !talking ? (
                <div className="pointer-events-auto pb-1" onPointerDown={stop}>
                  <p className={`${mono} mb-2 text-[10px] uppercase tracking-[0.16em] text-zinc-400`}>{s.pick}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {talk.shapes.map(sh => {
                      const on = sh === shape;
                      const best = sh === talk.recommended;
                      return (
                        <button
                          key={sh}
                          onClick={e => { stop(e); setPicker(false); if (!on) talk.cycleShape(sh); }}
                          className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] ${on
                            ? 'bg-zinc-900 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900'
                            : 'border border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'}`}
                        >
                          <span className="flex gap-[2px]" aria-hidden="true">
                            {SHAPES[sh].weights.map((_, i) => <span key={i} className={`h-[3px] w-[3px] rounded-full ${on ? 'bg-orange-400' : 'bg-orange-500'}`} />)}
                          </span>
                          {t.shapes[sh].name}
                          {best && <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-label={s.best} />}
                        </button>
                      );
                    })}
                  </div>
                  {talk.recommended && (
                    <p className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-400"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> {s.best}</p>
                  )}
                </div>
              ) : (
                <ol className="flex flex-col">
                  {starters.map((st, i) => {
                    const active = talking && beats.active === i;
                    const past = talking && i < beats.active;
                    // While talking, the starters fade with practice: full → active only → beat names.
                    const showText = !talking || talk.cue === 'full' || (talk.cue === 'small' && active);
                    return (
                      <li key={i} className={`flex items-baseline gap-3 py-[5px] transition-colors duration-300 ${active ? '' : talking ? 'opacity-60' : ''}`}>
                        <span className={`w-3 flex-none font-mono text-[11px] tabular-nums ${past ? 'text-emerald-500' : 'text-orange-500'}`}>
                          {past ? <Check size={11} strokeWidth={3} className="inline" /> : i + 1}
                        </span>
                        <span className={`flex-1 leading-snug transition-all duration-300 ${active
                          ? 'text-[19px] font-semibold text-zinc-900 dark:text-zinc-50'
                          : talking ? 'text-sm text-zinc-400 dark:text-zinc-500' : 'text-[15px] text-zinc-700 dark:text-zinc-200'}`}>
                          {showText ? st : learn.beats[i]}
                        </span>
                        {!talking && learn.beats.length > 1 && (
                          <span className={`${mono} flex-none text-[9.5px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500`}>{learn.beats[i]}</span>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}

          {talk.phase === 'idle' && talk.offerShape && (
            <button
              onClick={e => { stop(e); talk.cycleShape(talk.offerShape!); }}
              className="pointer-events-auto flex items-center gap-1.5 text-sm font-medium text-orange-600 hover:underline underline-offset-4 dark:text-orange-400"
            >
              {t.readyFor.replace('{shape}', t.shapes[talk.offerShape].name)}
              <Arrow size={14} strokeWidth={2.4} />
            </button>
          )}

          {showResult && (
            <ResultCard
              result={talk.result!}
              words={entry.words}
              isPlaying={p.isPlaying}
              againSeconds={roundSeconds(shape, talk.result!.round + 1)}
              onAgain={() => talk.again()}
              onTogglePlay={p.onTogglePlay}
              coach={p.coach}
              onCoach={p.onCoach}
              onAgainFix={p.onAgainFix}
              onHearBetter={p.onHearBetter}
              onUpgrade={p.onUpgrade}
              onFlagCoach={p.onFlagCoach}
              onShare={entry.daily != null ? p.onShare : undefined}
              shapeName={t.shapes[shape].name}
              beats={learn.beats}
            />
          )}
        </div>
      </div>

      {/* Bottom row */}
      <div className={`absolute inset-x-5 bottom-6 flex items-center justify-between ${p.hideFooter ? 'invisible' : ''}`}>
        <div className="flex w-20 justify-start">
          {talking ? (
            <span dir="ltr" className="flex items-center gap-2 font-mono text-xs tabular-nums text-zinc-700 dark:text-zinc-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
              {formatClock(elapsed)}
            </span>
          ) : (
            <span className="flex gap-1.5" aria-label={`${Math.min(talk.dailyCount, 3)} / 3`}>
              {[0, 1, 2].map(i => (
                <span key={i} className={`h-1.5 w-1.5 rounded-full border ${i < talk.dailyCount ? 'border-orange-500 bg-orange-500' : 'border-zinc-300 dark:border-zinc-700'}`} />
              ))}
            </span>
          )}
        </div>

        <div className="flex flex-1 justify-center text-center">
          {talking && talk.locked ? (
            <button
              onClick={e => { stop(e); p.onDone(); }}
              className="pointer-events-auto flex items-center gap-2 rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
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
                key={talk.notice ?? talk.phase}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.25 }}
                className={`${mono} text-[11px] tracking-wide ${talk.notice ? 'text-orange-600 dark:text-orange-400' : 'text-zinc-400 dark:text-zinc-500'}`}
              >
                {talk.notice === 'micBlocked' ? t.micBlocked
                  : talk.notice === 'holdLonger' ? t.holdLonger
                  : talk.notice === 'copied' ? t.copied
                  : talk.phase === 'result' ? s.tapNext
                  : <>
                      {t.hold}
                      {!talk.micReady && <span className="mt-1 block text-zinc-300 dark:text-zinc-600">{t.micFirst}</span>}
                    </>}
              </motion.p>
            </AnimatePresence>
          )}
        </div>

        <div className="flex w-20 justify-end">
          {talking ? (
            <span
              className={`flex flex-col items-center gap-0.5 transition-colors ${talk.locked ? 'text-orange-500' : 'text-zinc-400 dark:text-zinc-500'}`}
              title={t.slideToLock}
              aria-label={t.slideToLock}
            >
              {!talk.locked && <ChevronUp size={16} strokeWidth={2.4} className="animate-bounce" />}
              <Lock size={16} strokeWidth={2.2} />
            </span>
          ) : (
            <button
              onClick={e => { stop(e); p.onNext(); }}
              onPointerDown={stop}
              className="pointer-events-auto flex items-center gap-1 rounded-full border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-zinc-50"
            >
              {s.next} <Arrow size={13} strokeWidth={2.4} />
            </button>
          )}
        </div>
      </div>

      <AnimatePresence>
        {lesson && <LessonSheet key="lesson" shape={lesson} onClose={() => setLesson(null)} />}
      </AnimatePresence>
    </div>
  );
}

/** Elapsed ms + live voice level while talking, at animation-frame rate. */
export function useTalkClock(startedAt: number | null, level: () => number) {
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

export function ResultCard({
  result,
  words,
  shapeName,
  beats,
  isPlaying,
  againSeconds,
  onAgain,
  onTogglePlay,
  coach,
  onCoach,
  onAgainFix,
  onHearBetter,
  onUpgrade,
  onFlagCoach,
  onShare,
}: {
  result: TalkResult;
  words: string[];
  isPlaying: boolean;
  againSeconds: number;
  onAgain: () => void;
  onTogglePlay: () => void;
  coach: CoachState;
  onCoach: () => void;
  onAgainFix: () => void;
  onHearBetter: () => void;
  onUpgrade: () => void;
  onFlagCoach: () => void;
  onShare?: () => void;
  /** Framework name and its step names, for the coach's step check. */
  shapeName?: string;
  beats?: string[];
}) {
  const { lang } = useLanguage();
  const t = lang.labels.talk;
  const c = lang.labels.coach;
  const d = result.delta;
  const mono = lang.direction === 'rtl' ? 'font-sans' : 'font-mono';
  const signed = (n: number) => `${n > 0 ? '+' : '−'}${Math.abs(n)}`;

  const stats: { value: string; label: string; delta?: { text: string; good: boolean } }[] = [
    { value: formatClock(result.durationMs), label: t.time },
    {
      value: result.wpm == null ? '–' : `${result.estimated ? '≈' : ''}${result.wpm}`,
      label: t.pace,
      delta: d?.wpm != null && d.wpm !== 0 ? { text: signed(d.wpm), good: d.wpm > 0 } : undefined,
    },
    {
      value: result.pausesPerMin == null ? String(result.pauses) : String(result.pausesPerMin),
      label: result.pausesPerMin == null ? (result.pauses === 1 ? t.pause : t.pauses) : t.pausesPerMin,
      delta: d?.pausesPerMin != null && d.pausesPerMin !== 0
        ? { text: signed(d.pausesPerMin), good: d.pausesPerMin < 0 }
        : undefined,
    },
    {
      value: result.melody == null ? '–' : String(result.melody),
      label: t.melody,
      delta: d?.melody != null && d.melody !== 0 ? { text: signed(d.melody), good: d.melody > 0 } : undefined,
    },
  ];

  const coached = coach.status === 'done' ? coach.data : null;
  const [showFix, setShowFix] = useState(false);
  const [flagged, setFlagged] = useState(false);
  useEffect(() => { setShowFix(false); setFlagged(false); }, [coached]);

  const coachError = coach.status === 'error'
    ? coach.error === 'premium' ? c.premium
      : coach.error === 'limit' ? c.limit
      : coach.error === 'sign_in' ? c.signIn
      : coach.error === 'bad_audio' ? c.tooShort
      : c.unavailable
    : null;

  return (
    <motion.div
      className="flex w-full flex-col items-center gap-4"
      initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      <div className="grid w-full max-w-sm grid-cols-4 gap-1">
        {stats.map((s, i) => (
          <div key={i} className="flex flex-col items-center gap-0.5">
            <span dir="ltr" className="text-xl font-semibold tabular-nums tracking-tight text-zinc-900 dark:text-zinc-50">{s.value}</span>
            <span className={`${mono} text-[9.5px] uppercase tracking-wider text-zinc-400 dark:text-zinc-500`}>{s.label}</span>
            {s.delta && (
              <span dir="ltr" className={`font-mono text-[11px] tabular-nums ${s.delta.good ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500'}`}>
                {s.delta.text}
              </span>
            )}
          </div>
        ))}
      </div>

      {coached ? (
        <motion.div
          className="pointer-events-auto flex w-full max-w-xs flex-col gap-2.5 text-start"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
          onClick={e => e.stopPropagation()}
        >
          <p className={`${mono} text-[10px] uppercase tracking-[0.18em] text-orange-600 dark:text-orange-400`}>{c.title}</p>
          {beats && coached.beats?.length === beats.length && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs" aria-label={shapeName}>
              {shapeName && <span className="font-medium text-zinc-700 dark:text-zinc-200">{shapeName}</span>}
              {beats.map((b, i) => (
                <span key={i} className={`flex items-center gap-1 ${coached.beats![i] ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-400 dark:text-zinc-500'}`}>
                  {coached.beats![i] ? <Check size={12} strokeWidth={3} /> : <Circle size={9} strokeWidth={2.4} />}
                  {b}
                </span>
              ))}
            </div>
          )}
          <p className="text-[15px] font-semibold leading-snug text-zinc-900 dark:text-zinc-50">{coached.hint}</p>
          {coached.structure?.note && beats && (
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{coached.structure.note}</p>
          )}
          {coached.fix.said && !flagged && (
            <div className="flex flex-col gap-1 text-sm">
              <span className="text-zinc-500 dark:text-zinc-400">
                “<span className="text-zinc-800 dark:text-zinc-200 underline decoration-orange-500 decoration-2 underline-offset-4">{coached.fix.said}</span>”
              </span>
              {showFix ? (
                <span className="font-medium text-zinc-900 dark:text-zinc-50">→ {coached.fix.better}</span>
              ) : (
                <button onClick={() => setShowFix(true)} className="self-start text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-100">
                  {c.showFix}
                </button>
              )}
            </div>
          )}
          {coached.phrase.said && coached.phrase.better && coached.phrase.said !== coached.fix.said && (
            <p className="text-sm text-zinc-500 dark:text-zinc-400">
              <span className={`${mono} me-1.5 text-[9.5px] uppercase tracking-wider text-zinc-400`}>{c.betterPhrase}</span>
              <span className="text-zinc-400 line-through decoration-zinc-300">{coached.phrase.said}</span> → <span className="font-medium text-zinc-900 dark:text-zinc-50">{coached.phrase.better}</span>
            </p>
          )}
          {coached.delivery && <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">{coached.delivery}</p>}
          <p className="text-[10.5px] text-zinc-400 dark:text-zinc-500">
            {c.aiNote} · <button onClick={() => { setFlagged(true); onFlagCoach(); }} className="underline underline-offset-2 hover:text-zinc-700 dark:hover:text-zinc-200">{c.notSaid}</button>
          </p>
        </motion.div>
      ) : (
        <>
          {result.cheer && (
            <p className="text-base font-medium text-zinc-800 dark:text-zinc-100">{t[result.cheer]}</p>
          )}
          {result.transcript && !result.cheer && (
            <p className="line-clamp-3 max-w-xs text-sm leading-relaxed text-zinc-500 dark:text-zinc-400">
              “<Highlight text={result.transcript} words={words} />”
            </p>
          )}
        </>
      )}

      <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-2">
        {coached ? (
          <>
            <button
              onClick={e => { stop(e); onHearBetter(); }}
              className="flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 px-4 py-2 text-sm text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors"
            >
              <Play size={12} strokeWidth={2.6} fill="currentColor" />
              {c.hearBetter}
            </button>
            <button
              onClick={e => { stop(e); onAgainFix(); }}
              className="flex items-center gap-1.5 rounded-full bg-zinc-900 dark:bg-zinc-50 px-4 py-2 text-sm font-semibold text-zinc-50 dark:text-zinc-900"
            >
              <RotateCcw size={13} strokeWidth={2.6} />
              {c.againFix}
            </button>
          </>
        ) : (
          <>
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
            {onShare && (
              <button
                onClick={e => { stop(e); onShare(); }}
                aria-label={t.share}
                className="flex items-center gap-1.5 rounded-full border border-zinc-300 dark:border-zinc-700 px-3 py-2 text-sm text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-zinc-50"
              >
                <Share2 size={13} strokeWidth={2.4} />
                {t.share}
              </button>
            )}
          </>
        )}
      </div>

      {coached ? (
        <button onClick={e => { stop(e); onAgain(); }} className="pointer-events-auto -mt-1 text-xs text-zinc-500 underline underline-offset-4 hover:text-zinc-900 dark:hover:text-zinc-100">
          {c.againFaster} · {againSeconds}{t.seconds}
        </button>
      ) : coach.status === 'loading' ? (
        <p className="flex items-center gap-1.5 text-sm text-orange-600 dark:text-orange-400 animate-pulse">
          <Sparkles size={14} strokeWidth={2.2} /> {c.listening}
        </p>
      ) : coachError ? (
        <p className="pointer-events-auto max-w-xs text-xs text-zinc-500 dark:text-zinc-400">
          {coachError}
          {coach.status === 'error' && coach.error === 'premium' && (
            <> <button onClick={e => { stop(e); onUpgrade(); }} className="font-medium text-orange-600 dark:text-orange-400 underline underline-offset-4">{c.upgrade}</button></>
          )}
        </p>
      ) : (
        <button
          onClick={e => { stop(e); onCoach(); }}
          className="pointer-events-auto flex items-center gap-1.5 text-sm font-medium text-orange-600 dark:text-orange-400 hover:underline underline-offset-4"
        >
          <Sparkles size={14} strokeWidth={2.2} /> {c.cta}
        </button>
      )}
    </motion.div>
  );
}

export function FixNote({ text, label }: { text: string; label: string }) {
  return (
    <p className="max-w-xs text-sm text-orange-700 dark:text-orange-300">
      <span className="me-1 opacity-70">{label}</span>
      <span className="font-medium">{text}</span>
    </p>
  );
}

/** Underline the practice word(s) wherever they appear in the transcript. */
export function Highlight({ text, words }: { text: string; words: string[] }) {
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
