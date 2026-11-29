import { getLanguage } from '@/lib/languages/registry';
import '@/lib/languages/en';
import '@/lib/languages/ar';
import { isShapeId, type ShapeId } from '@/lib/talk';
import { clipHash } from '@/lib/voiceClips';
import { clipNotFound, clipResponse } from '@/lib/voiceRoute';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Gemini's voice for the framework examples in the lesson sheet. The set of lines is
// fixed (each language's labels.guide.learn), so a clip is made once and then served
// from the CDN cache: the first listener waits a few seconds, everyone after gets it
// instantly. Only exact clip ids are accepted (no query strings), so the cache cannot be
// bypassed to run up Gemini calls.

const CLIP = /^([a-z]+)-(en|ar)-(\d)-([0-9a-z]+)$/;

export async function GET(req: Request, { params }: { params: Promise<{ clip: string }> }) {
  const { clip } = await params;
  if (new URL(req.url).search) return clipNotFound();
  const m = clip.match(CLIP);
  if (!m || !isShapeId(m[1])) return clipNotFound();
  const [, shape, lang, index, hash] = m;
  const line = getLanguage(lang).labels.guide.learn[shape as ShapeId]?.example.lines[Number(index)];
  if (!line || clipHash(line) !== hash) return clipNotFound();
  return clipResponse(line, 'Kore', 'lesson');
}
