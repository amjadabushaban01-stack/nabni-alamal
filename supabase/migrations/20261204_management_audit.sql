create table public.hope_audit_events (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  source_table text not null,
  record_id uuid,
  action text not null check (action in ('insert','update','delete','approve','reject','archive','refer'))
);

alter table public.hope_audit_events enable row level security;
revoke all on public.hope_audit_events from public, anon, authenticated;
grant select on public.hope_audit_events to authenticated;

create policy hope_audit_admin_read on public.hope_audit_events
for select to authenticated using (exists (
  select 1 from public.hope_staff
  where user_id = (select auth.uid()) and enabled and role = 'admin'
));

create function public.hope_capture_audit_event() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  row_data jsonb;
  event_action text := lower(tg_op);
begin
  if tg_op = 'DELETE' then row_data := to_jsonb(old);
  else row_data := to_jsonb(new);
  end if;
  if tg_op = 'UPDATE' then
    if new is not distinct from old then return null; end if;
    if tg_table_name = 'hope_beneficiary_requests' and row_data->>'decision' is distinct from to_jsonb(old)->>'decision' then
      event_action := case row_data->>'decision' when 'accepted' then 'refer' when 'rejected' then 'reject' else event_action end;
    elsif tg_table_name = 'hope_cases' and row_data->>'status' is distinct from to_jsonb(old)->>'status' then
      event_action := case row_data->>'status' when 'approved' then 'approve' when 'archived' then 'archive' when 'rejected' then 'reject' else event_action end;
    end if;
  end if;
  insert into public.hope_audit_events(actor_id, source_table, record_id, action)
  values (auth.uid(), tg_table_name, coalesce(row_data->>'id',row_data->>'user_id')::uuid, event_action);
  return null;
end;
$$;
revoke all on function public.hope_capture_audit_event() from public, anon, authenticated;

do $$
declare target text;
begin
  foreach target in array array['hope_cases','hope_beneficiary_requests','hope_staff','hope_access_grants',
    'hope_camps_v14','hope_attendance_v14','hope_diaries_v14','hope_payroll_v14','hope_deliveries_v14','hope_workspaces']
  loop
    execute format('create trigger hope_record_audit after insert or update or delete on public.%I for each row execute function public.hope_capture_audit_event()',target);
  end loop;
end;
$$;

create function public.hope_management_summary(start_date date, end_date date) returns jsonb
language plpgsql stable security invoker set search_path = ''
as $$
begin
  if not exists (select 1 from public.hope_staff where user_id=auth.uid() and enabled and role='admin') then
    raise exception 'Administrator required' using errcode='42501';
  end if;
  if start_date is null or end_date is null or start_date > end_date then raise exception 'Invalid date range' using errcode='22023'; end if;
  return jsonb_build_object(
    'camps', (select count(*) from public.hope_camps_v14),
    'households', (select coalesce(sum(household_count),0) from public.hope_camps_v14),
    'staff', (select count(*) from public.hope_staff where enabled),
    'new_requests', (select count(*) from public.hope_beneficiary_requests
        where created_at >= start_date::timestamp at time zone 'Asia/Gaza'
          and created_at < (end_date + 1)::timestamp at time zone 'Asia/Gaza'),
    'pending_requests', (select count(*) from public.hope_beneficiary_requests where decision='pending'),
    'deliveries', (select count(*) from public.hope_deliveries_v14 where delivered_on between start_date and end_date),
    'attendance', (select coalesce(jsonb_object_agg(status,total),'{}'::jsonb) from
        (select status,count(*) total from public.hope_attendance_v14 where work_date between start_date and end_date group by status) a)
  );
end;
$$;
revoke all on function public.hope_management_summary(date,date) from public, anon, authenticated;
grant execute on function public.hope_management_summary(date,date) to authenticated;
