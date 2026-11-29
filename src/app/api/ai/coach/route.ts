import { claimAi } from '@/lib/aiAccess';
import { generateJson, GEMINI_MODELS, geminiConfigured, GeminiError } from '@/lib/gemini';
import type { CoachResult } from '@/lib/aiTypes';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Coach one Talk round: Gemini listens to the audio and returns a transcript (with
// fillers), ONE hint that points at the most important error without giving the
// answer, the fix itself (shown on request), one better phrase, a short delivery
// note (informed by the phone's own measurements) and a cleaner version to shadow.

const MAX_AUDIO_B64 = 4_000_000; // ≈ 3 MB WAV ≈ 95 s at 16 kHz

const S = { type: 'STRING' };
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    transcript: { ...S, description: 'Verbatim transcript. Keep fillers (um, uh, like, so, you know) and repetitions.' },
    fillers: { type: 'INTEGER', description: 'Number of filler words.' },
    structure: {
      type: 'OBJECT',
      properties: { ok: { type: 'BOOLEAN' }, note: { ...S, description: 'One short note on the framework: what was missing or done well.' } },
      required: ['ok', 'note'],
    },
    hint: { ...S, description: 'ONE hint that helps the speaker find the most important language error themselves. Never reveal the fix.' },
    fix: {
      type: 'OBJECT',
      properties: { said: { ...S, description: "The speaker's exact words, or empty if nothing is clearly wrong." }, better: S },
      required: ['said', 'better'],
    },
    phrase: {
      type: 'OBJECT',
      properties: { said: S, better: S },
      required: ['said', 'better'],
    },
    delivery: { ...S, description: 'One short note on voice: pace, pauses, energy, melody.' },
    praise: { ...S, description: 'One specific thing done well.' },
    better_version: { ...S, description: 'The same talk in clear, natural language, same ideas, at most 70 words.' },
    beats: {
      type: 'ARRAY',
      items: { type: 'BOOLEAN' },
      description: 'One entry per framework step, in order: true if the speaker clearly did that step.',
    },
  },
  required: ['transcript', 'fillers', 'structure', 'hint', 'fix', 'phrase', 'delivery', 'praise', 'better_version', 'beats'],
};


export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const audio: string | undefined = body?.audio;
  if (!audio || typeof audio !== 'string' || audio.length > MAX_AUDIO_B64 || audio.length < 20_000) {
    return Response.json({ error: 'bad_audio' }, { status: 400 });
  }
  if (!geminiConfigured()) return Response.json({ error: 'ai_off' }, { status: 503 });

  const access = await claimAi('coach');
  if (access.ok === false) return Response.json({ error: access.error }, { status: access.status });

  const langName = body.lang === 'ar' ? 'Arabic (simple Modern Standard Arabic)' : 'English';
  const words = Array.isArray(body.words) ? body.words.map(String).slice(0, 2).join(' + ') : '';
  const framework = String(body.framework ?? '').slice(0, 300);
  const prompt = typeof body.prompt === 'string' ? body.prompt.slice(0, 200) : '';
  const m = body.meter ?? {};
  const measured = [
    m.wpm != null ? `pace ${m.wpm} words/min` : null,
    m.pausesPerMin != null ? `${m.pausesPerMin} pauses per minute` : null,
    m.melody != null ? `melody ${m.melody} semitones (about 2 is flat, 3+ is lively)` : null,
  ].filter(Boolean).join(', ');

  const system = `You are the speaking coach in Faseeh, a practice app for adults who want to speak clearly and confidently in ${langName}.
The user just answered out loud ${prompt ? `this question: "${prompt}"` : `about the word "${words}"`} using this framework: ${framework || 'free talk'}.
Rules:
- Coach for being clearly understood, not for a native accent.
- Only flag clear language errors, never style preferences. Quote the user's exact words.
- The hint must help them find the error themselves; do not reveal the fix in the hint.
- Keep every field short (under 25 words). Be warm and specific, about the talk, never about the person.
- Write all feedback in ${langName}.
- If nothing is clearly wrong, leave fix.said empty and make the hint about structure or clarity.
${measured ? `The app measured: ${measured}. Use these for the delivery note.` : ''}`;

  try {
    const { data, model, usage } = await generateJson<CoachResult>({
      model: GEMINI_MODELS.coach,
      system,
      parts: [
        { inlineData: { mimeType: 'audio/wav', data: audio } },
        { text: 'Coach this answer.' },
      ],
      schema: SCHEMA,
    });
    return Response.json({ ...data, remaining: access.remaining, model, tokens: usage?.totalTokenCount ?? null });
  } catch (e) {
    await access.release();
    const status = e instanceof GeminiError ? e.status : 502;
    console.error('[ai/coach]', (e as Error).message);
    return Response.json({ error: status === 429 ? 'busy' : 'ai_failed' }, { status: status === 429 ? 503 : 502 });
  }
}
