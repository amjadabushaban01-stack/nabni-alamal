create table public.hope_relief_projects (
  id uuid primary key default gen_random_uuid(),
  project_number text not null unique check (char_length(trim(project_number)) between 1 and 60),
  title text not null check (char_length(trim(title)) between 1 and 180),
  category text not null check (category in ('food','water','shelter','cash','other')),
  implemented_on date not null,
  place text not null default '' check (char_length(place) <= 200),
  beneficiaries integer not null default 0 check (beneficiaries >= 0),
  households integer not null default 0 check (households >= 0),
  household_codes text[] not null default '{}' check (cardinality(household_codes) <= 20000),
  currency text not null check (currency in ('ILS','USD','EUR','JOD')),
  funding numeric(13,2) not null default 0 check (funding >= 0),
  expenses numeric(13,2) not null default 0 check (expenses >= 0),
  operations_report text not null default '' check (char_length(operations_report) <= 15000),
  finance_report text not null default '' check (char_length(finance_report) <= 15000),
  donor_summary text not null default '' check (char_length(donor_summary) <= 2500),
  summary_approved boolean not null default false,
  version uuid not null default gen_random_uuid(),
  check (not summary_approved or char_length(trim(donor_summary)) > 0)
);
create index hope_relief_projects_date on public.hope_relief_projects (implemented_on desc, id desc);
alter table public.hope_relief_projects enable row level security;
revoke all on public.hope_relief_projects from public, anon, authenticated;
grant select, insert, update on public.hope_relief_projects to authenticated;
create policy hope_relief_admin on public.hope_relief_projects for all to authenticated
using (exists(select 1 from public.hope_staff where user_id=(select auth.uid()) and enabled and role='admin'))
with check (exists(select 1 from public.hope_staff where user_id=(select auth.uid()) and enabled and role='admin'));
create trigger hope_relief_audit after insert or update on public.hope_relief_projects
for each row execute function public.hope_capture_audit_event();

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('hope-relief-attachments','hope-relief-attachments',false,10485760,
  array['application/pdf','image/jpeg','image/png','image/webp',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document']);
create policy hope_relief_attachment_read on storage.objects for select to authenticated
using (bucket_id='hope-relief-attachments' and exists(
  select 1 from public.hope_relief_projects p where p.id::text=(storage.foldername(name))[1]
));
create policy hope_relief_attachment_upload on storage.objects for insert to authenticated
with check (bucket_id='hope-relief-attachments' and cardinality(storage.foldername(name))=2
  and (storage.foldername(name))[2] in ('administrative','financial')
  and exists(select 1 from public.hope_relief_projects p where p.id::text=(storage.foldername(name))[1])
);

create function public.hope_relief_public_summaries() returns table (
  project_number text, title text, implemented_on date, beneficiaries integer, donor_summary text
)
language sql stable security definer set search_path=''
as $$
  select p.project_number, p.title, p.implemented_on, p.beneficiaries, p.donor_summary
  from public.hope_relief_projects p
  where p.summary_approved
  order by p.implemented_on desc, p.id desc
  limit 100;
$$;
revoke all on function public.hope_relief_public_summaries() from public, anon, authenticated;
grant execute on function public.hope_relief_public_summaries() to anon, authenticated;
