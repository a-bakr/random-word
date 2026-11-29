'use client';

import { useRef, useState } from 'react';
import type { LanguageConfig } from '../lib/languages/registry';
import {
  SHAPES,
  SHAPE_ORDER,
  PROMPT_SHAPES,
  OFFER_AFTER,
  MIN_ROUND_MS,
  roundSeconds,
  cueLevel,
  nextShape,
  isShapeId,
  type ShapeId,
} from '../lib/talk';
import { PATHS, promptAt, promptShape, isPathId, type PathId } from '../lib/paths';
import { createSpeechMeter, wordsPerMinute, pausesPerMinute, type SpeechMeter, type MeterResult } from '../lib/speechMeter';
import { VOICE_LINES, type VoiceDrillId } from '../lib/gym';
import { scenesFor, type ConnectSkill } from '../lib/scenes';
import { shuffle } from '../lib/utils';
import { useTalkProgress } from './useTalkProgress';
import { track } from '../lib/track';

export type TalkPhase = 'idle' | 'talking' | 'result';
export type TalkNotice = 'holdLonger' | 'micBlocked' | 'copied' | null;

/**
 * What the session draws from: random words, a real-life context's prompt bank, or
 * an exercise (a voice-drill line, a role-play scene) that uses the same hold-to-talk.
 */
export type TalkContext = 'words' | PathId | 'voice' | 'scene';
export type Exercise = 'voice' | 'scene';

export function isTalkContext(v: unknown): v is TalkContext {
  return v === 'words' || v === 'voice' || v === 'scene' || isPathId(v);
}

export function isExercise(ctx: TalkContext): ctx is Exercise {
  return ctx === 'voice' || ctx === 'scene';
}

export interface TalkResult {
  round: number;
  seconds: number;
  durationMs: number;
  wpm: number | null;
  estimated: boolean;
  /** Long (2s+) pauses. */
  pauses: number;
  /** Pauses of 0.4s+ per minute of speech. */
  pausesPerMin: number | null;
  /** Pitch spread in semitones around your own median (higher = livelier). */
  melody: number | null;
  transcript: string;
  recordingId: number | null;
  /** True for an "Again · fix it" round (same time, fix the coach's point). */
  fix: boolean;
  /** Change vs. the previous round on the same word (round 2+ only). */
  delta: { wpm: number | null; pauses: number; pausesPerMin: number | null; melody: number | null } | null;
  cheer: 'faster' | 'smoother' | 'keepGoing' | null;
}

type RoundStats = { wpm: number | null; pauses: number; pausesPerMin: number | null; melody: number | null };

/**
 * One shown item. Words items carry their words; prompt items carry a reference into
 * a context's bank and are resolved in the current language at render time, so
 * switching language re-renders the same prompt.
 */
interface Item {
  words: string[];
  daily?: number;
  ref?: { path: PathId; i: number };
  /** Set when this prompt is the path's day prompt (finishing it advances the path). */
  pathDay?: number;
  /** A voice-drill line, or a scene id. */
  voice?: { drill: VoiceDrillId; i: number };
  scene?: { id: string; skill: ConnectSkill };
}

type History = { list: Item[]; pos: number };

const LAST_KEY = 'lastTalkWords';
const MIC_KEY = 'talkMicReady';
const PIN_KEY = 'talkPins';
const HISTORY_MAX = 20;

/**
 * Talk session: the context, the current word or prompt, the shape, the round loop
 * (idle → talking → result → Again), and the speech meter for the live round.
 * Recording itself (MediaRecorder + transcript) stays in App; App calls `begin`
 * with the mic stream and `finish` with the transcript.
 */
