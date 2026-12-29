-- ===== لمة: ترقية كبيرة — المرحلة 1 =====
-- 1) أعمدة جديدة
alter table chat_profiles add column if not exists avatar_url text;
alter table chat_profiles add column if not exists about text;
alter table chat_profiles add column if not exists updated_at timestamptz not null default now();

alter table chat_threads add column if not exists avatar_url text;
alter table chat_threads add column if not exists about text;

alter table chat_members add column if not exists muted boolean not null default false;
alter table chat_members add column if not exists archived boolean not null default false;
alter table chat_members add column if not exists role text not null default 'member';
alter table chat_members add column if not exists cleared_at timestamptz;

alter table chat_messages add column if not exists kind text not null default 'text';
alter table chat_messages add column if not exists media_url text;
alter table chat_messages add column if not exists media_meta jsonb;
alter table chat_messages add column if not exists reply_to bigint;
alter table chat_messages add column if not exists deleted_at timestamptz;
alter table chat_messages add column if not exists edited_at timestamptz;
alter table chat_messages add column if not exists client_id text;

alter table chat_messages drop constraint if exists chat_messages_body_check;
alter table chat_messages add constraint chat_messages_body_check check (char_length(coalesce(body,'')) <= 4000);
create index if not exists chat_messages_client_idx on chat_messages(thread_id, client_id);

-- 2) الحالات (ستوري)
create table if not exists chat_status (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references chat_profiles(id) on delete cascade,
  kind text not null default 'image',
  media_url text,
  caption text,
  bg text,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours'
);
create index if not exists chat_status_user_idx on chat_status(user_id, created_at desc);

create table if not exists chat_status_views (
  status_id uuid not null references chat_status(id) on delete cascade,
  user_id uuid not null references chat_profiles(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (status_id, user_id)
);

-- 3) سجل المكالمات
create table if not exists chat_calls (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads(id) on delete cascade,
  caller_id uuid not null references chat_profiles(id) on delete cascade,
  kind text not null default 'audio',
  status text not null default 'ringing',
  started_at timestamptz not null default now(),
  answered_at timestamptz,
  ended_at timestamptz
);
create index if not exists chat_calls_thread_idx on chat_calls(thread_id, started_at desc);

-- 4) تفاعلات الرسايل
create table if not exists chat_reactions (
  message_id bigint not null references chat_messages(id) on delete cascade,
  user_id uuid not null references chat_profiles(id) on delete cascade,
  emoji text not null,
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- 5) RLS للجداول الجديدة
alter table chat_status enable row level security;
alter table chat_status_views enable row level security;
alter table chat_calls enable row level security;
alter table chat_reactions enable row level security;

drop policy if exists chat_status_select on chat_status;
create policy chat_status_select on chat_status for select to authenticated using (true);
drop policy if exists chat_status_insert on chat_status;
create policy chat_status_insert on chat_status for insert to authenticated with check (user_id = auth.uid());
drop policy if exists chat_status_delete on chat_status;
create policy chat_status_delete on chat_status for delete to authenticated using (user_id = auth.uid() or chat_is_admin());

drop policy if exists chat_status_views_select on chat_status_views;
create policy chat_status_views_select on chat_status_views for select to authenticated using (true);
drop policy if exists chat_status_views_insert on chat_status_views;
create policy chat_status_views_insert on chat_status_views for insert to authenticated with check (user_id = auth.uid());

drop policy if exists chat_calls_select on chat_calls;
create policy chat_calls_select on chat_calls for select to authenticated using (chat_is_member(thread_id));
drop policy if exists chat_calls_insert on chat_calls;
create policy chat_calls_insert on chat_calls for insert to authenticated with check (chat_is_member(thread_id) and caller_id = auth.uid());
drop policy if exists chat_calls_update on chat_calls;
create policy chat_calls_update on chat_calls for update to authenticated using (chat_is_member(thread_id));

drop policy if exists chat_reactions_select on chat_reactions;
create policy chat_reactions_select on chat_reactions for select to authenticated
  using (exists (select 1 from chat_messages m where m.id = message_id and chat_is_member(m.thread_id)));
drop policy if exists chat_reactions_write on chat_reactions;
create policy chat_reactions_write on chat_reactions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists chat_reactions_delete on chat_reactions;
create policy chat_reactions_delete on chat_reactions for delete to authenticated using (user_id = auth.uid());

-- 6) تشديد سياسة إدخال الرسايل
drop policy if exists chat_messages_insert on chat_messages;
create policy chat_messages_insert on chat_messages for insert to authenticated
  with check (sender_id = auth.uid() and chat_is_member(thread_id));

-- 7) الريل تايم
do $$
begin
  begin alter publication supabase_realtime add table chat_profiles; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table chat_status; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table chat_calls; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table chat_reactions; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table chat_status_views; exception when duplicate_object then null; end;
end $$;

-- 8) ستوريج الميديا
insert into storage.buckets (id, name, public, file_size_limit)
values ('chat-media','chat-media', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

drop policy if exists chat_media_read on storage.objects;
create policy chat_media_read on storage.objects for select to authenticated using (bucket_id = 'chat-media');
drop policy if exists chat_media_write on storage.objects;
create policy chat_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists chat_media_update on storage.objects;
create policy chat_media_update on storage.objects for update to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists chat_media_delete on storage.objects;
create policy chat_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[1] = auth.uid()::text);
