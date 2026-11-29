# CLAUDE.md

Guidance for AI assistants working in this repository.

## How to respond (owner preference)

- Keep replies **very short**, in plain, clean English.
- Use a clear hierarchy: a few headings or bullets, no long paragraphs.
- Cover only the important points. Skip process narration and minor details.
- If the topic is big, give **one piece at a time** and offer the next.

## What this is

"Faseeh" is a minimalist, mobile-first **communication gym**: daily speaking practice
that trains voice, structure and real conversations. The core interaction is
tap-anywhere: each tap generates new practice content. It has three content modes, a
**Today** screen (daily set, skill map, missions, voice drills, role-play scenes, Day-1
intro), an AI coach on **Gemini**, multi-language support (EN/AR), and a privacy-light
analytics backend with an admin dashboard.

The content modes (`contentMode` in `src/App.tsx`):

- **words** — random English/Arabic words to practice articulation on.
- **twisters** — tongue twisters with pre-generated TTS audio, shuffled into a
  no-repeat-until-exhausted order.
- **talk** — a random word becomes a short structured talk: hold to talk, guided by
  sentence starters ("shapes"), then see time / pace / long pauses and do it **Again**
  in less time. See *Talk mode* below.
- **studio** — the one-screen practice page (top-bar AudioLines icon): words, real-life
  contexts, voice drills and scenes, with framework steps, lessons, coach, Next and a
  progress sheet. Shares the Talk engine. See *Studio* below. Built for review; the
  Talk, Today, Voice and Scene screens may be removed after.

In Words and Twisters the user can hold-to-record their voice; recordings are kept in
memory with a browser transcript (Web Speech API) and can be played back. (Warm-up mode
and the STAGE-based coaching tips were removed in favour of Talk mode.)

## Tech stack

- **Next.js 16** (App Router) + **React 19**, **TypeScript** (`strict: false`).
- **Tailwind CSS v4** via `@tailwindcss/postcss` (no `tailwind.config`; config is
  CSS-first in `src/app/globals.css`).
- **Turbopack** for dev/build (`next.config.ts` sets `turbopack.root`).
- **motion** (Framer Motion successor) for animations.
- **Supabase** — Postgres + Auth. `@supabase/ssr` / `@supabase/supabase-js` handle
  auth/session (Google sign-in, required before any content); the `postgres`
  (porsager) driver runs the raw-SQL analytics queries against Supabase Postgres.
- **random-words** — English word generator.
- **lucide-react** — icons.
- Package manager: **pnpm 10.5.2** (`packageManager` field). A `package-lock.json`
  also exists, but pnpm is canonical — prefer `pnpm`.

## Commands

```bash
pnpm install          # install deps
pnpm dev              # next dev on 0.0.0.0:3000
pnpm build            # next build (Turbopack)
pnpm start            # serve production build
pnpm lint             # next lint — BROKEN: Next 16 removed `next lint`
pnpm clean            # rm -rf .next
```

There is **no test suite** and no working linter (`next lint` no longer exists in Next 16).
When you change code, run `pnpm build` to typecheck/catch errors. The build needs
`SUPABASE_DB_URL` set (any placeholder works locally) because `src/lib/db.ts` throws at import.

## Architecture

### Rendering model

The whole interactive app is **client-only**. `src/app/page.tsx` dynamically imports
`src/App.tsx` with `{ ssr: false }` and wraps it in `LanguageProvider`. Nearly every
file under `src/` that touches state, storage, or the DOM starts with `'use client'`.
Server code lives only in the API route handlers under `src/app/api/`.

### Key files

- `src/App.tsx` — the entire UI orchestrator (~950 lines). Holds all top-level state,
  the tap/swipe/hold/pull gesture handling, mode switching, word history, and renders
  every screen and overlay. Most feature work touches this file.
- `src/app/layout.tsx` — root layout + metadata. `src/app/page.tsx` — entry wrapper.
- `src/app/api/` — server route handlers (see Backend below).
- `src/components/` — presentational components (TopBar, WordItem, TwisterItem,
  TalkStage, RecordingArea, overlays, settings/about/admin screens, etc.).
- `src/hooks/` — `useLocalStorage` (+ Bool/Str variants), `useVoiceRecognition`,
  `useRecordings`, `useTalk`, `useTalkProgress`, `useCoach`, `useGym`, `useRecorder`,
  `useLongPress`.
