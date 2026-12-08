create table public.crq_protect_accounts (
  report_id uuid primary key references public.crq_reports(id),
  owner_id uuid not null references auth.users(id),
  stripe_customer text unique check (stripe_customer ~ '^cus_[A-Za-z0-9]+$'),
  checkout_request uuid not null default gen_random_uuid(),
  stripe_session text unique check (stripe_session ~ '^cs_live_[A-Za-z0-9]+$'),
  stripe_subscription text unique check (stripe_subscription ~ '^sub_[A-Za-z0-9]+$'),
  subscription_status text not null default 'pending',
  active boolean not null default false,
  revision bigint not null default 0
);
alter table public.crq_protect_accounts enable row level security;
revoke all on public.crq_protect_accounts from public, anon, authenticated;
grant select, insert, update on public.crq_protect_accounts to service_role;
