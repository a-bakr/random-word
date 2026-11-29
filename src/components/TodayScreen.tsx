'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Flame, Lock, Play } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { readCache, writeCache } from '../lib/statsCache';
import { SKILLS, CONNECT_ORDER, type SkillGroup, type SkillId } from '../lib/gym';
import { PATH_DAYS, PATH_IDS, type PathId } from '../lib/paths';
import type { Gym } from '../hooks/useGym';
import type { Recording } from '../types';

const STATS_CACHE_KEY = 'me_stats_cache';
const DAY = 86_400_000;

type Stats = {
  streak: number;
  bestStreak: number;
  words: number;
  talks?: number;
  minutes: number;
  clips: number;
  activeDays: string[];
};

export type Move = 'voice' | 'talk' | 'scene';

function isoDaysAgo(n: number): string {
  return new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
}

/** Today: the daily set, a real-life mission, the skill map, then-and-now, and practice stats. */
export function TodayScreen({
  gym,
  recordings,
  onStart,
  onSkill,
  onIntro,
  dailyWord,
  dailyNumber,
  onDailyWord,
  onPath,
  variant = 'page',
}: {
  gym: Gym;
  recordings: Recording[];
  onStart: (move: Move) => void;
  onSkill: (skill: SkillId) => void;
  onIntro: () => void;
  dailyWord: string;
  dailyNumber: number;
  onDailyWord: () => void;
  onPath: (id: PathId) => void;
  /** 'sheet': inside Studio, which already has the word of the day and the paths. */
  variant?: 'page' | 'sheet';
}) {
  const sheet = variant === 'sheet';
  const { lang } = useLanguage();
  const p = lang.labels.practice;
  const g = lang.labels.gym;
  const Next = lang.direction === 'rtl' ? ArrowLeft : ArrowRight;

  const [stats, setStats] = useState<Stats | null>(() => readCache<Stats>(STATS_CACHE_KEY));
  const [loading, setLoading] = useState(() => readCache<Stats>(STATS_CACHE_KEY) == null);
  useEffect(() => {
    let active = true;
    fetch('/api/me/stats')
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (active && d && !d.error) { setStats(d); writeCache(STATS_CACHE_KEY, d); } })
      .catch(() => {})
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  // Showing today's mission records it, so tomorrow can ask "did you do it?".
  useEffect(() => { gym.seeMission(); }, [gym.seeMission]);

  const moves: { id: Move; mins: string }[] = [
    { id: 'voice', mins: '1m' },
    { id: 'talk', mins: '2m' },
    { id: 'scene', mins: '2m' },
  ];
  const nextMove = moves.find(m => !gym.moves[m.id])?.id ?? null;

  const activeSet = new Set(stats?.activeDays ?? []);
  const week = Array.from({ length: 7 }, (_, i) => {
    const iso = isoDaysAgo(6 - i);
    const weekday = (new Date(iso + 'T00:00:00Z').getUTCDay() + 6) % 7;
    return { iso, active: activeSet.has(iso), letter: p.weekdayLetters[weekday] };
  });
  const cards = [
    { value: String(stats?.words ?? 0), label: p.words },
    { value: String(stats?.talks ?? 0), label: p.talks },
    { value: `${stats?.minutes ?? 0}m`, label: p.practiced },
  ];
  const recent = [...recordings].reverse().slice(0, 5);

  const circumference = 2 * Math.PI * 52;
  const groups: SkillGroup[] = ['sound', 'shape', 'connect'];
  const lockedLabel = (s: SkillId) => {
    const i = (CONNECT_ORDER as string[]).indexOf(s);
    return g.locked.replace('{skill}', g.skills[CONNECT_ORDER[Math.max(0, i - 1)]]);
  };

  return (
    <div dir={lang.direction} className={sheet ? '' : 'absolute inset-0 overflow-y-auto bg-zinc-50 dark:bg-zinc-950'} onClick={e => e.stopPropagation()}>
      <div className={`mx-auto flex w-full max-w-lg flex-col px-8 ${sheet ? 'pb-6 pt-3' : 'pb-24 pt-24'}`}>

        {/* Header: day + streak */}
        <div className="mb-6 flex items-end justify-between">
          <div>
            <p className="mb-1 text-xs uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-600">{g.day} {gym.dayNumber}</p>
            <p className="text-4xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-50">{p.title}</p>
          </div>
          <span className="flex items-center gap-1.5 pb-1 text-orange-500">
            <Flame size={18} strokeWidth={1.5} fill="currentColor" />
            <span className="text-lg font-semibold tabular-nums text-zinc-700 dark:text-zinc-200">{stats?.streak ?? 0}</span>
          </span>
        </div>

        {/* Daily set */}
        <div className="mb-8 flex items-center gap-6">
          <div className="relative h-[104px] w-[104px] flex-none">
            <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
              <circle cx="60" cy="60" r="52" fill="none" strokeWidth="7" className="stroke-zinc-200 dark:stroke-zinc-800" />
              <circle cx="60" cy="60" r="52" fill="none" strokeWidth="7" strokeLinecap="round" className="stroke-orange-500 transition-[stroke-dasharray] duration-700"
                strokeDasharray={`${(gym.doneCount / 3) * circumference} ${circumference}`} />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">{gym.doneCount}/3</div>
          </div>
          <div className="flex flex-1 flex-col gap-1.5">
            {moves.map(m => (
              <button key={m.id} onClick={() => onStart(m.id)} className="flex items-center gap-2.5 py-1 text-start">
                <span className={`flex h-4 w-4 flex-none items-center justify-center rounded-full border-[1.5px] ${gym.moves[m.id] ? 'border-orange-500 bg-orange-500 text-white' : m.id === nextMove ? 'border-orange-500' : 'border-zinc-300 dark:border-zinc-700'}`}>
                  {gym.moves[m.id] && <Check size={10} strokeWidth={3.5} />}
                </span>
                <span className={`flex-1 text-[15px] ${gym.moves[m.id] ? 'text-zinc-400 line-through decoration-zinc-300 dark:decoration-zinc-700' : m.id === nextMove ? 'font-medium text-zinc-900 dark:text-zinc-50' : 'text-zinc-600 dark:text-zinc-300'}`}>
                  {g.moves[m.id]}{m.id === 'scene' ? ` · ${g.skills[gym.sceneSkill]}` : ''}
                </span>
                <span className="font-mono text-[11px] text-zinc-400">{m.mins}</span>
              </button>
            ))}
          </div>
        </div>
        {nextMove ? (
          <button onClick={() => onStart(nextMove)} className="mb-8 flex items-center justify-center gap-2 rounded-full bg-zinc-900 py-3 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900">
            {g.continue} <Next size={15} strokeWidth={2.4} />
          </button>
        ) : (
          <p className="mb-8 text-sm text-emerald-600 dark:text-emerald-400">{g.allDone}</p>
        )}

        {/* Word of the day */}
        {!sheet && <button onClick={onDailyWord} className="mb-4 flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 text-start dark:border-zinc-800 dark:bg-zinc-900">
          <span className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">{g.wordOfDay} <span dir="ltr">#{dailyNumber}</span></span>
            <span className="text-xl font-medium capitalize text-zinc-900 dark:text-zinc-50">{dailyWord}</span>
          </span>
          <span className="flex items-center gap-1 text-sm font-medium text-orange-600 dark:text-orange-400">{g.talkAboutIt} <Next size={14} /></span>
        </button>}

        {/* Paths */}
        {!sheet && <>
        <p className="mb-2 mt-4 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 dark:text-zinc-600">{g.paths}</p>
        {gym.path ? (
          <div className="mb-8 flex flex-col gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex items-baseline justify-between">
              <span className="text-[15px] font-medium text-zinc-900 dark:text-zinc-50">{g.pathNames[gym.path.id]}</span>
              <button onClick={gym.leavePath} className="text-xs text-zinc-400 underline underline-offset-4">{g.leave}</button>
            </div>
            <div className="flex gap-1.5" aria-label={g.dayOf.replace('{d}', String(gym.path.day)).replace('{n}', String(PATH_DAYS))}>
              {Array.from({ length: PATH_DAYS }, (_, i) => (
                <span key={i} className={`h-1.5 flex-1 rounded-full ${i < gym.path!.day - (gym.path!.doneToday ? 0 : 1) ? 'bg-orange-500' : 'bg-zinc-200 dark:bg-zinc-800'}`} />
              ))}
            </div>
            {gym.path.doneToday ? (
              <p className="text-sm text-emerald-600 dark:text-emerald-400">{g.pathToday}</p>
            ) : (
              <button onClick={() => onPath(gym.path!.id)} className="flex items-center justify-between text-start text-sm">
                <span className="text-zinc-600 dark:text-zinc-300">
                  {g.dayOf.replace('{d}', String(gym.path.day)).replace('{n}', String(PATH_DAYS))}{gym.path.day === PATH_DAYS ? ` · ${g.boss}` : ''}
                </span>
                <span className="flex items-center gap-1 font-medium text-orange-600 dark:text-orange-400">{g.continue} <Next size={14} /></span>
              </button>
            )}
          </div>
        ) : (
          <div className="mb-8 grid grid-cols-2 gap-2">
            {PATH_IDS.map(id => (
              <button key={id} onClick={() => onPath(id)} className="flex flex-col gap-1 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3 text-start dark:border-zinc-800 dark:bg-zinc-900">
                <span className="flex items-center gap-1.5 text-[15px] font-medium text-zinc-900 dark:text-zinc-50">
                  {g.pathNames[id]}
                  {gym.pathsDone.includes(id) && <Check size={13} strokeWidth={3} className="text-emerald-600" />}
                </span>
                <span className="text-xs leading-snug text-zinc-500 dark:text-zinc-400">{g.pathDesc[id]}</span>
              </button>
            ))}
          </div>
        )}

        </>}

        {/* Mission */}
        <div className="mb-8 flex flex-col gap-2 rounded-2xl border border-dashed border-zinc-300 px-4 py-3.5 dark:border-zinc-700">
          {gym.pendingMission && (
            <div className="mb-1 flex flex-wrap items-center gap-2 border-b border-zinc-200 pb-2.5 text-sm dark:border-zinc-800">
              <span className="text-zinc-500 dark:text-zinc-400">{g.missionAsk}</span>
              <button onClick={() => gym.answerMission(gym.pendingMission!.date, true)} className="rounded-full bg-zinc-900 px-3 py-0.5 text-xs font-medium text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900">{g.yes}</button>
              <button onClick={() => gym.answerMission(gym.pendingMission!.date, false)} className="rounded-full border border-zinc-300 px-3 py-0.5 text-xs text-zinc-500 dark:border-zinc-700">{g.notYet}</button>
            </div>
          )}
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-orange-600 dark:text-orange-400">{g.missionTitle}</p>
          <p className="text-[15px] leading-snug text-zinc-900 dark:text-zinc-50">{g.missions[gym.mission]}</p>
          {gym.missionsDone > 0 && <p className="text-xs text-zinc-400">{gym.missionsDone} {g.missionsDone}</p>}
        </div>

        {/* Skills */}
        <p className="mb-3 text-xs font-mono uppercase tracking-[0.16em] text-zinc-400 dark:text-zinc-600">{g.skillsTitle}</p>
        <div className="mb-8 flex flex-col">
          {groups.map(grp => (
            <div key={grp} className="mb-2">
              <p className="mb-1 font-mono text-[9.5px] uppercase tracking-[0.2em] text-zinc-400 dark:text-zinc-600">{g.groups[grp]}</p>
              {SKILLS.filter(s => s.group === grp).map(s => {
                const open = gym.isUnlocked(s.id);
                return (
                  <button
                    key={s.id}
                    disabled={!open}
                    onClick={() => onSkill(s.id)}
                    className="flex w-full items-center justify-between border-b border-zinc-100 py-2.5 text-start dark:border-zinc-900"
                  >
                    <span className={open ? 'text-[15px] text-zinc-800 dark:text-zinc-100' : 'text-[15px] text-zinc-400 dark:text-zinc-600'}>
                      {g.skills[s.id]}
                      {!open && <span className="ms-2 text-xs">{lockedLabel(s.id)}</span>}
                    </span>
                    {open ? (
                      <span className="flex gap-1" aria-label={`${gym.levels[s.id]} / 4`}>
                        {[0, 1, 2, 3].map(i => (
                          <span key={i} className={`h-2 w-2 rounded-full border-[1.5px] ${i < gym.levels[s.id] ? 'border-orange-500 bg-orange-500' : 'border-zinc-300 dark:border-zinc-700'}`} />
                        ))}
                      </span>
                    ) : (
                      <Lock size={13} className="text-zinc-300 dark:text-zinc-700" />
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Then and now */}
        <button onClick={onIntro} className="mb-10 flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-4 py-3.5 text-start dark:border-zinc-800 dark:bg-zinc-900">
          <span className="flex flex-col gap-0.5">
            <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-zinc-400">{g.introTitle}</span>
            <span className="text-[15px] font-medium text-zinc-900 dark:text-zinc-50">{gym.intro.first ? g.introAgain : g.introCta}</span>
          </span>
          <Next size={16} className="text-zinc-400" />
        </button>

        {/* Week + stats */}
        <div className="mb-8 flex justify-between">
          {week.map((d, i) => (
            <div key={i} className="flex flex-col items-center gap-2">
              <div className={`h-8 w-8 rounded-[9px] ${d.active ? 'bg-orange-500' : 'border border-dashed border-zinc-300 dark:border-zinc-700'}`} />
              <span className="font-mono text-[10px] text-zinc-400 dark:text-zinc-500">{d.letter}</span>
            </div>
          ))}
        </div>
        <div className="mb-8 flex gap-2.5">
          {cards.map((c, i) => (
            <div key={i} className="flex-1 rounded-2xl border border-zinc-200 bg-white px-3.5 py-3.5 dark:border-zinc-800 dark:bg-zinc-900">
              <div className="text-2xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50">{loading ? '–' : c.value}</div>
              <div className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">{c.label}</div>
            </div>
          ))}
        </div>

        {recent.length > 0 && (
          <>
            <p className="mb-1.5 font-mono text-xs uppercase tracking-[0.16em] text-zinc-400 dark:text-zinc-600">{p.recent}</p>
            <div className="flex flex-col">
              {recent.map(r => (
                <div key={r.id} className="flex items-center gap-3 border-b border-zinc-100 py-3 dark:border-zinc-900">
                  <span className="flex h-[30px] w-[30px] flex-none items-center justify-center rounded-full border border-zinc-200 text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                    <Play size={13} strokeWidth={2.2} />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-zinc-600 dark:text-zinc-300">{r.transcript || lang.labels.ui.noTranscript}</span>
                  <span className="font-mono text-[11px] tabular-nums text-zinc-400 dark:text-zinc-500">#{r.num}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