- `src/lib/` — non-React logic: content data, audio players, analytics client, utils.
- `src/contexts/LanguageContext.tsx` — language provider + `useLanguage()` hook.
- `src/types/` — shared types (`WordEntry`, etc.) and `speech.d.ts` (Web Speech API
  typings).
- `src/proxy.ts` — **Next.js middleware** (this Next version names the middleware file
  `proxy.ts` / exports `proxy`). Refreshes the Supabase session on navigations and gates
  `/api/admin/*`: access requires being signed in as the admin email
  (`isAdminEmail` in `src/lib/admin.ts`, default `abab231196@gmail.com`, override with
  `NEXT_PUBLIC_ADMIN_EMAIL`). Non-admins get 403 from the API. The `/admin` page always
  renders and gates itself client-side (shows the Google sign-in to non-admins).

Path alias: `@/*` → `src/*` (see `tsconfig.json`). Within `src/App.tsx` and siblings,
relative imports (`./lib/...`, `./components/...`) are also used.

### Multi-language system (registry pattern)

Languages self-register via **side-effect imports**. To add a language:

1. Create `src/lib/languages/xx.ts` and call `registerLanguage({...})` at module load
   (see `src/lib/languages/registry.ts` for the `LanguageConfig` shape: code, name,
   direction, `speechRecognitionCode`, `labels`, `generateWord()`, `generateTalkWord()`,
   `syllablesPerWord`, and optional `twisters`).
2. Add the side-effect `import '../lib/languages/xx';` in
   `src/contexts/LanguageContext.tsx`.
3. Add the code to the `LanguageCode` union in `registry.ts`.

Currently registered: `en` (`en.ts`) and `ar` (`ar.ts`). When a language omits
`twisters`, the app falls back to the English twisters. The
active language persists in `localStorage` under `language`. Document direction
(`dir`/`lang`) is set from the active config in `App.tsx`.

### Content & audio

- Tongue twisters: `src/lib/twisters.ts` (English data) — `{ id, text, sound,
  difficulty }`. Arabic equivalents live in the language config.
- Audio playback uses a small factory `createAudioPlayer(basePath)` in
  `src/lib/audio.ts`, wrapped by `src/lib/twisterAudio.ts` (`play`/`stop`/`subscribe`).
  UI sound effects (pop) and the shared `getAudioContext()` are in `src/lib/sounds.ts`.
- Audio assets are **pre-generated WAVs** committed under `public/twisters/NNN.wav`,
  keyed by the content `id`.

### Talk mode

- `src/lib/talk.ts` — the **shapes**: the ladder `line`, `three`, `point`, `story`,
  `bridge` (`SHAPE_ORDER`) plus `star` and `update` for real-life prompts
  (`PROMPT_SHAPES` = all but bridge). Target seconds, beat weights, word difficulty,
  1 or 2 words. The next ladder shape is offered after `OFFER_AFTER` (3) good rounds. Again rounds shrink the time
  100% → 75% → 50% (`roundSeconds`). Cues fade with rounds done (`cueLevel`).
- Shape copy (name + sentence starters with `{word}` / `{a}` / `{b}`) lives in each
  language's `labels.talk.shapes`; talkable words come from `generateTalkWord(difficulty)`
  (English: curated `TALK_WORDS` in `en.ts`; Arabic: the tiered word list).
- `src/lib/speechMeter.ts` — measures a round from the raw mic signal (ScriptProcessor,
  20ms frames): long pauses (2s+ silences), speech span, and syllable peaks.
  `wordsPerMinute` uses the transcript when there is one, else estimates from syllables
  ÷ `syllablesPerWord` (shown with ≈). Mobile browsers usually have no transcript.
