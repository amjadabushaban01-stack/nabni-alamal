create function public.hope_export_site_backup() returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  data jsonb;
  files jsonb;
  file_bytes bigint;
begin
  if not exists (
    select 1 from public.hope_staff
    where user_id = auth.uid() and enabled and role = 'admin'
  ) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select coalesce(sum(case when metadata->>'size' ~ '^[0-9]{1,12}$'
    then (metadata->>'size')::bigint else 5000000 end),0),
    coalesce(jsonb_agg(jsonb_build_object('path', name) order by name), '[]'::jsonb)
  into file_bytes, files
  from storage.objects
  where bucket_id = 'hope-private';
  if file_bytes > 40000000 then
    raise exception 'Backup exceeds browser limit' using errcode = '54000';
  end if;

  data := jsonb_build_object(
    'hope_access_grants', (select coalesce(jsonb_agg(t), '[]') from public.hope_access_grants t),
    'hope_staff', (select coalesce(jsonb_agg(t), '[]') from public.hope_staff t),
    'hope_beneficiary_requests', (select coalesce(jsonb_agg(t), '[]') from public.hope_beneficiary_requests t),
    'hope_cases', (select coalesce(jsonb_agg(t), '[]') from public.hope_cases t),
    'hope_camps_v14', (select coalesce(jsonb_agg(t), '[]') from public.hope_camps_v14 t),
    'hope_attendance_v14', (select coalesce(jsonb_agg(t), '[]') from public.hope_attendance_v14 t),
    'hope_diaries_v14', (select coalesce(jsonb_agg(t), '[]') from public.hope_diaries_v14 t),
    'hope_payroll_v14', (select coalesce(jsonb_agg(t), '[]') from public.hope_payroll_v14 t),
    'hope_deliveries_v14', (select coalesce(jsonb_agg(t), '[]') from public.hope_deliveries_v14 t),
    'hope_workspaces', (select coalesce(jsonb_agg(t), '[]') from public.hope_workspaces t),
    'hope_audit_events', (select coalesce(jsonb_agg(t), '[]') from public.hope_audit_events t)
  );
  if octet_length(data::text) > 15000000 then
    raise exception 'Backup exceeds browser limit' using errcode = '54000';
  end if;

  return jsonb_build_object('format', 'hope-site-backup-v1', 'created_at', now(),
    'tables', data, 'files', files);
end;
$$;
revoke all on function public.hope_export_site_backup() from public, anon, authenticated;
grant execute on function public.hope_export_site_backup() to authenticated;
