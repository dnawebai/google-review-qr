-- DNA WEB Client Reviews QR (crq_*): tables live in the elp-ventures Supabase project.
-- Row level security is on with no policies: only the crq edge function (service role) reads or writes.

create table if not exists public.crq_cache (
  key text primary key,                 -- Google place_id
  name text not null,
  data jsonb not null,                  -- { f, w, c } raw collected data
  source text not null default 'google-places',
  fetched_at timestamptz not null default now()
);

create table if not exists public.crq_alias (
  alias text primary key,               -- cid:<decimal> | name:<normalized name>
  place_id text not null references public.crq_cache(key) on delete cascade
);

create table if not exists public.crq_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  query text not null,
  name text,
  place_id text,
  data jsonb,                           -- { f, w, c }
  status text not null default 'ready', -- ready | queued | failed
  error text,
  user_id uuid references auth.users(id) on delete set null,
  email text,
  slug text unique,
  accent text not null default '#E8B10A',
  logo text,                            -- data URI, <= 400 KB
  plan text,                            -- report | kit
  paid_at timestamptz,
  stripe_session text,
  setup_status text not null default 'not_started' -- not_started | requested | in_progress | done
);
create index if not exists crq_reports_user on public.crq_reports(user_id);

create table if not exists public.crq_leads (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  report_id uuid references public.crq_reports(id) on delete cascade,
  user_id uuid,
  email text,
  service text not null,
  note text
);

create table if not exists public.crq_settings (
  key text primary key,
  value text not null
);

alter table public.crq_cache enable row level security;
alter table public.crq_alias enable row level security;
alter table public.crq_reports enable row level security;
alter table public.crq_leads enable row level security;
alter table public.crq_settings enable row level security;