- `src/hooks/useTalk.ts` — the round loop (idle → talking → result → Again) and the
  **context**: `words` (random words) or a path id (that context's prompt bank).
  History is per context; **Next stays in the context** (`newWord` → next prompt, no
  repeats until the bank runs out). Prompt items store `{path, i}` and resolve per
  language at render. Framework choice per context is pinned in `talkPins`; picking the
  prompt's recommended framework unpins so each prompt suggests its own.
  `setContext(ctx, day?, pin?)` switches context (free of quota). App calls `talk.begin(stream)` when recording starts and
  `talk.finish(transcript)` when it stops; holds under 1.2s are discarded.
- `src/hooks/useTalkProgress.ts` — per-device shape, rounds per shape and "daily three",
  in `localStorage` (`talkProgress`).
- `src/components/TalkStage.tsx` — the whole Talk screen (word, starters, shape pill,
  beat bar, result card, bottom row).
- Gestures (in `App.tsx`): tap = new word; hold = talk; slide up while holding = lock
  (Done ends it); holding again from a result = Again round.

### Communication gym (Today)

The Today screen (`TodayScreen.tsx`, top-bar target icon, panel id `practice`) runs a
daily set of three moves: **Voice** (`VoiceDrill.tsx`), **Talk** (Talk mode) and
**Scene** (`ScenePanel.tsx`), plus one real-life **mission** (if-then plan; the next
day asks "did you do it?"), the **skill map** and **Then and now** (`IntroPanel.tsx`).

- `src/lib/gym.ts` — eight skills in three groups (Sound: voice, sounds; Shape: answer,
  story; Connect: listen, converse, persuade, hard), level thresholds (levels unlock by
  passes/good rounds, not time), Connect skills open in order, voice-drill lines and pass
  rules (melody ≥ 3 st, a 0.5–1.6 s pause, ending falls ≥ 2 st), missions.
- `src/hooks/useGym.ts` — per-device progress in `localStorage` (`gym`): start day,
  today's set, voice/scene counters, missions, intro numbers. Talk's good rounds come
  from `useTalkProgress`.
- `src/hooks/useRecorder.ts` + `RecordButton.tsx` — tap-to-start/stop recorder for the
  gym screens (Talk keeps hold-to-talk in `App.tsx`).
- Scenes: content in `src/lib/scenes-data.json` (8 scenes, EN + AR, checks per scene),
  typed in `src/lib/scenes.ts`; character lines are pre-generated WAVs in
  `public/scenes/<id>-<lang>.wav` (`scripts/generate-scene-audio.mjs`). If the AI judge
  is unavailable (free plan, cap, outage) the user checks themselves.
- Intro audio is kept only on the device (IndexedDB, `src/lib/introStore.ts`).
- **Paths** (`src/lib/paths.ts`): Small talk (Story), Meetings (Update: What · So what ·
  Now what), Interviews (STAR), Presenting (Three) — 20 prompts each in EN + AR. The
  first 7 are the 7-day program (day 7 is the "boss"); the whole bank feeds practice. A
  prompt may suggest a better framework (`shape`). Opening a path opens its day prompt
  while that is still to do (`entry.pathDay`); finishing round 1 of it advances that
  path once per date (`useGym.completePathDay(id)`). Progress is kept per path
  (`gym.paths`), so switching paths loses nothing; `pathStatus(id)` reads it.
- **Word of the day**: the same Talk word for everyone each day (`dailyNumber` /
  `dailySeed` in `gym.ts`, each language's `dailyWord(seed)`), free of quota, opened
  from Today; its result has **Share** (text only: number, word, round times,
  pauses/min, melody — via the share sheet or clipboard; never audio).

### Studio (one screen)

`src/components/StudioStage.tsx`, rendered by `App.tsx` when `contentMode === 'studio'`
(`studioMode` / `studioContext` in localStorage). Top to bottom: context chips (Words ·
Small talk · Meetings · Interviews · Presenting | Voice · Scenes), the path's 7-day bar,
the prompt or word, and the **framework card** — numbered sentence starters with beat names, a
framework picker (green dot = best for this prompt) and **How it works**. While talking
the card becomes the live guide (beat bar, active step; starters fade to beat names with
practice). Result: stats, Again, coach (with a ✓ per framework step), and **Next**
(button or tap anywhere), which stays in the context. Words opens on the word of the
day once a day (`dailyShown`).

- **Voice** and **Scenes** are exercise contexts on the same engine (`isExercise`):
  same hold-to-talk, lock, Done and Next. `src/components/StudioExercise.tsx` has the
  line / character bubble, the card (drill or skill picker, how-to, starters) and the
  result: voice is judged on the phone (`judgeVoice` in `gym.ts`), scenes by
  `/api/ai/scene` with the self-check fallback. Both mark Today's set
  (`gym.markVoice` / `markScene`); neither counts against the Talk quota. Results are
  keyed by round + duration (attaching the recording replaces the result object).
- The bottom-left dots are today's set (Voice · Talk · Scene); tapping them opens the
  **progress sheet** (`Sheet.tsx` + `TodayScreen variant="sheet"`): the set, mission,
  skill map (a skill jumps to its context), then and now, week and stats.

- `src/components/LessonSheet.tsx` — a framework's lesson in a bottom sheet: what, when,
  beats sized by time, a tip per beat and a worked example; tap a line (or Hear it) to
  hear it with the browser voice (`src/lib/speak.ts`, no AI cost). It opens by itself
  the first time a framework appears in Studio (`learnSeen`), and from the old Talk
  screen's "How it works" link. Copy lives in `labels.studio.learn` per language.

### Speech meter (on the phone)

`src/lib/speechMeter.ts` measures every recording without AI: voiced frames, pauses
(short 0.4–2 s, long 2 s+, list), syllable peaks (pace estimate), and after the round,
from a kept 16 kHz copy, **pitch** → melody (SD in semitones around the speaker's
median; ~2 flat, 3+ lively), range and phrase ending; `wav()` gives the clip for the AI.
Talk results show time, words/min, pauses/min and melody.

### AI coach (Gemini)

- Server-only client `src/lib/gemini.ts` (REST, `GEMINI_API_KEY`, busy-model fallback).
  Defaults: `gemini-3.5-flash-lite` for coach and judge (≈2 s on a 30 s clip),
  `gemini-3.8-flash-lite-tts` for speech.
- Routes: `POST /api/ai/coach` (Talk round audio → transcript, one hint without the
  answer, fix, better phrase, delivery note, better version), `POST /api/ai/scene`
  (scene reply → checks, tone, hint, model reply), `POST /api/ai/speak` (text → WAV).
- `src/lib/aiAccess.ts` gates every call: signed in, on trial or premium, and under the
  per-user daily cap in `AI_DAILY_LIMITS` (`billing.ts`: coach 3, scene 5, speak 1),
  claimed atomically in the `ai_usage` table and released if Gemini fails. If the
  table is missing it is created inline (same self-heal pattern as `billingSchema.ts`);
  if the database is unreachable the routes answer `ai_off` (503).
  `AI_DEV_BYPASS_AUTH=1` skips this in non-production builds only (local testing).
- Client: `src/lib/ai.ts` (base64 upload, `playModelAnswer` with browser-voice
  fallback), `src/hooks/useCoach.ts`, shared types in `src/lib/aiTypes.ts`.
- Talk flow: result → **Coach this talk** → hint → Show fix → **Again · fix it** (same
  length, fix shown) or faster Again; **Hear it better** plays the cleaner version.
  The coach gets the prompt (when there is one) and the framework's steps, and returns
  `beats` (did each step happen) shown as ✓ per step, plus a structure note.
- Claude is not used here; the owner chose Gemini.

### State & persistence

User preferences and last-shown content persist to `localStorage` through the typed
hooks in `src/hooks/useLocalStorage.ts` (keys like `maxWords`, `fontSize`,
`timerDuration`, `timerEnabled`, `twisterMode`, `talkMode`, `centeredWord`,
`language`, `lastTwisterId`, `lastWordText`, `twisterOrder_<lang>`, `isAdmin`,
`talkProgress`, `lastTalkWords`, `talkMicReady`, `freeUsage`, `gym`, `studioMode`,
`studioContext`, `talkPins`, `learnSeen`, `dailyShown`). The Day-1 intro
audio lives in IndexedDB (`faseeh` / `intro`). Word
history (for back navigation) is kept in refs in `App.tsx`, capped at 20 entries.

## Backend & analytics

A first-party analytics pipeline (no third-party tracker), built on Supabase:

0. **Identity** — login is mandatory: `App.tsx` shows `LoginScreen` (Google sign-in)
   until `src/hooks/useSupabaseUser.ts` has a non-anonymous session. The signed-in
   `auth.users` uuid is the analytics `user_id`. `src/proxy.ts` refreshes the session
   cookie on navigations.
1. **Client** — `src/lib/track.ts` exposes `track(name, props)` and `setTrackContext({
   userId, language })`. The auth hook feeds it the current `user_id`; `App.tsx` feeds the
   active `language`. It keeps a per-tab `session_id` (sessionStorage), attaches UTM +
   referrer, and `POST`s to `/api/track` with `keepalive`. Existing event names:
   `pageview`, `session_start`, `session_end`, `word_generated`, `twister_generated`,
   `mode_changed`, `recording_started`, `recording_stopped`, `setting_changed`,
   `talk_started`, `talk_finished` (`{ shape, round, duration_ms, wpm, long_pauses, … }`),
   `talk_again`, `talk_shape_changed`, `coach_requested` / `coach_shown` /
   `coach_failed` / `coach_flagged` / `coach_hear_better`, `voice_drill`,
   `scene_judged` / `scene_failed`, `intro_recorded`, `move_started`,
   `skill_opened`, `mission_answered`, `studio_context`, `lesson_opened` (`{ shape, auto }`),
   `lesson_heard`, `lesson_try`, `path_prompt_opened`, etc. `word_generated`/`twister_generated` carry
   `{ mode, language }` props (Talk words use `mode: 'talk'`).
2. **Ingest** — `src/app/api/track/route.ts` (`runtime = 'nodejs'`) parses the
   user-agent and Vercel geo headers, then writes to the `events` table (incl. `language`,
   `user_id::uuid`) and upserts the `sessions` rollup.
3. **Aggregate** — `src/app/api/cron/aggregate/route.ts` rolls yesterday's events into
   `daily_stats` (distinct users + per-mode / per-language word rollups). Triggered by the
   Vercel cron in `vercel.json` (`10 0 * * *`), guarded by `Authorization: Bearer ${CRON_SECRET}`.
4. **Admin dashboard** — `/admin` page (`src/app/admin/page.tsx` + `AdminScreen.tsx`) is a
   tabbed monitoring UI (overview / users / subscriptions / funnels / acquisition) reading
   `/api/admin/{summary,timeseries,feed,users,users/[id],funnels,subscriptions}`. All `/admin`
   and `/api/admin/*` routes are gated in `src/proxy.ts` by the admin email (Supabase Auth /
   Google sign-in — no password). The dashboard sign-in uses `signInWithOAuth`.

### Manual subscriptions (billing)

`BILLING_ENABLED` in `src/lib/billing.ts` gates the whole freemium layer (trial /
free-tier daily quotas / paywall). Free daily quotas (`FREE_LIMITS`): 5 words, 1 twister,
3 new Talk words (Again on the same word is free). Quotas are enforced client-side only. Payments are collected **manually**: the paywall
(`PaywallScreen.tsx`) shows the owner's wallet number (`NEXT_PUBLIC_PAYMENT_WALLET_NUMBER`),
the user transfers via InstaPay / Vodafone Cash and uploads a screenshot, which
`POST /api/subscription-request` stores in the private `payment-proofs` Storage bucket
(uploaded server-side via `src/lib/supabaseAdmin.ts`) plus a `pending` row in
`subscription_requests` (RLS select-own; read client-side by `useSubscriptionRequest`).
The admin reviews requests in the dashboard's Subscriptions tab
(`/api/admin/subscriptions` list + signed screenshot URLs, `.../review` approve/reject,
`.../manage` grant/revoke for any user); approval upserts the `subscriptions` row
(provider `manual`) that `useSubscription` reads. The Paymob checkout/webhook routes
remain in the tree but are dormant.

### Database

Supabase Postgres. Raw-SQL analytics queries use the `postgres` (porsager) driver via
`src/lib/db.ts` (`export const sql = postgres(SUPABASE_DB_URL, { prepare: false, ssl:
'require' })`); throws at import if `SUPABASE_DB_URL` is unset. It connects as the
`postgres` owner, which **bypasses RLS** for ingest/admin queries. Tables: `profiles`
(1:1 with `auth.users`, auto-created by a `handle_new_user` trigger), `events`,
`sessions`, `daily_stats`, `ai_usage` (per-user daily AI caps), plus billing: `subscriptions` (select-own), `payments`
(Paymob ledger, dormant), `subscription_requests` (select-own; manual-payment reviews).
RLS is enabled on all (analytics tables have no client-facing policies). Payment
screenshots live in the private `payment-proofs` Storage bucket (service-key only). Schema lives in **Supabase CLI migrations** under `supabase/migrations/` — apply
with `supabase db push` (or paste into the dashboard SQL editor). Add a new migration with
`supabase migration new <name>` rather than editing existing files. **Google OAuth must be
configured** in the Supabase dashboard (Authentication → Providers).

## Environment variables

See `.env.example`. The variables the code expects:

- `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` — Supabase client (auth).
- `SUPABASE_DB_URL` — Postgres connection string for `src/lib/db.ts` (direct for dev; the
  Supavisor **transaction pooler** URL, port 6543 `?pgbouncer=true`, for Vercel/prod).
- `SUPABASE_SECRET_KEY` — service/secret key (server-side supabase-js / admin-role checks).
- `CRON_SECRET` — bearer token for the aggregate cron.
- `NEXT_PUBLIC_ADMIN_EMAIL` — email granted admin access (Supabase Auth / Google).
  Optional; defaults to the owner email in `src/lib/admin.ts`.
- `NEXT_PUBLIC_PAYMENT_WALLET_NUMBER` — wallet number shown verbatim on the paywall
  for manual InstaPay / Vodafone Cash payments.
- `GEMINI_API_KEY` — the AI coach at runtime (server-side only) and the audio scripts.
  Use a paid-tier key in production (the free tier may use requests for training).
  `GEMINI_API_KEYS` (comma-separated) rotates keys in the scripts only. Optional:
  `GEMINI_COACH_MODEL`, `GEMINI_JUDGE_MODEL`, `GEMINI_TTS_MODEL`, and
  `AI_DEV_BYPASS_AUTH=1` for local testing.

Secrets are gitignored (`.env*` except `.env.example`).

## Audio generation scripts

`scripts/` contains Node ESM scripts that synthesize the committed WAVs with Gemini
Flash TTS (run manually, not part of build):

- `generate-audio.mjs` — English twisters → `public/twisters/`.
- `generate-arabic-twisters-audio.mjs` — Arabic twisters.
- `generate-scene-audio.mjs` — role-play character lines → `public/scenes/`. Stops
  when a model's daily quota is used up; rerun later or with `GEMINI_TTS_MODEL=…`.
- `test-tts.js` — single-file smoke test.

Typical use: `GEMINI_API_KEY=... node scripts/generate-audio.mjs [--only NNN] [--force]`.
They parse content directly out of the `.ts` data files and handle key rotation /
429 backoff. **If you add or change twister text, regenerate the matching audio**
(or note that audio is stale).

## Deployment

Hosted on **Vercel** (`vercel.json`, `framework: nextjs`). The only piece beyond a
standard Next deploy is the cron entry hitting `/api/cron/aggregate`. API routes that
touch the DB pin `runtime = 'nodejs'`.

## Conventions & gotchas

- Default to `'use client'` for anything under `src/` outside `app/api/`.
- Persist user-facing preferences with the `useLocalStorage*` hooks, and emit a
  `track('setting_changed', { key, value })` when a setting changes (match existing
  patterns in `App.tsx`).
- Keep gesture logic (tap/swipe/hold-to-record/pull-to-refresh) in `App.tsx`'s pointer
  handlers; they share refs and a `holdFiredRef` guard to avoid double-firing. Moves
  only count while a pointer is pressed (`pointerDownRef`), or a hovering mouse arms a
  swipe that fires on the next button release.
- Any new user-visible string must be added to **every** language's `labels` block in
  `src/lib/languages/*.ts` (the `LanguageLabels` interface in `registry.ts` enforces
  the shape) — don't hardcode copy in components.
- New analytics columns require a new `supabase migration new <name>` migration (under
  `supabase/migrations/`, applied via `supabase db push`) plus updates to the insert in
  `api/track/route.ts` (and any reader in `api/admin/*`).
- `src/lib/db.ts` uses the `postgres` (porsager) driver: pass JS objects to `jsonb`
  columns with an explicit `::jsonb` cast, and uuids with `::uuid`. `await sql\`...\``
  returns an array of row objects (supports `.map` / `[0]`), like the old Neon client.
- TypeScript is non-strict; still prefer typed code and run `pnpm build` to verify.

## Git / workflow

- Do **not** create pull requests unless explicitly asked.
- Develop on the designated feature branch; commit with clear messages; push with
  `git push -u origin <branch>`.
