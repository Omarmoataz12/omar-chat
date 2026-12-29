-- ===== لمة: الدوال =====
drop function if exists public.chat_overview();

create or replace function public.chat_overview()
returns jsonb language sql stable security definer set search_path = public as $$
  with mine as (select m.thread_id, m.last_read_at, m.muted, m.archived, m.cleared_at
                from chat_members m where m.user_id = auth.uid())
  select coalesce(jsonb_agg(row_to_json(o) order by o.sort_at desc), '[]'::jsonb) from (
    select t.id as thread_id, t.kind, t.name, t.avatar_url, t.created_at,
      (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'phone', p.phone,
              'last_read', m.last_read_at, 'avatar', p.avatar_url, 'last_seen', p.last_seen) order by p.name)
         from chat_members m join chat_profiles p on p.id = m.user_id where m.thread_id = t.id) as members,
      lm.body as last_body, lm.created_at as last_at, lm.sender_id as last_sender, lm.kind as last_kind,
      (select count(*) from chat_messages x
         where x.thread_id = t.id and x.sender_id <> auth.uid()
           and x.created_at > coalesce(mine.last_read_at, to_timestamp(0))
           and (mine.cleared_at is null or x.created_at > mine.cleared_at)) as unread,
      (select min(m2.last_read_at) from chat_members m2 where m2.thread_id = t.id and m2.user_id <> auth.uid()) as other_last_read,
      mine.muted, mine.archived, mine.cleared_at,
      (select min(p2.last_seen) from chat_members m3 join chat_profiles p2 on p2.id = m3.user_id
         where m3.thread_id = t.id and m3.user_id <> auth.uid()) as other_seen,
      coalesce(lm.created_at, t.created_at) as sort_at
    from chat_threads t
    join mine on mine.thread_id = t.id
    left join lateral (select body, created_at, sender_id, kind from chat_messages x
                       where x.thread_id = t.id order by id desc limit 1) lm on true
  ) o;
$$;

create or replace function public.chat_thread_messages(p_thread uuid, p_limit int default 300)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; v_cleared timestamptz;
begin
  if not public.chat_is_member(p_thread) then raise exception 'مش عضو في المحادثة'; end if;
  select cleared_at into v_cleared from chat_members where thread_id = p_thread and user_id = auth.uid();
  select coalesce(jsonb_agg(row_to_json(m) order by m.id), '[]'::jsonb) into v from (
    select id, thread_id, sender_id, body, kind, media_url, media_meta, reply_to, deleted_at, edited_at, created_at, client_id
    from chat_messages
    where thread_id = p_thread and (v_cleared is null or created_at > v_cleared)
    order by id desc limit greatest(1, least(p_limit, 500))
  ) m;
  return v;
end $$;

