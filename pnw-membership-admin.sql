-- PNW v12.4 membership administration. Additive; no auth/profile/event changes.
begin;
create table if not exists public.pnw_membership_admins(
 user_id uuid primary key references auth.users(id) on delete cascade,
 granted_at timestamptz not null default now()
);
create table if not exists public.pnw_founding_members(
 user_id uuid primary key references auth.users(id) on delete cascade,
 protected_at timestamptz not null default now()
);
-- Protect all accounts existing at installation, but never grandfather later users on reruns.
create table if not exists public.pnw_founding_snapshot(
 id boolean primary key default true check(id), captured_at timestamptz not null default now()
);
with first_install as (
 insert into public.pnw_founding_snapshot(id) values(true) on conflict do nothing returning captured_at
)
insert into public.pnw_founding_members(user_id)
select u.id from auth.users u cross join first_install f cross join public.pnw_membership_config c
where c.id and u.created_at < coalesce(c.launch_at,f.captured_at)
on conflict do nothing;
create table if not exists public.pnw_complimentary_members(
 email text primary key check(email=lower(trim(email)) and length(email)<=254),
 user_id uuid unique references auth.users(id) on delete cascade,
 first_name text not null default '', last_name text not null default '',
 expires_at timestamptz, revoked_at timestamptz, updated_at timestamptz not null default now()
);
create table if not exists public.pnw_membership_audit(
 id bigint generated always as identity primary key, actor uuid, target_email text not null,
 action text not null, expires_at timestamptz, occurred_at timestamptz not null default now()
);
alter table public.pnw_membership_admins enable row level security;
alter table public.pnw_founding_members enable row level security;
alter table public.pnw_founding_snapshot enable row level security;
alter table public.pnw_complimentary_members enable row level security;
alter table public.pnw_membership_audit enable row level security;
revoke all on public.pnw_membership_admins,public.pnw_founding_members,public.pnw_founding_snapshot,public.pnw_complimentary_members,public.pnw_membership_audit from public,anon,authenticated;
create or replace function public.pnw_is_membership_admin() returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pnw_membership_admins a join auth.users u on u.id=a.user_id where a.user_id=auth.uid() and u.email_confirmed_at is not null)
$$;
create or replace function public.pnw_has_complimentary(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pnw_complimentary_members g join auth.users u on u.id=p_user
 where g.revoked_at is null and (g.expires_at is null or g.expires_at>now()) and
 (g.user_id=u.id or (g.user_id is null and u.email_confirmed_at is not null and g.email=lower(u.email))))
$$;
create or replace function public.pnw_is_founder(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pnw_founding_members where user_id=p_user)
 or exists(select 1 from auth.users u cross join public.pnw_membership_config c where c.id and u.id=p_user and u.created_at<c.launch_at)
$$;
create or replace function public.pnw_effective_tier(p_user uuid) returns text
language sql stable security definer set search_path='' as $$
 select case when public.pnw_is_founder(u.id) then 'legacy'
 when exists(select 1 from public.pnw_membership_admins a where a.user_id=u.id) then 'complimentary'
 when public.pnw_has_complimentary(u.id) then 'complimentary'
 when exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=u.id and s.status in ('active','trialing') and s.current_period_end>now()) then 'paid'
 when not c.enabled then 'preview'
 when now()<coalesce(u.email_confirmed_at,u.created_at)+interval '7 days' then 'trial' else 'free' end
 from auth.users u cross join public.pnw_membership_config c where u.id=p_user and c.id
