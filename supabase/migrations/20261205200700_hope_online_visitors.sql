create table public.hope_online_visitors (
  visitor_id uuid primary key,
  last_seen_at timestamptz not null
);

alter table public.hope_online_visitors enable row level security;
revoke all on public.hope_online_visitors from public, anon, authenticated;
create index hope_online_visitors_last_seen_idx on public.hope_online_visitors(last_seen_at);

create function public.hope_visitor_heartbeat(visitor_id uuid) returns void
language sql security definer set search_path = ''
as $$
  insert into public.hope_online_visitors as visitors (visitor_id, last_seen_at)
  values ($1, statement_timestamp())
  on conflict on constraint hope_online_visitors_pkey do update
  set last_seen_at = excluded.last_seen_at
  where visitors.last_seen_at <= excluded.last_seen_at - interval '20 seconds';
$$;

revoke all on function public.hope_visitor_heartbeat(uuid) from public, anon, authenticated;
grant execute on function public.hope_visitor_heartbeat(uuid) to anon, authenticated;

create function public.hope_online_visitor_count() returns bigint
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.hope_staff
    where user_id = auth.uid() and enabled and role = 'admin'
  ) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  return (
    select count(*) from public.hope_online_visitors
    where last_seen_at >= statement_timestamp() - interval '2 minutes'
  );
end;
$$;

revoke all on function public.hope_online_visitor_count() from public, anon, authenticated;
grant execute on function public.hope_online_visitor_count() to authenticated;

select cron.schedule('hope-prune-online-visitors', '*/5 * * * *', $job$
  delete from public.hope_online_visitors
  where last_seen_at < statement_timestamp() - interval '5 minutes'
$job$);
