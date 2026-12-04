create extension if not exists pg_cron;
create extension if not exists pg_net;

create function public.hope_run_news_archive(feed text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare key text;
begin
  if feed is null or feed not in ('facebook','site','history') then
    raise exception 'Invalid archive source' using errcode='22023';
  end if;
  select decrypted_secret into strict key from vault.decrypted_secrets where name='hope_news_archive_job_key';
  return net.http_post(
    url := 'https://mdayxgtxannasfmfhnva.supabase.co/functions/v1/hope-news-archive?source='||feed,
    headers := jsonb_build_object('Content-Type','application/json','x-hope-archive-key',key),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;
revoke all on function public.hope_run_news_archive(text) from public, anon, authenticated;

select cron.schedule('hope-news-facebook','*/10 * * * *',$job$select public.hope_run_news_archive('facebook')$job$);
select cron.schedule('hope-news-facebook-history','4,24,44 * * * *',$job$select public.hope_run_news_archive('history')$job$);
select cron.schedule('hope-news-hisham-site','7 * * * *',$job$select public.hope_run_news_archive('site')$job$);
