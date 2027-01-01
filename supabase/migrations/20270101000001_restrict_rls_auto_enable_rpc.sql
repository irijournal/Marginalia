-- The function is an existing DDL event-trigger helper, not a client RPC.
-- Keep the event trigger installed while preventing anon/authenticated RPC execution.
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
