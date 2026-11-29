// Server-only Gemini client (REST). Never import from client code: it reads
// GEMINI_API_KEY. Models were picked by testing (Nov 2026): Flash-Lite answered a
// 31 s clip in ~1.8 s with good coaching; 3.8 Flash was often overloaded (83–210 s).

const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

export const GEMINI_MODELS = {
  /** Listens to a talk and returns coaching JSON. */
  coach: process.env.GEMINI_COACH_MODEL || 'gemini-3.5-flash-lite',
  /** Judges a role-play reply. */
  judge: process.env.GEMINI_JUDGE_MODEL || 'gemini-3.5-flash-lite',
  /** Speaks a model answer for shadowing. */
  tts: process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts',
};

/** If a model is busy, try the next one. */
const FALLBACK: Record<string, string> = {
  'gemini-3.5-flash-lite': 'gemini-3.1-flash-lite',
  'gemini-3.1-flash-lite': 'gemini-3.5-flash',
  'gemini-3.8-flash-lite-tts': 'gemini-3.8-flash-tts',
};

export function geminiConfigured(): boolean {
  return !!process.env.GEMINI_API_KEY;
}

export class GeminiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

type Part = { text: string } | { inlineData: { mimeType: string; data: string } };

async function generate(model: string, body: unknown, attempt = 0): Promise<{ json: any; model: string }> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError('GEMINI_API_KEY is not set', 500);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 25_000);
  let res: Response;
  try {
    res = await fetch(`${BASE}/${model}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    clearTimeout(timer);
    if (attempt < 2 && FALLBACK[model]) return generate(FALLBACK[model], body, attempt + 1);
    throw new GeminiError(`Gemini request failed: ${(e as Error).message}`, 504);
  }
  clearTimeout(timer);
  if (res.ok) return { json: await res.json(), model };
  const text = await res.text();
  if ((res.status === 429 || res.status === 503 || res.status >= 500) && attempt < 2) {
    await new Promise(r => setTimeout(r, 600 * (attempt + 1)));
    return generate(attempt >= 1 && FALLBACK[model] ? FALLBACK[model] : model, body, attempt + 1);
  }
  throw new GeminiError(`Gemini ${res.status}: ${text.slice(0, 300)}`, res.status === 429 ? 429 : 502);
}

/** Send parts (text and/or audio) and get JSON matching `schema` back. */
export async function generateJson<T>(opts: {
  model: string;
  system: string;
  parts: Part[];
  schema: object;
}): Promise<{ data: T; model: string; usage: any }> {
  const { json, model } = await generate(opts.model, {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: 'user', parts: opts.parts }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: opts.schema },
  });
  const text = (json?.candidates?.[0]?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
  try {
    return { data: JSON.parse(text) as T, model, usage: json?.usageMetadata };
  } catch {
    throw new GeminiError('Gemini returned no JSON', 502);
  }
}

/**
 * Text → spoken WAV (24 kHz mono). Send only the words to say: the TTS models read
 * any instruction in the text aloud ("Say this clearly: …" is spoken too).
 */
export async function speak(text: string, voice = 'Kore'): Promise<Buffer> {
  const { json } = await generate(GEMINI_MODELS.tts, {
    contents: [{ parts: [{ text }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
    },
  });
  const part = json?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: { data?: string } }) => p.inlineData?.data);
  if (!part) throw new GeminiError('Gemini returned no audio', 502);
  const rate = Number(String(part.inlineData.mimeType).match(/rate=(\d+)/)?.[1] ?? 24000);
  return pcmToWav(Buffer.from(part.inlineData.data, 'base64'), rate);
}

function pcmToWav(pcm: Buffer, rate: number): Buffer {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
