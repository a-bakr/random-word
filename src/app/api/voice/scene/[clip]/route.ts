import { getScene, sceneText } from '@/lib/scenes';
import { clipHash } from '@/lib/voiceClips';
import { clipNotFound, clipResponse } from '@/lib/voiceRoute';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Gemini's voice for a scene character's opening line (fixed lines in scenes-data.json),
// made once and served from the CDN cache. Exact clip ids only, like the lesson clips.

const CLIP = /^([a-z]+-[a-z]+)-(en|ar)-([0-9a-z]+)$/;

export async function GET(req: Request, { params }: { params: Promise<{ clip: string }> }) {
  const { clip } = await params;
  if (new URL(req.url).search) return clipNotFound();
  const m = clip.match(CLIP);
  const scene = m ? getScene(m[1]) : undefined;
  if (!m || !scene) return clipNotFound();
  const line = sceneText(scene, m[2]).line;
  if (clipHash(line) !== m[3]) return clipNotFound();
  return clipResponse(line, scene.voice, 'scene');
}
