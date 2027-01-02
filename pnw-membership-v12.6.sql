-- v12.6 additive rollout; automatic trial opt-in remains disabled until tests pass.
begin;
alter table public.pnw_membership_config add column if not exists auto_trial_enabled boolean not null default false;
alter table public.pnw_membership_config add column if not exists auto_trial_launch_at timestamptz;
alter table public.pnw_billing_subscriptions add column if not exists trial_ends_at timestamptz;
alter table public.pnw_billing_subscriptions add column if not exists cancel_at_period_end boolean not null default false;
create table if not exists public.pnw_trial_notice_deliveries (
 stripe_subscription_id text not null references public.pnw_billing_subscriptions(stripe_subscription_id) on delete cascade,
 step smallint not null check(step between 1 and 3),
 claimed_at timestamptz not null default now(),
 status text not null default 'claimed' check(status in ('claimed','sent','failed')),
 primary key(stripe_subscription_id,step)
);
alter table public.pnw_trial_notice_deliveries enable row level security;
revoke all on public.pnw_trial_notice_deliveries from public,anon,authenticated;
grant select,insert,update on public.pnw_trial_notice_deliveries to service_role;
create or replace function public.pnw_public_membership_config() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('enabled',enabled,'checkout_enabled',checkout_enabled,'auto_trial_enabled',auto_trial_enabled,'marketing_enabled',marketing_enabled,'postal_address',case when marketing_enabled then postal_address else null end) from public.pnw_membership_config where id
$$;
create or replace function public.pnw_effective_tier(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
 select case when public.pnw_is_founder(u.id) then 'legacy'
 when exists(select 1 from public.pnw_membership_admins a where a.user_id=u.id) then 'complimentary'
 when public.pnw_has_complimentary(u.id) then 'complimentary'
 when exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=u.id and (s.status='active' or (s.status='trialing' and s.trial_ends_at is null)) and s.current_period_end>now()) then 'paid'
 when exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=u.id and s.status='trialing' and s.current_period_end>now()) then 'trial'
 when not c.enabled then 'preview'
 when (c.auto_trial_launch_at is null or u.created_at<c.auto_trial_launch_at) and now()<coalesce(u.email_confirmed_at,u.created_at)+interval '7 days' then 'trial' else 'free' end
 from auth.users u cross join public.pnw_membership_config c where u.id=p_user and c.id
$$;
create or replace function public.pnw_membership_status() returns jsonb language plpgsql security definer set search_path='' as $$
declare u auth.users%rowtype; c public.pnw_membership_config%rowtype; paid boolean; tier text; trial_end timestamptz; stripe_trial_end timestamptz; trial_canceling boolean;
begin
 select * into u from auth.users where id=auth.uid(); if not found then raise exception 'Authentication required'; end if;
 select * into c from public.pnw_membership_config where id;
 -- Bind a reservation to a verified account, not a self-reported email.
 if u.email_confirmed_at is not null then
 update public.pnw_complimentary_members g set user_id=u.id,updated_at=now()
 where g.email=lower(u.email) and g.user_id is null and g.revoked_at is null
 and (g.expires_at is null or g.expires_at>now())
 and not exists(select 1 from public.pnw_complimentary_members other where other.user_id=u.id);
 end if;
 -- One-time registration consent import; never overrides explicit withdrawal.
 insert into public.pnw_marketing_preferences(user_id,enabled,consent_at,consent_version)
 values(u.id,coalesce(not public.pnw_is_founder(u.id) and not public.pnw_has_complimentary(u.id) and not public.pnw_is_membership_admin() and c.marketing_enabled and u.email_confirmed_at is not null and u.created_at>=c.launch_at and u.raw_user_meta_data->>'pnw_marketing_opt_in'='true' and u.raw_user_meta_data->>'pnw_marketing_consent_version'='v12.3',false),
 case when c.marketing_enabled and u.created_at>=c.launch_at and u.raw_user_meta_data->>'pnw_marketing_opt_in'='true' then u.email_confirmed_at end,'v12.3')
 on conflict(user_id) do nothing;
 select exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=u.id and s.status in ('active','trialing') and s.current_period_end>now()) into paid;
 trial_end:=coalesce(u.email_confirmed_at,u.created_at)+interval '7 days';
 tier:=public.pnw_effective_tier(u.id);
 select s.trial_ends_at,s.cancel_at_period_end into stripe_trial_end,trial_canceling from public.pnw_billing_subscriptions s where s.user_id=u.id and s.status='trialing' and s.current_period_end>now() and s.trial_ends_at is not null order by s.current_period_end desc limit 1;
 if stripe_trial_end is not null then trial_end:=stripe_trial_end; end if;
 return jsonb_build_object('enabled',c.enabled,'tier',tier,'is_admin',public.pnw_is_membership_admin(),'trial_ends_at',trial_end,'auto_trial',stripe_trial_end is not null,'trial_canceling',coalesce(trial_canceling,false),'marketing_opt_in',coalesce((select p.enabled from public.pnw_marketing_preferences p where p.user_id=u.id),false),'has_billing',exists(select 1 from public.pnw_billing_customers b where b.user_id=u.id));
