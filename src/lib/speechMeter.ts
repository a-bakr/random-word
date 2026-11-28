'use client';

import { getAudioContext } from './sounds';

// Measures a talk from the raw mic signal, so it works on every browser and in every
// language (speech recognition is missing on some mobile browsers, and it usually
// drops "um"/"uh" from transcripts anyway).
//
// Live, in back-to-back 20ms frames (every sample is seen; no timer polling):
//   - voiced / silent per frame (adaptive noise floor)
//   - pauses: silences between stretches of speech (short 0.4–2s, long 2s+)
//   - syllable nuclei: level peaks that rise and fall by a few dB, a consistent proxy
//     for speaking rate when there is no transcript
// It also keeps a 16 kHz mono copy of the audio. After the round (not live, to spare
// phones) that copy gives:
//   - pitch per frame → melody (spread in semitones around your own median), range,
//     and whether the last phrase lands down
//   - a small WAV to send to the AI coach
// Tuned offline against the app's twister recordings (syllables within ~10% of hand
// counts; a flat read measured 2.0 semitones of spread vs 3.0–3.9 for lively reads).

export interface Pause {
  /** ms from the start of the round */
  at: number;
  ms: number;
}

export interface MeterResult {
  durationMs: number;
  /** First voiced frame → last voiced frame. */
  speechSpanMs: number;
  longPauses: number;
  /** Silences of 0.4–2s between stretches of speech. */
  shortPauses: number;
  /** All pauses of 0.3s+ between stretches of speech, in order. */
  pauses: Pause[];
  syllables: number;
  heardVoice: boolean;
  /** Spread of pitch in semitones (SD around your median); null if too little voiced audio. */
  melody: number | null;
  /** Pitch range P10–P90 in semitones; null if too little voiced audio. */
  pitchRange: number | null;
  /** Pitch change over the last phrase ending, in semitones (negative = falls). */
  endingSt: number | null;
}

const FRAME_MS = 20;
const LONG_PAUSE_MS = 2000;
const SHORT_PAUSE_MS = 400;
const LIST_PAUSE_MS = 300;
/** dB above the noise floor that counts as voice. */
const VOICE_MARGIN_DB = 10;
/** dB rise/fall that marks a syllable peak. */
const PEAK_DB = 4;
const MIN_PEAK_GAP_MS = 100;
/** Noise floor creep per frame (~0.4 dB/s). */
const FLOOR_RISE_DB = 0.008;
/** Sample rate of the kept copy (good for speech and small to upload). */
const KEEP_RATE = 16000;
/** Longest audio kept for analysis/upload. */
const KEEP_MAX_S = 120;

export interface SpeechMeter {
  stop: () => MeterResult;
  /** Current voice level, 0–1, for live UI. */
  level: () => number;
  /** The kept audio as a 16 kHz mono WAV (call after stop). */
  wav: () => Blob | null;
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
  let shortPauses = 0;
  const pauses: Pause[] = [];
  let rising = false;
  let valley = Infinity;
  let peak = -Infinity;
  let lastPeak = -Infinity;
  let syllables = 0;
  const voicedFlags: number[] = [];

  // 16 kHz copy, filled by box-filter decimation.
  const kept = new Float32Array(KEEP_RATE * KEEP_MAX_S);
  let keptLen = 0;

