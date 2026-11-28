'use client';

import { useCallback, useState } from 'react';
import { isShapeId, type ShapeId } from '../lib/talk';
import { todayKey } from '../lib/billing';

// Talk mode progress, per device: the chosen shape, finished rounds per shape (drives
// fading cues and the next-shape offer) and today's finished talks ("daily three").
const KEY = 'talkProgress';

type Progress = {
  shape: ShapeId;
  rounds: Partial<Record<ShapeId, number>>;
  /** Rounds with at most one long pause; unlocks the next shape. */
  good: Partial<Record<ShapeId, number>>;
  daily: { date: string; count: number };
};

const DEFAULT: Progress = { shape: 'line', rounds: {}, good: {}, daily: { date: '', count: 0 } };

function load(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    const p = JSON.parse(raw) as Partial<Progress>;
    return {
      shape: isShapeId(p.shape) ? p.shape : 'line',
      rounds: p.rounds && typeof p.rounds === 'object' ? p.rounds : {},
      good: p.good && typeof p.good === 'object' ? p.good : {},
      daily: p.daily && typeof p.daily.date === 'string' ? { date: p.daily.date, count: Number(p.daily.count) || 0 } : DEFAULT.daily,
    };
  } catch {
    return DEFAULT;
  }
}

function save(p: Progress) {
  try { localStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage unavailable */ }
}

export function useTalkProgress() {
  const [progress, setProgress] = useState<Progress>(() =>
    typeof window === 'undefined' ? DEFAULT : load(),
  );

  const update = useCallback((fn: (p: Progress) => Progress) => {
    setProgress(prev => {
      const next = fn(prev);
      save(next);
      return next;
    });
  }, []);

  const setShape = useCallback((shape: ShapeId) => update(p => ({ ...p, shape })), [update]);

  /** Count one finished round on `shape` toward its total and today's talks. */
  const recordRound = useCallback((shape: ShapeId, good = false) => update(p => {
    const today = todayKey();
    return {
      ...p,
      rounds: { ...p.rounds, [shape]: (p.rounds[shape] ?? 0) + 1 },
      good: good ? { ...p.good, [shape]: (p.good[shape] ?? 0) + 1 } : p.good,
      daily: { date: today, count: p.daily.date === today ? p.daily.count + 1 : 1 },
    };
  }), [update]);

  const roundsOn = (shape: ShapeId) => progress.rounds[shape] ?? 0;
  const goodOn = (shape: ShapeId) => progress.good[shape] ?? 0;
  const dailyCount = progress.daily.date === todayKey() ? progress.daily.count : 0;

  return { shape: progress.shape, roundsOn, goodOn, rounds: progress.rounds, good: progress.good, dailyCount, setShape, recordRound };
}