end $$;

create or replace function public.pnw_record_stripe_subscription_v126(p_id text,p_user uuid,p_status text,p_price text,p_period timestamptz,p_observed timestamptz,p_trial_end timestamptz,p_cancel boolean) returns void language sql security definer set search_path='' as $$
 insert into public.pnw_billing_subscriptions(stripe_subscription_id,user_id,status,price_id,current_period_end,observed_at,trial_ends_at,cancel_at_period_end)
 values(p_id,p_user,p_status,p_price,p_period,p_observed,p_trial_end,coalesce(p_cancel,false))
 on conflict(stripe_subscription_id) do update set status=excluded.status,price_id=excluded.price_id,current_period_end=excluded.current_period_end,observed_at=excluded.observed_at,trial_ends_at=coalesce(excluded.trial_ends_at,public.pnw_billing_subscriptions.trial_ends_at),cancel_at_period_end=excluded.cancel_at_period_end
 where public.pnw_billing_subscriptions.observed_at<=excluded.observed_at and public.pnw_billing_subscriptions.user_id=excluded.user_id
$$;
create or replace function public.pnw_trial_notice_recipients(p_limit integer default 15)
returns table(subscription_id text,email text,first_name text,step smallint,trial_ends_at timestamptz)
language sql security definer set search_path='' as $$
 with eligible as (
 select s.stripe_subscription_id,u.email,u.raw_user_meta_data->>'first_name' first_name,s.trial_ends_at,
 case when s.trial_ends_at<=now()+interval '2 days' then 3 when s.trial_ends_at<=now()+interval '4 days' then 2 else 1 end::smallint step
 from public.pnw_billing_subscriptions s join auth.users u on u.id=s.user_id
 cross join public.pnw_membership_config c
 where c.id and c.enabled and s.status='trialing' and s.trial_ends_at>now() and not s.cancel_at_period_end and u.email_confirmed_at is not null and u.email is not null and not public.pnw_checkout_exempt(u.id))
 select e.stripe_subscription_id,e.email,e.first_name,e.step,e.trial_ends_at from eligible e
 where not exists(select 1 from public.pnw_trial_notice_deliveries d where d.stripe_subscription_id=e.stripe_subscription_id and d.step=e.step)
 order by e.step desc,e.trial_ends_at limit greatest(0,least(p_limit,15))
$$;
create or replace function public.pnw_claim_trial_notice(p_subscription text,p_step smallint) returns boolean language plpgsql security definer set search_path='' as $$
 declare s public.pnw_billing_subscriptions%rowtype; expected smallint;
 begin
 select * into s from public.pnw_billing_subscriptions where stripe_subscription_id=p_subscription for update;
 if not found or s.status<>'trialing' or s.cancel_at_period_end or s.trial_ends_at is null or s.trial_ends_at<=now() or public.pnw_checkout_exempt(s.user_id) then return false; end if;
 expected:=case when s.trial_ends_at<=now()+interval '2 days' then 3 when s.trial_ends_at<=now()+interval '4 days' then 2 else 1 end;
 if expected<>p_step then return false; end if;
 insert into public.pnw_trial_notice_deliveries(stripe_subscription_id,step) values(p_subscription,p_step) on conflict do nothing; return found;
 end $$;
revoke all on function public.pnw_record_stripe_subscription_v126(text,uuid,text,text,timestamptz,timestamptz,timestamptz,boolean),public.pnw_trial_notice_recipients(integer),public.pnw_claim_trial_notice(text,smallint) from public,anon,authenticated;
grant execute on function public.pnw_record_stripe_subscription_v126(text,uuid,text,text,timestamptz,timestamptz,timestamptz,boolean),public.pnw_trial_notice_recipients(integer),public.pnw_claim_trial_notice(text,smallint) to service_role;
commit;
