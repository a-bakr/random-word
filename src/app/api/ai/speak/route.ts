import { claimAi } from '@/lib/aiAccess';
import { speak, geminiConfigured, GeminiError } from '@/lib/gemini';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Speak a short model answer (for shadowing) with Gemini TTS. The client asks as soon
// as the coach or scene result arrives, so the tap plays at once. Capped per day to
// cover every coached talk and judged scene; the browser voice is only a fallback.

const VOICES = new Set(['Kore', 'Puck', 'Charon', 'Aoede', 'Leda', 'Orus', 'Fenrir', 'Zephyr']);

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const text = String(body?.text ?? '').trim();
  if (!text || text.length > 600) return Response.json({ error: 'bad_text' }, { status: 400 });
  if (!geminiConfigured()) return Response.json({ error: 'ai_off' }, { status: 503 });

  const access = await claimAi('speak');
  if (access.ok === false) return Response.json({ error: access.error }, { status: access.status });

  const voice = VOICES.has(body?.voice) ? body.voice : 'Kore';
  try {
    const wav = await speak(text, voice);
    return new Response(new Uint8Array(wav), {
      headers: { 'Content-Type': 'audio/wav', 'Cache-Control': 'private, no-store', 'X-Remaining': String(access.remaining) },
    });
  } catch (e) {
    await access.release();
    const status = e instanceof GeminiError ? e.status : 502;
    console.error('[ai/speak]', (e as Error).message);
    return Response.json({ error: 'ai_failed' }, { status: status === 429 ? 503 : 502 });
  }
}
