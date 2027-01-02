-- Additive only. Existing accounts, preferences, subscriptions and watchlist unchanged.
begin;
create table if not exists public.pnw_digest_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  enabled boolean not null default false,
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  updated_at timestamptz not null default now()
);
alter table public.pnw_digest_preferences enable row level security;
revoke all on public.pnw_digest_preferences from anon, authenticated;
grant select (user_id,enabled,updated_at) on public.pnw_digest_preferences to authenticated;
drop policy if exists pnw_digest_own_read on public.pnw_digest_preferences;
create policy pnw_digest_own_read on public.pnw_digest_preferences for select to authenticated using (auth.uid()=user_id);
create table if not exists public.pnw_digest_deliveries (
  user_id uuid not null references auth.users(id) on delete cascade,
  week_start date not null,
  claimed_at timestamptz not null default now(),
  status text not null default 'claimed' check(status in ('claimed','sent','failed')),
  primary key(user_id,week_start)
);
alter table public.pnw_digest_deliveries enable row level security;
revoke all on public.pnw_digest_deliveries from anon, authenticated;
grant all on public.pnw_digest_preferences,public.pnw_digest_deliveries to service_role;

create or replace function public.pnw_set_digest( opted_in boolean )
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if opted_in is null then raise exception 'Explicit preference required'; end if;
 insert into public.pnw_digest_preferences(user_id,enabled)
 values(auth.uid(),opted_in)
 on conflict(user_id) do update set enabled=excluded.enabled,updated_at=now();
 return opted_in;
end; $$;
revoke all on function public.pnw_set_digest(boolean) from public,anon,authenticated;
grant execute on function public.pnw_set_digest(boolean) to authenticated;

create or replace function public.pnw_unsubscribe_digest(token uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.pnw_digest_preferences set enabled=false,updated_at=now()
 where unsubscribe_token=token;
 return true;
end; $$;
revoke all on function public.pnw_unsubscribe_digest(uuid) from public;
grant execute on function public.pnw_unsubscribe_digest(uuid) to anon,authenticated;

-- Worker only. Never expose email addresses, tokens or the preference rows to other users.
create or replace function public.pnw_digest_recipients(p_week date,p_limit integer default 20)
returns table(user_id uuid,email text,unsubscribe_token uuid,preferences jsonb)
language sql security definer set search_path='' as $$
 select u.id,u.email::text,d.unsubscribe_token,jsonb_build_object('enabled_towns',p.enabled_towns,'category_sliders',p.category_sliders,'enabled_feeds',p.enabled_feeds,'min_match',p.min_match,'profile_settings',jsonb_build_object('audiences',p.profile_settings->'audiences'))
 from public.pnw_digest_preferences d
 join auth.users u on u.id=d.user_id
 join public.user_preferences p on p.user_id=u.id
 where d.enabled and u.email_confirmed_at is not null and u.email is not null
 and not exists(select 1 from public.pnw_digest_deliveries l where l.user_id=u.id and l.week_start=p_week)
 order by (select max(l.week_start) from public.pnw_digest_deliveries l where l.user_id=u.id) asc nulls first,d.updated_at,u.id
 limit greatest(0,least(coalesce(p_limit,0),20));
$$;
revoke all on function public.pnw_digest_recipients(date,integer) from public,anon,authenticated;
grant execute on function public.pnw_digest_recipients(date,integer) to service_role;

-- Atomic claim with last-minute consent recheck and an overall weekly limit.
create or replace function public.pnw_claim_digest(p_user uuid,p_week date)
returns boolean language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 perform pg_advisory_xact_lock(120001);
 if (select count(*) from public.pnw_digest_deliveries where week_start=p_week)>=20 then return false; end if;
 if not exists(select 1 from public.pnw_digest_preferences where user_id=p_user and enabled for update) then return false; end if;
 insert into public.pnw_digest_deliveries(user_id,week_start) values(p_user,p_week) on conflict do nothing;
 get diagnostics n=row_count;return n=1;
end; $$;
revoke all on function public.pnw_claim_digest(uuid,date) from public,anon,authenticated;
grant execute on function public.pnw_claim_digest(uuid,date) to service_role;
commit;
