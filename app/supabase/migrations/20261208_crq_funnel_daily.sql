-- Anonymous, aggregate event counts. No visitor, business, report, or session identifiers.
create table public.crq_funnel_daily (
  day date not null,
  source text not null check (source in ('case_share', 'direct')),
  event text not null check (event in ('case_link_copied', 'case_link_opened', 'audit_ready', 'checkout_opened', 'inquiry_saved')),
  total bigint not null default 0,
  primary key (day, source, event)
);
alter table public.crq_funnel_daily enable row level security;
revoke all on public.crq_funnel_daily from public, anon, authenticated;
create function public.crq_count_event(event_name text, visit_source text)
returns void language sql security definer set search_path = '' as $$
  insert into public.crq_funnel_daily as d (day, source, event, total)
  values ((now() at time zone 'UTC')::date, visit_source, event_name, 1)
  on conflict (day, source, event) do update set total = d.total + 1;
$$;
revoke all on function public.crq_count_event(text,text) from public;
grant execute on function public.crq_count_event(text,text) to anon, authenticated;