$$;
create or replace function public.pnw_admin_list_members(p_search text default '',p_offset integer default 0)
returns table(email text,first_name text,last_name text,tier text,confirmed boolean,complimentary_expires_at timestamptz,complimentary_active boolean,billing_status text,registered_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if not public.pnw_is_membership_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 return query with members as (
 select coalesce(u.email,g.email)::text email,
 coalesce(nullif(u.raw_user_meta_data->>'first_name',''),nullif(u.raw_user_meta_data->>'given_name',''),g.first_name,'')::text first_name,
 coalesce(nullif(u.raw_user_meta_data->>'last_name',''),nullif(u.raw_user_meta_data->>'family_name',''),g.last_name,'')::text last_name,
 case when u.id is null then 'pending' else public.pnw_effective_tier(u.id) end tier,
 u.email_confirmed_at is not null confirmed,g.expires_at,
 coalesce(g.revoked_at is null and (g.expires_at is null or g.expires_at>now()) and g.email is not null,false) active,
 coalesce((select s.status from public.pnw_billing_subscriptions s where s.user_id=u.id order by (s.status in ('active','trialing') and s.current_period_end>now()) desc,s.observed_at desc limit 1),'none') billing_status,
 u.created_at
 from auth.users u left join lateral (select * from public.pnw_complimentary_members x where x.user_id=u.id or (x.user_id is null and x.email=lower(u.email)) order by (x.user_id=u.id) desc nulls last limit 1) g on true
 where u.email is not null
 union all
 select g.email,g.first_name,g.last_name,'pending',false,g.expires_at,(g.expires_at is null or g.expires_at>now()),'none',null::timestamptz
 from public.pnw_complimentary_members g where g.user_id is null and g.revoked_at is null and not exists(select 1 from auth.users u where lower(u.email)=g.email)
 )
 select m.email,m.first_name,m.last_name,m.tier,m.confirmed,m.expires_at,m.active,m.billing_status,m.created_at
 from members m where strpos(lower(concat_ws(' ',m.email,m.first_name,m.last_name)),lower(left(coalesce(p_search,''),254)))>0 or coalesce(p_search,'')=''
 order by lower(m.email) offset greatest(coalesce(p_offset,0),0) limit 100;
end $$;
create or replace function public.pnw_admin_set_complimentary(p_email text,p_first text,p_last text,p_expires timestamptz default null,p_revoke boolean default false)
returns text language plpgsql security definer set search_path='' as $$
declare em text:=lower(trim(p_email)); uid uuid; bound uuid; existing_email text;
begin
 if not public.pnw_is_membership_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
 if em is null or length(em)>254 or em !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then raise exception 'Enter a valid email'; end if;
 if not coalesce(p_revoke,false) and p_expires is not null and p_expires<=now() then raise exception 'Expiration must be in the future'; end if;
 select u.id into uid from auth.users u where lower(u.email)=em and u.email_confirmed_at is not null;
 select g.user_id into bound from public.pnw_complimentary_members g where g.email=em for update;
 if bound is not null and uid is not null and bound<>uid then raise exception 'Email belongs to a different account; contact the administrator'; end if;
 if uid is not null then
 select g.email into existing_email from public.pnw_complimentary_members g where g.user_id=uid;
 if existing_email is not null then em:=existing_email; end if;
 end if;
 if coalesce(p_revoke,false) then
 update public.pnw_complimentary_members set revoked_at=now(),updated_at=now() where email=em and revoked_at is null;
 if not found then return 'No complimentary grant to remove'; end if;
 else
 insert into public.pnw_complimentary_members(email,user_id,first_name,last_name,expires_at)
 values(em,uid,left(trim(coalesce(p_first,'')),80),left(trim(coalesce(p_last,'')),80),p_expires)
 on conflict(email) do update set user_id=coalesce(public.pnw_complimentary_members.user_id,excluded.user_id),first_name=excluded.first_name,last_name=excluded.last_name,expires_at=excluded.expires_at,revoked_at=null,updated_at=now();
 end if;
 insert into public.pnw_membership_audit(actor,target_email,action,expires_at) values(auth.uid(),em,case when coalesce(p_revoke,false) then 'revoke complimentary' else 'grant complimentary' end,p_expires);
 return case when coalesce(p_revoke,false) then 'Complimentary grant removed; other membership rights unaffected' when uid is null then 'Reserved for verified registration' else 'Complimentary access saved' end;
end $$;
revoke all on function public.pnw_is_membership_admin(),public.pnw_has_complimentary(uuid),public.pnw_is_founder(uuid),public.pnw_effective_tier(uuid),public.pnw_admin_list_members(text,integer),public.pnw_admin_set_complimentary(text,text,text,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.pnw_is_membership_admin(),public.pnw_admin_list_members(text,integer),public.pnw_admin_set_complimentary(text,text,text,timestamptz,boolean) to authenticated;
create or replace function public.pnw_membership_status() returns jsonb language plpgsql security definer set search_path='' as $$
declare u auth.users%rowtype; c public.pnw_membership_config%rowtype; paid boolean; tier text; trial_end timestamptz;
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
 return jsonb_build_object('enabled',c.enabled,'tier',tier,'is_admin',public.pnw_is_membership_admin(),'trial_ends_at',trial_end,'marketing_opt_in',coalesce((select p.enabled from public.pnw_marketing_preferences p where p.user_id=u.id),false),'has_billing',exists(select 1 from public.pnw_billing_customers b where b.user_id=u.id));
end $$;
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
 where not public.pnw_is_founder(u.id) and not public.pnw_has_complimentary(u.id) and not exists(select 1 from public.pnw_membership_admins a where a.user_id=u.id) and c.id and c.enabled and c.marketing_enabled and length(trim(c.postal_address))>12 and p.enabled and p.consent_at is not null and u.email_confirmed_at is not null and u.email is not null and u.created_at>=c.launch_at)
 select e.id,e.email,e.first_name,e.step,e.unsubscribe_token,e.postal_address from eligible e
 where e.step is not null and not exists(select 1 from public.pnw_marketing_deliveries d where d.user_id=e.id and d.step=e.step) order by e.step desc,e.id limit greatest(0,least(p_limit,15))
$$;
create or replace function public.pnw_claim_marketing(p_user uuid,p_step smallint) returns boolean language plpgsql security definer set search_path='' as $$
declare p public.pnw_marketing_preferences%rowtype; u auth.users%rowtype; c public.pnw_membership_config%rowtype; active boolean; expected smallint;
begin
 if public.pnw_is_founder(p_user) or public.pnw_has_complimentary(p_user) or exists(select 1 from public.pnw_membership_admins a where a.user_id=p_user) then return false; end if;
 select * into p from public.pnw_marketing_preferences where user_id=p_user for update; if not found or not p.enabled or p.consent_at is null then return false; end if;
 select * into c from public.pnw_membership_config where id; if not c.enabled or not c.marketing_enabled or length(trim(c.postal_address))<=12 then return false; end if;
 select * into u from auth.users where id=p_user; if u.email_confirmed_at is null or u.created_at<c.launch_at then return false; end if;
 select exists(select 1 from public.pnw_billing_subscriptions s where s.user_id=p_user and s.status='active' and s.current_period_end>now()) into active;
 expected:=case when active then 4 when now()>=u.email_confirmed_at+interval '7 days' then null when now()>=u.email_confirmed_at+interval '6 days' then 3 when now()>=u.email_confirmed_at+interval '3 days' then 2 else 1 end;
 if expected is distinct from p_step then return false; end if;
 insert into public.pnw_marketing_deliveries(user_id,step) values(p_user,p_step) on conflict do nothing;
 return found;
end $$;
commit;
