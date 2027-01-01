-- Private per-user Marginalia records and preferences.
create table if not exists public.marginalia_records (
  user_id uuid not null references auth.users(id) on delete cascade,
  collection text not null check (collection in (
    'books','marks','quotes','pages','boards','poems','sessions','events',
    'parked','earned','recommendations','appointments','chats','_prefs'
  )),
  record_id text not null,
  payload jsonb,
  updated_at bigint not null,
  deleted boolean not null default false,
  primary key (user_id, collection, record_id)
);
create index if not exists marginalia_records_user_updated_idx
  on public.marginalia_records (user_id, updated_at);
alter table public.marginalia_records enable row level security;
revoke all on table public.marginalia_records from anon, public;
grant select, insert, update, delete on table public.marginalia_records to authenticated;

create policy "Users read their own Marginalia records"
  on public.marginalia_records for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users insert their own Marginalia records"
  on public.marginalia_records for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users update their own Marginalia records"
  on public.marginalia_records for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users delete their own Marginalia records"
  on public.marginalia_records for delete to authenticated
  using ((select auth.uid()) = user_id);
