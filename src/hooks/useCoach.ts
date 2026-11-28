'use client';

import { useCallback, useState } from 'react';
import { aiPost, blobToBase64, type AiError } from '../lib/ai';
import type { CoachResult } from '../lib/aiTypes';
import { track } from '../lib/track';

export type CoachState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'done'; data: CoachResult }
  | { status: 'error'; error: AiError };

/** Coach one Talk round with Gemini (see /api/ai/coach). */
export function useCoach() {
  const [state, setState] = useState<CoachState>({ status: 'idle' });

  const run = useCallback(async (wav: Blob | null, payload: Record<string, unknown>) => {
    if (!wav) { setState({ status: 'error', error: 'bad_audio' }); return; }
    setState({ status: 'loading' });
    const t0 = Date.now();
    const audio = await blobToBase64(wav);
    const res = await aiPost<CoachResult>('/api/ai/coach', { ...payload, audio });
    if (res.ok === false) {
      setState({ status: 'error', error: res.error });
      track('coach_failed', { error: res.error });
      return;
    }
    setState({ status: 'done', data: res.data });
    track('coach_shown', { ms: Date.now() - t0, has_fix: !!res.data.fix?.said, fillers: res.data.fillers });
  }, []);

  const reset = useCallback(() => setState({ status: 'idle' }), []);

  return { state, run, reset };
}
