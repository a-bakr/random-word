import { speak, geminiConfigured } from './gemini';

// Server side of the Gemini voice clips (see voiceClips.ts): make a clip once, then let
// the CDN keep it for a year. Errors are never cached, so a later request retries.

const NO_STORE = { 'Cache-Control': 'no-store' };

export const clipNotFound = () => new Response('Not found', { status: 404, headers: NO_STORE });

/** Speak `text` with Gemini (only the words, never an instruction) as a cacheable WAV. */
export async function clipResponse(text: string, voice: string, tag: string): Promise<Response> {
  if (!geminiConfigured()) return Response.json({ error: 'ai_off' }, { status: 503, headers: NO_STORE });
  try {
    const wav = await speak(text, voice);
    return new Response(new Uint8Array(wav), {
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    });
  } catch (e) {
    console.error(`[voice/${tag}]`, (e as Error).message);
    return Response.json({ error: 'ai_failed' }, { status: 503, headers: NO_STORE });
  }
}
