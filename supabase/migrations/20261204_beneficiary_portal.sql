create table public.hope_beneficiary_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  applicant_id uuid references auth.users(id) on delete set null default auth.uid(),
  kind text not null check (kind in ('الأيتام', 'أبناء المفقودين')),
  identity text not null check (identity ~ '^[0-9]{9}$'),
  child_name text not null check (char_length(trim(child_name)) between 3 and 160),
  guardian_name text not null check (char_length(trim(guardian_name)) between 3 and 160),
  phone text not null check (phone ~ '^[+]?[0-9]{7,15}$'),
  decision text not null default 'pending' check (decision in ('pending', 'accepted', 'rejected')),
  unique (applicant_id, identity)
);

alter table public.hope_beneficiary_requests enable row level security;
revoke all on public.hope_beneficiary_requests from public, anon, authenticated;
grant select on public.hope_beneficiary_requests to authenticated;

create policy beneficiary_request_read on public.hope_beneficiary_requests
for select to authenticated using (
  applicant_id = (select auth.uid()) or exists (
    select 1 from public.hope_staff
    where user_id = (select auth.uid()) and enabled and role = 'admin'
  )
);

create function public.hope_submit_beneficiary_request(
  request_kind text, request_identity text, request_child text, request_guardian text, request_phone text
) returns void
language plpgsql security definer set search_path = ''
as $$
declare applicant uuid := auth.uid();
begin
  if applicant is null or not exists (
    select 1 from auth.users where id = applicant and email_confirmed_at is not null
  ) then
    raise exception 'Email confirmation required' using errcode = '42501';
  end if;

  insert into public.hope_beneficiary_requests (applicant_id, kind, identity, child_name, guardian_name, phone)
  values (applicant, request_kind, request_identity, trim(request_child), trim(request_guardian), request_phone);
end;
$$;

create function public.hope_review_beneficiary_request(request_id uuid, accept_request boolean)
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
    insert into public.hope_cases (created_by, kind, identity, data)
    values (reviewer, submission.kind, submission.identity,
      jsonb_build_object('childName', submission.child_name, 'guardianName', submission.guardian_name,
        'phone', submission.phone));
  end if;

  update public.hope_beneficiary_requests set decision = case when accept_request then 'accepted' else 'rejected' end
  where id = request_id;
end;
$$;

revoke all on function public.hope_submit_beneficiary_request(text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.hope_review_beneficiary_request(uuid,boolean) from public, anon, authenticated;
grant execute on function public.hope_submit_beneficiary_request(text,text,text,text,text) to authenticated;
grant execute on function public.hope_review_beneficiary_request(uuid,boolean) to authenticated;
