import { speak, geminiConfigured } from '@/lib/gemini';
import { getLanguage } from '@/lib/languages/registry';
import '@/lib/languages/en';
import '@/lib/languages/ar';
import { isShapeId } from '@/lib/talk';
import { textHash } from '@/lib/lessonAudio';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Gemini's voice for the framework examples in the lesson sheet. The set of lines is
// fixed (each language's labels.guide.learn), so a clip is made once and then served
// from the CDN cache for a year: the first listener waits a few seconds, everyone
// after gets it instantly. Only exact clip ids are accepted (no query strings), so the
// cache cannot be bypassed to run up Gemini calls.

const CLIP = /^([a-z]+)-(en|ar)-(\d)-([0-9a-z]+)$/;
const STYLE = 'Say this like a confident, friendly speaker giving a short example, at a natural pace:';

const notFound = () => new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: Request, { params }: { params: Promise<{ clip: string }> }) {
  const { clip } = await params;
  if (new URL(req.url).search) return notFound();
  const m = clip.match(CLIP);
  if (!m || !isShapeId(m[1])) return notFound();
  const [, shape, lang, index, hash] = m;
  const line = getLanguage(lang).labels.guide.learn[shape as keyof ReturnType<typeof getLanguage>['labels']['guide']['learn']]
    ?.example.lines[Number(index)];
  if (!line || textHash(line) !== hash) return notFound();
  if (!geminiConfigured()) return Response.json({ error: 'ai_off' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });

  try {
    const wav = await speak(line, 'Kore', STYLE);
    return new Response(new Uint8Array(wav), {
      headers: {
        'Content-Type': 'audio/wav',
        'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      },
    });
  } catch (e) {
    console.error('[voice/lesson]', (e as Error).message);
    return Response.json({ error: 'ai_failed' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
