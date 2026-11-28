import { claimAi } from '@/lib/aiAccess';
import { generateJson, GEMINI_MODELS, geminiConfigured, GeminiError } from '@/lib/gemini';
import { getScene, sceneText } from '@/lib/scenes';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Judge one spoken reply in a role-play scene against the scene's skill checks,
// plus how it sounded, one hint for the retry, and a strong model reply.

const MAX_AUDIO_B64 = 4_000_000;

export interface SceneJudgement {
  transcript: string;
  checks: Record<string, boolean>;
  tone: string;
  hint: string;
  model_reply: string;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const audio: string | undefined = body?.audio;
  const scene = getScene(String(body?.sceneId ?? ''));
  if (!scene) return Response.json({ error: 'bad_scene' }, { status: 400 });
  if (!audio || typeof audio !== 'string' || audio.length > MAX_AUDIO_B64 || audio.length < 10_000) {
    return Response.json({ error: 'bad_audio' }, { status: 400 });
  }
  if (!geminiConfigured()) return Response.json({ error: 'ai_off' }, { status: 503 });

  const access = await claimAi('scene');
  if (access.ok === false) return Response.json({ error: access.error }, { status: access.status });

  const lang = body.lang === 'ar' ? 'ar' : 'en';
  const langName = lang === 'ar' ? 'Arabic (simple Modern Standard Arabic)' : 'English';
  const t = sceneText(scene, lang);
  const checkProps = Object.fromEntries(t.checks.map(c => [c.id, { type: 'BOOLEAN', description: c.rule }]));
  const schema = {
    type: 'OBJECT',
    properties: {
      transcript: { type: 'STRING' },
      checks: { type: 'OBJECT', properties: checkProps, required: t.checks.map(c => c.id) },
      tone: { type: 'STRING', description: 'How the reply sounds to the other person, in 2–4 words.' },
      hint: { type: 'STRING', description: 'One hint for the retry, without writing the answer for them.' },
      model_reply: { type: 'STRING', description: 'A strong reply in natural spoken language, at most 40 words.' },
    },
    required: ['transcript', 'checks', 'tone', 'hint', 'model_reply'],
  };

  const system = `You are the coach in Faseeh, a communication practice app. This is a role-play.
${t.who} said: "${t.line}"
The user's task: ${t.task}
Judge the user's spoken reply ONLY against these checks:
${t.checks.map(c => `- ${c.id}: ${c.rule}`).join('\n')}
Listen to the voice as well as the words. Be specific and kind; talk about the reply, never the person.
Write tone, hint and model_reply in ${langName}.`;

  try {
    const { data, model } = await generateJson<SceneJudgement>({
      model: GEMINI_MODELS.judge,
      system,
      parts: [
        { inlineData: { mimeType: 'audio/wav', data: audio } },
        { text: 'Judge this reply.' },
      ],
      schema,
    });
    return Response.json({ ...data, remaining: access.remaining, model });
  } catch (e) {
    await access.release();
    const status = e instanceof GeminiError ? e.status : 502;
    console.error('[ai/scene]', (e as Error).message);
    return Response.json({ error: status === 429 ? 'busy' : 'ai_failed' }, { status: status === 429 ? 503 : 502 });
  }
}
