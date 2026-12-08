-- A verified subscription activation queues the onboarding included with Protect.
alter table public.crq_leads add column protect_onboarding boolean not null default false;
create unique index crq_leads_one_protect_onboarding
  on public.crq_leads (report_id) where protect_onboarding;

create function public.crq_queue_protect_onboarding() returns trigger
language plpgsql set search_path = '' as $$
begin
  insert into public.crq_leads (report_id, user_id, email, service, note, protect_onboarding)
  select r.id, r.user_id, r.email, 'Protect onboarding',
    'Contact the owner to confirm the Google location, arrange profile setup and connect monitoring.', true
  from public.crq_reports r
  where r.id = new.report_id and r.user_id = new.owner_id
  on conflict (report_id) where protect_onboarding do nothing;
  return new;
end;
$$;

create trigger crq_queue_protect_onboarding
after insert or update of active on public.crq_protect_accounts
for each row when (new.active and new.stripe_subscription is not null)
execute function public.crq_queue_protect_onboarding();

-- Run the same idempotent fulfillment for subscriptions active before this migration.
update public.crq_protect_accounts set active = true where active and stripe_subscription is not null;
