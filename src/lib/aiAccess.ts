import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { sql } from '@/lib/db';
import { AI_DAILY_LIMITS, BILLING_ENABLED, TRIAL_DAYS, type AiKind } from '@/lib/billing';
import { isSchemaMissing, withSchemaRetry } from '@/lib/billingSchema';

// Gatekeeper for every Gemini call: signed-in (non-anonymous) user, on trial or a
// paid plan, and under today's cap for this kind of call. The cap is claimed up
// front (atomic upsert) and given back with `release()` if the AI call fails.

export type AiAccess =
  | { ok: true; userId: string; remaining: number; release: () => Promise<void> }
  | { ok: false; status: number; error: 'sign_in' | 'premium' | 'limit' | 'ai_off' };

const DAY_MS = 86_400_000;

/**
 * Self-heal for a database the ai_usage migration never reached (mirrors
 * supabase/migrations/20261128120000_ai_usage.sql; idempotent, so a later
 * `supabase db push` still applies cleanly). `sql` runs as the postgres owner.
 */
async function ensureAiUsageTable() {
  await sql.unsafe(`
    create table if not exists public.ai_usage (
      user_id    uuid        not null references auth.users (id) on delete cascade,
      day        date        not null default current_date,
      kind       text        not null,
      count      int         not null default 0,
      updated_at timestamptz not null default now(),
      primary key (user_id, day, kind)
    );
    alter table public.ai_usage enable row level security;
  `);
}

export async function claimAi(kind: AiKind): Promise<AiAccess> {
  try {
    return await claim(kind);
  } catch (err) {
    // Database unreachable or misconfigured: fail closed, but cleanly.
    console.error('[aiAccess] claim failed:', (err as Error).message);
    return { ok: false, status: 503, error: 'ai_off' };
  }
}

async function claim(kind: AiKind): Promise<AiAccess> {
  // Local testing only (never in production builds): skip auth, plan and caps.
  if (process.env.NODE_ENV !== 'production' && process.env.AI_DEV_BYPASS_AUTH === '1') {
    return { ok: true, userId: 'dev', remaining: AI_DAILY_LIMITS[kind], release: async () => {} };
  }

  const supabase = createClient(await cookies());
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user || user.is_anonymous) return { ok: false, status: 401, error: 'sign_in' };

  if (BILLING_ENABLED) {
    const onTrial = Date.now() - new Date(user.created_at).getTime() < TRIAL_DAYS * DAY_MS;
    if (!onTrial) {
      const [sub] = await withSchemaRetry(() => sql`
        SELECT status, current_period_end FROM subscriptions WHERE user_id = ${user.id}::uuid
      `);
      const premium =
        sub?.status === 'active' && sub.current_period_end && new Date(sub.current_period_end) > new Date();
      if (!premium) return { ok: false, status: 402, error: 'premium' };
    }
  }

  const limit = AI_DAILY_LIMITS[kind];
  const claimRow = () => sql`
    INSERT INTO ai_usage (user_id, day, kind, count)
    VALUES (${user.id}::uuid, current_date, ${kind}, 1)
    ON CONFLICT (user_id, day, kind)
    DO UPDATE SET count = ai_usage.count + 1, updated_at = now()
    WHERE ai_usage.count < ${limit}
    RETURNING count
  `;
  let rows;
  try {
    rows = await claimRow();
  } catch (err) {
    if (!isSchemaMissing(err)) throw err;
    console.warn('[aiAccess] ai_usage table missing — creating it inline');
    await ensureAiUsageTable();
    rows = await claimRow();
  }
  if (!rows.length) return { ok: false, status: 429, error: 'limit' };

  return {
    ok: true,
    userId: user.id,
    remaining: limit - Number(rows[0].count),
    release: async () => {
      await sql`
        UPDATE ai_usage SET count = greatest(count - 1, 0), updated_at = now()
        WHERE user_id = ${user.id}::uuid AND day = current_date AND kind = ${kind}
      `;
    },
  };
}
