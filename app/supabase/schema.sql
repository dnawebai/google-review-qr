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


-- Google Business Profile authorization foundation. Only trusted server code may
-- populate this table after validating the owner's OAuth connection and place ID.
-- Never use manually assigned setup_status as proof of authorization.
create table if not exists public.crq_google_authorizations (
  report_id uuid primary key references public.crq_reports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id text not null,
  google_account_name text not null,
  google_location_name text not null,
  place_id text not null,
  verified_at timestamptz not null,
  revoked_at timestamptz,
  constraint crq_google_account_format check (google_account_name like 'accounts/%'),
  constraint crq_google_location_format check (google_location_name like 'locations/%')
);
alter table public.crq_google_authorizations enable row level security;
revoke all on public.crq_google_authorizations from public, anon, authenticated;
grant select, insert, update, delete on public.crq_google_authorizations to service_role;

-- Fail closed for missing, revoked or mismatched owner/location authorization.
create or replace function public.crq_google_authorized(p_report_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.crq_reports r
    join public.crq_google_authorizations a on a.report_id = r.id
    where r.id = p_report_id and r.paid_at is not null
      and a.user_id = r.user_id and a.place_id = r.place_id
      and a.revoked_at is null
  );
$$;
revoke all on function public.crq_google_authorized(uuid) from public, anon, authenticated;
grant execute on function public.crq_google_authorized(uuid) to service_role;


-- Bind every OAuth attempt to one paid report and its authenticated owner.
-- A provider-issued connection identifier is recorded only by trusted server code.
create table if not exists public.crq_google_attempts (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.crq_reports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  connection_id text not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  consumed_at timestamptz,
  constraint crq_google_attempt_expiry check (expires_at > created_at)
);
alter table public.crq_google_attempts enable row level security;
revoke all on public.crq_google_attempts from public, anon, authenticated;
grant select, insert, update, delete on public.crq_google_attempts to service_role;
create index if not exists crq_google_attempts_report on public.crq_google_attempts(report_id, user_id);

-- Atomically consume only the expected, unexpired attempt to prevent replay.
create or replace function public.crq_consume_google_attempt(
  p_attempt_id uuid, p_report_id uuid, p_user_id uuid, p_connection_id text
) returns boolean language plpgsql security definer set search_path = public as $$
declare matched uuid;
begin
  update public.crq_google_attempts a
  set consumed_at = now()
  where a.id = p_attempt_id and a.report_id = p_report_id
    and a.user_id = p_user_id and a.connection_id = p_connection_id
    and a.consumed_at is null and a.expires_at > now()
    and exists (select 1 from public.crq_reports r where r.id = a.report_id
                and r.user_id = a.user_id and r.paid_at is not null)
  returning a.id into matched;
  return matched is not null;
end;
$$;
revoke all on function public.crq_consume_google_attempt(uuid, uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.crq_consume_google_attempt(uuid, uuid, uuid, text) to service_role;
