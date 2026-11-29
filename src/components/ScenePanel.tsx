'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useRecorder } from '../hooks/useRecorder';
import { RecordButton } from './RecordButton';
import { aiPost, blobToBase64, playModelAnswer, prefetchModelAnswer, stopModelAnswer, type AiError } from '../lib/ai';
import type { SceneJudgement } from '../lib/aiTypes';
import { sceneAudioUrl, sceneStarters, sceneText, scenesFor, type ConnectSkill } from '../lib/scenes';
import type { Gym } from '../hooks/useGym';
import { track } from '../lib/track';
import { speakLines } from '../lib/speak';

const EASE = [0.16, 1, 0.3, 1] as const;

type Phase =
  | { k: 'ready' }
  | { k: 'judging' }
  | { k: 'judged'; j: SceneJudgement }
  | { k: 'self'; error: AiError };

/** A role-play scene: hear a character, reply out loud, get checked on the skill. */
export function ScenePanel({
  gym,
  skill,
  onBack,
  onUpgrade,
}: {
  gym: Gym;
  skill: ConnectSkill;
  onBack: () => void;
  onUpgrade: () => void;
}) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const c = lang.labels.coach;
  const isRtl = lang.direction === 'rtl';
  const Back = isRtl ? ArrowRight : ArrowLeft;
  const rec = useRecorder();

  const [offset, setOffset] = useState(0);
  const scene = useMemo(() => {
    const list = scenesFor(skill);
    return list[(gym.sceneTries(skill) + offset) % list.length];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skill, offset]);
  const t = sceneText(scene, lang.code);
  const starters = sceneStarters(lang.code, skill);

  const [phase, setPhase] = useState<Phase>({ k: 'ready' });
  const [attempt, setAttempt] = useState(1);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const audioRef = useRef<HTMLAudioElement | null>(null);

  /** The character's line in Gemini's voice; the phone's voice only if that fails. */
  const playLine = () => {
    audioRef.current?.pause();
    const a = new Audio(sceneAudioUrl(scene, lang.code));
    audioRef.current = a;
    a.onerror = () => { if (audioRef.current === a) speakLines([t.line], lang.code, () => {}, () => {}); };
    a.play().catch(() => { /* blocked autoplay: Hear it again; a load failure arrives via onerror */ });
  };

  // The character speaks first.
  useEffect(() => {
    playLine();
    return () => { audioRef.current?.pause(); stopModelAnswer(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene.id, lang.code]);

  const toggle = async () => {
    if (!rec.recording) {
      audioRef.current?.pause();
      stopModelAnswer();
      setPhase({ k: 'ready' });
      await rec.start();
      return;
    }
    const out = rec.stop();
    if (!out || !out.m.heardVoice || out.m.durationMs < 1500 || !out.wav) return;
    setPhase({ k: 'judging' });
    const res = await aiPost<SceneJudgement>('/api/ai/scene', {
      sceneId: scene.id,
      lang: lang.code,
      audio: await blobToBase64(out.wav),
    });
    if (res.ok === false) {
      setPhase({ k: 'self', error: res.error });
      setTicked({});
      track('scene_failed', { scene: scene.id, error: res.error });
      return;
    }
    const passed = t.checks.every(ch => res.data.checks?.[ch.id]);
    gym.markScene(skill, passed);
    setPhase({ k: 'judged', j: res.data });
    prefetchModelAnswer(res.data.model_reply, scene.voice === 'Kore' ? 'Puck' : 'Kore');
    track('scene_judged', { scene: scene.id, attempt, passed, language: lang.code });
  };

  const retry = () => {
    setAttempt(n => n + 1);
    setPhase({ k: 'ready' });
    playLine();
  };

  const nextScene = () => {
    setOffset(o => o + 1);
    setAttempt(1);
    setPhase({ k: 'ready' });
  };

  const finishSelf = () => {
    gym.markScene(skill, false);
    nextScene();
  };

  const selfMessage = phase.k === 'self'
    ? phase.error === 'premium' ? c.premium
      : phase.error === 'limit' ? c.limit
      : phase.error === 'sign_in' ? c.signIn
      : c.unavailable
    : '';

  return (
    <div dir={lang.direction} className="absolute inset-0 overflow-y-auto bg-zinc-50 dark:bg-zinc-950" onClick={e => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-7 pb-10 pt-24">
        <div className="mb-6 flex items-center justify-between">
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            <Back size={15} strokeWidth={2.2} /> {g.back}
          </button>
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            {g.sceneTitle} · {g.skills[skill]}
          </span>
        </div>

        <div className="flex flex-1 flex-col justify-center gap-5">
          {/* Character line */}
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-zinc-200 text-sm font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
              {t.who.trim().charAt(0)}
            </span>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs text-zinc-500 dark:text-zinc-400">{t.who}</span>
              <p className="rounded-2xl rounded-ss-md bg-zinc-200/70 px-4 py-3 text-[17px] leading-snug text-zinc-900 dark:bg-zinc-800/70 dark:text-zinc-50">
                {t.line}
              </p>
              <button onClick={playLine} className="flex items-center gap-1.5 self-start text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
                <Play size={11} strokeWidth={2.6} fill="currentColor" /> {g.replay}
              </button>
            </div>
          </div>

          <p className="text-[15px] font-medium leading-snug text-zinc-800 dark:text-zinc-100">{t.task}</p>

          {phase.k === 'ready' && !rec.recording && (
            <div className="flex flex-wrap gap-1.5">
              {starters.map(s => (
                <span key={s} className="rounded-full border border-dashed border-zinc-300 px-3 py-1 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">{s}</span>
              ))}
            </div>
          )}

          {phase.k === 'judging' && (
            <p className="flex items-center gap-1.5 text-sm text-orange-600 dark:text-orange-400 animate-pulse">
              <Sparkles size={14} strokeWidth={2.2} /> {g.listening}
            </p>
          )}

          {phase.k === 'judged' && (
            <motion.div className="flex flex-col gap-3" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: EASE }}>
              <div className="grid grid-cols-2 gap-x-4 gap-y-2">
                {t.checks.map(ch => {
                  const ok = !!phase.j.checks?.[ch.id];
                  return (
                    <span key={ch.id} className={`flex items-center gap-1.5 text-sm ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                      {ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
                      {ch.label}
                    </span>
                  );
                })}
              </div>
              {phase.j.tone && (
                <p className="text-sm text-zinc-500 dark:text-zinc-400">{g.sounded} <b className="font-semibold text-zinc-800 dark:text-zinc-100">{phase.j.tone}</b></p>
              )}
              <p className="text-[15px] font-semibold leading-snug text-zinc-900 dark:text-zinc-50">{phase.j.hint}</p>
              <p className="text-[10.5px] text-zinc-400">{c.aiNote}</p>
            </motion.div>
          )}

          {phase.k === 'self' && (
            <div className="flex flex-col gap-2.5">
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {selfMessage}
                {phase.error === 'premium' && <> <button onClick={onUpgrade} className="font-medium text-orange-600 underline underline-offset-4 dark:text-orange-400">{c.upgrade}</button></>}
              </p>
              <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{g.selfCheck}</p>
              {t.checks.map(ch => (
                <button
                  key={ch.id}
                  onClick={() => setTicked(s => ({ ...s, [ch.id]: !s[ch.id] }))}
                  className={`flex items-start gap-2 text-start text-sm ${ticked[ch.id] ? 'text-emerald-700 dark:text-emerald-400' : 'text-zinc-600 dark:text-zinc-300'}`}
                >
                  <span className={`mt-0.5 flex h-4 w-4 flex-none items-center justify-center rounded border ${ticked[ch.id] ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-zinc-300 dark:border-zinc-600'}`}>
                    {ticked[ch.id] && <Check size={11} strokeWidth={3.5} />}
                  </span>
                  {ch.rule}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="mt-8 flex flex-col items-center gap-4">
          {rec.status === 'blocked' && <p className="text-xs text-orange-600">{g.micBlocked}</p>}
          {phase.k === 'judged' ? (
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={() => void playModelAnswer(phase.j.model_reply, lang.code, scene.voice === 'Kore' ? 'Puck' : 'Kore')} className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
                <Play size={12} strokeWidth={2.6} fill="currentColor" /> {g.strongReply}
              </button>
              <button onClick={retry} className="flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900">
                <RotateCcw size={13} strokeWidth={2.6} /> {g.tryAgain}
              </button>
              <button onClick={nextScene} className="px-2 py-2 text-sm text-zinc-500 underline underline-offset-4">{g.next}</button>
            </div>
          ) : phase.k === 'self' ? (
            <div className="flex gap-2">
              <button onClick={retry} className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
                <RotateCcw size={13} strokeWidth={2.6} /> {g.tryAgain}
              </button>
              <button onClick={finishSelf} className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900">{g.next}</button>
            </div>
          ) : (
            <RecordButton
              recording={rec.recording}
              startedAt={rec.startedAt}
              level={rec.level}
              onToggle={() => void toggle()}
              label={g.tapToSpeak}
              disabled={phase.k === 'judging'}
            />
          )}
        </div>
      </div>
    </div>
  );
}
