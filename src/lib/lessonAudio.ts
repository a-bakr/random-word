// Shared by the lesson sheet (client) and the lesson voice route (server): each example
// line has a stable clip id. The id carries a hash of the text, so editing an example
// line makes a new clip (and a new cache entry) by itself.

import type { ShapeId } from './talk';

/** Short, stable hash of a line of text (djb2, base 36). */
export function textHash(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function lessonClipUrl(shape: ShapeId, lang: string, i: number, text: string): string {
  return `/api/voice/lesson/${shape}-${lang}-${i}-${textHash(text)}`;
}
