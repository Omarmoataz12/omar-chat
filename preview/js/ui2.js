/* لمة — الإعدادات، الحالات، المكالمات، لوحة الإدارة */
(function () {
  'use strict';
  const LM = window.LM, S = LM.state, $ = LM.$, el = LM.el, esc = LM.esc, icon = LM.icon;
  const ui = LM.ui;

  /* ================= الإعدادات ================= */
  function rowLine(ic, title, sub, onClick, right) {
    const r = el('div', 'row-line');
    if (ic) r.appendChild(el('span', '', icon(ic)));
    const t = el('div', 'rl-txt');
    t.appendChild(el('b', null, esc(title)));
    if (sub) t.appendChild(el('small', null, esc(sub)));
    r.appendChild(t);
    if (right) r.appendChild(right);
    if (onClick) r.addEventListener('click', onClick);
    return r;
  }

  function switchEl(on, onChange) {
    const s = el('div', 'switch' + (on ? ' on' : ''));
    s.addEventListener('click', (e) => { e.stopPropagation(); s.classList.toggle('on'); onChange(s.classList.contains('on')); });
    return s;
  }

  ui.renderSettings = function () {
    const box = $('pane-settings'); if (!box || !S.me) return;
    box.innerHTML = '';
    const wrap = el('div', 'settings');

    const profRow = el('div', 'prof-row');
    profRow.appendChild(ui.avatarEl(S.me.name, S.me.avatar));
    const pt = el('div', 'rl-txt');
    pt.append(el('b', null, esc(S.me.name || '')), el('small', null, esc(S.me.about || S.me.phone || '')));
    profRow.appendChild(pt);
    profRow.appendChild(el('span', '', icon('edit')));
    profRow.addEventListener('click', ui.editProfile);
    wrap.appendChild(profRow);
    ui.hydrate(profRow);

    const sec1 = el('div', 'sec');
    sec1.appendChild(el('div', 'sec-head', 'الحساب'));
    sec1.appendChild(rowLine('phone', S.me.phone, 'رقم الموبايل', null));
    sec1.appendChild(rowLine('lock', 'تغيير كلمة السر', 'خليها حاجة تفتكرها', ui.changePassword));
    if (S.me.is_admin) sec1.appendChild(rowLine('users', 'لوحة الإدارة', 'الأعضاء والأكواد', () => ui.openAdmin()));
    else sec1.appendChild(rowLine('lock', 'كود الأدمن', 'لو معاك الكود اكتبه', ui.adminCodeSheet));
    wrap.appendChild(sec1);

    const sec2 = el('div', 'sec');
    sec2.appendChild(el('div', 'sec-head', 'الشكل والإشعارات'));
    const themeOn = LM.getTheme() === 'dark';
    sec2.appendChild(rowLine('settings', 'الوضع الليلي', themeOn ? 'شغال' : 'مقفول', null, switchEl(themeOn, (on) => LM.setTheme(on ? 'dark' : 'light'))));
    const notifOn = ('Notification' in window) && Notification.permission === 'granted';
    sec2.appendChild(rowLine('bell', 'الإشعارات', notifOn ? 'مسموح' : 'دوس تفعّل', () => {
      if ('Notification' in window) Notification.requestPermission().then(() => ui.renderSettings());
    }, switchEl(notifOn, (on) => { if (on) LM.askNotifications(); })));
    wrap.appendChild(sec2);

    const sec3 = el('div', 'sec');
    sec3.appendChild(el('div', 'sec-head', 'تاني'));
    sec3.appendChild(rowLine('info', 'لمة', 'نسخة ٢.٠ — شات الأصحاب'));
    sec3.appendChild(rowLine('logout', 'خروج من الحساب', '', async () => {
      if (!confirm('تخرج من الحساب؟')) return;
      await LM.sb.auth.signOut(); location.reload();
    }));
    sec3.appendChild(rowLine('trash', 'حذف الحساب', 'بيمسح حسابك ورسايلك خالص', ui.deleteAccount));
    wrap.appendChild(sec3);

    box.appendChild(wrap);
  };

  ui.editProfile = function () {
    const box = el('div');
    const head = el('div', 'prof');
    const avWrap = el('div', 'av-wrap');
    const av = ui.avatarEl(S.me.name, S.me.avatar);
    avWrap.appendChild(av);
    const cam = el('button', 'cam', icon('camera'));
    avWrap.appendChild(cam);
    head.appendChild(avWrap);
    head.appendChild(el('small', null, 'دوس على الكاميرا تغيّر صورتك'));
    box.appendChild(head);
    ui.hydrate(head);

    const nameF = el('div', 'field'); const nameInp = el('input'); nameInp.value = S.me.name || ''; nameInp.maxLength = 40;
    nameF.append(el('span', null, 'اسمك'), nameInp);
    const aboutF = el('div', 'field'); const aboutInp = el('input'); aboutInp.value = S.me.about || ''; aboutInp.placeholder = 'حالة أو نبذة قصيرة'; aboutInp.maxLength = 120;
    aboutF.append(el('span', null, 'الحالة'), aboutInp);
    const save = el('button', 'btn primary', 'حفظ');
    box.append(nameF, aboutF, save);

    const s = ui.sheet('تعديل الحساب', box);

    let newAvatar = null;
    cam.addEventListener('click', () => {
      const inp = el('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.addEventListener('change', async () => {
        const f = inp.files[0]; if (!f) return;
        LM.toast('بيرفع الصورة…');
        try {
          const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
          newAvatar = await LM.media.upload(f, ext, 'avatar');
          const u = await LM.media.url(newAvatar);
          av.innerHTML = '<img src="' + u + '" alt="">';
        } catch (e) { LM.toast('الصورة مرتفعتش'); }
      });
      inp.click();
    });

    save.addEventListener('click', async () => {
      save.disabled = true; save.textContent = 'بيحفظ…';
      try {
        await LM.api.updateProfile(nameInp.value.trim() || S.me.name, aboutInp.value.trim(), newAvatar);
        const { data: prof } = await LM.sb.from('chat_profiles').select('*').eq('id', S.me.id).maybeSingle();
        if (prof) S.me = { id: prof.id, name: prof.name, phone: prof.phone, avatar: prof.avatar_url, about: prof.about, is_admin: prof.is_admin, last_seen: prof.last_seen };
        await LM.api.loadProfiles();
        ui.renderMine(); ui.renderSettings(); ui.renderThreads(); ui.renderChatHead();
        s.close(); LM.toast('اتحفظ ✓');
      } catch (e) { LM.toast('مش قادر أحفظ'); save.disabled = false; save.textContent = 'حفظ'; }
    });
  };

  ui.changePassword = function () {
    const box = el('div');
    const oldF = el('div', 'field'); const oldI = el('input'); oldI.type = 'password'; oldI.placeholder = 'كلمة السر الحالية';
    oldF.append(el('span', null, 'كلمة السر الحالية'), oldI);
    const newF = el('div', 'field'); const newI = el('input'); newI.type = 'password'; newI.placeholder = '6 حروف على الأقل';
    newF.append(el('span', null, 'كلمة السر الجديدة'), newI);
    const btn = el('button', 'btn primary', 'تغيير');
    const msg = el('p', 'msg');
    box.append(oldF, newF, btn, msg);
    const s = ui.sheet('تغيير كلمة السر', box);
    btn.addEventListener('click', async () => {
      if (newI.value.length < 6) { msg.textContent = 'الجديدة 6 حروف على الأقل'; return; }
      btn.disabled = true; btn.textContent = 'بيتحقق…';
      const email = LM.emailFor(S.me.phone);
      const { error: e1 } = await LM.sb.auth.signInWithPassword({ email: email, password: oldI.value });
      if (e1) { msg.textContent = 'كلمة السر الحالية غلط'; btn.disabled = false; btn.textContent = 'تغيير'; return; }
      const { error: e2 } = await LM.sb.auth.updateUser({ password: newI.value });
      btn.disabled = false; btn.textContent = 'تغيير';
      if (e2) { msg.textContent = e2.message; return; }
      msg.className = 'msg ok'; msg.textContent = 'اتغيرت ✓';
      setTimeout(() => s.close(), 900);
    });
  };

  ui.deleteAccount = function () {
    const box = el('div');
    box.appendChild(el('p', '', 'ده بيمسح حسابك وكل رسايلك نهائي. مش هينفع ترجّعها.'));
    const inp = el('input'); inp.placeholder = 'اكتب كلمة السر للتأكيد';
    const btn = el('button', 'btn danger', 'احذف حسابي');
    const msg = el('p', 'msg');
    box.append(inp, btn, msg);
    ui.sheet('حذف الحساب', box);
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      const { error } = await LM.sb.auth.signInWithPassword({ email: LM.emailFor(S.me.phone), password: inp.value });
      if (error) { msg.textContent = 'كلمة السر غلط'; btn.disabled = false; return; }
      try {
        await LM.api.deleteAccount();
        await LM.sb.auth.signOut();
        location.reload();
      } catch (e) { msg.textContent = 'مش قادر أحذف الحساب'; btn.disabled = false; }
    });
  };

  /* ================= الحالات ================= */
  ui.refreshStatus = async function () {
    try {
      S.statusFeed = await LM.api.statusFeed();
    } catch (e) { S.statusFeed = []; }
    ui.renderStatusList();
    const unseen = (S.statusFeed || []).some((u) => !u.is_me && u.unseen > 0);
    const dot = $('nav-status-dot'); if (dot) dot.hidden = !unseen;
  };

  ui.renderStatusList = function () {
    const box = $('status-list'); if (!box) return;
    box.innerHTML = '';
    const feed = S.statusFeed || [];
    const mine = feed.find((u) => u.is_me);
    const addRow = $('status-add');
    if (addRow) {
      const small = addRow.querySelector('small');
      if (small) small.textContent = mine ? mine.items.length + ' حالة نشطة' : 'اعمل حالة';
    }
    const others = feed.filter((u) => !u.is_me);
    if (!others.length) box.appendChild(el('div', 'sec-label', 'مفيش حالات من أصحابك دلوقتي'));
    others.forEach((u) => {
      const row = el('div', 'status-row');
      const av = ui.avatarEl(u.name, u.avatar_url, u.unseen > 0 ? 'ring' : 'ring new');
      row.appendChild(av);
      const txt = el('div', 's-txt');
      txt.append(el('b', null, esc(u.name)), el('small', null, LM.ago(u.last_at)));
      row.appendChild(txt);
      row.addEventListener('click', () => ui.openStatusViewer(u.user_id));
      box.appendChild(row);
      ui.hydrate(row);
    });
  };

  ui.createStatus = function () {
    const box = el('div');
    const b1 = el('button', 'btn primary', '📷 صورة');
    const b2 = el('button', 'btn ghost', '✍️ نص');
    box.append(b1, b2);
    const s = ui.sheet('حالة جديدة', box);

    b1.addEventListener('click', () => {
      const inp = el('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.addEventListener('change', async () => {
        const f = inp.files[0]; if (!f) return;
        s.close();
        LM.toast('بيرفع الحالة…');
        try {
          const ext = (f.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
          const path = await LM.media.upload(f, ext, 'status');
          await LM.api.statusPost('image', path, '', null);
          await ui.refreshStatus(); LM.toast('الحالة اتنشرت ✓');
        } catch (e) { LM.toast('مش قادر أنشر الحالة'); }
      });
      inp.click();
    });

    b2.addEventListener('click', () => {
      s.close();
      const b = el('div');
      const ta = el('textarea'); ta.rows = 4; ta.placeholder = 'اكتب حالتك…';
      ta.style.cssText = 'background:var(--panel);border:1px solid var(--line);border-radius:11px;padding:12px;color:var(--txt);font-size:16px;width:100%';
      const colors = ['#005c4b', '#1f3b73', '#6b2d5c', '#7a4a1e', '#2b2b2b'];
      let bg = colors[0];
      const row = el('div', '', '');
      row.style.cssText = 'display:flex;gap:8px;padding:6px 0';
      colors.forEach((c) => {
        const d = el('button', '', ''); d.style.cssText = 'width:30px;height:30px;border-radius:50%;background:' + c + ';border:2px solid ' + (c === bg ? '#fff' : 'transparent');
        d.addEventListener('click', () => { bg = c; row.querySelectorAll('button').forEach((x) => x.style.border = '2px solid transparent'); d.style.border = '2px solid #fff'; });
        row.appendChild(d);
      });
      const go = el('button', 'btn primary', 'انشر');
      b.append(ta, row, go);
      const s2 = ui.sheet('حالة نصية', b);
      go.addEventListener('click', async () => {
        const txt = ta.value.trim(); if (!txt) return;
        go.disabled = true;
        try { await LM.api.statusPost('text', null, txt, bg); await ui.refreshStatus(); s2.close(); LM.toast('الحالة اتنشرت ✓'); }
        catch (e) { LM.toast('مش قادر أنشر'); go.disabled = false; }
      });
    });
  };

  ui.openStatusViewer = function (userId) {
    const user = (S.statusFeed || []).find((u) => u.user_id === userId);
    if (!user || !user.items.length) return;
    let idx = 0, timer = null, paused = false;
    const root = el('div', 'st-view');
    const bars = el('div', 'st-bars');
    user.items.forEach(() => { const i = el('i'); i.appendChild(el('b')); bars.appendChild(i); });
    const head = el('div', 'st-head');
    head.appendChild(ui.avatarEl(user.name, user.avatar_url));
    const ht = el('div'); ht.style.flex = '1';
    ht.append(el('b', null, esc(user.name)), el('small', null, ''));
    head.appendChild(ht);
    const x = el('button', 'ic', icon('close')); x.style.color = '#fff';
    head.appendChild(x);
    const body = el('div', 'st-body');
    const taps = el('div', 'st-tap');
    const left = el('div'), right = el('div');
    taps.append(left, right);
    const foot = el('div', 'st-foot');
    const footTxt = el('span', 'grow', '');
    foot.appendChild(footTxt);
    root.append(bars, head, body, taps, foot);
    $('overlays').appendChild(root);
    ui.hydrate(root);

    const stop = () => { clearTimeout(timer); root.remove(); ui.refreshStatus(); };

    const show = () => {
      const it = user.items[idx];
      body.innerHTML = '';
      if (it.kind === 'text') {
        const t = el('div', 'st-text', esc(it.caption || ''));
        t.style.background = it.bg || '#005c4b';
        body.appendChild(t);
      } else {
        const img = el('img');
        LM.media.url(it.media).then((u) => { if (u) img.src = u; });
        body.appendChild(img);
        if (it.caption) {
          const c = el('div', '', esc(it.caption));
          c.style.cssText = 'position:absolute;bottom:12px;right:12px;left:12px;text-align:center;color:#fff;font-size:15px;text-shadow:0 1px 3px #000';
          body.appendChild(c);
        }
      }
      Array.from(bars.children).forEach((b, i) => { const fill = b.firstChild; fill.style.width = i < idx ? '100%' : '0%'; });
      head.querySelector('small').textContent = LM.ago(it.created_at);
      if (user.is_me) {
        footTxt.innerHTML = icon('eye') + ' ' + (it.views || 0) + ' مشاهدة';
        foot.style.cursor = 'pointer';
        foot.onclick = async () => {
          const v = await LM.api.statusViewers(it.id);
          ui.sheet('اللي شافوا الحالة', (() => {
            const b = el('div');
            if (!v.length) b.appendChild(el('div', 'sec-label', 'لسه محدش شاف'));
            v.forEach((p) => {
              const r = el('div', 'row-line');
              r.appendChild(ui.avatarEl(p.name, p.avatar));
              const t = el('div', 'rl-txt');
              t.append(el('b', null, esc(p.name)), el('small', null, LM.ago(p.at)));
              r.appendChild(t); b.appendChild(r);
            });
            ui.hydrate(b);
            return b;
          })());
        };
      } else {
        footTxt.innerHTML = 'دوس على يمين أو شمال للتنقل';
        LM.api.statusView(it.id);
      }
      clearTimeout(timer);
      const dur = it.kind === 'text' ? 7000 : 5000;
      const start = Date.now();
      const fill = bars.children[idx].firstChild;
      const tick = () => {
        if (paused) { timer = setTimeout(tick, 120); return; }
        const p = Math.min(1, (Date.now() - start) / dur);
        fill.style.width = (p * 100) + '%';
        if (p >= 1) next(); else timer = setTimeout(tick, 80);
      };
      tick();
    };

    const next = () => { if (idx < user.items.length - 1) { idx++; show(); } else stop(); };
    const prev = () => { if (idx > 0) { idx--; show(); } };
    left.addEventListener('click', prev);
    right.addEventListener('click', next);
    x.addEventListener('click', stop);
    body.addEventListener('touchstart', () => { paused = true; });
    body.addEventListener('touchend', () => { paused = false; });
    show();
  };

  /* ================= المكالمات ================= */
  ui.refreshCalls = async function () {
    const box = $('calls-list'); if (!box) return;
    const rows = await LM.api.callsList();
    box.innerHTML = '';
    if (!rows.length) { box.appendChild(el('div', 'sec-label', 'مفيش مكالمات لسه')); return; }
    rows.forEach((c) => {
      const t = (S.threads || []).find((x) => x.thread_id === c.thread_id);
      const isGroup = t && t.kind === 'group';
      const other = t ? LM.other(t) : null;
      const name = isGroup ? LM.title(t) : (other ? other.name : (LM.profile(c.caller_id).name || 'محادثة'));
      const missed = ['missed', 'declined', 'failed'].includes(c.status);
      const row = el('div', 'call-row');
      row.appendChild(ui.avatarEl(name, isGroup ? t.avatar_url : (other && other.avatar)));
      const txt = el('div', 'c-txt');
      txt.appendChild(el('b', null, esc(name)));
      const sub = el('small', missed ? 'miss' : '');
      sub.innerHTML = icon(c.kind === 'video' ? 'video' : 'phone') + ' ' +
        (missed ? (c.caller_id === S.me.id ? 'مكالمة صادرة' : 'مكالمة فايتة') : (c.status === 'answered' ? 'مكالمة تمت' : 'مكالمة')) +
        ' · ' + LM.timeOf(c.started_at);
      txt.appendChild(sub);
      row.appendChild(txt);
      const b = el('button', 'ic c-btn', icon(c.kind === 'video' ? 'video' : 'phone'));
      b.addEventListener('click', () => LM.calls.start(c.thread_id, c.kind));
      row.appendChild(b);
      box.appendChild(row);
      ui.hydrate(row);
    });
  };

  /* ================= لوحة الإدارة ================= */
  ui.adminCodeSheet = function () {
    const box = el('div');
    const inp = el('input'); inp.type = 'password'; inp.placeholder = 'كود الأدمن';
    const btn = el('button', 'btn primary', 'دخول');
    const msg = el('p', 'msg');
    box.append(inp, btn, msg);
    const s = ui.sheet('كود الأدمن', box);
    btn.addEventListener('click', async () => {
      const { data, error } = await LM.sb.rpc('chat_admin_login', { p_code: inp.value.trim() });
      if (error) { msg.textContent = error.message; return; }
      if (!data) { msg.textContent = 'الكود غلط'; return; }
      S.me.is_admin = true; s.close(); ui.renderSettings(); ui.openAdmin();
    });
  };

  ui.openAdmin = async function () {
    if (!S.me) return;
    if (!S.me.is_admin) return ui.adminCodeSheet();
    const box = el('div');
    const tabs = el('div', 'tabs small');
    const panes = {};
    ['users', 'groups', 'invites', 'settings'].forEach((k, i) => {
      const b = el('button', 'tab' + (i === 0 ? ' is-on' : ''), { users: 'الأعضاء', groups: 'الجروبات', invites: 'الأكواد', settings: 'إعدادات' }[k]);
      b.addEventListener('click', () => {
        tabs.querySelectorAll('.tab').forEach((x) => x.classList.toggle('is-on', x === b));
        Object.keys(panes).forEach((p) => panes[p].hidden = p !== k);
      });
      tabs.appendChild(b);
      const pane = el('div'); pane.hidden = i !== 0; panes[k] = pane;
    });
    box.appendChild(tabs);
    Object.keys(panes).forEach((k) => box.appendChild(panes[k]));
    const s = ui.sheet('لوحة الإدارة', box, { wide: true });

    // الأعضاء
    const { data: users } = await LM.sb.rpc('chat_admin_users');
    (users || []).forEach((u) => {
      const r = el('div', 'row-line');
      r.appendChild(ui.avatarEl(u.name, u.avatar_url));
      const t = el('div', 'rl-txt');
      t.append(el('b', null, esc(u.name) + (u.is_admin ? ' · أدمن' : '')), el('small', null, esc(u.phone) + ' · ' + u.msg_count + ' رسالة · آخر ظهور ' + (u.last_seen ? LM.timeOf(u.last_seen) : '—')));
      r.appendChild(t);
      if (u.id !== S.me.id) {
        const del = el('button', 'btn danger', 'شيله');
        del.style.cssText = 'padding:6px 10px;font-size:12px';
        del.addEventListener('click', async () => {
          if (!confirm('تشيل ' + u.name + ' من الشات؟')) return;
          const { error } = await LM.sb.rpc('chat_admin_remove_user', { p_user: u.id });
          if (error) return LM.toast(error.message);
          LM.toast('اتشال'); s.close(); LM.api.loadProfiles(); LM.api.loadThreads();
        });
        r.appendChild(del);
      }
      panes.users.appendChild(r);
    });
    if (!(users || []).length) panes.users.appendChild(el('div', 'sec-label', 'مفيش أعضاء'));

    // الجروبات
    const { data: threads } = await LM.sb.rpc('chat_admin_threads');
    (threads || []).forEach((t) => {
      const r = el('div', 'row-line');
      const txt = el('div', 'rl-txt');
      txt.append(el('b', null, (t.kind === 'group' ? '👥 ' : '💬 ') + esc(t.name || 'محادثة فردية')), el('small', null, esc(t.member_names || '') + ' · ' + t.msg_count + ' رسالة'));
      r.appendChild(txt);
      const open = el('button', 'btn ghost', 'الرسايل');
      open.style.cssText = 'padding:6px 10px;font-size:12px';
      open.addEventListener('click', async () => {
        const { data: msgs } = await LM.sb.rpc('chat_admin_messages', { p_thread: t.thread_id });
        const b = el('div');
        (msgs || []).forEach((m) => {
          const row = el('div', 'row-line');
          const x = el('div', 'rl-txt');
          x.append(el('b', null, esc(m.sender_name)), el('small', null, esc(m.body)));
          row.appendChild(x);
          row.appendChild(el('small', null, LM.timeOf(m.created_at)));
          b.appendChild(row);
        });
        if (!(msgs || []).length) b.appendChild(el('div', 'sec-label', 'مفيش رسايل'));
        ui.sheet(t.name || t.member_names || 'الرسايل', b, { wide: true });
      });
      r.appendChild(open);
      panes.groups.appendChild(r);
    });

    // الأكواد
    const gen = el('button', 'btn primary', 'اعمل 5 أكواد');
    gen.addEventListener('click', async () => {
      const { data, error } = await LM.sb.rpc('chat_admin_create_invites', { p_count: 5, p_admin: false });
      if (error) return LM.toast(error.message);
      LM.toast('اتعملوا: ' + (data || []).join(' · '), 5000);
      s.close(); ui.openAdmin();
    });
    panes.invites.appendChild(gen);
    const { data: invites } = await LM.sb.rpc('chat_admin_invites');
    (invites || []).forEach((i) => {
      const r = el('div', 'row-line');
      const txt = el('div', 'rl-txt');
      txt.append(el('b', null, esc(i.code)), el('small', null, (i.used ? 'مستعمل' : 'متاح') + (i.is_admin ? ' · أدمن' : '')));
      r.appendChild(txt);
      if (!i.used) {
        const cp = el('button', 'btn ghost', 'انسخ');
        cp.style.cssText = 'padding:6px 10px;font-size:12px';
        cp.addEventListener('click', () => navigator.clipboard.writeText(i.code).then(() => LM.toast('اتنسخ: ' + i.code)));
        r.appendChild(cp);
      }
      panes.invites.appendChild(r);
    });

    // إعدادات
    const { data: stats } = await LM.sb.rpc('chat_admin_stats');
    const st = stats || {};
    [['المستخدمين', st.users], ['المحادثات', st.threads], ['الرسايل', st.messages]].forEach(([k, v]) => {
      const r = el('div', 'row-line');
      r.appendChild(el('div', 'rl-txt', '<b>' + esc(k) + '</b>'));
      r.appendChild(el('b', null, String(v == null ? '—' : v)));
      panes.settings.appendChild(r);
    });
    const oldI = el('input'); oldI.type = 'password'; oldI.placeholder = 'الكود الحالي';
    const newI = el('input'); newI.type = 'password'; newI.placeholder = 'الكود الجديد';
    const chg = el('button', 'btn primary', 'تغيير كود الأدمن');
    const cmsg = el('p', 'msg');
    const f = el('div', 'field');
    f.append(el('span', null, 'كود الأدمن'), oldI, newI, chg, cmsg);
    panes.settings.appendChild(f);
    chg.addEventListener('click', async () => {
      if (newI.value.trim().length < 6) { cmsg.textContent = 'الجديد 6 حروف على الأقل'; return; }
      const { data, error } = await LM.sb.rpc('chat_admin_set_code', { p_old: oldI.value.trim(), p_new: newI.value.trim() });
      if (error) { cmsg.textContent = error.message; return; }
      if (!data) { cmsg.textContent = 'الكود الحالي غلط'; return; }
      cmsg.className = 'msg ok'; cmsg.textContent = 'اتغير ✓';
      oldI.value = ''; newI.value = '';
    });
  };

  /* ================= تشغيل ================= */
  document.addEventListener('DOMContentLoaded', () => {
    ui.wireChrome();
    ui.wireComposer();
    $('status-add').addEventListener('click', ui.createStatus);
    $('nav-status-dot').hidden = true;
    if (LM.calls && LM.calls.init) LM.calls.init();
  });
})();
