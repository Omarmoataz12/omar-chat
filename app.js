/* لمة — شات الأصحاب */
(function () {
  'use strict';
  const cfg = window.APP_CONFIG || {};
  const sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  const $ = (id) => document.getElementById(id);
  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = (name) => (String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('') || '?').toUpperCase();

  const state = {
    me: null, profiles: [], threads: [], threadId: null, messages: [],
    dbChannel: null, typeChannel: null, pollTimer: null, lastTypingSent: 0,
    typingTimer: null, unreadTotal: 0, authMode: 'login'
  };

  const emailFor = (phone) => 'p' + String(phone).replace(/\D/g, '') + '@omarchat.app';
  const cleanPhone = (p) => String(p || '').replace(/[^\d+]/g, '');

  function toast(text, ms) {
    const t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, ms || 2600);
  }
  function timeOf(ts) {
    const d = new Date(ts); const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const hm = d.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
    if (sameDay) return hm;
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'امبارح ' + hm;
    return d.toLocaleDateString('ar-EG', { day: '2-digit', month: '2-digit' }) + ' ' + hm;
  }
  function dayLabel(ts) {
    const d = new Date(ts); const now = new Date();
    if (d.toDateString() === now.toDateString()) return 'النهاردة';
    const y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return 'امبارح';
    return d.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  }

  /* ================= auth ================= */
  function authMsg(text, ok) { const m = $('auth-msg'); m.textContent = text || ''; m.className = 'msg' + (ok ? ' ok' : ''); }
  function showAuth() { $('app').hidden = true; $('auth').hidden = false; }

  document.querySelectorAll('.tabs .tab[data-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.tab[data-tab]').forEach((x) => x.classList.toggle('is-on', x === b));
      state.authMode = b.dataset.tab;
      $('form-login').classList.toggle('is-on', state.authMode === 'login');
      $('form-signup').classList.toggle('is-on', state.authMode === 'signup');
      authMsg('');
    });
  });

  $('form-login').addEventListener('submit', async (e) => {
    e.preventDefault(); authMsg('');
    const phone = cleanPhone($('li-phone').value); const pass = $('li-pass').value;
    if (!phone || !pass) return authMsg('اكتب الرقم وكلمة السر');
    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'بيدخل…';
    const { error } = await sb.auth.signInWithPassword({ email: emailFor(phone), password: pass });
    btn.disabled = false; btn.textContent = 'دخول';
    if (error) return authMsg(error.message.includes('Invalid login') ? 'الرقم أو كلمة السر غلط' : error.message);
    await boot();
  });

  async function ensureSession(phone, pass) {
    const { data: { session } } = await sb.auth.getSession();
    if (session) return { ok: true };
    const { error } = await sb.auth.signUp({ email: emailFor(phone), password: pass });
    if (!error) return { ok: true };
    if (/already|registered|exists/i.test(error.message || '')) {
      const { error: e2 } = await sb.auth.signInWithPassword({ email: emailFor(phone), password: pass });
      if (!e2) return { ok: true };
      return { ok: false, msg: 'الرقم ده متسجل قبل كده — جرّب «دخول» بنفس كلمة السر' };
    }
    return { ok: false, msg: error.message };
  }

  $('form-signup').addEventListener('submit', async (e) => {
    e.preventDefault(); authMsg('');
    const name = $('su-name').value.trim();
    const phone = cleanPhone($('su-phone').value);
    const code = $('su-code').value.trim().toUpperCase();
    const pass = $('su-pass').value;
    if (name.length < 2) return authMsg('اكتب اسمك');
    if (phone.length < 8) return authMsg('رقم الموبايل ناقص');
    if (pass.length < 6) return authMsg('كلمة السر 6 حروف على الأقل');
    if (!code) return authMsg('اكتب كود الدعوة');

    const btn = e.target.querySelector('button'); btn.disabled = true; btn.textContent = 'بيتحقق…';
    const { data: okCode, error: e1 } = await sb.rpc('chat_check_invite', { p_code: code });
    if (e1) { btn.disabled = false; btn.textContent = 'إنشاء الحساب'; return authMsg(e1.message); }
    if (!okCode) { btn.disabled = false; btn.textContent = 'إنشاء الحساب'; return authMsg('الكود غلط أو مستعمل'); }

    const ses = await ensureSession(phone, pass);
    if (!ses.ok) { btn.disabled = false; btn.textContent = 'إنشاء الحساب'; return authMsg(ses.msg); }

    const { error: e3 } = await sb.rpc('chat_register', { p_name: name, p_phone: phone, p_code: code });
    btn.disabled = false; btn.textContent = 'إنشاء الحساب';
    if (e3) { await sb.auth.signOut(); return authMsg(e3.message); }
    await boot();
  });

  /* ================= boot ================= */
  async function boot() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return showAuth();

    const { data: prof, error: profErr } = await sb.from('chat_profiles').select('*').eq('id', session.user.id).maybeSingle();
    if (profErr) { await sb.auth.signOut(); return showAuth(); }
    if (!prof) {
      showAuth();
      document.querySelectorAll('.tab[data-tab]').forEach((x) => x.classList.toggle('is-on', x.dataset.tab === 'signup'));
      document.querySelectorAll('.pane').forEach((x) => x.classList.toggle('is-on', x.id === 'form-signup'));
      authMsg('فاضل تكمل تسجيلك: اكتب اسمك ورقمك والكود', true);
      return;
    }
    state.me = prof;

    $('auth').hidden = true; $('app').hidden = false;
    $('me-name').textContent = prof.name;
    $('me-phone').textContent = prof.phone;
    $('me-av').textContent = initials(prof.name);

    await loadProfiles();
    await loadThreads();
    subscribe();
    startCatchUp();
    if (location.hash.replace('#','').toLowerCase() === 'admin') setTimeout(openAdminDoor, 400);
    setInterval(() => sb.rpc('chat_touch'), 60000);
    sb.rpc('chat_touch');
    askNotifications();
  }

  async function loadProfiles() {
    const { data } = await sb.from('chat_profiles').select('id,name,phone,is_admin,last_seen');
    state.profiles = data || [];
  }

  async function loadThreads(keepOpen) {
    const { data, error } = await sb.rpc('chat_overview');
    if (error) { console.error(error); return; }
    state.threads = data || [];
    renderThreads();
    if (state.threadId) {
      const t = state.threads.find((x) => x.thread_id === state.threadId);
      if (t) renderChatHead(t);
    }
  }

  function threadTitle(t) {
    if (t.kind === 'group') return t.name || 'جروب';
    const other = (t.members || []).find((m) => m.id !== state.me.id);
    return other ? other.name : 'محادثة';
  }

  function renderThreads() {
    const box = $('threads'); box.innerHTML = '';
    let unread = 0;
    state.threads.forEach((t) => {
      const title = threadTitle(t);
      const other = t.kind === 'dm' ? (t.members || []).find((m) => m.id !== state.me.id) : null;
      const row = el('div', 'thread' + (t.thread_id === state.threadId ? ' is-on' : ''));
      const av = el('span', 'avatar' + (t.kind === 'group' ? ' grp' : ''), t.kind === 'group' ? '👥' : esc(initials(title)));
      const body = el('div', 't-body');
      const top = el('div', 't-top');
      top.appendChild(el('span', 't-name', esc(title)));
      top.appendChild(el('span', 't-time', t.last_at ? timeOf(t.last_at) : ''));
      const lastLine = el('div', 't-last');
      const senderName = t.last_sender ? (state.profiles.find((p) => p.id === t.last_sender) || {}).name : '';
      const preview = t.last_body ? ((t.last_sender === state.me.id ? 'أنت: ' : (t.kind === 'group' && senderName ? senderName + ': ' : '')) + t.last_body) : 'ابدأ الكلام';
      lastLine.textContent = preview;
      body.appendChild(top); body.appendChild(lastLine);
      row.appendChild(av); row.appendChild(body);
      if (t.unread > 0) { const b = el('span', 'badge', String(t.unread)); row.appendChild(b); unread += Number(t.unread); }
      row.addEventListener('click', () => openThread(t.thread_id));
      box.appendChild(row);
      void other;
    });
    state.unreadTotal = unread;
    document.title = (unread ? '(' + unread + ') ' : '') + 'لمة — شات الأصحاب';
  }

  function renderChatHead(t) {
    const title = threadTitle(t);
    $('chat-name').textContent = title;
    $('chat-av').className = 'avatar' + (t.kind === 'group' ? ' grp' : '');
    $('chat-av').textContent = t.kind === 'group' ? '👥' : initials(title);
    $('btn-add-member').hidden = t.kind !== 'group';
    const sub = $('chat-sub');
    sub.className = '';
    if (t.kind === 'group') {
      sub.textContent = (t.members || []).length + ' أعضاء';
    } else {
      const other = (t.members || []).find((m) => m.id !== state.me.id);
      sub.textContent = other ? other.phone : '';
    }
  }

  async function openThread(id) {
    state.threadId = id;
    document.querySelector('.app').classList.add('open-chat');
    const t = state.threads.find((x) => x.thread_id === id);
    if (t) renderChatHead(t);
    $('empty').hidden = true; $('composer').hidden = false;
    renderThreads();
    await loadMessages();
    await markRead();
    attachTypingChannel();
    setTimeout(() => $('input').focus(), 120);
  }

  async function loadMessages() {
    if (!state.threadId) return;
    const { data } = await sb.from('chat_messages').select('*').eq('thread_id', state.threadId).order('id', { ascending: true }).limit(400);
    state.messages = data || [];
    renderMessages();
    scrollBottom();
  }

  function readersFor(msg) {
    const t = state.threads.find((x) => x.thread_id === msg.thread_id);
    if (!t) return 0;
    return (t.members || []).filter((m) => m.id !== msg.sender_id && m.last_read && new Date(m.last_read) >= new Date(msg.created_at)).length;
  }
  function totalOthers(msg) {
    const t = state.threads.find((x) => x.thread_id === msg.thread_id);
    return t ? (t.members || []).filter((m) => m.id !== msg.sender_id).length : 0;
  }

  function renderMessages() {
    const box = $('msgs'); box.innerHTML = '';
    let lastDay = '';
    state.messages.forEach((m) => {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { lastDay = day; box.appendChild(el('div', 'day', esc(dayLabel(m.created_at)))); }
      const mine = m.sender_id === state.me.id;
      const row = el('div', 'row ' + (mine ? 'me' : 'other'));
      const bub = el('div', 'bub');
      const t = state.threads.find((x) => x.thread_id === m.thread_id);
      if (!mine && t && t.kind === 'group') {
        const p = state.profiles.find((x) => x.id === m.sender_id);
        bub.appendChild(el('span', 'who', esc(p ? p.name : '')));
      }
      bub.appendChild(document.createTextNode(m.body));
      const meta = el('div', 'meta');
      meta.appendChild(el('span', null, timeOf(m.created_at)));
      if (mine) {
        const readers = readersFor(m); const others = totalOthers(m);
        const tick = el('span', 'tick' + (others > 0 && readers >= others ? ' read' : ''), readers >= others && others > 0 ? '✓✓' : '✓');
        meta.appendChild(tick);
      }
      bub.appendChild(meta);
      row.appendChild(bub);
      box.appendChild(row);
    });
  }

  function scrollBottom() { const m = $('msgs'); m.scrollTop = m.scrollHeight; }

  async function markRead() {
    if (!state.threadId) return;
    await sb.rpc('chat_mark_read', { p_thread: state.threadId });
    const t = state.threads.find((x) => x.thread_id === state.threadId);
    if (t) { t.unread = 0; const mine = (t.members || []).find((m) => m.id === state.me.id); if (mine) mine.last_read = new Date().toISOString(); }
    renderThreads();
  }

  /* ================= sending ================= */
  $('composer').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('input'); const body = input.value.trim();
    if (!body || !state.threadId) return;
    input.value = ''; input.style.height = 'auto';
    const { data, error } = await sb.from('chat_messages').insert({ thread_id: state.threadId, sender_id: state.me.id, body }).select().single();
    if (error) { toast('الرسالة مبعتتش: ' + error.message, 4000); return; }
    if (!state.messages.some((m) => m.id === data.id)) { state.messages.push(data); renderMessages(); scrollBottom(); }
    loadThreads();
  });

  $('input').addEventListener('input', function () {
    this.style.height = 'auto'; this.style.height = Math.min(this.scrollHeight, 130) + 'px';
    sendTyping();
  });
  $('input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); }
  });

  function sendTyping() {
    if (!state.typeChannel) return;
    const now = Date.now();
    if (now - state.lastTypingSent < 1200) return;
    state.lastTypingSent = now;
    state.typeChannel.send({ type: 'broadcast', event: 'typing', payload: { id: state.me.id, name: state.me.name } });
  }

  function attachTypingChannel() {
    if (state.typeChannel) { sb.removeChannel(state.typeChannel); state.typeChannel = null; }
    if (!state.threadId) return;
    state.typeChannel = sb.channel('typing:' + state.threadId, { config: { broadcast: { self: false } } })
      .on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (!payload || payload.id === state.me.id) return;
        const t = state.threads.find((x) => x.thread_id === state.threadId);
        const name = (t && t.kind === 'group') ? payload.name : 'بيكتب';
        const sub = $('chat-sub'); sub.className = 'typing'; sub.textContent = name + ' بيكتب…';
        clearTimeout(state.typingTimer);
        state.typingTimer = setTimeout(() => { if (t) renderChatHead(t); }, 2600);
      })
      .subscribe();
  }

  /* ================= realtime ================= */
  function subscribe() {
    if (state.dbChannel) sb.removeChannel(state.dbChannel);
    state.dbChannel = sb.channel('omarchat-db')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_messages' }, (p) => onIncoming(p.new))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'chat_members' }, () => loadThreads())
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') startPolling();
        else if (status === 'SUBSCRIBED') stopPolling();
      });
  }

  function startPolling() {
    if (state.pollTimer) return;
    state.pollTimer = setInterval(async () => {
      await loadThreads();
      if (state.threadId) await loadMessages();
    }, 6000);
  }
  function stopPolling() { if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; } }

  async function onIncoming(m) {
    const t = state.threads.find((x) => x.thread_id === m.thread_id);
    const isOpen = m.thread_id === state.threadId && !document.hidden;
    if (isOpen) {
      if (!state.messages.some((x) => x.id === m.id)) { state.messages.push(m); renderMessages(); scrollBottom(); }
      await markRead();
    } else {
      const sender = state.profiles.find((p) => p.id === m.sender_id);
      const title = t ? threadTitle(t) : (sender ? sender.name : 'رسالة جديدة');
      notify(title, m.body, sender ? sender.name : '');
    }
    await loadThreads();
  }

  /* ================= notifications ================= */
  function askNotifications() {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      const once = () => { Notification.requestPermission().catch(() => {}); document.removeEventListener('click', once); };
      document.addEventListener('click', once, { once: true });
    }
  }
  function notify(title, body, who) {
    toast(who ? who + ': ' + body : body, 4200);
    try {
      if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
        new Notification(title, { body: body, icon: 'icon.svg', tag: 'omarchat' });
      }
    } catch (e) { /* ignore */ }
  }

  /* ================= new chat / group ================= */
  function openSheet(id) { $(id).hidden = false; }
  function closeSheets() { document.querySelectorAll('.sheet').forEach((s) => { s.hidden = true; }); }
  document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', closeSheets));
  document.querySelectorAll('.sheet').forEach((s) => s.addEventListener('click', (e) => { if (e.target === s) closeSheets(); }));

  $('btn-new').addEventListener('click', () => {
    $('new-search').value = ''; $('group-name').value = '';
    renderNewUsers(''); openSheet('sheet-new');
  });
  $('new-search').addEventListener('input', (e) => renderNewUsers(e.target.value));

  function renderNewUsers(q) {
    const box = $('new-users'); box.innerHTML = '';
    const list = state.profiles.filter((p) => p.id !== state.me.id && (!q || p.name.includes(q) || p.phone.includes(q)));
    if (!list.length) { box.appendChild(el('div', 't-last', 'مفيش حد بالاسم ده')); }
    list.forEach((p) => {
      const row = el('div', 'user');
      row.appendChild(el('span', 'avatar', esc(initials(p.name))));
      const info = el('div'); info.appendChild(el('b', null, esc(p.name))); info.appendChild(el('small', null, esc(p.phone)));
      row.appendChild(info);
      row.addEventListener('click', async () => {
        const { data, error } = await sb.rpc('chat_open_dm', { p_other: p.id });
        if (error) return toast(error.message);
        closeSheets(); await loadThreads(); openThread(data);
      });
      box.appendChild(row);
    });

    const picks = $('group-picks'); picks.innerHTML = '';
    state.profiles.filter((p) => p.id !== state.me.id).forEach((p) => {
      const row = el('label', 'pick');
      const cb = el('input'); cb.type = 'checkbox'; cb.value = p.id;
      row.appendChild(cb); row.appendChild(el('span', null, esc(p.name)));
      picks.appendChild(row);
    });
  }

  $('btn-add-member').addEventListener('click', () => {
    const t = state.threads.find((x) => x.thread_id === state.threadId);
    if (!t) return;
    const have = new Set((t.members || []).map((m) => m.id));
    const box = $('add-users'); box.innerHTML = '';
    const list = state.profiles.filter((p) => !have.has(p.id));
    if (!list.length) box.appendChild(el('div', 't-last', 'كل المسجلين موجودين في الجروب بالفعل'));
    list.forEach((p) => {
      const row = el('div', 'user');
      row.appendChild(el('span', 'avatar', esc(initials(p.name))));
      const info = el('div'); info.appendChild(el('b', null, esc(p.name))); info.appendChild(el('small', null, esc(p.phone)));
      row.appendChild(info);
      row.addEventListener('click', async () => {
        const { error } = await sb.rpc('chat_add_member', { p_thread: state.threadId, p_user: p.id });
        if (error) return toast(error.message);
        closeSheets(); await loadThreads(); toast('اتضاف ' + p.name);
      });
      box.appendChild(row);
    });
    openSheet('sheet-add');
  });

  $('btn-make-group').addEventListener('click', async () => {
    const name = $('group-name').value.trim();
    if (!name) return toast('اكتب اسم الجروب');
    const ids = Array.from(document.querySelectorAll('#group-picks input:checked')).map((c) => c.value);
    const { data, error } = await sb.rpc('chat_create_group', { p_name: name, p_members: ids });
    if (error) return toast(error.message);
    closeSheets(); await loadThreads(); openThread(data);
  });

  /* ================= admin (باب مخفي) ================= */
  let taps = [];
  function tapDoor() {
    const now = Date.now();
    taps = taps.filter((t) => now - t < 4000);
    taps.push(now);
    if (taps.length >= 5) { taps = []; openAdminDoor(); }
  }
  document.querySelector('.side-head').addEventListener('click', tapDoor);

  function openAdminDoor() {
    if (!state.me) return;
    openSheet('sheet-admin');
    const isAdmin = !!state.me.is_admin;
    $('admin-code-box').hidden = isAdmin;
    $('admin-main').hidden = !isAdmin;
    if (isAdmin) { adminUsers(); adminGroups(); adminInvites(); adminStats(); }
    else { $('admin-code').value = ''; $('admin-code-msg').textContent = ''; setTimeout(() => $('admin-code').focus(), 150); }
  }

  $('btn-admin-enter').addEventListener('click', async () => {
    const code = $('admin-code').value.trim();
    const m = $('admin-code-msg');
    if (!code) return;
    m.textContent = 'بيتحقق…'; m.className = 'msg';
    const { data, error } = await sb.rpc('chat_admin_login', { p_code: code });
    if (error) { m.textContent = error.message; return; }
    if (!data) { m.textContent = 'الكود غلط'; return; }
    state.me.is_admin = true;
    $('admin-code-box').hidden = true; $('admin-main').hidden = false;
    adminUsers(); adminGroups(); adminInvites(); adminStats();
  });
  $('admin-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('btn-admin-enter').click(); });

  document.querySelectorAll('.tab[data-atab]').forEach((b) => {
    b.addEventListener('click', () => {
      document.querySelectorAll('.tab[data-atab]').forEach((x) => x.classList.toggle('is-on', x === b));
      document.querySelectorAll('.apane').forEach((p) => p.classList.toggle('is-on', p.id === 'apane-' + b.dataset.atab));
    });
  });

  async function adminUsers() {
    const box = $('admin-users'); box.innerHTML = 'بتحمّل…';
    const { data, error } = await sb.rpc('chat_admin_users');
    if (error) { box.textContent = error.message; return; }
    box.innerHTML = '';
    (data || []).forEach((u) => {
      const row = el('div', 'trow');
      row.appendChild(el('span', 'avatar', esc(initials(u.name))));
      const g = el('div', 'grow');
      g.appendChild(el('b', null, esc(u.name) + (u.is_admin ? ' · أدمن' : '')));
      g.appendChild(el('small', null, esc(u.phone) + ' · ' + u.msg_count + ' رسالة · آخر ظهور ' + (u.last_seen ? timeOf(u.last_seen) : '—')));
      row.appendChild(g);
      if (u.id !== state.me.id) {
        const del = el('button', 'del', 'شيله');
        del.addEventListener('click', async () => {
          if (!confirm('تشيل ' + u.name + ' من الشات؟')) return;
          const { error: e } = await sb.rpc('chat_admin_remove_user', { p_user: u.id });
          if (e) return toast(e.message);
          toast('اتشال'); adminUsers(); adminStats(); loadProfiles(); loadThreads();
        });
        row.appendChild(del);
      }
      box.appendChild(row);
    });
  }

  async function adminGroups() {
    const box = $('admin-groups'); box.innerHTML = 'بتحمّل…';
    const { data, error } = await sb.rpc('chat_admin_threads');
    if (error) { box.textContent = error.message; return; }
    box.innerHTML = '';
    (data || []).forEach((t) => {
      const row = el('div', 'trow');
      const g = el('div', 'grow');
      g.appendChild(el('b', null, (t.kind === 'group' ? '👥 ' : '💬 ') + esc(t.name || 'محادثة فردية')));
      g.appendChild(el('small', null, esc(t.member_names || '') + ' · ' + t.msg_count + ' رسالة'));
      row.appendChild(g);
      const open = el('button', 'del', 'الرسايل');
      open.style.color = 'var(--acc)'; open.style.borderColor = '#1f4a3c';
      open.addEventListener('click', () => adminThread(t.thread_id, t.name || t.member_names));
      row.appendChild(open);
      box.appendChild(row);
    });
    $('admin-groups-wrap').hidden = false; $('admin-thread-wrap').hidden = true;
  }

  async function adminThread(id, title) {
    $('admin-groups-wrap').hidden = true; $('admin-thread-wrap').hidden = false;
    const box = $('admin-thread-msgs'); box.innerHTML = 'بتحمّل…';
    const { data, error } = await sb.rpc('chat_admin_messages', { p_thread: id });
    if (error) { box.textContent = error.message; return; }
    box.innerHTML = '';
    const head = el('div', 'trow'); head.appendChild(el('b', null, esc(title || ''))); box.appendChild(head);
    (data || []).forEach((m) => {
      const row = el('div', 'trow');
      const g = el('div', 'grow');
      g.appendChild(el('b', null, esc(m.sender_name)));
      g.appendChild(el('small', null, esc(m.body)));
      row.appendChild(g);
      row.appendChild(el('span', 't-time', timeOf(m.created_at)));
      box.appendChild(row);
    });
    if (!(data || []).length) box.appendChild(el('div', 't-last', 'مفيش رسايل في المحادثة دي'));
  }
  $('btn-back-groups').addEventListener('click', () => { $('admin-groups-wrap').hidden = false; $('admin-thread-wrap').hidden = true; });

  async function adminInvites() {
    const box = $('admin-invites'); box.innerHTML = 'بتحمّل…';
    const { data, error } = await sb.rpc('chat_admin_invites');
    if (error) { box.textContent = error.message; return; }
    box.innerHTML = '';
    (data || []).forEach((i) => {
      const row = el('div', 'trow');
      const g = el('div', 'grow');
      g.appendChild(el('b', 'code', esc(i.code)));
      g.appendChild(el('small', null, (i.used ? 'مستعمل' : 'متاح') + (i.is_admin ? ' · أدمن' : '')));
      row.appendChild(g);
      if (!i.used) {
        const cp = el('button', 'del', 'انسخ');
        cp.style.color = 'var(--acc)'; cp.style.borderColor = '#1f4a3c';
        cp.addEventListener('click', () => { navigator.clipboard.writeText(i.code).then(() => toast('اتنسخ: ' + i.code)); });
        row.appendChild(cp);
      }
      box.appendChild(row);
    });
  }

  async function adminStats() {
    const box = $('admin-stats');
    const { data } = await sb.rpc('chat_admin_stats');
    const s = data || {};
    box.innerHTML = '';
    [['المستخدمين', s.users], ['المحادثات', s.threads], ['الرسايل', s.messages]].forEach(([k, v]) => {
      const row = el('div', 'trow');
      row.appendChild(el('span', 'grow', esc(k)));
      row.appendChild(el('b', null, String(v == null ? '—' : v)));
      box.appendChild(row);
    });
  }

  $('btn-gen').addEventListener('click', async () => {
    const { data, error } = await sb.rpc('chat_admin_create_invites', { p_count: 5, p_admin: false });
    if (error) return toast(error.message);
    $('inv-msg').textContent = 'اتعملوا: ' + (data || []).join(' · ');
    adminInvites(); adminStats();
  });

  $('btn-change-code').addEventListener('click', async () => {
    const oldC = $('code-old').value.trim(); const newC = $('code-new').value.trim();
    const m = $('code-msg');
    if (newC.length < 6) { m.textContent = 'الكود الجديد 6 حروف على الأقل'; return; }
    const { data, error } = await sb.rpc('chat_admin_set_code', { p_old: oldC, p_new: newC });
    if (error) { m.textContent = error.message; return; }
    if (!data) { m.textContent = 'الكود الحالي غلط'; return; }
    m.className = 'msg ok'; m.textContent = 'اتغير ✓';
    $('code-old').value = ''; $('code-new').value = '';
  });

  /* ================= التقاط الرسايل لو الريل تايم اتأخر ================= */
  function startCatchUp() {
    setInterval(async () => {
      if (!state.me) return;
      if (state.threadId) {
        const last = state.messages.length ? state.messages[state.messages.length - 1].id : 0;
        const { data } = await sb.from('chat_messages').select('*').eq('thread_id', state.threadId).gt('id', last).order('id');
        const fresh = (data || []).filter((m) => !state.messages.some((x) => x.id === m.id));
        if (fresh.length) {
          state.messages.push(...fresh); renderMessages(); scrollBottom();
          if (!document.hidden) await markRead();
        }
      }
      loadThreads();
    }, 8000);
  }

  /* ================= misc ================= */
  $('btn-back').addEventListener('click', () => {
    document.querySelector('.app').classList.remove('open-chat');
    state.threadId = null;
    $('composer').hidden = true; $('empty').hidden = false;
    $('chat-name').textContent = 'اختار محادثة'; $('chat-sub').textContent = 'ابدأ كلام مع أصحابك';
    $('chat-av').textContent = '—'; $('msgs').innerHTML = '';
    renderThreads();
  });

  $('btn-out').addEventListener('click', async () => {
    if (!confirm('تخرج من الحساب؟')) return;
    await sb.auth.signOut();
    location.reload();
  });

  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state.threadId) markRead();
  });

  window.addEventListener('focus', () => { if (state.threadId) markRead(); });

  // start
  if (!window.supabase) {
    authMsg('الصفحة محتاجة نت عشان تحمّل — اضغط تحديث.');
  } else {
    sb.auth.onAuthStateChange((evt) => { if (evt === 'SIGNED_OUT') showAuth(); });
    sb.auth.getSession().then(({ data }) => { if (data.session) boot(); else showAuth(); });
  }
})();
