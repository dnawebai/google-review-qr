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

-- Accounts: identifier-first login and rate limits (service role only).
create table if not exists public.crq_rate (
  key text primary key,
  hits int not null default 0,
  window_start timestamptz not null default now()
);
alter table public.crq_rate enable row level security;
revoke all on public.crq_rate from anon, authenticated;

-- true while `key` has been hit at most `max_hits` times in the last `seconds`.
create or replace function public.crq_hit(p_key text, max_hits int, seconds int)
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into crq_rate as r (key, hits, window_start) values (p_key, 1, now())
  on conflict (key) do update set
    hits = case when r.window_start < now() - make_interval(secs => seconds) then 1 else r.hits + 1 end,
    window_start = case when r.window_start < now() - make_interval(secs => seconds) then now() else r.window_start end
  returning hits into n;
  return n <= max_hits;
end $$;

create or replace function public.crq_email_exists(p_email text)
returns boolean language sql security definer set search_path = auth, public as $$
  select exists (select 1 from auth.users where lower(email) = lower(trim(p_email)) and deleted_at is null);
$$;

revoke all on function public.crq_hit(text, int, int) from public, anon, authenticated;
revoke all on function public.crq_email_exists(text) from public, anon, authenticated;
grant execute on function public.crq_hit(text, int, int) to service_role;
grant execute on function public.crq_email_exists(text) to service_role;

-- Outreach engine: one row per business ever looked at, so nobody is contacted twice.
create table if not exists public.crq_outreach (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  query text, place_id text not null unique, name text not null, address text, country text,
  rating numeric, reviews int, website text, phone text, maps text,
  email text, report_id uuid references public.crq_reports(id) on delete set null,
  lang text default 'en', subject text, body text, unsub_token text unique,
  status text not null default 'draft' check (status in ('draft','approved','sending','sent','failed','no_email','skipped','unsubscribed')),
  note text, approved_at timestamptz, sent_at timestamptz, provider_id text
);
create index if not exists crq_outreach_status on public.crq_outreach(status, created_at desc);
create index if not exists crq_outreach_email on public.crq_outreach(email);

-- Do-not-contact list: an address, or "@domain" for a whole business.
create table if not exists public.crq_dnc (
  email text primary key,
  reason text,
  created_at timestamptz not null default now()
);
alter table public.crq_outreach enable row level security;
alter table public.crq_dnc enable row level security;
revoke all on public.crq_outreach, public.crq_dnc from anon, authenticated;
