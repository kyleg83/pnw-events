-- v12.5: server-side checkout exemption and isolated sandbox ledger.
begin;
create or replace function public.pnw_checkout_exempt(p_user uuid) returns boolean language sql stable security definer set search_path='' as $$
select public.pnw_is_founder(p_user) or public.pnw_has_complimentary(p_user) or exists(select 1 from public.pnw_membership_admins where user_id=p_user)
$$;
revoke all on function public.pnw_checkout_exempt(uuid) from public,anon,authenticated;
grant execute on function public.pnw_checkout_exempt(uuid) to service_role;
create table if not exists public.pnw_test_billing_customers(
user_id uuid primary key check(user_id='00000000-0000-4000-8000-000000000001'::uuid),
stripe_customer_id text not null unique);
create table if not exists public.pnw_test_billing_subscriptions(
stripe_subscription_id text primary key,user_id uuid not null check(user_id='00000000-0000-4000-8000-000000000001'::uuid),
status text not null,price_id text not null,current_period_end timestamptz not null,observed_at timestamptz not null);
alter table public.pnw_test_billing_customers enable row level security;
alter table public.pnw_test_billing_subscriptions enable row level security;
revoke all on public.pnw_test_billing_customers,public.pnw_test_billing_subscriptions from public,anon,authenticated;
grant select,insert,update on public.pnw_test_billing_customers,public.pnw_test_billing_subscriptions to service_role;
create or replace function public.pnw_test_record_stripe_subscription(p_id text,p_user uuid,p_status text,p_price text,p_period timestamptz,p_observed timestamptz) returns void language sql security definer set search_path='' as $$
insert into public.pnw_test_billing_subscriptions(stripe_subscription_id,user_id,status,price_id,current_period_end,observed_at)
values(p_id,p_user,p_status,p_price,p_period,p_observed)
on conflict(stripe_subscription_id) do update set status=excluded.status,price_id=excluded.price_id,current_period_end=excluded.current_period_end,observed_at=excluded.observed_at
where public.pnw_test_billing_subscriptions.observed_at<=excluded.observed_at and public.pnw_test_billing_subscriptions.user_id=excluded.user_id
$$;
revoke all on function public.pnw_test_record_stripe_subscription(text,uuid,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.pnw_test_record_stripe_subscription(text,uuid,text,text,timestamptz,timestamptz) to service_role;
commit;
