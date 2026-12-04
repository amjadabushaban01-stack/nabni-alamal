select cron.schedule('hope-news-facebook', '* * * * *', $job$select public.hope_run_news_archive('facebook')$job$);
