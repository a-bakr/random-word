import { cookies } from 'next/headers';
import { createClient } from '@/utils/supabase/server';
import { sql } from '@/lib/db';
import { AI_DAILY_LIMITS, BILLING_ENABLED, TRIAL_DAYS, type AiKind } from '@/lib/billing';

// Gatekeeper for every Gemini call: signed-in (non-anonymous) user, on trial or a
// paid plan, and under today's cap for this kind of call. The cap is claimed up
// front (atomic upsert) and given back with `release()` if the AI call fails.

export type AiAccess =
  | { ok: true; userId: string; remaining: number; release: () => Promise<void> }
  | { ok: false; status: number; error: 'sign_in' | 'premium' | 'limit' };

const DAY_MS = 86_400_000;

export async function claimAi(kind: AiKind): Promise<AiAccess> {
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
      const [sub] = await sql`
        SELECT status, current_period_end FROM subscriptions WHERE user_id = ${user.id}::uuid
      `;
      const premium =
        sub?.status === 'active' && sub.current_period_end && new Date(sub.current_period_end) > new Date();
      if (!premium) return { ok: false, status: 402, error: 'premium' };
    }
  }

  const limit = AI_DAILY_LIMITS[kind];
  const rows = await sql`
    INSERT INTO ai_usage (user_id, day, kind, count)
    VALUES (${user.id}::uuid, current_date, ${kind}, 1)
    ON CONFLICT (user_id, day, kind)
    DO UPDATE SET count = ai_usage.count + 1, updated_at = now()
    WHERE ai_usage.count < ${limit}
    RETURNING count
  `;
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
