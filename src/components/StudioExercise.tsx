'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Check, ChevronDown, ChevronUp, Lock, Play, RotateCcw, Sparkles, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { CONNECT_ORDER, VOICE_DRILLS, VOICE_LINES, VOICE_PASS, judgeVoice, type VoiceDrillId } from '../lib/gym';
import { getScene, sceneAudioUrl, sceneStarters, sceneText, type ConnectSkill } from '../lib/scenes';
import { aiPost, blobToBase64, playModelAnswer, stopModelAnswer, type AiError } from '../lib/ai';
import type { SceneJudgement } from '../lib/aiTypes';
import type { Talk } from '../hooks/useTalk';
import type { Gym } from '../hooks/useGym';
import { track } from '../lib/track';

// Voice drills and role-play scenes inside Studio. They use the same hold-to-talk as
// Talk; these pieces show the line or scene, its card (what to do, a picker), and the
// result (measured on the phone for voice, the AI judge for scenes).

const EASE = [0.16, 1, 0.3, 1] as const;

function stop(e: React.SyntheticEvent) {
  e.stopPropagation();
}

/** A voice line, split at `|` into the part before the pause and the key word. */
export function voiceLine(lang: string, drill: VoiceDrillId, i: number): { before: string; key: string } {
  const lines = (VOICE_LINES[lang] ?? VOICE_LINES.en)[drill];
  const [a, b] = lines[i % lines.length].split('|');
  return { before: a.trim(), key: (b ?? '').trim() };
}

// ── Voice ──────────────────────────────────────────────────────────────────────

export function VoicePrompt({ drill, i, small }: { drill: VoiceDrillId; i: number; small: boolean }) {
  const { lang } = useLanguage();
  const { before, key } = voiceLine(lang.code, drill, i);
  return (
    <p className={`${small ? 'text-[clamp(19px,5vw,24px)]' : 'text-[clamp(24px,6.5vw,32px)]'} max-w-sm font-semibold leading-snug tracking-tight text-zinc-900 transition-[font-size] duration-500 dark:text-zinc-50`}>
      {before}
      {key && (
        <>
          <span className="mx-2 inline-block align-middle text-base text-zinc-300 dark:text-zinc-600" aria-hidden="true">⏸</span>
          <span className="underline decoration-orange-500 decoration-[3px] underline-offset-[6px]">{key}</span>
        </>
      )}
    </p>
  );
}

/** The drill card: which drill (picker), how to say it, and what passes. */
export function VoiceCard({ talk }: { talk: Talk }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const s = lang.labels.studio;
  const mono = lang.direction === 'rtl' ? 'font-sans' : 'font-mono';
  const [picker, setPicker] = useState(false);
  const drill = talk.entry?.voice?.drill ?? talk.drill;
  const talking = talk.phase === 'talking';

  return (
    <Card>
      {!talking && (
        <CardHeader
          label={g.drills[drill].name}
          dots={VOICE_DRILLS.indexOf(drill) + 1}
          open={picker}
          onToggle={() => setPicker(v => !v)}
        />
      )}
      {picker && !talking ? (
        <Picker title={s.pickDrill}>
          {VOICE_DRILLS.map(d => (
            <Chip key={d} on={d === drill} onClick={() => { setPicker(false); if (d !== drill) talk.pickDrill(d); }}>
              {g.drills[d].name}
            </Chip>
          ))}
        </Picker>
      ) : (
        <div className="flex flex-col gap-1.5 py-1">
          <p className={`leading-snug text-zinc-800 dark:text-zinc-100 ${talking ? 'text-[17px] font-semibold' : 'text-[15px]'}`}>{g.drills[drill].how}</p>
          {!talking && <p className={`${mono} text-[11px] text-zinc-400 dark:text-zinc-500`}>{s.voiceAim[drill]}</p>}
        </div>
      )}
    </Card>
  );
}

