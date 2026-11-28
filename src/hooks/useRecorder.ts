'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createSpeechMeter, type MeterResult, type SpeechMeter } from '../lib/speechMeter';
import { getAudioContext } from '../lib/sounds';

/**
 * Tap-to-start / tap-to-stop recorder for the gym screens (voice drills, scenes,
 * intro). Measures on the phone with the speech meter and keeps a 16 kHz WAV.
 * Talk mode keeps its own hold-to-talk recorder in App.
 */
export function useRecorder() {
  const [status, setStatus] = useState<'idle' | 'recording' | 'blocked'>('idle');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const meterRef = useRef<SpeechMeter | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const release = () => {
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
  };

  useEffect(() => () => { meterRef.current?.stop(); release(); }, []);

  const start = useCallback(async (): Promise<boolean> => {
    if (meterRef.current) return true;
    try { getAudioContext(); } catch { /* no audio context */ }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      meterRef.current = createSpeechMeter(stream);
      setStartedAt(performance.now());
      setStatus('recording');
      return true;
    } catch {
      setStatus('blocked');
      return false;
    }
  }, []);

  const stop = useCallback((): { m: MeterResult; wav: Blob | null } | null => {
    const meter = meterRef.current;
    meterRef.current = null;
    setStartedAt(null);
    setStatus('idle');
    if (!meter) return null;
    const m = meter.stop();
    const wav = meter.wav();
    release();
    return { m, wav };
  }, []);

  const level = useCallback(() => meterRef.current?.level() ?? 0, []);

  return { status, recording: status === 'recording', startedAt, start, stop, level };
}
