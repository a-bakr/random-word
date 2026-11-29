// Shapes of the AI route responses, shared by client and server.

export interface CoachResult {
  transcript: string;
  fillers: number;
  structure: { ok: boolean; note: string };
  /** Points at the most important error without giving the answer. */
  hint: string;
  /** The fix, shown only when asked. `said` is empty when nothing is clearly wrong. */
  fix: { said: string; better: string };
  phrase: { said: string; better: string };
  delivery: string;
  praise: string;
  better_version: string;
  /** Per framework step, in order: did the speaker do it? */
  beats?: boolean[];
  remaining?: number;
}

export interface SceneJudgement {
  transcript: string;
  checks: Record<string, boolean>;
  tone: string;
  hint: string;
  model_reply: string;
  remaining?: number;
}
