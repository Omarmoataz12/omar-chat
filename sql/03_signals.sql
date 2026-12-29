create table if not exists chat_signals (
  id bigserial primary key,
  call_id uuid not null,
  from_uid uuid not null,
  to_uid uuid not null,
  kind text not null,
  payload jsonb,
  created_at timestamptz not null default now()
);
create index if not exists chat_signals_to_idx on chat_signals(to_uid, id desc);
alter table chat_signals enable row level security;
drop policy if exists chat_signals_select on chat_signals;
create policy chat_signals_select on chat_signals for select to authenticated using (to_uid = auth.uid() or from_uid = auth.uid());
drop policy if exists chat_signals_insert on chat_signals;
create policy chat_signals_insert on chat_signals for insert to authenticated with check (from_uid = auth.uid());
drop policy if exists chat_signals_delete on chat_signals;
create policy chat_signals_delete on chat_signals for delete to authenticated using (from_uid = auth.uid() or to_uid = auth.uid());
do $$ begin begin alter publication supabase_realtime add table chat_signals; exception when duplicate_object then null; end; end $$;
