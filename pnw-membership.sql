-- PNW v12.3 additive migration. Safe to rerun; never modifies existing profiles, events, saved items or digest preferences.
begin;
create table if not exists public.pnw_membership_config (
 id boolean primary key default true check(id), enabled boolean not null default false,
 checkout_enabled boolean not null default false, marketing_enabled boolean not null default false,
 launch_at timestamptz, postal_address text,
 check(not enabled or (launch_at is not null and checkout_enabled)),
 check(not marketing_enabled or (enabled and length(trim(postal_address))>12))
);
insert into public.pnw_membership_config(id) values(true) on conflict do nothing;
create table if not exists public.pnw_billing_customers(
 user_id uuid primary key references auth.users(id) on delete cascade,
 stripe_customer_id text unique not null
);
create table if not exists public.pnw_billing_subscriptions(
 stripe_subscription_id text primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 status text not null, price_id text not null, current_period_end timestamptz not null,
 observed_at timestamptz not null default now()
);
create index if not exists pnw_billing_subscription_user on public.pnw_billing_subscriptions(user_id);
create table if not exists public.pnw_marketing_preferences(
 user_id uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false, consent_at timestamptz, withdrawn_at timestamptz,
 consent_version text, unsubscribe_token uuid unique not null default gen_random_uuid()
);
create table if not exists public.pnw_marketing_deliveries (
 user_id uuid not null references auth.users(id) on delete cascade,
 step smallint not null check(step between 1 and 4),
 claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in ('claimed','sent','failed')),
 primary key(user_id,step)
);
alter table public.pnw_membership_config enable row level security;
alter table public.pnw_billing_customers enable row level security;
alter table public.pnw_billing_subscriptions enable row level security;
alter table public.pnw_marketing_preferences enable row level security;
alter table public.pnw_marketing_deliveries enable row level security;
revoke all on public.pnw_membership_config,public.pnw_billing_customers,public.pnw_billing_subscriptions,public.pnw_marketing_preferences,public.pnw_marketing_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.pnw_membership_config,public.pnw_billing_customers,public.pnw_billing_subscriptions,public.pnw_marketing_preferences,public.pnw_marketing_deliveries to service_role;
create or replace function public.pnw_public_membership_config() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',enabled,'checkout_enabled',checkout_enabled,'marketing_enabled',marketing_enabled,'postal_address',case when marketing_enabled then postal_address else null end) from public.pnw_membership_config where id
$$;
create or replace function public.pnw_membership_status() returns jsonb language plpgsql security definer set search_path='' as $$
declare u auth.users%rowtype; c public.pnw_membership_config%rowtype; paid boolean; tier text; trial_end timestamptz;
begin
 select * into u from auth.users where id=auth.uid(); if not found then raise exception 'Authentication required'; end if;
 select * into c from public.pnw_membership_config where id;
 -- One-time registration consent import; never overrides explicit withdrawal.
 insert into public.pnw_marketing_preferences(user_id,enabled,consent_at,consent_version)
 values(u.id,coalesce(c.marketing_enabled and u.email_confirmed_at is not null and u.created_at>=c.launch_at and u.raw_user_meta_data->>'pnw_marketing_opt_in'='true' and u.raw_user_meta_data->>'pnw_marketing_consent_version'='v12.3',false),
 case when c.marketing_enabled and u.created_at>=c.launch_at and u.raw_user_meta_data->>'pnw_marketing_opt_in'='true' then u.email_confirmed_at end,'v12.3')
 on conflict(user_id) do nothing;
 select exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=u.id and s.status in ('active','trialing') and s.current_period_end>now()) into paid;
 trial_end:=coalesce(u.email_confirmed_at,u.created_at)+interval '7 days';
 tier:=case when paid then 'paid' when not c.enabled then 'preview' when u.created_at<c.launch_at then 'legacy' when now()<trial_end then 'trial' else 'free' end;
 return jsonb_build_object('enabled',c.enabled,'tier',tier,'trial_ends_at',trial_end,'marketing_opt_in',coalesce((select p.enabled from public.pnw_marketing_preferences p where p.user_id=u.id),false),'has_billing',exists(select 1 from public.pnw_billing_customers b where b.user_id=u.id));
end $$;
create or replace function public.pnw_set_marketing(p_enabled boolean) returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Authentication required'; end if;
 if p_enabled and not exists(select 1 from public.pnw_membership_config where id and marketing_enabled) then raise exception 'Marketing not active'; end if;
 if p_enabled and not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Confirm email first'; end if;
 insert into public.pnw_marketing_preferences(user_id,enabled,consent_at,withdrawn_at,consent_version)
 values(auth.uid(),p_enabled,case when p_enabled then now() end,case when not p_enabled then now() end,'v12.3')
 on conflict(user_id) do update set enabled=p_enabled,consent_at=case when p_enabled then now() else public.pnw_marketing_preferences.consent_at end,withdrawn_at=case when not p_enabled then now() else null end,consent_version='v12.3';
 return true;
