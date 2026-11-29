'use client';

import { useCallback, useMemo, useState } from 'react';
import type { ConnectSkill } from '../lib/scenes';
import type { ShapeId } from '../lib/talk';
import {
  CONNECT_ORDER,
  SHAPE_SKILL,
  SKILLS,
  connectUnlocked,
  dayKey,
  daysBetween,
  levelFor,
  missionForDay,
  type SkillId,
} from '../lib/gym';
import { track } from '../lib/track';
import { PATH_DAYS, type PathId } from '../lib/paths';

// Per-device gym progress (localStorage `gym`): start day, today's set, skill
// counters, missions and the Day-1 intro numbers. Talk progress (good rounds per
// shape, today's talks) comes from useTalkProgress via `talkGood` / `talkedToday`.

const KEY = 'gym';

export interface IntroStats {
  date: string;
  durationMs: number;
  wpm: number | null;
  pausesPerMin: number | null;
  melody: number | null;
}

interface GymState {
  start: string;
  set: { date: string; voice: boolean; scene: boolean };
  voice: { tries: number; passes: number };
  sounds: number;
  scenes: Partial<Record<ConnectSkill, { tries: number; passes: number }>>;
  missions: { date: string; skill: SkillId; done: boolean | null }[];
  intro: { first?: IntroStats; latest?: IntroStats };
  /** Active path: `day` is the next day to do; `lastDone` stops two path days in one date. */
  path: { id: PathId; day: number; lastDone: string | null } | null;
  /** Progress on every started path, so switching paths never loses a day. */
  paths?: Partial<Record<PathId, PathProgress>>;
  pathsDone: PathId[];
  /** The path finished most recently, so its last day still reads as done today. */
  lastFinished?: { id: PathId; date: string };
}

type PathProgress = { day: number; lastDone: string | null };

function fresh(): GymState {
  return {
    start: dayKey(),
    set: { date: dayKey(), voice: false, scene: false },
    voice: { tries: 0, passes: 0 },
    sounds: 0,
    scenes: {},
    missions: [],
    intro: {},
    path: null,
    pathsDone: [],
  };
}

function load(): GymState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const g = { ...fresh(), ...(JSON.parse(raw) as Partial<GymState>) };
    if (g.set?.date !== dayKey()) g.set = { date: dayKey(), voice: false, scene: false };
    return g;
  } catch {
    return fresh();
  }
}

/** A path's saved progress (the active path is the source of truth for itself). */
function progressOf(s: GymState, id: PathId): PathProgress | null {
  if (s.path?.id === id) return { day: s.path.day, lastDone: s.path.lastDone };
  return s.paths?.[id] ?? null;
}

/** Copy the active path's progress into `paths` before it stops being active. */
function withSaved(s: GymState): GymState {
  return s.path ? { ...s, paths: { ...s.paths, [s.path.id]: { day: s.path.day, lastDone: s.path.lastDone } } } : s;
}

function save(g: GymState) {
  try { localStorage.setItem(KEY, JSON.stringify(g)); } catch { /* storage unavailable */ }
}