export function useTalk(lang: LanguageConfig, opts: { sceneSkill: () => ConnectSkill }) {
  const progress = useTalkProgress();
  const shape = progress.shape;

  const [context, setContextState] = useState<TalkContext>('words');
  const [item, setItem] = useState<(Item & { key: number }) | null>(null);
  /** Frameworks the user chose per context. Words always has one (the ladder shape). */
  const [pins, setPins] = useState<Partial<Record<TalkContext, ShapeId>>>(() => {
    let saved: Partial<Record<TalkContext, ShapeId>> = {};
    try { saved = JSON.parse(localStorage.getItem(PIN_KEY) ?? '{}') ?? {}; } catch { /* ignore */ }
    const clean: Partial<Record<TalkContext, ShapeId>> = {};
    for (const [k, v] of Object.entries(saved)) if (isTalkContext(k) && isShapeId(v)) clean[k] = v;
    if (!clean.words) clean.words = SHAPE_ORDER.includes(progress.shape) ? progress.shape : 'line';
    return clean;
  });
  /** Every finished round on the current word (for the share card). */
  const [roundsLog, setRoundsLog] = useState<{ durationMs: number; pausesPerMin: number | null; melody: number | null }[]>([]);
  const [phase, setPhase] = useState<TalkPhase>('idle');
  const [round, setRound] = useState(1);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [result, setResult] = useState<TalkResult | null>(null);
  const [notice, setNoticeState] = useState<TalkNotice>(null);
  const [micReady, setMicReady] = useState(() => {
    try { return localStorage.getItem(MIC_KEY) === '1'; } catch { return false; }
  });

  const meterRef = useRef<SpeechMeter | null>(null);
  // Live-round facts kept in refs: `finish` can run before React re-renders after `begin`.
  const liveRoundRef = useRef(1);
  const resumeRoundRef = useRef<number | null>(null);
  const lastStatsRef = useRef<RoundStats | null>(null);
  const wavRef = useRef<Blob | null>(null);
  // "Again · fix it": same length as the last round, to fix one thing (accuracy) rather
  // than go faster (fluency).
  const [fixSeconds, setFixSeconds] = useState<number | null>(null);
  /** Back/forward history per context, so each context keeps its own place. */
  const histRef = useRef<Partial<Record<TalkContext, History>>>({});
  /** Per-context shuffled prompt order: no repeats until the bank runs out. */
  const queueRef = useRef<Partial<Record<PathId, number[]>>>({});
  const langCacheRef = useRef<Record<string, string[]>>({});
  /** Exercises: the chosen drill / scene skill (null = today's least-practised skill). */
  const [drill, setDrill] = useState<VoiceDrillId>('melody');
  const [sceneSkill, setSceneSkill] = useState<ConnectSkill | null>(null);
  const exCountRef = useRef<Record<string, number>>({});
  const lastMeterRef = useRef<MeterResult | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const pick = (s: ShapeId) => {
    const pool = SHAPES[s].difficulty;
    return lang.generateTalkWord(pool[Math.floor(Math.random() * pool.length)]);
  };

  const pickWords = (s: ShapeId): string[] => {
    if (SHAPES[s].words === 1) return [pick(s)];
    const a = pick(s);
    let b = pick(s);
    for (let i = 0; i < 6 && b === a; i++) b = pick(s);
    return [a, b];
  };

  /** Keep the current word when switching shapes; add or drop the bridge's second word. */
  const fitWords = (words: string[], s: ShapeId): string[] => {
    if (SHAPES[s].words === 2 && words.length < 2) {
      let b = pick(s);
      for (let i = 0; i < 6 && b === words[0]; i++) b = pick(s);
      return [words[0], b];
    }
    return SHAPES[s].words === 1 ? words.slice(0, 1) : words;
  };

  /** The framework an item is practised with: the user's pick, else the prompt's best fit. */
  const shapeFor = (ctx: TalkContext, it?: Item | null, p = pins): ShapeId => {
    if (ctx === 'words') return p.words ?? 'line';
    if (isExercise(ctx)) return shape;
    return p[ctx] ?? (it?.ref ? promptShape(it.ref.path, it.ref.i) : PATHS[ctx].shape);
  };

  const resetRound = () => {
    setRoundsLog([]);
    setPhase('idle');
    setRound(1);
    setResult(null);
    setFixSeconds(null);
    lastStatsRef.current = null;
  };

  /** Put an item on screen with its framework. */
  const apply = (ctx: TalkContext, it: Item, p = pins) => {
    const s = isExercise(ctx) ? shape : shapeFor(ctx, it, p);
    if (s !== shape) progress.setShape(s);
    const shown = ctx === 'words' ? { ...it, words: fitWords(it.words, s) } : it;
    const h = histRef.current[ctx];
    if (h && h.list[h.pos] === it) h.list[h.pos] = shown;
    setItem({ ...shown, key: Date.now() });
    resetRound();
    if (ctx === 'words') {
      langCacheRef.current = { [lang.code]: shown.words };
      try { localStorage.setItem(LAST_KEY, JSON.stringify({ lang: lang.code, words: shown.words })); } catch { /* ignore */ }
    }
  };

  const pushHistory = (ctx: TalkContext, it: Item) => {
    const h = histRef.current[ctx] ?? { list: [], pos: -1 };
    const list = [...h.list.slice(0, h.pos + 1), it].slice(-HISTORY_MAX);
    histRef.current[ctx] = { list, pos: list.length - 1 };
  };

  const show = (ctx: TalkContext, it: Item) => {
    pushHistory(ctx, it);
    apply(ctx, it);
  };

  /** Next prompt index from a context's bank, never the one on screen. */
  const nextIndex = (path: PathId, current?: number): number => {
    let q = queueRef.current[path] ?? [];
    if (!q.length) q = shuffle(PATHS[path].prompts.map((_, i) => i));
    let i = q.shift()!;
    if (i === current && q.length) { q.push(i); i = q.shift()!; }
    queueRef.current[path] = q;
    return i;
  };

  /** The next voice line (of `d`) or scene (of `sk`), cycling without repeats in a row. */
  const nextExercise = (ex: Exercise, d = drill, sk = sceneSkill): Item => {
    if (ex === 'voice') {
      const n = (VOICE_LINES[lang.code] ?? VOICE_LINES.en)[d].length;
      const key = `voice-${d}`;
      const i = exCountRef.current[key] ?? Math.floor(Math.random() * n);
      exCountRef.current[key] = (i + 1) % n;
      return { words: [], voice: { drill: d, i } };
    }
    const skill = sk ?? opts.sceneSkill();
    const list = scenesFor(skill);
    const key = `scene-${skill}`;
    const i = exCountRef.current[key] ?? 0;
    exCountRef.current[key] = (i + 1) % list.length;
    return { words: [], scene: { id: list[i % list.length].id, skill } };
  };

  /**
   * Choose the voice drill or the scene skill; shows a fresh line or scene for it.
   * `open` also switches to that exercise (from anywhere, e.g. the skill map).
   */
  const pickDrill = (d: VoiceDrillId, open = false) => {
    setDrill(d);
    track('drill_picked', { drill: d, language: lang.code });
    if (open) setContextState('voice');
    if (open || context === 'voice') show('voice', nextExercise('voice', d));
  };
  const pickSceneSkill = (sk: ConnectSkill, open = false) => {
    setSceneSkill(sk);
    track('scene_skill_picked', { skill: sk, language: lang.code });
    if (open) setContextState('scene');
    if (open || context === 'scene') show('scene', nextExercise('scene', drill, sk));
  };

  const setNotice = (n: TalkNotice) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setNoticeState(n);
    if (n) noticeTimerRef.current = setTimeout(() => setNoticeState(null), 3000);
  };

  /** A fresh words item: the last one shown (on first open), else a new one. */
  const firstWords = (): Item => {
    try {
      const saved = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
      if (saved && saved.lang === lang.code && Array.isArray(saved.words) && saved.words.length) {
        return { words: saved.words.map(String) };
      }
    } catch { /* ignore */ }
    return { words: pickWords(shapeFor('words')) };
  };

  /**
   * Switch context. A path context opens on its day prompt when `day` is given (the day
   * is still to do), else where it was left, else a first practice prompt. Switching
   * never counts against the daily quota. Calling it again for the context on screen
   * keeps the current round.
   */
  const setContext = (ctx: TalkContext, day?: number | null, pin?: ShapeId) => {
    const same = ctx === context && item != null;
    let p = pins;
    if (pin && pins[ctx] !== pin) {
      if (same) { cycleShape(pin); return; }
      p = { ...pins, [ctx]: pin };
      setPins(p);
      try { localStorage.setItem(PIN_KEY, JSON.stringify(p)); } catch { /* ignore */ }
    }
    setContextState(ctx);
    const showIn = (it: Item) => { pushHistory(ctx, it); apply(ctx, it, p); };
    if (isPathId(ctx) && day) {
      const h = histRef.current[ctx];
      const cur = h?.list[h.pos];
      if (same && cur?.pathDay === day) return;
      if (cur?.pathDay === day && cur.ref?.i === day - 1) { apply(ctx, cur, p); return; }
      showIn({ words: [], ref: { path: ctx, i: day - 1 }, pathDay: day });
      track('path_prompt_opened', { path: ctx, day, language: lang.code });
      return;
    }
    if (same) return;
    const h = histRef.current[ctx];
    if (h && h.pos >= 0) { apply(ctx, h.list[h.pos], p); return; }
    showIn(ctx === 'words' ? firstWords() : isExercise(ctx) ? nextExercise(ctx) : { words: [], ref: { path: ctx, i: nextIndex(ctx) } });
  };

  /** Show a word on entering Talk mode when nothing is on screen. Never counts against quota. */
  const ensureWord = () => {
    if (item) return;
    setContext(context);
  };

  /** Show the shared word of the day (free: it never counts against the daily quota). */
  const showDaily = (word: string, n: number) => {
    setContextState('words');
    show('words', { words: [word], daily: n });
    track('daily_word_opened', { n, language: lang.code });
  };

  const hist = histRef.current[context];
  /** True when "next" will re-show an item from history (doesn't count as new content). */
  const canStepForward = !!hist && hist.pos >= 0 && hist.pos < hist.list.length - 1;

  /** Next: forward through history, else a new word, or the next prompt in this context. */
  const newWord = () => {
    const h = histRef.current[context];
    if (h && h.pos < h.list.length - 1) {
      h.pos += 1;
      apply(context, h.list[h.pos]);
      return;
    }
    if (isExercise(context)) {
      show(context, nextExercise(context));
      return;
    }
    if (context === 'words') {
      const s = shapeFor('words');
      const words = pickWords(s);
      show('words', { words });
      track('word_generated', { word: words.join(' + '), mode: 'talk', shape: s, language: lang.code });
      return;
    }
    const i = nextIndex(context, item?.ref?.i);
    show(context, { words: [], ref: { path: context, i } });
    track('word_generated', { word: promptAt(context, i, 'en').topic, mode: 'talk', context, prompt: i, language: lang.code });
  };

  const goBack = (): boolean => {
    const h = histRef.current[context];
    if (!h || h.pos <= 0) return false;
    h.pos -= 1;
    apply(context, h.list[h.pos]);
    return true;
  };

  /** Prompts re-render in the new language by themselves; words get a word in the new language. */
  const onLanguageChange = () => {
    if (context === 'voice') {
      // Lines differ per language: keep the drill, take a line from the new language.
      if (item?.voice) apply('voice', nextExercise('voice', item.voice.drill));
      delete histRef.current.words;
      return;
    }
    if (context !== 'words') { delete histRef.current.words; return; }
    if (!item) return;
    const words = langCacheRef.current[lang.code] ?? pickWords(shape);
    const cache = { ...langCacheRef.current, [lang.code]: words };
    const it = { words };
    histRef.current.words = { list: [it], pos: 0 };
    apply('words', it);
    langCacheRef.current = cache;
  };

  /** The framework this item fits best (marked in the picker). */
  const recommended: ShapeId | null = context !== 'words' && !isExercise(context) && item ? shapeFor(context, item, {}) : null;

  /**
   * Choose a framework (or cycle to the next). It sticks for this context; picking the
   * recommended one in a prompt context lets each prompt suggest its own again.
   */
  const cycleShape = (to?: ShapeId) => {
    const order = context === 'words' ? SHAPE_ORDER : PROMPT_SHAPES;
    const next = to ?? order[(order.indexOf(shape) + 1) % order.length];
    const nextPins = { ...pins };
    if (context !== 'words' && next === recommended) delete nextPins[context];
    else nextPins[context] = next;
    setPins(nextPins);
    try { localStorage.setItem(PIN_KEY, JSON.stringify(nextPins)); } catch { /* ignore */ }
    progress.setShape(next);
    track('talk_shape_changed', { shape: next, from: shape, context, language: lang.code });
    if (item) {
      const words = context === 'words' ? fitWords(item.words, next) : item.words;
      const h = histRef.current[context];
      if (h && h.pos >= 0) h.list[h.pos] = { ...h.list[h.pos], words };
      setItem({ ...item, words });
    }
    resetRound();
  };

  /** Recording started: begin a round. From a result screen, holding again is an Again round. */
  const begin = (stream: MediaStream) => {
    if (phase === 'talking') return;
    const fromResult = phase === 'result' && result ? result.round : null;
    const nextRound = fromResult != null ? fromResult + 1 : round;
    liveRoundRef.current = nextRound;
    resumeRoundRef.current = fromResult;
    meterRef.current?.stop();
    meterRef.current = createSpeechMeter(stream);
    setRound(nextRound);
    setLocked(false);
    setStartedAt(performance.now());
    setPhase('talking');
    setNoticeState(null);
    if (!micReady) {
      setMicReady(true);
      try { localStorage.setItem(MIC_KEY, '1'); } catch { /* ignore */ }
    }
    track('talk_started', { shape, round: nextRound, context, language: lang.code });
  };

  /** Recording stopped. Returns false when the round was too short and was discarded. */
  const finish = (transcript: string): boolean => {
    const meter = meterRef.current;
    meterRef.current = null;
    if (!meter) return false;
    const m = meter.stop();
    const round = liveRoundRef.current;
    setStartedAt(null);
    setLocked(false);

    if (m.durationMs < MIN_ROUND_MS) {
      // Too short to be a talk: go back to where the hold started.
      const resume = resumeRoundRef.current;
      setPhase(resume != null ? 'result' : 'idle');
      setRound(resume ?? round);
      setNotice('holdLonger');
      return false;
    }

    lastMeterRef.current = m;
    const pace = wordsPerMinute(m, transcript, lang.syllablesPerWord);
    const wpm = pace?.wpm ?? null;
    const ppm = pausesPerMinute(m);
    const prev = round > 1 ? lastStatsRef.current : null;
    const diff = (a: number | null, b: number | null) => (a != null && b != null ? Math.round((a - b) * 10) / 10 : null);
    const delta = prev
      ? { wpm: diff(wpm, prev.wpm), pauses: m.longPauses - prev.pauses, pausesPerMin: diff(ppm, prev.pausesPerMin), melody: diff(m.melody, prev.melody) }
      : null;
    let cheer: TalkResult['cheer'] = null;
    if (delta) {
      const fewerPauses = (delta.pausesPerMin ?? delta.pauses) < 0;
      if (delta.wpm != null && delta.wpm >= 5 && !(delta.pausesPerMin != null && delta.pausesPerMin > 0)) cheer = 'faster';
      else if (fewerPauses) cheer = 'smoother';
      else cheer = 'keepGoing';
    }

    const fix = fixSeconds != null;
    const seconds = fixSeconds ?? roundSeconds(shape, round);
    wavRef.current = meter.wav();
    setResult({
      round,
      seconds,
      durationMs: m.durationMs,
      wpm,
      estimated: pace?.estimated ?? false,
      pauses: m.longPauses,
      pausesPerMin: ppm,
      melody: m.melody,
      transcript: transcript.trim(),
      recordingId: null,
      fix,
      delta,
      cheer,
    });
    setPhase('result');
    setFixSeconds(null);
    lastStatsRef.current = { wpm, pauses: m.longPauses, pausesPerMin: ppm, melody: m.melody };
    setRoundsLog(log => [...log, { durationMs: m.durationMs, pausesPerMin: ppm, melody: m.melody }]);
    // Exercises judge themselves (voice rules, the scene judge); they are not talks.
    if (isExercise(context)) return true;
    // A "good" round (at most one long pause) counts toward unlocking the next shape.
    progress.recordRound(shape, m.longPauses <= 1);
    track('talk_finished', {
      shape,
      round,
      fix,
      context,
      target_s: seconds,
      duration_ms: Math.round(m.durationMs),
      wpm,
      wpm_estimated: pace?.estimated ?? null,
      long_pauses: m.longPauses,
      pauses_per_min: ppm,
      melody: m.melody,
      heard_voice: m.heardVoice,
      language: lang.code,
    });
    return true;
  };

  const attachRecording = (id: number) =>
    setResult(r => (r && r.recordingId == null ? { ...r, recordingId: id } : r));

  /** Again: faster by default; `fix` keeps the same time so you can fix one thing. */
  const again = (opts?: { fix?: boolean }) => {
    if (!result) return;
    setRound(result.round + 1);
    setFixSeconds(opts?.fix ? result.seconds : null);
    setPhase('idle');
    track('talk_again', { shape, round: result.round + 1, fix: !!opts?.fix, context, language: lang.code });
  };

  // The next shape unlocks by skill: enough good rounds (≤1 long pause), not just time spent.
  const next = nextShape(shape);
  const offerShape =
    context === 'words' && phase === 'idle' && round === 1 && next && progress.goodOn(shape) >= OFFER_AFTER && progress.roundsOn(next) === 0
      ? next
      : null;

  // The item, resolved in the current language.
  let entry: {
    words: string[]; key: number; daily?: number; prompt?: string; path?: PathId; pathDay?: number;
    voice?: Item['voice']; scene?: Item['scene'];
  } | null = null;
  if (item) {
    if (item.ref) {
      const p = promptAt(item.ref.path, item.ref.i, lang.code);
      entry = { words: [p.topic], key: item.key, prompt: p.q, path: item.ref.path, pathDay: item.pathDay };
    } else {
      entry = { words: item.words, key: item.key, daily: item.daily, voice: item.voice, scene: item.scene };
    }
  }

  return {
    entry,
    context,
    shape,
    /** The framework Words uses (the ladder shape). */
    wordsShape: pins.words ?? 'line',
    /** Frameworks offered in this context. */
    shapes: context === 'words' ? SHAPE_ORDER : PROMPT_SHAPES,
    recommended,
    phase,
    round,
    seconds: fixSeconds ?? roundSeconds(shape, round),
    fixing: fixSeconds != null,
    startedAt,
    locked,
    result,
    notice,
    micReady,
    cue: cueLevel(progress.roundsOn(shape)),
    roundsOn: progress.roundsOn,
    dailyCount: progress.dailyCount,
    /** Good rounds per shape (feeds the skill map). */
    good: progress.good,
    offerShape,
    canStepForward,
    canGoBack: !!hist && hist.pos > 0,
    level: () => meterRef.current?.level() ?? 0,
    isLive: () => meterRef.current != null,
    /** The last round's audio (16 kHz WAV) for the AI coach. */
    lastWav: () => wavRef.current,
    /** The last round's full measurements (voice drills judge from these). */
    lastMeter: () => lastMeterRef.current,
    isExercise: isExercise(context),
    drill,
    sceneSkill,
    pickDrill,
    pickSceneSkill,
    setContext,
    ensureWord,
    newWord,
    showDaily,
    roundsLog,
    goBack,
    onLanguageChange,
    cycleShape,
    begin,
    finish,
    attachRecording,
    again,
    lock: () => setLocked(true),
    setNotice,
  };
}

export type Talk = ReturnType<typeof useTalk>;
