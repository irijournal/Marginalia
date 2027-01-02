select cron.unschedule(jobid) from cron.job where jobname = 'gutenberg-catalog-sync-weekly';
select cron.schedule(
  'gutenberg-catalog-sync-weekly',
  '17 4 * * 1',
  $$select net.http_post(
    url := 'https://qyngnbakqocpjhbmqpfh.supabase.co/functions/v1/gutenberg-catalog-sync',
    body := '{}'::jsonb,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-gutenberg-sync-token',
      (select decrypted_secret from vault.decrypted_secrets where name = 'gutenberg_catalog_sync_token')
    ),
    timeout_milliseconds := 120000
  );$$
) as job_id;