  const frame = (meanSquare: number) => {
    const db = 10 * Math.log10(meanSquare + 1e-12);
    smooth = started ? smooth * 0.5 + db * 0.5 : db;
    started = true;
    const t = frames++ * FRAME_MS;

    // Noise floor: drops instantly, creeps up slowly.
    if (smooth < floor) floor = smooth;
    else floor += FLOOR_RISE_DB;

    const voiced = smooth > Math.max(floor + VOICE_MARGIN_DB, -60);
    voicedFlags.push(voiced ? 1 : 0);
    if (voiced) {
      if (firstVoice < 0) firstVoice = t;
      if (silenceStart >= 0) {
        const gap = t - silenceStart;
        if (gap >= LONG_PAUSE_MS) longPauses++;
        else if (gap >= SHORT_PAUSE_MS) shortPauses++;
        if (gap >= LIST_PAUSE_MS) pauses.push({ at: silenceStart, ms: gap });
      }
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
    const step = KEEP_RATE / ctx.sampleRate;
    let acc = 0;
    let n = 0;
    let pos = 0;
    let dsAcc = 0;
    let dsN = 0;
    proc.onaudioprocess = ev => {
      const data = ev.inputBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) {
        const x = data[i];
        acc += x * x;
        if (++n === frameLen) {
          frame(acc / frameLen);
          acc = 0;
          n = 0;
        }
        dsAcc += x;
        dsN++;
        pos += step;
        if (pos >= 1) {
          pos -= 1;
          if (keptLen < kept.length) kept[keptLen++] = dsAcc / dsN;
          dsAcc = 0;
          dsN = 0;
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

  let stopped = false;

  return {
    level: () => {
      if (!started || !Number.isFinite(floor)) return 0;
      return Math.min(1, Math.max(0, (smooth - floor - VOICE_MARGIN_DB / 2) / 30));
    },
    stop: () => {
      if (!stopped) {
        stopped = true;
        for (const node of nodes) {
          try { node.disconnect(); } catch { /* already gone */ }
        }
        const proc = nodes[1] as ScriptProcessorNode | undefined;
        if (proc) proc.onaudioprocess = null;
      }
      const durationMs = performance.now() - startedAt;
      const heardVoice = firstVoice >= 0;
      const pitch = analysePitch(kept.subarray(0, keptLen), voicedFlags);
      return {
        durationMs,
        speechSpanMs: heardVoice ? Math.max(0, lastVoice - firstVoice) : 0,
        longPauses,
        shortPauses,
        pauses,
        syllables,
        heardVoice,
        ...pitch,
      };
    },
    wav: () => (keptLen > KEEP_RATE / 2 ? encodeWav(kept.subarray(0, keptLen), KEEP_RATE) : null),
  };
}

// ── Pitch ────────────────────────────────────────────────────────────────────

const PITCH_RATE = 8000;   // analyse at 8 kHz: plenty for voice pitch, 4× cheaper
const WIN = 320;           // 40 ms window
const HOP = 160;           // 20 ms hop → one pitch frame per meter frame
const FMIN = 70;
const FMAX = 400;
const CLARITY = 0.75;      // normalised autocorrelation needed to trust a frame

export function analysePitch(pcm16k: Float32Array, voiced: number[]) {
  const empty = { melody: null, pitchRange: null, endingSt: null };
  if (pcm16k.length < PITCH_RATE) return empty;

  // 16 kHz → 8 kHz by averaging pairs.
  const x = new Float32Array(Math.floor(pcm16k.length / 2));
  for (let i = 0; i < x.length; i++) x[i] = (pcm16k[2 * i] + pcm16k[2 * i + 1]) / 2;

  const lagMin = Math.floor(PITCH_RATE / FMAX);
  const lagMax = Math.ceil(PITCH_RATE / FMIN);
  const f0: (number | null)[] = [];
  const seg = new Float32Array(WIN);

  for (let f = 0, start = 0; start + WIN + lagMax < x.length; f++, start += HOP) {
    if (!voiced[f]) { f0.push(null); continue; }
    let mean = 0;
    for (let i = 0; i < WIN; i++) mean += x[start + i];
    mean /= WIN;
    let e0 = 0;
    for (let i = 0; i < WIN; i++) { seg[i] = x[start + i] - mean; e0 += seg[i] * seg[i]; }
    if (e0 < 1e-6) { f0.push(null); continue; }
    let best = 0;
    let bestLag = 0;
    for (let lag = lagMin; lag <= lagMax; lag++) {
      let r = 0;
      let e1 = 0;
      for (let i = 0; i < WIN; i++) {
        const y = x[start + i + lag] - mean;
        r += seg[i] * y;
        e1 += y * y;
      }
      const c = r / Math.sqrt(e0 * e1 + 1e-12);
      if (c > best) { best = c; bestLag = lag; }
    }
    f0.push(best >= CLARITY && bestLag > 0 ? PITCH_RATE / bestLag : null);
  }

  const vals = f0.filter((v): v is number => v != null);
  if (vals.length < 20) return empty;
  const med = median(vals);
  // Drop octave jumps, then express everything in semitones around your own median.
  const keep = (v: number) => v > med / 1.8 && v < med * 1.8;
  const st = vals.filter(keep).map(v => 12 * Math.log2(v / med));
  if (st.length < 20) return empty;
  const mean = st.reduce((a, b) => a + b, 0) / st.length;
  const sd = Math.sqrt(st.reduce((a, b) => a + (b - mean) ** 2, 0) / st.length);
  const sorted = [...st].sort((a, b) => a - b);
  const range = sorted[Math.floor(sorted.length * 0.9)] - sorted[Math.floor(sorted.length * 0.1)];

  // Ending: the last ~500 ms of pitched speech; end third vs. start third.
  let endingSt: number | null = null;
  let i = f0.length - 1;
  while (i >= 0 && f0[i] == null) i--;
  const tail: number[] = [];
  for (let gap = 0; i >= 0 && tail.length < 25; i--) {
    const v = f0[i];
    if (v != null && keep(v)) { tail.unshift(12 * Math.log2(v / med)); gap = 0; }
    else if (++gap > 20) break;
  }
  if (tail.length >= 8) {
    const third = Math.floor(tail.length / 3);
    endingSt = median(tail.slice(-third)) - median(tail.slice(0, third));
  }

  return { melody: round1(sd), pitchRange: round1(range), endingSt: endingSt == null ? null : round1(endingSt) };
}

function median(a: number[]) {
  const s = [...a].sort((x, y) => x - y);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function round1(n: number) {
  return Math.round(n * 10) / 10;
}

// ── WAV ──────────────────────────────────────────────────────────────────────

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

// ── Pace ─────────────────────────────────────────────────────────────────────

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

/** Pauses (0.4s+) per minute of speech; null when too short to say. */
export function pausesPerMinute(m: MeterResult): number | null {
  if (m.speechSpanMs < 5000) return null;
  return Math.round(((m.shortPauses + m.longPauses) / (m.speechSpanMs / 60000)) * 10) / 10;
}

function clampWpm(n: number) {
  return Math.round(Math.min(400, Math.max(0, n)));
}