export function useGym(talkGood: Partial<Record<ShapeId, number>>, talkedToday: boolean) {
  const [g, setG] = useState<GymState>(() => (typeof window === 'undefined' ? fresh() : load()));

  const update = useCallback((fn: (g: GymState) => GymState) => {
    setG(prev => {
      const base = prev.set.date === dayKey() ? prev : { ...prev, set: { date: dayKey(), voice: false, scene: false } };
      const next = fn(base);
      save(next);
      return next;
    });
  }, []);

  const counts = useMemo(() => {
    const c: Record<SkillId, number> = {
      voice: g.voice.passes,
      sounds: g.sounds,
      answer: 0,
      story: 0,
      listen: g.scenes.listen?.passes ?? 0,
      converse: g.scenes.converse?.passes ?? 0,
      persuade: g.scenes.persuade?.passes ?? 0,
      hard: g.scenes.hard?.passes ?? 0,
    };
    for (const [shape, n] of Object.entries(talkGood)) c[SHAPE_SKILL[shape as ShapeId]] += n ?? 0;
    return c;
  }, [g, talkGood]);

  const levels = useMemo(() => {
    const l = {} as Record<SkillId, number>;
    for (const s of SKILLS) l[s.id] = levelFor(s.id, counts[s.id]);
    return l;
  }, [counts]);

  const isUnlocked = useCallback(
    (s: SkillId) => !(CONNECT_ORDER as string[]).includes(s) || connectUnlocked(s as ConnectSkill, levels),
    [levels],
  );

  const today = dayKey();
  const dayNumber = daysBetween(g.start, today) + 1;
  const set = g.set.date === today ? g.set : { date: today, voice: false, scene: false };
  const moves = { voice: set.voice, talk: talkedToday, scene: set.scene };
  const doneCount = Number(moves.voice) + Number(moves.talk) + Number(moves.scene);

  /** The Connect skill for today's Scene move: the least-practised open one. */
  const sceneSkill: ConnectSkill = useMemo(() => {
    const open = CONNECT_ORDER.filter(s => connectUnlocked(s, levels));
    return open.reduce((best, s) => ((g.scenes[s]?.tries ?? 0) < (g.scenes[best]?.tries ?? 0) ? s : best), open[0]);
  }, [levels, g.scenes]);

  const mission = missionForDay(dayNumber - 1, isUnlocked);
  const pendingMission = g.missions.find(m => m.date !== today && m.done === null) ?? null;

  const markVoice = useCallback((passed: boolean) => update(s => ({
    ...s,
    set: { ...s.set, voice: true },
    voice: { tries: s.voice.tries + 1, passes: s.voice.passes + (passed ? 1 : 0) },
  })), [update]);

  const markScene = useCallback((skill: ConnectSkill, passed: boolean) => update(s => {
    const cur = s.scenes[skill] ?? { tries: 0, passes: 0 };
    return {
      ...s,
      set: { ...s.set, scene: true },
      scenes: { ...s.scenes, [skill]: { tries: cur.tries + 1, passes: cur.passes + (passed ? 1 : 0) } },
    };
  }), [update]);

  const addSound = useCallback(() => update(s => ({ ...s, sounds: s.sounds + 1 })), [update]);

  /** Show today's mission (records it so tomorrow can ask "did you?"). */
  const seeMission = useCallback(() => update(s => (
    s.missions.some(m => m.date === today)
      ? s
      : { ...s, missions: [...s.missions, { date: today, skill: mission, done: null }].slice(-30) }
  )), [update, today, mission]);

  const answerMission = useCallback((date: string, done: boolean) => {
    track('mission_answered', { done });
    update(s => ({ ...s, missions: s.missions.map(m => (m.date === date ? { ...m, done } : m)) }));
  }, [update]);

  /** Make `id` the active path, picking up where it was left (day 1 when new). */
  const startPath = useCallback((id: PathId) => update(s => {
    if (s.path?.id === id) return s;
    const saved = progressOf(s, id);
    if (!saved) track('path_started', { path: id });
    const prog = saved ?? { day: 1, lastDone: null };
    return { ...withSaved(s), path: { id, ...prog }, paths: { ...s.paths, [id]: prog } };
  }), [update]);

  const leavePath = useCallback(() => update(s => ({ ...withSaved(s), path: null })), [update]);

  /** A Talk round on a path's day prompt finished: advance that path (once per day). */
  const completePathDay = useCallback((id?: PathId) => update(s => {
    const target = id ?? s.path?.id;
    if (!target) return s;
    const prog = progressOf(s, target) ?? { day: 1, lastDone: null };
    if (prog.lastDone === dayKey()) return s;
    if (prog.day >= PATH_DAYS) {
      track('path_completed', { path: target });
      const paths = { ...s.paths };
      delete paths[target];
      return {
        ...s,
        path: s.path?.id === target ? null : s.path,
        paths,
        pathsDone: [...new Set([...(s.pathsDone ?? []), target])],
        lastFinished: { id: target, date: dayKey() },
      };
    }
    const next = { day: prog.day + 1, lastDone: dayKey() };
    return {
      ...s,
      path: s.path?.id === target ? { id: target, ...next } : s.path,
      paths: { ...s.paths, [target]: next },
    };
  }), [update]);

  /** One path's state for display: today's day number, and whether today's talk is done. */
  const pathStatus = useCallback((id: PathId) => {
    const prog = progressOf(g, id);
    const finishedToday = g.lastFinished?.id === id && g.lastFinished.date === today;
    if (!prog) {
      return { started: false, completed: (g.pathsDone ?? []).includes(id), day: finishedToday ? PATH_DAYS : 1, doneToday: finishedToday };
    }
    const doneToday = prog.lastDone === today;
    return { started: true, completed: false, day: doneToday ? prog.day - 1 : prog.day, doneToday };
  }, [g, today]);

  const saveIntro = useCallback((stats: IntroStats): 'first' | 'latest' => {
    const which = g.intro.first ? 'latest' : 'first';
    update(s => ({ ...s, intro: s.intro.first ? { ...s.intro, latest: stats } : { first: stats } }));
    return which;
  }, [update, g.intro.first]);

  return {
    dayNumber,
    moves,
    doneCount,
    levels,
    counts,
    isUnlocked,
    sceneSkill,
    sceneTries: (s: ConnectSkill) => g.scenes[s]?.tries ?? 0,
    mission,
    pendingMission,
    missionsDone: g.missions.filter(m => m.done).length,
    intro: g.intro,
    /** Active path, with today's day number and whether today's path talk is done. */
    path: g.path
      ? { id: g.path.id, day: g.path.lastDone === today ? g.path.day - 1 : g.path.day, doneToday: g.path.lastDone === today }
      : null,
    pathsDone: g.pathsDone ?? [],
    pathStatus,
    startPath,
    leavePath,
    completePathDay,
    markVoice,
    markScene,
    addSound,
    seeMission,
    answerMission,
    saveIntro,
  };
}

export type Gym = ReturnType<typeof useGym>;
