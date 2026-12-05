alter table public.hope_staff
  drop constraint hope_staff_role_check,
  add constraint hope_staff_role_check
    check (role in ('admin', 'secretary', 'employee', 'developer', 'caseworker', 'publisher', 'finance', 'deputy'));

alter table public.hope_access_grants
  drop constraint hope_access_grants_role_check,
  add constraint hope_access_grants_role_check
    check (role in ('admin', 'secretary', 'employee', 'developer', 'caseworker', 'publisher', 'finance', 'deputy'));

create policy deputy_attendance_read on public.hope_attendance_v14
for select to authenticated using (exists (
  select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
));

create policy deputy_attendance_insert on public.hope_attendance_v14
for insert to authenticated with check (exists (
  select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
));

create policy deputy_attendance_update on public.hope_attendance_v14
for update to authenticated using (exists (
  select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
)) with check (exists (
  select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
));

create policy deputy_orphans_read on public.hope_cases
for select to authenticated using (kind = 'الأيتام' and exists (
  select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
));

create policy deputy_orphans_insert on public.hope_cases
for insert to authenticated with check (
  kind = 'الأيتام' and status = 'pending' and created_by = (select auth.uid()) and exists (
    select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
  )
);

create policy deputy_orphan_photo_read on storage.objects
for select to authenticated using (
  bucket_id = 'hope-private' and exists (
    select 1 from public.hope_staff where user_id = (select auth.uid()) and enabled and role = 'deputy'
  ) and exists (
    select 1 from public.hope_cases
    where kind = 'الأيتام' and photo_path = objects.name
  )
);

create function public.hope_attendance_staff()
returns table (user_id uuid, email text)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.hope_staff s
    where s.user_id = auth.uid() and s.enabled and s.role = 'deputy'
  ) then
    raise exception 'Attendance permission required' using errcode = '42501';
  end if;

  return query
    select s.user_id, u.email::text
    from public.hope_staff s join auth.users u on u.id = s.user_id
    where s.enabled
    order by u.email, s.user_id;
end;
$$;

revoke all on function public.hope_attendance_staff() from public, anon, authenticated;
grant execute on function public.hope_attendance_staff() to authenticated;
