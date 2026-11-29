'use client';

import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check, RotateCcw } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useRecorder } from '../hooks/useRecorder';
import { RecordButton } from './RecordButton';
import { VOICE_DRILLS, VOICE_LINES, VOICE_PASS, type VoiceDrillId } from '../lib/gym';
import type { MeterResult } from '../lib/speechMeter';
import type { Gym } from '../hooks/useGym';
import { track } from '../lib/track';

const EASE = [0.16, 1, 0.3, 1] as const;

function judge(drill: VoiceDrillId, m: MeterResult) {
  const melodyOk = m.melody != null && m.melody >= VOICE_PASS.melody;
  const pause = m.pauses.filter(p => p.ms >= VOICE_PASS.pauseMin && p.ms <= VOICE_PASS.pauseMax)
    .sort((a, b) => b.ms - a.ms)[0] ?? null;
  const landOk = m.endingSt != null && m.endingSt <= VOICE_PASS.landSt;
  const pass = drill === 'melody' ? melodyOk : drill === 'pause' ? !!pause : landOk;
  return { pass, melodyOk, pause, landOk };
}

/** A one-line voice drill, measured on the phone (no AI, nothing uploaded). */
export function VoiceDrill({ gym, onBack, onNext }: { gym: Gym; onBack: () => void; onNext: () => void }) {
  const { lang } = useLanguage();
  const g = lang.labels.gym;
  const isRtl = lang.direction === 'rtl';
  const Back = isRtl ? ArrowRight : ArrowLeft;
  const rec = useRecorder();
  const lines = VOICE_LINES[lang.code] ?? VOICE_LINES.en;

  const [drill, setDrill] = useState<VoiceDrillId>('melody');
  const [lineIdx, setLineIdx] = useState(() => Math.floor(Math.random() * 5));
  const [result, setResult] = useState<{ m: MeterResult; j: ReturnType<typeof judge> } | null>(null);
  const [counted, setCounted] = useState(false);

  const line = lines[drill][lineIdx % lines[drill].length];
  const [before, key] = useMemo(() => {
    const [a, b] = line.split('|');
    return [a.trim(), (b ?? '').trim()];
  }, [line]);

  const toggle = async () => {
    if (rec.recording) {
      const out = rec.stop();
      if (!out || out.m.durationMs < 800 || !out.m.heardVoice) return;
      const j = judge(drill, out.m);
      setResult({ m: out.m, j });
      track('voice_drill', { drill, pass: j.pass, melody: out.m.melody, ending: out.m.endingSt, language: lang.code });
      if (!counted || j.pass) { gym.markVoice(j.pass); setCounted(true); }
    } else {
      setResult(null);
      await rec.start();
    }
  };

  const nextLine = () => {
    setResult(null);
    const i = VOICE_DRILLS.indexOf(drill);
    if (result?.j.pass && i < VOICE_DRILLS.length - 1) setDrill(VOICE_DRILLS[i + 1]);
    setLineIdx(n => n + 1);
  };

  const m = result?.m;
  const melodyPos = m?.melody == null ? 0 : Math.min(1, Math.max(0, (m.melody - 1) / 4));

  return (
    <div dir={lang.direction} className="absolute inset-0 overflow-y-auto bg-zinc-50 dark:bg-zinc-950" onClick={e => e.stopPropagation()}>
      <div className="mx-auto flex min-h-full w-full max-w-md flex-col px-7 pb-10 pt-24">
        <div className="mb-8 flex items-center justify-between">
          <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100">
            <Back size={15} strokeWidth={2.2} /> {g.back}
          </button>
          <div className="flex gap-1.5">
            {VOICE_DRILLS.map(d => (
              <button
                key={d}
                onClick={() => { setDrill(d); setResult(null); }}
                className={`rounded-full px-3 py-1 text-xs transition-colors ${d === drill
                  ? 'bg-zinc-900 text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900'
                  : 'text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100'}`}
              >
                {g.drills[d].name}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col items-center justify-center gap-5 text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-orange-600 dark:text-orange-400">
            {g.voiceTitle} · {g.drills[drill].name}
          </p>
          <p className="text-[clamp(24px,6.5vw,32px)] font-semibold leading-snug tracking-tight text-zinc-900 dark:text-zinc-50">
            {before}
            {key && (
              <>
                <span className="mx-2 inline-block align-middle text-base text-zinc-300 dark:text-zinc-600" aria-hidden="true">⏸</span>
                <span className="underline decoration-orange-500 decoration-[3px] underline-offset-[6px]">{key}</span>
              </>
            )}
          </p>
          <p className="max-w-xs text-sm text-zinc-500 dark:text-zinc-400">{g.drills[drill].how}</p>

          {m && result && (
            <motion.div
              className="mt-2 flex w-full max-w-xs flex-col gap-3 text-start"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: EASE }}
            >
              <Row label={g.melody} value={m.melody == null ? '–' : `${m.melody} st`} ok={result.j.melodyOk} focus={drill === 'melody'} />
              {drill === 'melody' && (
                <div className="flex flex-col gap-1">
                  <div className="relative h-1.5 rounded-full bg-gradient-to-r from-zinc-200 via-orange-200 to-orange-500 dark:from-zinc-800 dark:via-orange-900 dark:to-orange-500">
                    <span className="absolute -top-1 h-3.5 w-1 rounded-full bg-zinc-900 dark:bg-zinc-50" style={{ insetInlineStart: `calc(${melodyPos * 100}% - 2px)` }} />
                  </div>
                  <div className="flex justify-between font-mono text-[9px] uppercase tracking-wider text-zinc-400"><span>{g.flat}</span><span>{g.lively}</span></div>
                </div>
              )}
              <Row label={g.pause} value={result.j.pause ? `${(result.j.pause.ms / 1000).toFixed(1)} s` : g.noPause} ok={!!result.j.pause} focus={drill === 'pause'} />
              <Row
                label={g.ending}
                value={m.endingSt == null ? '–' : m.endingSt <= VOICE_PASS.landSt ? g.landsDown : m.endingSt > 1 ? g.goesUp : g.flat}
                ok={result.j.landOk}
                focus={drill === 'land'}
              />
              <p className={`text-center text-base font-medium ${result.j.pass ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-700 dark:text-zinc-200'}`}>
                {result.j.pass ? g.pass : g.notYet2}
              </p>
            </motion.div>
          )}
        </div>

        <div className="mt-8 flex flex-col items-center gap-4">
          {rec.status === 'blocked' && <p className="text-xs text-orange-600">{g.micBlocked}</p>}
          {result && !rec.recording ? (
            <div className="flex gap-2">
              <button onClick={() => { setResult(null); void toggle(); }} className="flex items-center gap-1.5 rounded-full border border-zinc-300 px-4 py-2 text-sm text-zinc-600 dark:border-zinc-700 dark:text-zinc-300">
                <RotateCcw size={13} strokeWidth={2.6} /> {g.tryAgain}
              </button>
              <button onClick={result.j.pass ? onNext : nextLine} className="rounded-full bg-zinc-900 px-5 py-2 text-sm font-semibold text-zinc-50 dark:bg-zinc-50 dark:text-zinc-900">
                {g.next}
              </button>
            </div>
          ) : (
            <RecordButton recording={rec.recording} startedAt={rec.startedAt} level={rec.level} onToggle={() => void toggle()} label={g.tapToSpeak} />
          )}
        </div>
      </div>
    </div>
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
