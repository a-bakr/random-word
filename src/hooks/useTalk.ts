'use client';

import { useRef, useState } from 'react';
import type { LanguageConfig } from '../lib/languages/registry';
import {
  SHAPES,
  SHAPE_ORDER,
  OFFER_AFTER,
  MIN_ROUND_MS,
  roundSeconds,
  cueLevel,
  nextShape,
  type ShapeId,
} from '../lib/talk';
import { createSpeechMeter, wordsPerMinute, type SpeechMeter } from '../lib/speechMeter';
import { useTalkProgress } from './useTalkProgress';
import { track } from '../lib/track';

export type TalkPhase = 'idle' | 'talking' | 'result';
export type TalkNotice = 'holdLonger' | 'micBlocked' | null;

export interface TalkResult {
  round: number;
  seconds: number;
  durationMs: number;
  wpm: number | null;
  estimated: boolean;
  pauses: number;
  transcript: string;
  recordingId: number | null;
  /** Change vs. the previous round on the same word (round 2+ only). */
  delta: { wpm: number | null; pauses: number } | null;
  cheer: 'faster' | 'smoother' | 'keepGoing' | null;
}

const LAST_KEY = 'lastTalkWords';
const MIC_KEY = 'talkMicReady';
const HISTORY_MAX = 20;

/**
 * Talk mode session: the current word(s), the shape, the round loop
 * (idle → talking → result → Again), and the speech meter for the live round.
 * Recording itself (MediaRecorder + transcript) stays in App; App calls `begin`
 * with the mic stream and `finish` with the transcript.
 */
export function useTalk(lang: LanguageConfig) {
  const progress = useTalkProgress();
  const shape = progress.shape;

  const [entry, setEntry] = useState<{ words: string[]; key: number } | null>(null);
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
  const lastStatsRef = useRef<{ wpm: number | null; pauses: number } | null>(null);
  const historyRef = useRef<string[][]>([]);
  const posRef = useRef(-1);
  const langCacheRef = useRef<Record<string, string[]>>({});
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

  const show = (words: string[]) => {
    setEntry({ words, key: Date.now() });
    setPhase('idle');
    setRound(1);
    setResult(null);
    lastStatsRef.current = null;
    langCacheRef.current = { [lang.code]: words };
    try { localStorage.setItem(LAST_KEY, JSON.stringify({ lang: lang.code, words })); } catch { /* ignore */ }
  };

  const pushHistory = (words: string[]) => {
    const h = historyRef.current.slice(0, posRef.current + 1);
    historyRef.current = [...h, words].slice(-HISTORY_MAX);
    posRef.current = historyRef.current.length - 1;
  };

  const setNotice = (n: TalkNotice) => {
    if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
    setNoticeState(n);
    if (n) noticeTimerRef.current = setTimeout(() => setNoticeState(null), 3000);
  };

  /** Show a word on entering Talk mode: the last one shown, else a fresh one. Never counts against quota. */
  const ensureWord = () => {
    if (entry) return;
    let words: string[] | null = null;
    try {
      const saved = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
      if (saved && saved.lang === lang.code && Array.isArray(saved.words) && saved.words.length) {
        words = fitWords(saved.words.map(String), shape);
      }
    } catch { /* ignore */ }
    words ??= pickWords(shape);
    pushHistory(words);
    show(words);
  };

  /** True when "next" will re-show a word from history (doesn't count as new content). */
  const canStepForward = posRef.current >= 0 && posRef.current < historyRef.current.length - 1;

  const newWord = () => {
    if (canStepForward) {
      posRef.current += 1;
      show(fitWords(historyRef.current[posRef.current], shape));
      return;
    }
    const words = pickWords(shape);
    pushHistory(words);
    show(words);
    track('word_generated', { word: words.join(' + '), mode: 'talk', shape, language: lang.code });
  };

  const goBack = (): boolean => {
    if (posRef.current <= 0) return false;
    posRef.current -= 1;
    show(fitWords(historyRef.current[posRef.current], shape));
    return true;
  };

  const onLanguageChange = () => {
    if (!entry) return;
    const words = langCacheRef.current[lang.code] ?? pickWords(shape);
    const cache = { ...langCacheRef.current, [lang.code]: words };
    historyRef.current = [words];
    posRef.current = 0;
    show(words);
    langCacheRef.current = cache;
  };

  const cycleShape = (to?: ShapeId) => {
    const next = to ?? SHAPE_ORDER[(SHAPE_ORDER.indexOf(shape) + 1) % SHAPE_ORDER.length];
    progress.setShape(next);
    track('talk_shape_changed', { shape: next, from: shape, language: lang.code });
    if (entry) {
      const words = fitWords(entry.words, next);
      historyRef.current[posRef.current] = words;
      setEntry({ words, key: entry.key });
    }
    setPhase('idle');
    setRound(1);
    setResult(null);
    lastStatsRef.current = null;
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
    track('talk_started', { shape, round: nextRound, language: lang.code });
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

    const pace = wordsPerMinute(m, transcript, lang.syllablesPerWord);
    const wpm = pace?.wpm ?? null;
    const prev = round > 1 ? lastStatsRef.current : null;
    const delta = prev
      ? { wpm: wpm != null && prev.wpm != null ? wpm - prev.wpm : null, pauses: m.longPauses - prev.pauses }
      : null;
    let cheer: TalkResult['cheer'] = null;
    if (delta) {
      if (delta.wpm != null && delta.wpm >= 5 && delta.pauses <= 0) cheer = 'faster';
      else if (delta.pauses < 0) cheer = 'smoother';
      else cheer = 'keepGoing';
    }

    const seconds = roundSeconds(shape, round);
    setResult({
      round,
      seconds,
      durationMs: m.durationMs,
      wpm,
      estimated: pace?.estimated ?? false,
      pauses: m.longPauses,
      transcript: transcript.trim(),
      recordingId: null,
      delta,
      cheer,
    });
    setPhase('result');
    lastStatsRef.current = { wpm, pauses: m.longPauses };
    progress.recordRound(shape);
    track('talk_finished', {
      shape,
      round,
      target_s: seconds,
      duration_ms: Math.round(m.durationMs),
      wpm,
      wpm_estimated: pace?.estimated ?? null,
      long_pauses: m.longPauses,
      heard_voice: m.heardVoice,
      language: lang.code,
    });
    return true;
  };

  const attachRecording = (id: number) =>
    setResult(r => (r && r.recordingId == null ? { ...r, recordingId: id } : r));

  const again = () => {
    if (!result) return;
    setRound(result.round + 1);
    setPhase('idle');
    track('talk_again', { shape, round: result.round + 1, language: lang.code });
  };

  const next = nextShape(shape);
  const offerShape =
    phase === 'idle' && round === 1 && next && progress.roundsOn(shape) >= OFFER_AFTER && progress.roundsOn(next) === 0
      ? next
      : null;

  return {
    entry,
    shape,
    phase,
    round,
    seconds: roundSeconds(shape, round),
    startedAt,
    locked,
    result,
    notice,
    micReady,
    cue: cueLevel(progress.roundsOn(shape)),
    dailyCount: progress.dailyCount,
    offerShape,
    canStepForward,
    level: () => meterRef.current?.level() ?? 0,
    isLive: () => meterRef.current != null,
    ensureWord,
    newWord,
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
