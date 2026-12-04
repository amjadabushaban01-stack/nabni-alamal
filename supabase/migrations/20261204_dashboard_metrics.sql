create table public.hope_site_views_daily (
  view_date date primary key,
  total bigint not null check (total >= 0)
);
alter table public.hope_site_views_daily enable row level security;
revoke all on public.hope_site_views_daily from public, anon, authenticated;

create function public.hope_record_site_view() returns void
language sql security definer set search_path = ''
as $$
  insert into public.hope_site_views_daily(view_date, total)
  values ((now() at time zone 'Asia/Gaza')::date, 1)
  on conflict (view_date) do update
  set total = public.hope_site_views_daily.total + 1;
$$;
revoke all on function public.hope_record_site_view() from public, anon, authenticated;
grant execute on function public.hope_record_site_view() to anon, authenticated;

create function public.hope_impact_dashboard(days integer) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Gaza')::date;
  first_day date;
  timeline jsonb;
  views bigint;
  responses bigint;
begin
  if not exists (select 1 from public.hope_staff
    where user_id = auth.uid() and enabled and role = 'admin') then
    raise exception 'Administrator required' using errcode = '42501';
  end if;
  if days is null or days not in (7,14,30) then
    raise exception 'Invalid period' using errcode = '22023';
  end if;
  first_day := today - (days - 1);

  with dates as (
    select first_day + i as day from generate_series(0, days - 1) i
  ), answers as (
    select (occurred_at at time zone 'Asia/Gaza')::date as day, count(*) as total
    from public.hope_audit_events
    where source_table = 'hope_beneficiary_requests' and action in ('refer','reject')
      and occurred_at >= first_day::timestamp at time zone 'Asia/Gaza'
      and occurred_at < (today + 1)::timestamp at time zone 'Asia/Gaza'
    group by 1
  ), rollup as (
    select d.day, coalesce(v.total,0) as views, coalesce(a.total,0) as responses
    from dates d left join public.hope_site_views_daily v on v.view_date=d.day
    left join answers a on a.day=d.day
  )
  select jsonb_agg(to_jsonb(rollup) order by day), sum(rollup.views), sum(rollup.responses)
  into timeline, views, responses from rollup;

  return jsonb_build_object(
    'timeline',timeline,'views',views,'responses',responses,
    'households',(select coalesce(sum(household_count),0) from public.hope_camps_v14),
    'orphans',(select count(*) from public.hope_cases where kind='الأيتام'),
    'missing',(select count(*) from public.hope_cases where kind='أبناء المفقودين'),
    'pending',(select count(*) from public.hope_beneficiary_requests where decision='pending')
  );
end;
$$;
revoke all on function public.hope_impact_dashboard(integer) from public, anon, authenticated;
grant execute on function public.hope_impact_dashboard(integer) to authenticated;
