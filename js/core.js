/* لمة — النواة: الإعداد، الدخول، البيانات، الريل تايم */
(function () {
  'use strict';
  const LM = window.LM = {};
  const cfg = window.APP_CONFIG || {};
  const sb = LM.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'lamma-auth' },
    realtime: { params: { eventsPerSecond: 20 } }
  });

  /* ---------- helpers ---------- */
  const $ = LM.$ = (id) => document.getElementById(id);
  LM.el = function (tag, cls, html) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };
  LM.esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  LM.icon = (name, cls) => '<svg class="' + (cls || '') + '"><use href="#i-' + name + '"/></svg>';
  LM.initials = (name) => (String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('') || '?').toUpperCase();

  LM.toast = function (text, ms) {
    const t = $('toast'); if (!t) return;
    t.textContent = text; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, ms || 2600);
  };
  LM.timeOf = function (ts) {
    const d = new Date(ts), now = new Date();
    const hm = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return hm;
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'امبارح ' + hm;
    return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit' }) + ' ' + hm;
  };
  LM.dayLabel = function (ts) {
    const d = new Date(ts), now = new Date();
    if (d.toDateString() === now.toDateString()) return 'النهاردة';
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'امبارح';
    return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  };
  LM.ago = function (ts) {
    if (!ts) return 'من فترة';
    const s = Math.floor((Date.now() - new Date(ts).getTime()) / 1000);
    if (s < 60) return 'دلوقتي';
    if (s < 3600) return 'قبل ' + Math.floor(s / 60) + ' دقيقة';
    if (s < 86400) return 'قبل ' + Math.floor(s / 3600) + ' ساعة';
    if (s < 604800) return 'قبل ' + Math.floor(s / 86400) + ' يوم';
    return new Date(ts).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  };
  LM.mmss = function (sec) {
    sec = Math.max(0, Math.round(Number(sec) || 0));
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + String(s).padStart(2, '0');
  };
  LM.cleanPhone = (p) => String(p || '').replace(/[^\d+]/g, '');
  LM.emailFor = (phone) => 'p' + String(phone).replace(/\D/g, '') + '@omarchat.app';

  /* ---------- state ---------- */
  const S = LM.state = {
    me: null,
    profiles: [],
    threads: [],
    threadId: null,
    messages: [],
    reactions: {},        // message_id -> [{user_id, emoji}]
    presence: {},         // user_id -> last presence ts
    typing: {},           // thread_id -> {name, ts}
    reply: null,
    view: 'chats',
    unread: 0,
    dbChannel: null,
    presenceChannel: null,
    typeChannel: null,
    pollTimer: null,
    typingTimer: null,
    lastTypingSent: 0,
    booted: false
  };
  LM.thread = (id) => S.threads.find((t) => t.thread_id === (id || S.threadId));
  LM.profile = (id) => S.profiles.find((p) => p.id === id) || { id: id, name: '', phone: '', avatar: null };

  LM.title = function (t) {
    if (!t) return 'لمة';
    if (t.kind === 'group') return t.name || 'جروب';
    const other = (t.members || []).find((m) => m.id !== (S.me && S.me.id));
    return other ? other.name : 'محادثة';
  };
  LM.other = function (t) {
    if (!t || t.kind === 'group') return null;
    return (t.members || []).find((m) => m.id !== (S.me && S.me.id)) || null;
  };

  /* ---------- api ---------- */
  const api = LM.api = {};

  api.loadProfiles = async function () {
    const { data } = await sb.from('chat_profiles').select('id,name,phone,avatar_url,about,is_admin,last_seen');
    S.profiles = (data || []).map((p) => ({ id: p.id, name: p.name, phone: p.phone, avatar: p.avatar_url, about: p.about, is_admin: p.is_admin, last_seen: p.last_seen }));
    return S.profiles;
  };

  api.loadThreads = async function () {
    const { data, error } = await sb.rpc('chat_overview');
    if (error) { console.warn('overview', error); return; }
    S.threads = (Array.isArray(data) ? data : (data || [])) || [];
    LM.ui && LM.ui.renderThreads();
  };

  api.loadMessages = async function (threadId) {
    const { data, error } = await sb.rpc('chat_thread_messages', { p_thread: threadId, p_limit: 300 });
    if (error) { LM.toast('مش قادر أجيب الرسايل'); return []; }
    S.messages = (data || []).map((m) => ({ ...m, id: Number(m.id) }));
    await api.loadReactions();
    return S.messages;
  };

  api.loadReactions = async function () {
    S.reactions = {};
    const ids = S.messages.map((m) => m.id).filter(Boolean);
    if (!ids.length) return;
    const { data } = await sb.from('chat_reactions').select('message_id,user_id,emoji').in('message_id', ids);
    (data || []).forEach((r) => {
      (S.reactions[r.message_id] = S.reactions[r.message_id] || []).push(r);
    });
  };

  api.send = async function (opts) {
    const p = {
      p_thread: S.threadId,
      p_body: opts.body || '',
      p_kind: opts.kind || 'text',
      p_media: opts.media || null,
      p_meta: opts.meta || null,
      p_reply: opts.reply || null,
      p_client: opts.client || (Date.now() + '-' + Math.random().toString(36).slice(2, 8))
    };
    const { data, error } = await sb.rpc('chat_send', p);
    if (error) throw error;
    return data;
  };

  api.markRead = async function () {
    if (!S.threadId) return;
    await sb.rpc('chat_mark_read', { p_thread: S.threadId });
    const t = LM.thread();
    if (t) {
      t.unread = 0;
      const mine = (t.members || []).find((m) => m.id === S.me.id);
      if (mine) mine.last_read = new Date().toISOString();
      LM.ui && LM.ui.renderThreads();
    }
  };

  api.touch = () => Promise.resolve(sb.rpc('chat_touch')).then(() => {}, () => {});

  api.openDM = async (otherId) => {
    const { data, error } = await sb.rpc('chat_open_dm', { p_other: otherId });
    if (error) throw error;
    return data;
  };
  api.createGroup = async (name, ids) => {
    const { data, error } = await sb.rpc('chat_create_group', { p_name: name, p_members: ids });
    if (error) throw error;
    return data;
  };
  api.addMember = async (threadId, userId) => {
    const { data, error } = await sb.rpc('chat_add_member', { p_thread: threadId, p_user: userId });
    if (error) throw error;
    return data;
  };
  api.threadInfo = async (threadId) => {
    const { data, error } = await sb.rpc('chat_thread_info', { p_thread: threadId });
    if (error) throw error;
    return data;
  };
  api.deleteMessage = async (id) => {
    const { data, error } = await sb.rpc('chat_delete_message', { p_id: id });
    if (error) throw error;
    return data;
  };
  api.react = async (id, emoji) => {
    if (!emoji) { await sb.rpc('chat_unreact', { p_id: id }); }
    else { await sb.rpc('chat_react', { p_id: id, p_emoji: emoji }); }
    await api.loadReactions();
  };
  api.setFlags = (threadId, flags) => sb.rpc('chat_set_flags', { p_thread: threadId, p_muted: flags.muted == null ? null : flags.muted, p_archived: flags.archived == null ? null : flags.archived });
  api.clearChat = (threadId) => sb.rpc('chat_clear_chat', { p_thread: threadId });
  api.updateProfile = async (name, about, avatar) => {
    const { data, error } = await sb.rpc('chat_update_profile', { p_name: name, p_about: about, p_avatar: avatar });
    if (error) throw error;
    return data;
  };
  api.deleteAccount = async () => {
    const { error } = await sb.rpc('chat_delete_account');
    if (error) throw error;
  };
  api.setGroup = (threadId, name, avatar) => sb.rpc('chat_set_group', { p_thread: threadId, p_name: name, p_avatar: avatar });
  api.statusPost = async (kind, media, caption, bg) => {
    const { data, error } = await sb.rpc('chat_status_post', { p_kind: kind, p_media: media, p_caption: caption, p_bg: bg });
    if (error) throw error;
    return data;
  };
  api.statusFeed = async () => {
    const { data, error } = await sb.rpc('chat_status_feed');
    if (error) throw error;
    return data || [];
  };
  api.statusView = (id) => sb.rpc('chat_status_view', { p_id: id });
  api.statusViewers = async (id) => {
    const { data } = await sb.rpc('chat_status_viewers', { p_id: id });
    return data || [];
  };
  api.callStart = async (threadId, kind) => {
    const { data, error } = await sb.rpc('chat_call_start', { p_thread: threadId, p_kind: kind });
    if (error) throw error;
    return data;
  };
  api.callUpdate = (id, status) => sb.rpc('chat_call_update', { p_id: id, p_status: status });
  api.callsList = async () => {
    const { data } = await sb.from('chat_calls').select('*').order('started_at', { ascending: false }).limit(40);
    return data || [];
  };

  /* ---------- auth ---------- */
  function authMsg(text, ok) { const m = $('auth-msg'); if (!m) return; m.textContent = text || ''; m.className = 'msg' + (ok ? ' ok' : ''); }
  LM.showAuth = function () {
    $('boot').hidden = true;
    $('app').hidden = true; $('auth').hidden = false;
  };
  LM.setAuthTab = function (mode) {
    document.querySelectorAll('.tab[data-tab]').forEach((x) => x.classList.toggle('is-on', x.dataset.tab === mode));
    $('form-login').classList.toggle('is-on', mode === 'login');
    $('form-signup').classList.toggle('is-on', mode === 'signup');
    authMsg('');
  };

  async function ensureSession(phone, pass) {
    const { data: { session } } = await sb.auth.getSession();
    if (session) return { ok: true };
    const { error } = await sb.auth.signUp({ email: LM.emailFor(phone), password: pass });
    if (!error) return { ok: true };
    if (/already|registered|exists/i.test(error.message || '')) {
      const { error: e2 } = await sb.auth.signInWithPassword({ email: LM.emailFor(phone), password: pass });
      if (!e2) return { ok: true };
      return { ok: false, msg: 'الرقم ده متسجل قبل كده — جرّب «دخول» بنفس كلمة السر' };
    }
    return { ok: false, msg: error.message };
  }

  function wireAuth() {
    document.querySelectorAll('.tabs .tab[data-tab]').forEach((b) => {
      b.addEventListener('click', () => LM.setAuthTab(b.dataset.tab));
    });

    $('form-login').addEventListener('submit', async (e) => {
      e.preventDefault(); authMsg('');
      const phone = LM.cleanPhone($('li-phone').value), pass = $('li-pass').value;
      if (!phone || !pass) return authMsg('اكتب الرقم وكلمة السر');
      const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'بيدخل…';
      const { error } = await sb.auth.signInWithPassword({ email: LM.emailFor(phone), password: pass });
      btn.disabled = false; btn.textContent = 'دخول';
      if (error) return authMsg(/invalid/i.test(error.message) ? 'الرقم أو كلمة السر غلط' : error.message);
      await LM.start();
    });

    $('form-signup').addEventListener('submit', async (e) => {
      e.preventDefault(); authMsg('');
      const name = $('su-name').value.trim();
      const phone = LM.cleanPhone($('su-phone').value);
      const code = $('su-code').value.trim().toUpperCase();
      const pass = $('su-pass').value;
      if (name.length < 2) return authMsg('اكتب اسمك');
      if (phone.length < 8) return authMsg('رقم الموبايل ناقص');
      if (pass.length < 6) return authMsg('كلمة السر 6 حروف على الأقل');
      if (!code) return authMsg('اكتب كود الدعوة');
      const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'بيتحقق…';
      const done = (m) => { btn.disabled = false; btn.textContent = 'إنشاء الحساب'; if (m) authMsg(m); };

      const { data: okCode, error: e1 } = await sb.rpc('chat_check_invite', { p_code: code });
      if (e1) return done(e1.message);
      if (!okCode) return done('الكود غلط أو مستعمل');

      const ses = await ensureSession(phone, pass);
      if (!ses.ok) return done(ses.msg);

      const { error: e3 } = await sb.rpc('chat_register', { p_name: name, p_phone: phone, p_code: code });
      done();
      if (e3) { await sb.auth.signOut(); return authMsg(e3.message); }
      await LM.start();
    });
  }

  /* ---------- boot ---------- */
  LM.start = async function () {
    $('boot').hidden = true;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return LM.showAuth();

    const { data: prof, error: profErr } = await sb.from('chat_profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (profErr) { LM.showAuth(); return; }
    if (!prof) {
      LM.showAuth(); LM.setAuthTab('signup');
      authMsg('فاضل تكمل تسجيلك: اكتب اسمك ورقمك والكود', true);
      return;
    }
    S.me = {
      id: prof.id, name: prof.name, phone: prof.phone, avatar: prof.avatar_url,
      about: prof.about, is_admin: prof.is_admin, last_seen: prof.last_seen
    };
    $('auth').hidden = true; $('app').hidden = false;

    await api.loadProfiles();
    await api.loadThreads();
    LM.ui && LM.ui.renderSettings();
    LM.ui && LM.ui.renderMine();
    subscribe();
    startPresence();
    LM.calls && LM.calls.init && LM.calls.init();
    startCatchUp();
    api.touch();
    setInterval(api.touch, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { api.touch(); if (S.threadId) api.markRead(); } });
    if (location.hash.replace('#', '').toLowerCase() === 'admin') setTimeout(() => LM.ui && LM.ui.openAdmin(), 500);
    S.booted = true;
  };

  /* ---------- realtime ---------- */
  function subscribe() {
    if (S.dbChannel) sb.removeChannel(S.dbChannel);
    S.dbChannel = sb.channel('lamma-db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (p) => onIncoming(p.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_messages' }, (p) => onUpdated(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_members' }, () => api.loadThreads())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_profiles' }, (p) => onProfile(p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_reactions' }, async () => { if (S.threadId) { await api.loadReactions(); LM.ui && LM.ui.renderMessages(); } })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_status' }, () => LM.ui && LM.ui.refreshStatus())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_calls' }, () => LM.ui && LM.ui.refreshCalls())
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') startPolling();
        else if (status === 'SUBSCRIBED') stopPolling();
      });
  }

  function startPresence() {
    if (S.presenceChannel) sb.removeChannel(S.presenceChannel);
    S.presenceChannel = sb.channel('lamma-online', { config: { presence: { key: S.me.id } } });
    S.presenceChannel
      .on('presence', { event: 'sync' }, () => {
        const st = S.presenceChannel.presenceState();
        S.presence = {};
        Object.keys(st || {}).forEach((k) => { S.presence[k] = Date.now(); });
        LM.ui && LM.ui.renderThreads();
        LM.ui && LM.ui.renderChatHead();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await S.presenceChannel.track({ id: S.me.id, name: S.me.name, at: Date.now() });
        }
      });
  }
  LM.isOnline = (uid) => !!S.presence[uid];

  function onProfile(row) {
    const p = S.profiles.find((x) => x.id === row.id);
    if (p) { p.name = row.name; p.avatar = row.avatar_url; p.about = row.about; p.last_seen = row.last_seen; }
    if (S.me && row.id === S.me.id) { S.me.name = row.name; S.me.avatar = row.avatar_url; S.me.about = row.about; LM.ui && LM.ui.renderMine(); }
    LM.ui && LM.ui.renderThreads();
    LM.ui && LM.ui.renderMessages();
    LM.ui && LM.ui.renderSettings();
  }

  function onUpdated(m) {
    const i = S.messages.findIndex((x) => x.id === Number(m.id));
    if (i > -1) { S.messages[i] = { ...S.messages[i], ...m, id: Number(m.id) }; LM.ui && LM.ui.renderMessages(); }
  }

  async function onIncoming(m) {
    m = { ...m, id: Number(m.id) };
    const t = LM.thread(m.thread_id);
    const open = m.thread_id === S.threadId && !document.hidden;
    if (open) {
      if (!S.messages.some((x) => x.id === m.id)) { S.messages.push(m); S.messages.sort((a, b) => a.id - b.id); LM.ui && LM.ui.renderMessages(); LM.ui && LM.ui.scrollBottom(); }
      api.markRead();
    } else if (m.sender_id !== S.me.id) {
      const sender = LM.profile(m.sender_id);
      const title = t ? LM.title(t) : sender.name;
      const preview = m.kind === 'text' ? m.body : (m.kind === 'image' ? '📷 صورة' : m.kind === 'voice' ? '🎤 رسالة صوتية' : m.kind === 'sticker' ? 'ستيكر' : 'رسالة');
      if (!t || !t.muted) LM.notify(title, preview, sender.name);
    }
    await api.loadThreads();
  }

  function startPolling() {
    if (S.pollTimer) return;
    S.pollTimer = setInterval(async () => {
      await api.loadThreads();
      if (S.threadId) {
        const last = S.messages.length ? S.messages[S.messages.length - 1].id : 0;
        const { data } = await sb.from('chat_messages').select('*').eq('thread_id', S.threadId).gt('id', last).order('id');
        if ((data || []).length) {
          (data || []).forEach((m) => { if (!S.messages.some((x) => x.id === Number(m.id))) S.messages.push({ ...m, id: Number(m.id) }); });
          LM.ui && LM.ui.renderMessages(); LM.ui && LM.ui.scrollBottom();
        }
      }
    }, 7000);
  }
  function stopPolling() { if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; } }

  function startCatchUp() {
    setInterval(async () => {
      if (!S.me) return;
      await api.loadThreads();
    }, 25000);
  }

  /* ---------- typing ---------- */
  LM.sendTyping = function () {
    if (!S.typeChannel) return;
    const now = Date.now();
    if (now - S.lastTypingSent < 1500) return;
    S.lastTypingSent = now;
    S.typeChannel.send({ type: 'broadcast', event: 'typing', payload: { id: S.me.id, name: S.me.name } });
  };
  LM.attachTyping = function (threadId) {
    if (S.typeChannel) { sb.removeChannel(S.typeChannel); S.typeChannel = null; }
    if (!threadId) return;
    S.typeChannel = sb.channel('lamma-typing-' + threadId, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!payload || payload.id === S.me.id) return;
        const t = LM.thread(threadId);
        S.typing[threadId] = { name: t && t.kind === 'group' ? payload.name : '', ts: Date.now() };
        LM.ui && LM.ui.showTyping();
        clearTimeout(S.typingTimer);
        S.typingTimer = setTimeout(() => { delete S.typing[threadId]; LM.ui && LM.ui.renderChatHead(); }, 3200);
      })
      .subscribe();
  };

  /* ---------- notifications ---------- */
  LM.askNotifications = function () {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
  };
  LM.notify = function (title, body, who) {
    LM.toast(who ? who + ': ' + body : body, 4200);
    try {
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
        new Notification(title, { body: body, icon: 'icon.svg', tag: 'lamma-' + title });
      }
    } catch (e) { /* ignore */ }
  };

  /* ---------- theme ---------- */
  LM.setTheme = function (t) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('lamma-theme', t); } catch (e) {}
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.setAttribute('content', t === 'light' ? '#efeae2' : '#0b141a');
  };
  LM.getTheme = () => { try { return localStorage.getItem('lamma-theme') || 'dark'; } catch (e) { return 'dark'; } };
  LM.setTheme(LM.getTheme());

  /* ---------- go ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    wireAuth();
    sb.auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_OUT') LM.showAuth(); });
    sb.auth.getSession().then(({ data }) => {
      if (!window.supabase) { $('boot').hidden = true; LM.showAuth(); authMsg('الصفحة محتاجة نت عشان تحمل — اعمل تحديث.'); return; }
      if (data.session) LM.start(); else { $('boot').hidden = true; LM.showAuth(); }
    }).catch(() => { $('boot').hidden = true; LM.showAuth(); });
  });
})();