/** Voice result: melody, pause and ending, with the drill's own rule in focus. */
export function VoiceResult({ talk, gym }: { talk: Talk; gym: Gym }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const t = lang.labels.talk;
  const drill = talk.entry?.voice?.drill ?? talk.drill;
  const m = talk.lastMeter();
  const j = useMemo(() => (m ? judgeVoice(drill, m) : null), [m, drill]);

  // Count each attempt once (Today's set and the Voice skill).
  const countedRef = useRef<string | null>(null);
  const attempt = talk.result ? `${talk.result.round}:${talk.result.durationMs}` : null;
  useEffect(() => {
    if (!j || !attempt || countedRef.current === attempt) return;
    countedRef.current = attempt;
    gym.markVoice(j.pass);
    track('voice_drill', { drill, pass: j.pass, melody: m?.melody ?? null, ending: m?.endingSt ?? null, screen: 'studio', language: lang.code });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (!m || !j) return null;
  const melodyPos = m.melody == null ? 0 : Math.min(1, Math.max(0, (m.melody - 1) / 4));

  return (
    <motion.div
      className="flex w-full max-w-xs flex-col gap-3 text-start"
      initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      <Row label={g.melody} value={m.melody == null ? '–' : `${m.melody} st`} ok={j.melodyOk} focus={drill === 'melody'} />
      {drill === 'melody' && (
        <div className="flex flex-col gap-1">
          <div className="relative h-1.5 rounded-full bg-gradient-to-r from-zinc-200 via-orange-200 to-orange-500 dark:from-zinc-800 dark:via-orange-900 dark:to-orange-500">
            <span className="absolute -top-1 h-3.5 w-1 rounded-full bg-zinc-900 dark:bg-zinc-50" style={{ insetInlineStart: `calc(${melodyPos * 100}% - 2px)` }} />
          </div>
          <div className="flex justify-between font-mono text-[9px] uppercase tracking-wider text-zinc-400"><span>{g.flat}</span><span>{g.lively}</span></div>
        </div>
      )}
      <Row label={g.pause} value={j.pause ? `${(j.pause.ms / 1000).toFixed(1)} s` : g.noPause} ok={!!j.pause} focus={drill === 'pause'} />
      <Row
        label={g.ending}
        value={m.endingSt == null ? '–' : m.endingSt <= VOICE_PASS.landSt ? g.landsDown : m.endingSt > 1 ? g.goesUp : g.flat}
        ok={j.landOk}
        focus={drill === 'land'}
      />
      <p className={`text-center text-base font-medium ${j.pass ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-700 dark:text-zinc-200'}`}>
        {j.pass ? g.pass : g.notYet2}
      </p>
      <div className="pointer-events-auto flex justify-center">
        <button
          onClick={e => { stop(e); talk.again(); }}
          className="flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
        >
          <RotateCcw size={13} strokeWidth={2.6} /> {t.again}
        </button>
      </div>
    </motion.div>
  );
}

function Row({ label, value, ok, focus }: { label: string; value: string; ok: boolean; focus: boolean }) {
  return (
    <div className={`flex items-baseline justify-between text-sm ${focus ? '' : 'opacity-50'}`}>
      <span className="text-zinc-500 dark:text-zinc-400">{label}</span>
      <span className="flex items-center gap-1.5 font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
        {value}
        {ok && <Check size={14} strokeWidth={3} className="text-emerald-600 dark:text-emerald-400" />}
      </span>
    </div>
  );
}

// ── Scenes ─────────────────────────────────────────────────────────────────────

/** The character's line: who, what they say (played on arrival), and replay. */
export function ScenePrompt({ id, talking, small }: { id: string; talking: boolean; small: boolean }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const scene = getScene(id);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const play = () => {
    if (!scene) return;
    audioRef.current?.pause();
    const a = new Audio(sceneAudioUrl(scene, lang.code));
    audioRef.current = a;
    a.play().catch(() => { /* autoplay blocked: the replay button is there */ });
  };

  // The character speaks first; talking stops them.
  useEffect(() => {
    play();
    return () => { audioRef.current?.pause(); stopModelAnswer(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, lang.code]);
  useEffect(() => { if (talking) audioRef.current?.pause(); }, [talking]);

  if (!scene) return null;
  const t = sceneText(scene, lang.code);
  return (
    <div className="flex w-full max-w-sm items-start gap-3 text-start">
      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-zinc-200 text-sm font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
        {t.who.trim().charAt(0)}
      </span>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-xs text-zinc-500 dark:text-zinc-400">{t.who}</span>
        <p className={`rounded-2xl rounded-ss-md bg-zinc-200/70 px-4 py-3 leading-snug text-zinc-900 dark:bg-zinc-800/70 dark:text-zinc-50 ${small ? 'text-[15px]' : 'text-[17px]'}`}>
          {t.line}
        </p>
        {!talking && (
          <button
            onClick={e => { stop(e); play(); }}
            onPointerDown={stop}
            className="pointer-events-auto flex items-center gap-1.5 self-start text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <Play size={11} strokeWidth={2.6} fill="currentColor" /> {g.replay}
          </button>
        )}
      </div>
    </div>
  );
}

/** The scene card: the skill (picker, in unlock order), your task, and starters. */
export function SceneCard({ talk, gym }: { talk: Talk; gym: Gym }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const s = lang.labels.studio;
  const [picker, setPicker] = useState(false);
  const sc = talk.entry?.scene;
  const scene = sc ? getScene(sc.id) : undefined;
  if (!sc || !scene) return null;
  const t = sceneText(scene, lang.code);
  const starters = sceneStarters(lang.code, sc.skill);
  const talking = talk.phase === 'talking';

  return (
    <Card>
      {!talking && (
        <CardHeader label={g.skills[sc.skill]} dots={CONNECT_ORDER.indexOf(sc.skill) + 1} open={picker} onToggle={() => setPicker(v => !v)} />
      )}
      {picker && !talking ? (
        <Picker title={s.pickSkill}>
          {CONNECT_ORDER.map(sk => {
            const open = gym.isUnlocked(sk);
            return (
              <Chip key={sk} on={sk === sc.skill} disabled={!open} onClick={() => { setPicker(false); if (sk !== sc.skill) talk.pickSceneSkill(sk); }}>
                {!open && <Lock size={11} strokeWidth={2.4} />}
                {g.skills[sk]}
              </Chip>
            );
          })}
        </Picker>
      ) : (
        <div className="flex flex-col gap-2 py-1">
          <p className={`leading-snug text-zinc-800 dark:text-zinc-100 ${talking ? 'text-[17px] font-semibold' : 'text-[15px] font-medium'}`}>{t.task}</p>
          <div className="flex flex-wrap gap-1.5">
            {starters.map(x => (
              <span key={x} className="rounded-full border border-dashed border-zinc-300 px-2.5 py-0.5 text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">{x}</span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}

type Judge =
  | { k: 'judging' }
  | { k: 'judged'; j: SceneJudgement }
  | { k: 'self'; error: AiError };

/** Scene result: the AI judge's checks, tone and hint; self-check when AI is unavailable. */
export function SceneResult({ talk, gym, onUpgrade }: { talk: Talk; gym: Gym; onUpgrade: () => void }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const c = lang.labels.coach;
  const t = lang.labels.talk;
  const sc = talk.entry?.scene;
  const scene = sc ? getScene(sc.id) : undefined;
  const [state, setState] = useState<Judge>({ k: 'judging' });
  const [ticked, setTicked] = useState<Record<string, boolean>>({});

  // Judge each attempt once.
  const judgedRef = useRef<string | null>(null);
  const attempt = talk.result ? `${talk.result.round}:${talk.result.durationMs}` : null;
  useEffect(() => {
    const result = talk.result;
    const wav = talk.lastWav();
    if (!sc || !scene || !result || !attempt || judgedRef.current === attempt) return;
    judgedRef.current = attempt;
    setState({ k: 'judging' });
    setTicked({});
    const text = sceneText(scene, lang.code);
    void (async () => {
      if (!wav || result.durationMs < 1500) { setState({ k: 'self', error: 'bad_audio' }); gym.markScene(sc.skill, false); return; }
      const res = await aiPost<SceneJudgement>('/api/ai/scene', { sceneId: sc.id, lang: lang.code, audio: await blobToBase64(wav) });
      if (res.ok === false) {
        setState({ k: 'self', error: res.error });
        gym.markScene(sc.skill, false);
        track('scene_failed', { scene: sc.id, error: res.error, screen: 'studio' });
        return;
      }
      const passed = text.checks.every(ch => res.data.checks?.[ch.id]);
      gym.markScene(sc.skill, passed);
      setState({ k: 'judged', j: res.data });
      track('scene_judged', { scene: sc.id, attempt: result.round, passed, screen: 'studio', language: lang.code });
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  if (!sc || !scene) return null;
  const text = sceneText(scene, lang.code);
  const selfMessage = state.k === 'self'
    ? state.error === 'premium' ? c.premium
      : state.error === 'limit' ? c.limit
      : state.error === 'sign_in' ? c.signIn
      : state.error === 'bad_audio' ? c.tooShort
      : c.unavailable
    : '';

  return (
    <motion.div
      className="pointer-events-auto flex w-full max-w-sm flex-col gap-3 text-start"
      initial={{ opacity: 0, y: 8, filter: 'blur(6px)' }}
      animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
      transition={{ duration: 0.45, ease: EASE }}
      onClick={stop}
      onPointerDown={stop}
    >
      {state.k === 'judging' && (
        <p className="flex items-center justify-center gap-1.5 text-sm text-orange-600 animate-pulse dark:text-orange-400">
          <Sparkles size={14} strokeWidth={2.2} /> {g.listening}
        </p>
      )}

      {state.k === 'judged' && (
        <>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {text.checks.map(ch => {
              const ok = !!state.j.checks?.[ch.id];
              return (
                <span key={ch.id} className={`flex items-center gap-1.5 text-sm ${ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-500 dark:text-red-400'}`}>
                  {ok ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />}
                  {ch.label}
                </span>
              );
            })}
          </div>
          {state.j.tone && <p className="text-sm text-zinc-500 dark:text-zinc-400">{g.sounded} <b className="font-semibold text-zinc-800 dark:text-zinc-100">{state.j.tone}</b></p>}
          <p className="text-[15px] font-semibold leading-snug text-zinc-900 dark:text-zinc-50">{state.j.hint}</p>
          <p className="text-[10.5px] text-zinc-400">{c.aiNote}</p>
        </>
      )}

      {state.k === 'self' && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {selfMessage}
            {state.error === 'premium' && <> <button onClick={onUpgrade} className="font-medium text-orange-600 underline underline-offset-4 dark:text-orange-400">{c.upgrade}</button></>}
          </p>
          <p className="text-sm font-medium text-zinc-800 dark:text-zinc-100">{g.selfCheck}</p>
          {text.checks.map(ch => (
            <button
              key={ch.id}
              onClick={() => setTicked(v => ({ ...v, [ch.id]: !v[ch.id] }))}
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

      <div className="flex flex-wrap justify-center gap-2 pt-1">
        {state.k === 'judged' && (
          <button
            onClick={() => void playModelAnswer(state.j.model_reply, lang.code, scene.voice === 'Kore' ? 'Puck' : 'Kore')}
            className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-300"
          >
            <Play size={12} strokeWidth={2.6} fill="currentColor" /> {g.strongReply}
          </button>
        )}
        {state.k !== 'judging' && (
          <button
            onClick={() => talk.again()}
            className="flex items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900"
          >
            <RotateCcw size={13} strokeWidth={2.6} /> {t.again}
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ── Shared bits (match the framework card in StudioStage) ───────────────────────

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div className="w-full max-w-sm rounded-2xl border border-zinc-200 bg-white/70 px-4 py-3 text-start dark:border-zinc-800 dark:bg-zinc-900/50">
      {children}
    </div>
  );
}

function CardHeader({ label, dots, open, onToggle }: { label: string; dots: number; open: boolean; onToggle: () => void }) {
  return (
    <div className="pointer-events-auto -mx-1 mb-1.5 flex items-center" onPointerDown={stop}>
      <button onClick={e => { stop(e); onToggle(); }} aria-expanded={open} className="flex items-center gap-2 rounded-full px-1 py-1 text-sm text-zinc-900 dark:text-zinc-50">
        <span className="flex gap-[3px]" aria-hidden="true">
          {Array.from({ length: dots }, (_, i) => <span key={i} className="h-1 w-1 rounded-full bg-orange-500" />)}
        </span>
        <span className="font-semibold">{label}</span>
        {open ? <ChevronUp size={14} className="text-zinc-400" /> : <ChevronDown size={14} className="text-zinc-400" />}
      </button>
    </div>
  );
}

function Picker({ title, children }: { title: string; children: React.ReactNode }) {
  const { lang } = useLanguage();
  const mono = lang.direction === 'rtl' ? 'font-sans' : 'font-mono';
  return (
    <div className="pointer-events-auto pb-1" onPointerDown={stop}>
      <p className={`${mono} mb-2 text-[10px] uppercase tracking-[0.16em] text-zinc-400`}>{title}</p>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

function Chip({ on, disabled, onClick, children }: { on: boolean; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      disabled={disabled}
      onClick={e => { stop(e); onClick(); }}
      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] disabled:opacity-40 ${on
        ? 'bg-zinc-900 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900'
        : 'border border-zinc-200 text-zinc-600 dark:border-zinc-700 dark:text-zinc-300'}`}
    >
      {children}
    </button>
  );
}
