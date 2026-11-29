// Gemini voice clips for fixed lines (lesson examples, scene characters), shared by the
// client and the /api/voice/* routes. Each clip id carries a hash of its text, so
// editing a line makes a new clip (and a new cache entry) by itself. Bump CLIP_VERSION
// when the way clips are made changes, so cached clips are replaced (v1 read its style
// instruction aloud before every line).

import type { ShapeId } from './talk';

/** Short, stable hash of a line of text (djb2, base 36). */
export function textHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

const CLIP_VERSION = 'v2';

/** The hash in a clip id: the line plus the clip version. */
export function clipHash(text: string): string {
  return textHash(`${CLIP_VERSION}|${text}`);
}

export function lessonClipUrl(shape: ShapeId, lang: string, i: number, text: string): string {
  return `/api/voice/lesson/${shape}-${lang}-${i}-${clipHash(text)}`;
}

/** A scene character's line, e.g. /api/voice/scene/listen-sara-en-<hash>. */
export function sceneClipUrl(sceneId: string, lang: string, line: string): string {
  return `/api/voice/scene/${sceneId}-${lang}-${clipHash(line)}`;
}
