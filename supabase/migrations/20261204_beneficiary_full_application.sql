alter table public.hope_beneficiary_requests
  add column details jsonb not null default '{}' check (jsonb_typeof(details) = 'object'),
  add column photo_path text unique;

create policy hope_beneficiary_photo_upload on storage.objects
for insert to authenticated with check (
  bucket_id = 'hope-private'
  and name ~ ('^beneficiary/' || (select auth.uid())::text || '/[0-9a-f-]{36}[.](jpg|png|webp)$')
);

create policy hope_beneficiary_photo_read on storage.objects
for select to authenticated using (
  bucket_id = 'hope-private'
  and (storage.foldername(name))[1] = 'beneficiary'
  and (storage.foldername(name))[2] = (select auth.uid())::text
);

create policy hope_beneficiary_photo_cleanup on storage.objects
for delete to authenticated using (
  bucket_id = 'hope-private'
  and (storage.foldername(name))[1] = 'beneficiary'
  and (storage.foldername(name))[2] = (select auth.uid())::text
  and not exists (
    select 1 from public.hope_beneficiary_requests where photo_path = storage.objects.name
  )
);

create function public.hope_submit_full_beneficiary_request(
  request_kind text, request_identity text, request_child text, request_guardian text,
  request_phone text, request_details jsonb, request_photo text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare
  applicant uuid := auth.uid();
  field record;
  max_length integer;
begin
  if applicant is null or not exists (
    select 1 from auth.users where id = applicant and email_confirmed_at is not null
  ) then
    raise exception 'Email confirmation required' using errcode = '42501';
  end if;

  if jsonb_typeof(request_details) is distinct from 'object' then
    raise exception 'Invalid application details' using errcode = '22023';
  end if;

  for field in select key, value from jsonb_each(request_details) loop
    max_length := case field.key
      when 'birthDate' then 10
      when 'gender' then 5
      when 'livingWith' then 120
      when 'fatherName' then 160
      when 'fatherIdentity' then 9
      when 'missingDate' then 10
      when 'fatherDeathDate' then 10
      when 'missingCircumstances' then 160
      when 'motherName' then 160
      when 'motherIdentity' then 9
      when 'guardianIdentity' then 9
      when 'guardianRelationship' then 120
      when 'notes' then 2000
    end;
    if max_length is null or jsonb_typeof(field.value) <> 'string'
       or char_length(field.value #>> '{}') > max_length then
      raise exception 'Invalid application field' using errcode = '22023';
    end if;
    if field.key in ('fatherIdentity','motherIdentity','guardianIdentity')
       and (field.value #>> '{}') !~ '^[0-9]{9}$' then
      raise exception 'Invalid family identity' using errcode = '22023';
    end if;
    if field.key in ('birthDate','missingDate','fatherDeathDate') then
      if (field.value #>> '{}') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
         or (field.value #>> '{}')::date > current_date then
        raise exception 'Invalid application date' using errcode = '22023';
      end if;
    end if;
    if field.key = 'gender' and (field.value #>> '{}') not in ('أنثى','ذكر') then
      raise exception 'Invalid gender' using errcode = '22023';
    end if;
  end loop;

  if request_photo is not null and not exists (
    select 1 from storage.objects
    where bucket_id = 'hope-private' and name = request_photo
      and name ~ ('^beneficiary/' || applicant::text || '/[0-9a-f-]{36}[.](jpg|png|webp)$')
      and metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')
      and (metadata->>'size')::bigint between 1 and 5000000
  ) then
    raise exception 'Invalid application photo' using errcode = '22023';
  end if;

  insert into public.hope_beneficiary_requests
    (applicant_id, kind, identity, child_name, guardian_name, phone, details, photo_path)
  values (applicant, request_kind, request_identity, trim(request_child), trim(request_guardian),
    request_phone, request_details, request_photo);
end;
$$;

revoke all on function public.hope_submit_full_beneficiary_request(text,text,text,text,text,jsonb,text)
from public, anon, authenticated;
grant execute on function public.hope_submit_full_beneficiary_request(text,text,text,text,text,jsonb,text)
to authenticated;

-- Keep the original review endpoint compatible with existing submissions.
create or replace function public.hope_review_beneficiary_request(request_id uuid, accept_request boolean)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  reviewer uuid := auth.uid();
  submission public.hope_beneficiary_requests%rowtype;
begin
  if reviewer is null or not exists (
    select 1 from public.hope_staff where user_id = reviewer and enabled and role = 'admin'
  ) then
    raise exception 'Administrator required' using errcode = '42501';
  end if;

  select * into submission from public.hope_beneficiary_requests
  where id = request_id and decision = 'pending' for update;
  if not found or accept_request is null then
    raise exception 'No pending request' using errcode = 'P0002';
  end if;

  if accept_request then
    insert into public.hope_cases (created_by, kind, identity, data, photo_path)
    values (reviewer, submission.kind, submission.identity,
      submission.details || jsonb_build_object('childName', submission.child_name,
        'guardianName', submission.guardian_name, 'phone', submission.phone), submission.photo_path);
  end if;

  update public.hope_beneficiary_requests set decision = case when accept_request then 'accepted' else 'rejected' end
  where id = request_id;
end;
$$;
