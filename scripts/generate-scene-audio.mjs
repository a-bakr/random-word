// Generate the role-play scene lines (public/scenes/<id>-<lang>.wav) with Gemini TTS.
// Usage: GEMINI_API_KEY=... node scripts/generate-scene-audio.mjs [--only <sceneId>] [--force]
// Content comes from src/lib/scenes-data.json (each scene's voice + style + line per language).

import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = resolve(ROOT, 'public/scenes');
const MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-tts';
const KEY = process.env.GEMINI_API_KEY;
if (!KEY) { console.error('Set GEMINI_API_KEY'); process.exit(1); }

const args = process.argv.slice(2);
const force = args.includes('--force');
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;

const data = JSON.parse(readFileSync(resolve(ROOT, 'src/lib/scenes-data.json'), 'utf8'));
mkdirSync(OUT_DIR, { recursive: true });

function wav(pcm, rate) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36);
  h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}

async function tts(text, voice) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
      body: JSON.stringify({
        contents: [{ parts: [{ text }] }],
        generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } } },
      }),
    });
    if (res.ok) {
      const json = await res.json();
      const part = json?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data);
      if (!part) throw new Error('no audio: ' + JSON.stringify(json).slice(0, 300));
      const rate = Number(part.inlineData.mimeType.match(/rate=(\d+)/)?.[1] ?? 24000);
      return wav(Buffer.from(part.inlineData.data, 'base64'), rate);
    }
    if (res.status === 429 || res.status >= 500) {
      const body = await res.text();
      const hinted = Number(body.match(/"retryDelay":\s*"(\d+)s"/)?.[1] ?? 0) * 1000;
      const wait = Math.max(hinted + 1000, 5000 * (attempt + 1));
      // A very long hint means the daily quota is used up: stop, rerun later or with another model.
      if (wait > 120_000) throw new Error(`quota exhausted for ${MODEL} (retry in ${Math.round(wait / 60000)} min)`);
      console.log(`  ${res.status}, retrying in ${wait / 1000}s`);
      await new Promise(r => setTimeout(r, wait));
      continue;
    }
    throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  throw new Error('gave up after retries');
}

let made = 0;
for (const scene of data.scenes) {
  if (only && scene.id !== only) continue;
  for (const lang of ['en', 'ar']) {
    const out = resolve(OUT_DIR, `${scene.id}-${lang}.wav`);
    if (existsSync(out) && !force) { console.log(`skip ${scene.id}-${lang}`); continue; }
    const style = lang === 'ar' ? `${scene.style}, in natural Arabic` : scene.style;
    const buf = await tts(`${style}: "${scene[lang].line}"`, scene.voice);
    writeFileSync(out, buf);
    made++;
    console.log(`ok   ${scene.id}-${lang} (${((buf.length - 44) / 48000).toFixed(1)}s)`);
  }
}
console.log(`done: ${made} generated`);
