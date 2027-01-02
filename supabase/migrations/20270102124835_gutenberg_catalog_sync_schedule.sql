select cron.schedule(
  'gutenberg-catalog-sync-daily',
  '17 4 * * *',
  $$select net.http_post(
    url := 'https://qyngnbakqocpjhbmqpfh.supabase.co/functions/v1/gutenberg-catalog-sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json'),
    timeout_milliseconds := 120000
  );$$
) as job_id;
