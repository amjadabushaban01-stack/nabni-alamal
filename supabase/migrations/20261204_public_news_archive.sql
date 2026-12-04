create table public.hope_public_news_archive (
  id text primary key check (id ~ '^(site|facebook)_[0-9]+(_[0-9]+)?$'),
  source text not null check (source in ('site','facebook')),
  published_at timestamptz not null,
  source_url text not null,
  title text not null,
  body text not null,
  media jsonb not null default '[]' check (jsonb_typeof(media)='array'),
  media_pending boolean not null default false
);
create index hope_public_news_archive_recent on public.hope_public_news_archive(published_at desc,id);
alter table public.hope_public_news_archive enable row level security;
revoke all on public.hope_public_news_archive from public, anon, authenticated;
grant select on public.hope_public_news_archive to anon, authenticated;
grant select, insert, update on public.hope_public_news_archive to service_role;
create policy hope_public_news_read on public.hope_public_news_archive for select to anon,authenticated using (true);

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('hope-news-archive','hope-news-archive',true,40000000,
  array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm']);

select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'hope_news_archive_job_key');

create function public.hope_archive_key_valid(candidate text) returns boolean
language sql security definer stable set search_path = ''
as $$
 select coalesce(length(candidate)=64 and exists(
   select 1 from vault.decrypted_secrets
   where name='hope_news_archive_job_key'
     and extensions.digest(decrypted_secret,'sha256')=extensions.digest(candidate,'sha256')
 ),false);
$$;
revoke all on function public.hope_archive_key_valid(text) from public, anon, authenticated;
grant execute on function public.hope_archive_key_valid(text) to anon,service_role;

create function public.hope_news_storage_usage() returns bigint
language sql security definer stable set search_path = ''
as $$
  select coalesce(sum(case when metadata->>'size' ~ '^[0-9]{1,12}$'
    then (metadata->>'size')::bigint else 0 end),0)::bigint
  from storage.objects;
$$;
revoke all on function public.hope_news_storage_usage() from public, anon, authenticated;
grant execute on function public.hope_news_storage_usage() to service_role;

create table public.hope_news_archive_progress (
  source text primary key,
  cursor text,
  completed boolean not null default false
);
alter table public.hope_news_archive_progress enable row level security;
revoke all on public.hope_news_archive_progress from public, anon, authenticated;
grant select, insert, update on public.hope_news_archive_progress to service_role;
