// The communication gym: eight skills in three groups, how each levels up, the daily
// set (Voice · Talk · Scene), real-life missions, and the voice-drill lines.
// Pure data and rules; per-device progress lives in hooks/useGym.ts.

import type { ConnectSkill } from './scenes';
import type { ShapeId } from './talk';
import type { MeterResult } from './speechMeter';

export type SkillId = 'voice' | 'sounds' | 'answer' | 'story' | ConnectSkill;
export type SkillGroup = 'sound' | 'shape' | 'connect';

export const SKILLS: { id: SkillId; group: SkillGroup }[] = [
  { id: 'voice', group: 'sound' },
  { id: 'sounds', group: 'sound' },
  { id: 'answer', group: 'shape' },
  { id: 'story', group: 'shape' },
  { id: 'listen', group: 'connect' },
  { id: 'converse', group: 'connect' },
  { id: 'persuade', group: 'connect' },
  { id: 'hard', group: 'connect' },
];

/** Which Talk shapes train which Shape skill. */
export const SHAPE_SKILL: Record<ShapeId, 'answer' | 'story'> = {
  line: 'answer',
  three: 'answer',
  point: 'answer',
  story: 'story',
  bridge: 'story',
  star: 'story',
  update: 'answer',
};

/** Count needed for levels 1–4, per skill (passes, good rounds, or practice count). */
const THRESHOLDS: Record<SkillId, [number, number, number, number]> = {
  voice: [1, 4, 9, 16],     // passed voice drills
  sounds: [3, 10, 25, 50],  // twisters practised
  answer: [1, 3, 6, 10],    // good Talk rounds (≤1 long pause)
  story: [1, 3, 6, 10],
  listen: [1, 2, 4, 6],     // scenes passed (every check met)
  converse: [1, 2, 4, 6],
  persuade: [1, 2, 4, 6],
  hard: [1, 2, 4, 6],
};

export function levelFor(skill: SkillId, count: number): number {
  return THRESHOLDS[skill].filter(t => count >= t).length;
}

/** Connect skills open in order; Listen is open from day one. */
export const CONNECT_ORDER: ConnectSkill[] = ['listen', 'converse', 'persuade', 'hard'];

export function connectUnlocked(skill: ConnectSkill, levels: Record<SkillId, number>): boolean {
  const i = CONNECT_ORDER.indexOf(skill);
  return i <= 0 || levels[CONNECT_ORDER[i - 1]] >= 1;
}

// ── Voice drills (measured on the phone) ────────────────────────────────────

export type VoiceDrillId = 'melody' | 'pause' | 'land';
export const VOICE_DRILLS: VoiceDrillId[] = ['melody', 'pause', 'land'];

/** Pass rules (see the voice research in the plan): melody spread in semitones,
 *  a deliberate pause before the key word, and statements that fall at the end. */
export const VOICE_PASS = {
  melody: 3.0,           // semitones of spread; ~2 is flat, 3+ is lively
  pauseMin: 500,         // ms
  pauseMax: 1600,
  landSt: -2,            // the ending falls by at least 2 semitones
};

/** Judge one voice-drill recording against the pass rules. */
export function judgeVoice(drill: VoiceDrillId, m: MeterResult) {
  const melodyOk = m.melody != null && m.melody >= VOICE_PASS.melody;
  const pause = m.pauses.filter(p => p.ms >= VOICE_PASS.pauseMin && p.ms <= VOICE_PASS.pauseMax)
    .sort((a, b) => b.ms - a.ms)[0] ?? null;
  const landOk = m.endingSt != null && m.endingSt <= VOICE_PASS.landSt;
  const pass = drill === 'melody' ? melodyOk : drill === 'pause' ? !!pause : landOk;
  return { pass, melodyOk, pause, landOk };
}

/** Lines per drill. In "pause" lines, `|` marks where to pause; the word after it is the key word. */
export const VOICE_LINES: Record<string, Record<VoiceDrillId, string[]>> = {
  en: {
    melody: [
      'We doubled our users with half the budget.',
      'Guess what? We actually won the contract.',
      'This is the best idea we have had all year.',
      'I cannot believe how fast this team moved.',
      'You will love what we built this week.',
    ],
    pause: [
      'The one thing that matters here is | trust.',
      'Our biggest risk right now is | time.',
      'What we need from everyone is | focus.',
      'The secret to speaking well is | practice.',
      'The answer is simple: | talk to the customer.',
    ],
    land: [
      'We will ship it on Friday.',
      'I recommend the second option.',
      'The meeting starts at nine.',
      'That is my final answer.',
      'We are ready to launch.',
    ],
  },
  ar: {
    melody: [
      'ضاعفنا عدد المستخدمين بنصف الميزانية.',
      'خمّن ماذا؟ فزنا بالعقد فعلاً.',
      'هذه أفضل فكرة خطرت لنا هذا العام.',
      'لا أصدّق كم تحرّك هذا الفريق بسرعة.',
    ],
    pause: [
      'أهم شيء هنا هو | الثقة.',
      'أكبر خطر أمامنا الآن هو | الوقت.',
      'ما نحتاجه من الجميع هو | التركيز.',
      'سر الحديث الجيد هو | التدريب.',
    ],
    land: [
      'سنسلّم المشروع يوم الجمعة.',
      'أنصح بالخيار الثاني.',
      'يبدأ الاجتماع في التاسعة.',
      'هذا هو جوابي النهائي.',
    ],
  },
};

// ── Missions: one if-then plan for real life ────────────────────────────────

export const MISSION_SKILLS: SkillId[] = ['answer', 'voice', 'listen', 'story', 'converse', 'persuade', 'hard', 'sounds'];

export function missionForDay(dayIndex: number, unlocked: (s: SkillId) => boolean): SkillId {
  const open = MISSION_SKILLS.filter(unlocked);
  return open[dayIndex % open.length] ?? 'answer';
}

// ── Day keys ─────────────────────────────────────────────────────────────────

export function dayKey(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function daysBetween(fromKey: string, toKey: string): number {
  const a = new Date(fromKey + 'T00:00:00');
  const b = new Date(toKey + 'T00:00:00');
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

// ── Word of the day ─────────────────────────────────────────────────────────

const DAILY_EPOCH = '2026-01-01';

/** Puzzle number for a day (#1 = 1 Jan 2026), the same for everyone. */
export function dailyNumber(key = dayKey()): number {
  return daysBetween(DAILY_EPOCH, key) + 1;
}

/** Stable, well-spread seed from the puzzle number (Knuth multiplicative hash). */
export function dailySeed(n: number): number {
  return Math.imul(n, 2654435761) >>> 0;
}
