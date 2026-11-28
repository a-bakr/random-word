'use client';

import { getAudioContext } from './sounds';

// Measures a talk from the raw mic signal, so it works on every browser and in every
// language (speech recognition is missing on some mobile browsers, and it usually
// drops "um"/"uh" from transcripts anyway).
//
// It splits the mic signal into back-to-back 20ms frames (every sample is seen; no
// timer polling) and tracks:
//   - the span from the first to the last voiced frame
//   - long pauses: silences of 2s+ between stretches of speech
//   - syllable nuclei: level peaks that rise and fall by a few dB, a rough but
//     consistent proxy for speaking rate when there is no transcript
// Tuned offline against the app's twister recordings (within ~10% of hand counts).

export interface MeterResult {
  durationMs: number;
  /** First voiced frame → last voiced frame. */
  speechSpanMs: number;
  longPauses: number;
  syllables: number;
  heardVoice: boolean;
}

const FRAME_MS = 20;
const LONG_PAUSE_MS = 2000;
/** dB above the noise floor that counts as voice. */
const VOICE_MARGIN_DB = 10;
/** dB rise/fall that marks a syllable peak. */
const PEAK_DB = 4;
const MIN_PEAK_GAP_MS = 100;
/** Noise floor creep per frame (~0.4 dB/s). */
const FLOOR_RISE_DB = 0.008;

export interface SpeechMeter {
  stop: () => MeterResult;
  /** Current voice level, 0–1, for live UI. */
  level: () => number;
}

export function createSpeechMeter(stream: MediaStream): SpeechMeter {
  const startedAt = performance.now();

  let smooth = -100;
  let floor = Infinity;
  let started = false;
  let frames = 0;
  let firstVoice = -1;
  let lastVoice = -1;
  let silenceStart = -1;
  let longPauses = 0;
  let rising = false;
  let valley = Infinity;
  let peak = -Infinity;
  let lastPeak = -Infinity;
  let syllables = 0;

  const frame = (meanSquare: number) => {
    const db = 10 * Math.log10(meanSquare + 1e-12);
    smooth = started ? smooth * 0.5 + db * 0.5 : db;
    started = true;
    const t = frames++ * FRAME_MS;

    // Noise floor: drops instantly, creeps up slowly.
    if (smooth < floor) floor = smooth;
    else floor += FLOOR_RISE_DB;

    const voiced = smooth > Math.max(floor + VOICE_MARGIN_DB, -60);
    if (voiced) {
      if (firstVoice < 0) firstVoice = t;
      if (silenceStart >= 0 && t - silenceStart >= LONG_PAUSE_MS) longPauses++;
      silenceStart = -1;
      lastVoice = t;
    } else if (firstVoice >= 0 && silenceStart < 0) {
      silenceStart = t;
    }

    if (!rising) {
      valley = Math.min(valley, smooth);
      if (voiced && smooth > valley + PEAK_DB) {
        rising = true;
        peak = smooth;
      }
    } else {
      peak = Math.max(peak, smooth);
      if (smooth < peak - PEAK_DB) {
        if (t - lastPeak >= MIN_PEAK_GAP_MS) {
          syllables++;
          lastPeak = t;
        }
        rising = false;
        valley = smooth;
      }
    }
  };

  // Feed exact sample blocks through a ScriptProcessor (supported everywhere,
  // including iOS Safari). Leftover samples carry over to the next block.
  const nodes: AudioNode[] = [];
  try {
    const ctx = getAudioContext();
    const source = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(2048, 1, 1);
    const mute = ctx.createGain();
    mute.gain.value = 0;
    const frameLen = Math.max(1, Math.round((ctx.sampleRate * FRAME_MS) / 1000));
    let acc = 0;
    let n = 0;
    proc.onaudioprocess = ev => {
      const data = ev.inputBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        acc += data[i] * data[i];
        if (++n === frameLen) {
          frame(acc / frameLen);
          acc = 0;
          n = 0;
        }
      }
    };
    source.connect(proc);
    proc.connect(mute);
    mute.connect(ctx.destination);
    nodes.push(source, proc, mute);
  } catch {
    /* no Web Audio: the round still records; numbers fall back to time only */
  }

  return {
    level: () => {
      if (!started || !Number.isFinite(floor)) return 0;
      return Math.min(1, Math.max(0, (smooth - floor - VOICE_MARGIN_DB / 2) / 30));
    },
    stop: () => {
      for (const node of nodes) {
        try { node.disconnect(); } catch { /* already gone */ }
      }
      const proc = nodes[1] as ScriptProcessorNode | undefined;
      if (proc) proc.onaudioprocess = null;
      const durationMs = performance.now() - startedAt;
      const heardVoice = firstVoice >= 0;
      return {
        durationMs,
        speechSpanMs: heardVoice ? Math.max(0, lastVoice - firstVoice) : 0,
        longPauses,
        syllables,
        heardVoice,
      };
    },
  };
}

/**
 * Words per minute. Uses the transcript when there is one; otherwise estimates from
 * syllable peaks (`estimated: true`). Returns null when there is too little to go on.
 */
export function wordsPerMinute(
  m: MeterResult,
  transcript: string,
  syllablesPerWord: number,
): { wpm: number; estimated: boolean } | null {
  const spanMs = m.speechSpanMs >= 2000 ? m.speechSpanMs : m.durationMs;
  if (spanMs < 1000) return null;
  const minutes = spanMs / 60000;
  const words = transcript.trim() ? transcript.trim().split(/\s+/).length : 0;
  if (words >= 3) return { wpm: clampWpm(words / minutes), estimated: false };
  if (m.syllables >= 3) return { wpm: clampWpm(m.syllables / syllablesPerWord / minutes), estimated: true };
  return null;
}

function clampWpm(n: number) {
  return Math.round(Math.min(400, Math.max(0, n)));
}
