-- Per-user daily caps for AI (Gemini) calls: coached talks, scene judgments, spoken
-- answers. Written only by server routes through the postgres owner connection
-- (src/lib/aiAccess.ts), so RLS is on with no client policies.

create table if not exists public.ai_usage (
  user_id    uuid        not null references auth.users (id) on delete cascade,
  day        date        not null default current_date,
  kind       text        not null,              -- coach | scene | speak
  count      int         not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, day, kind)
);

alter table public.ai_usage enable row level security;
