// Talk mode: a random word becomes a short structured talk.
//
// Each "shape" is a speaking framework reduced to sentence starters (the per-language
// copy lives in each language's `labels.talk.shapes`). Shapes are ordered as a ladder:
// everyone starts at `line`, and the app offers the next shape after a few rounds.

import type { WordDifficulty } from './languages/registry';

export type ShapeId = 'line' | 'three' | 'point' | 'story' | 'bridge' | 'star' | 'update';

export const SHAPE_ORDER: ShapeId[] = ['line', 'three', 'point', 'story', 'bridge'];

/** Frameworks offered for real-life prompts (Bridge needs two words, so it stays with Words). */
export const PROMPT_SHAPES: ShapeId[] = ['line', 'three', 'point', 'story', 'star', 'update'];

export interface ShapeDef {
  /** Target length of the first round, in seconds. */
  seconds: number;
  /** Relative time per beat; one entry per starter. */
  weights: number[];
  /** Word difficulty pool(s) to draw from. */
  difficulty: WordDifficulty[];
  /** Bridge needs two words. */
  words: 1 | 2;
}

export const SHAPES: Record<ShapeId, ShapeDef> = {
  line:   { seconds: 10, weights: [1],             difficulty: ['easy', 'medium'], words: 1 },
  three:  { seconds: 30, weights: [1, 1, 1],       difficulty: ['easy', 'medium'], words: 1 },
  point:  { seconds: 45, weights: [8, 10, 17, 10], difficulty: ['medium', 'hard'], words: 1 },
  story:  { seconds: 45, weights: [1, 1, 1],       difficulty: ['easy', 'medium'], words: 1 },
  bridge: { seconds: 20, weights: [1],             difficulty: ['easy'],           words: 2 },
  // Used by Paths (not in the ladder): STAR for interviews, What · So what · Now what for updates.
  star:   { seconds: 60, weights: [1, 1, 2, 1],    difficulty: ['medium'],         words: 1 },
  update: { seconds: 45, weights: [1, 1, 1],       difficulty: ['medium'],         words: 1 },
};

/** Good rounds (at most one long pause) on a shape before the next shape is offered. */
export const OFFER_AFTER = 3;

/** A round shorter than this is treated as an accidental hold and discarded. */
export const MIN_ROUND_MS = 1200;

/** Each Again shrinks the time (the 4/3/2 drill): 100% → 75% → 50%, then stays. */
const ROUND_SCALE = [1, 0.75, 0.5];

export function roundSeconds(shape: ShapeId, round: number): number {
  const raw = SHAPES[shape].seconds * ROUND_SCALE[Math.min(Math.max(round, 1), ROUND_SCALE.length) - 1];
  return raw >= 20 ? Math.round(raw / 5) * 5 : Math.max(5, Math.round(raw));
}

/** How much of the starters to show, by how many rounds the user has done on a shape. */
export type CueLevel = 'full' | 'small' | 'dots';

export function cueLevel(rounds: number): CueLevel {
  if (rounds < 3) return 'full';
  if (rounds < 8) return 'small';
  return 'dots';
}

/** Index of the active beat and per-beat fill (0–1) at `elapsedMs` into a round. */
export function beatProgress(weights: number[], totalMs: number, elapsedMs: number) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let start = 0;
  let active = -1;
  const fills = weights.map((w, i) => {
    const len = (w / sum) * totalMs;
    const f = Math.min(1, Math.max(0, (elapsedMs - start) / len));
    if (active === -1 && elapsedMs < start + len) active = i;
    start += len;
    return f;
  });
  if (active === -1) active = weights.length - 1;
  return { active, fills, over: elapsedMs >= totalMs };
}

/** Fill `{word}`, `{a}`, `{b}` placeholders in a starter. */
export function fillStarter(text: string, words: string[], lower: boolean): string {
  const w = words.map(x => (lower ? x.toLowerCase() : x));
  return text
    .replace(/\{word\}/g, w[0] ?? '')
    .replace(/\{a\}/g, w[0] ?? '')
    .replace(/\{b\}/g, w[1] ?? '');
}

export function nextShape(shape: ShapeId): ShapeId | null {
  const i = SHAPE_ORDER.indexOf(shape);
  return i >= 0 && i < SHAPE_ORDER.length - 1 ? SHAPE_ORDER[i + 1] : null;
}

export function isShapeId(v: unknown): v is ShapeId {
  return typeof v === 'string' && v in SHAPES;
}

export function formatClock(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