create or replace function public.chat_send(p_thread uuid, p_body text default '', p_kind text default 'text',
  p_media text default null, p_meta jsonb default null, p_reply bigint default null, p_client text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_me uuid := auth.uid(); v_row chat_messages;
begin
  if v_me is null then raise exception 'مش مسجل'; end if;
  if not public.chat_is_member(p_thread) then raise exception 'مش عضو في المحادثة'; end if;
  if p_client is not null then
    select * into v_row from chat_messages where thread_id = p_thread and client_id = p_client and sender_id = v_me limit 1;
    if v_row.id is not null then return to_jsonb(v_row); end if;
  end if;
  if p_reply is not null and not exists (select 1 from chat_messages where id = p_reply and thread_id = p_thread) then
    p_reply := null;
  end if;
  insert into chat_messages (thread_id, sender_id, body, kind, media_url, media_meta, reply_to, client_id)
  values (p_thread, v_me, coalesce(p_body, ''), coalesce(p_kind, 'text'), p_media, p_meta, p_reply, p_client)
  returning * into v_row;
  update chat_members set last_read_at = now() where thread_id = p_thread and user_id = v_me;
  return to_jsonb(v_row);
end $$;

create or replace function public.chat_delete_message(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  update chat_messages set deleted_at = now(), body = '', media_url = null, media_meta = null
   where id = p_id and (sender_id = auth.uid() or public.chat_is_admin())
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

create or replace function public.chat_react(p_id bigint, p_emoji text)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_thread uuid;
begin
  select thread_id into v_thread from chat_messages where id = p_id;
  if v_thread is null or not public.chat_is_member(v_thread) then raise exception 'مش عضو'; end if;
  insert into chat_reactions (message_id, user_id, emoji) values (p_id, auth.uid(), p_emoji)
  on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
  return true;
end $$;

create or replace function public.chat_unreact(p_id bigint)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  delete from chat_reactions where message_id = p_id and user_id = auth.uid();
  return true;
end $$;

create or replace function public.chat_set_flags(p_thread uuid, p_muted boolean default null, p_archived boolean default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update chat_members set muted = coalesce(p_muted, muted), archived = coalesce(p_archived, archived)
   where thread_id = p_thread and user_id = auth.uid();
  return true;
end $$;

create or replace function public.chat_clear_chat(p_thread uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update chat_members set cleared_at = now() where thread_id = p_thread and user_id = auth.uid();
  return true;
end $$;

create or replace function public.chat_update_profile(p_name text default null, p_about text default null, p_avatar text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if auth.uid() is null then raise exception 'مش مسجل'; end if;
  update chat_profiles set
    name = coalesce(nullif(trim(p_name), ''), name),
    about = coalesce(p_about, about),
    avatar_url = coalesce(p_avatar, avatar_url),
    updated_at = now()
  where id = auth.uid();
  select to_jsonb(p) into v from chat_profiles p where p.id = auth.uid();
  return v;
end $$;

create or replace function public.chat_delete_account()
returns boolean language plpgsql security definer set search_path = public as $$
declare v uuid := auth.uid();
begin
  if v is null then raise exception 'مش مسجل'; end if;
  delete from chat_profiles where id = v;
  delete from auth.users where id = v;
  return true;
end $$;

create or replace function public.chat_set_group(p_thread uuid, p_name text default null, p_avatar text default null)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if not public.chat_is_member(p_thread) then raise exception 'مش عضو'; end if;
  update chat_threads set name = coalesce(nullif(trim(p_name), ''), name), avatar_url = coalesce(p_avatar, avatar_url)
   where id = p_thread and kind = 'group';
  return true;
end $$;

create or replace function public.chat_thread_info(p_thread uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not public.chat_is_member(p_thread) then raise exception 'مش عضو'; end if;
  select jsonb_build_object(
    'thread', (select to_jsonb(t) from chat_threads t where t.id = p_thread),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'phone', p.phone,
                 'avatar', p.avatar_url, 'about', p.about, 'last_seen', p.last_seen, 'is_admin', p.is_admin)), '[]'::jsonb)
                from chat_members m join chat_profiles p on p.id = m.user_id where m.thread_id = p_thread)
  ) into v;
  return v;
end $$;

-- ===== الحالات =====
create or replace function public.chat_status_post(p_kind text, p_media text default null, p_caption text default null, p_bg text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v chat_status;
begin
  if auth.uid() is null then raise exception 'مش مسجل'; end if;
  insert into chat_status (user_id, kind, media_url, caption, bg)
  values (auth.uid(), coalesce(p_kind,'image'), p_media, p_caption, p_bg) returning * into v;
  return to_jsonb(v);
end $$;

create or replace function public.chat_status_feed()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(to_jsonb(o) order by o.is_me desc, o.last_at desc), '[]'::jsonb) from (
    select p.id as user_id, p.name, p.avatar_url,
      (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'kind', s.kind, 'media', s.media_url,
              'caption', s.caption, 'bg', s.bg, 'created_at', s.created_at,
              'views', (select count(*) from chat_status_views v where v.status_id = s.id),
              'seen', exists (select 1 from chat_status_views v where v.status_id = s.id and v.user_id = auth.uid()))
             order by s.created_at), '[]'::jsonb)
         from chat_status s where s.user_id = p.id and s.expires_at > now()) as items,
      (select max(s.created_at) from chat_status s where s.user_id = p.id and s.expires_at > now()) as last_at,
      (select count(*) from chat_status s where s.user_id = p.id and s.expires_at > now()
         and not exists (select 1 from chat_status_views v where v.status_id = s.id and v.user_id = auth.uid())) as unseen,
      (p.id = auth.uid()) as is_me
    from chat_profiles p
    where exists (select 1 from chat_status s where s.user_id = p.id and s.expires_at > now())
  ) o;
$$;

create or replace function public.chat_status_view(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  insert into chat_status_views (status_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  return true;
end $$;

create or replace function public.chat_status_viewers(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb;
begin
  if not exists (select 1 from chat_status where id = p_id and user_id = auth.uid()) then
    raise exception 'مش حالتك';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'avatar', p.avatar_url, 'at', v.viewed_at) order by v.viewed_at desc), '[]'::jsonb)
    into v from chat_status_views v join chat_profiles p on p.id = v.user_id where v.status_id = p_id;
  return v;
end $$;

-- ===== المكالمات =====
create or replace function public.chat_call_start(p_thread uuid, p_kind text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v uuid;
begin
  if not public.chat_is_member(p_thread) then raise exception 'مش عضو'; end if;
  insert into chat_calls (thread_id, caller_id, kind, status) values (p_thread, auth.uid(), coalesce(p_kind,'audio'), 'ringing')
  returning id into v;
  return v;
end $$;

create or replace function public.chat_call_update(p_id uuid, p_status text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  update chat_calls set status = p_status,
    answered_at = case when p_status = 'answered' and answered_at is null then now() else answered_at end,
    ended_at = case when p_status in ('ended','declined','missed') then now() else ended_at end
   where id = p_id and chat_is_member(thread_id);
  return true;
end $$;