end $$;
create or replace function public.pnw_unsubscribe_marketing(p_token uuid) returns boolean language plpgsql security definer set search_path='' as $$
begin update public.pnw_marketing_preferences set enabled=false,withdrawn_at=now() where unsubscribe_token=p_token; return true; end $$;
create or replace function public.pnw_marketing_recipients(p_limit integer default 15)
returns table(user_id uuid,email text,first_name text,step smallint,unsubscribe_token uuid,postal_address text)
language sql security definer set search_path='' as $$
 with eligible as (
 select u.id,u.email,u.raw_user_meta_data->>'first_name' first_name,p.unsubscribe_token,c.postal_address,
 case when exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=u.id and s.status='active' and s.current_period_end>now()) then 4
 when now()>=u.email_confirmed_at+interval '7 days' then null
 when now()>=u.email_confirmed_at+interval '6 days' then 3
 when now()>=u.email_confirmed_at+interval '3 days' then 2 else 1 end::smallint step
 from auth.users u join public.pnw_marketing_preferences p on p.user_id=u.id
 cross join public.pnw_membership_config c
 where c.id and c.enabled and c.marketing_enabled and length(trim(c.postal_address))>12 and p.enabled and p.consent_at is not null and u.email_confirmed_at is not null and u.email is not null and u.created_at>=c.launch_at)
 select e.id,e.email,e.first_name,e.step,e.unsubscribe_token,e.postal_address from eligible e
 where e.step is not null and not exists(select 1 from public.pnw_marketing_deliveries d where d.user_id=e.id and d.step=e.step) order by e.step desc,e.id limit greatest(0,least(p_limit,15))
$$;
create or replace function public.pnw_claim_marketing(p_user uuid,p_step smallint) returns boolean language plpgsql security definer set search_path='' as $$
declare p public.pnw_marketing_preferences%rowtype; u auth.users%rowtype; c public.pnw_membership_config%rowtype; active boolean; expected smallint;
begin
 select * into p from public.pnw_marketing_preferences where user_id=p_user for update; if not found or not p.enabled or p.consent_at is null then return false; end if;
 select * into c from public.pnw_membership_config where id; if not c.enabled or not c.marketing_enabled or length(trim(c.postal_address))<=12 then return false; end if;
 select * into u from auth.users where id=p_user; if u.email_confirmed_at is null or u.created_at<c.launch_at then return false; end if;
 select exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=p_user and s.status='active' and s.current_period_end>now()) into active;
 expected:=case when active then 4 when now()>=u.email_confirmed_at+interval '7 days' then null when now()>=u.email_confirmed_at+interval '6 days' then 3 when now()>=u.email_confirmed_at+interval '3 days' then 2 else 1 end;
 if expected is distinct from p_step then return false; end if;
 insert into public.pnw_marketing_deliveries(user_id,step) values(p_user,p_step) on conflict do nothing;
 return found;
end $$;
revoke all on function public.pnw_public_membership_config(),public.pnw_membership_status(),public.pnw_set_marketing(boolean),public.pnw_unsubscribe_marketing(uuid),public.pnw_marketing_recipients(integer),public.pnw_claim_marketing(uuid,smallint) from public,anon,authenticated;
grant execute on function public.pnw_public_membership_config() to anon,authenticated;
grant execute on function public.pnw_membership_status(),public.pnw_set_marketing(boolean) to authenticated;
grant execute on function public.pnw_unsubscribe_marketing(uuid) to anon,authenticated;
grant execute on function public.pnw_marketing_recipients(integer),public.pnw_claim_marketing(uuid,smallint) to service_role;
create or replace function public.pnw_record_stripe_subscription(p_id text,p_user uuid,p_status text,p_price text,p_period timestamptz,p_observed timestamptz) returns void language sql security definer set search_path='' as $$
 insert into public.pnw_billing_subscriptions(stripe_subscription_id,user_id,status,price_id,current_period_end,observed_at) values(p_id,p_user,p_status,p_price,p_period,p_observed)
 on conflict(stripe_subscription_id) do update set status=excluded.status,price_id=excluded.price_id,current_period_end=excluded.current_period_end,observed_at=excluded.observed_at
 where public.pnw_billing_subscriptions.observed_at<=excluded.observed_at and public.pnw_billing_subscriptions.user_id=excluded.user_id
$$;
revoke all on function public.pnw_record_stripe_subscription(text,uuid,text,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.pnw_record_stripe_subscription(text,uuid,text,text,timestamptz,timestamptz) to service_role;
commit;
