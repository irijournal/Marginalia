drop function if exists public.begin_gutenberg_catalog_sync();
create or replace function public.begin_gutenberg_catalog_sync(p_token text)
returns text
language plpgsql
security definer
set search_path = public, vault, pg_temp
as $$
declare expected_token text;
begin
  select decrypted_secret into expected_token
    from vault.decrypted_secrets
   where name = 'gutenberg_catalog_sync_token';
  if expected_token is null or p_token is distinct from expected_token then
    return 'unauthorized';
  end if;
  update public.gutenberg_catalog_state
     set status = 'syncing', started_at = now(), error_message = null
   where singleton = true
     and (status <> 'syncing' or started_at < now() - interval '30 minutes')
     and (started_at is null or started_at < now() - interval '20 hours');
  if found then return 'started'; end if;
  return 'rate_limited';
end;
$$;
revoke all on function public.begin_gutenberg_catalog_sync(text) from public, anon, authenticated;
grant execute on function public.begin_gutenberg_catalog_sync(text) to service_role;
