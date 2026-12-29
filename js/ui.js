/* لمة — الواجهة: المحادثات والرسايل */
(function () {
  'use strict';
  const LM = window.LM, S = LM.state, $ = LM.$, el = LM.el, esc = LM.esc, icon = LM.icon;
  const ui = LM.ui = {};

  /* ---------- عناصر مشتركة ---------- */
  function avatarEl(name, avatar, cls) {
    const a = el('span', 'avatar ' + (cls || ''));
    a.textContent = LM.initials(name);
    if (avatar) a.setAttribute('data-av', avatar);
    return a;
  }
  ui.avatarEl = avatarEl;
  ui.hydrate = (root) => LM.hydrateAvatars(root);

  ui.sheet = function (title, node, opts) {
    opts = opts || {};
    const scrim = el('div', 'scrim' + (opts.center ? ' center-scrim' : ''));
    const sheet = el('div', 'sheet' + (opts.wide ? ' wide' : ''));
    const head = el('div', 'sheet-head');
    head.appendChild(el('b', null, esc(title)));
    const x = el('button', 'ic sm', icon('close'));
    head.appendChild(x);
    const body = el('div', 'sheet-body' + (opts.tight ? ' tight' : ''));
    if (node) body.appendChild(node);
    sheet.append(head, body);
    scrim.appendChild(sheet);
    $('overlays').appendChild(scrim);
    const close = () => scrim.remove();
    x.addEventListener('click', close);
    scrim.addEventListener('click', (e) => { if (e.target === scrim) close(); });
    return { root: scrim, body, close };
  };

  ui.menu = function (items) {
    const scrim = el('div', 'scrim center-scrim');
    const menu = el('div', 'menu');
    items.forEach((it) => {
      const b = el('button', it.danger ? 'danger' : '', (it.icon ? icon(it.icon) : '') + '<span>' + esc(it.label) + '</span>');
      b.addEventListener('click', () => { scrim.remove(); it.onClick && it.onClick(); });
      menu.appendChild(b);
    });
    scrim.appendChild(menu);
    $('overlays').appendChild(scrim);
    scrim.addEventListener('click', (e) => { if (e.target === scrim) scrim.remove(); });
    return scrim;
  };

  ui.closePanels = function () {
    document.querySelectorAll('.panel').forEach((p) => p.remove());
  };

  /* ---------- الهيدر ---------- */
  ui.renderMine = function () {
    if (!S.me) return;
    $('lp-brand').textContent = 'لمة';
    $('lp-sub').textContent = 'أهلاً ' + (S.me.name || '');
  };

  /* ---------- قايمة المحادثات ---------- */
  function previewOf(t) {
    if (!t.last_at) return 'ابدأ الكلام';
    const mine = t.last_sender === S.me.id;
    let txt;
    if (t.last_kind === 'image') txt = '📷 صورة';
    else if (t.last_kind === 'voice') txt = '🎤 رسالة صوتية';
    else if (t.last_kind === 'sticker') txt = 'ستيكر';
    else if (t.last_kind === 'call') txt = '📞 مكالمة';
    else txt = t.last_body || '';
    const senderName = t.last_sender ? (LM.profile(t.last_sender).name || '') : '';
    const prefix = mine ? 'أنت: \u200E' : (t.kind === 'group' && senderName ? senderName + ': \u200E' : '');
    return prefix + txt;
  }

  ui.renderThreads = function () {
    const box = $('threads'); if (!box) return;
    const q = ($('q') && $('q').value || '').trim();
    let list = (S.threads || []).filter((t) => !t.archived);
    if (q) {
      list = list.filter((t) => {
        const title = LM.title(t);
        if (title.includes(q)) return true;
        return (t.members || []).some((m) => (m.name || '').includes(q) || (m.phone || '').includes(q));
      });
    }
    list.sort((a, b) => new Date(b.last_at || 0) - new Date(a.last_at || 0));
    box.innerHTML = '';
    if (!list.length) {
      box.appendChild(el('div', 'sec-label', q ? 'مفيش نتايج' : 'مفيش محادثات لسه — اضغط ＋ وابدأ'));
    }
    list.forEach((t) => {
      const title = LM.title(t);
      const other = t.kind === 'dm' ? LM.other(t) : null;
      const row = el('div', 'thread' + (t.thread_id === S.threadId ? ' is-on' : ''));
      row.appendChild(avatarEl(title, t.kind === 'group' ? t.avatar_url : (other && other.avatar), t.kind === 'group' ? 'grp' : ''));
      const body = el('div', 't-body');
      const top = el('div', 't-top');
      top.appendChild(el('span', 't-name', esc(title)));
      top.appendChild(el('span', 't-time', t.last_at ? LM.timeOf(t.last_at) : ''));
      const last = el('div', 't-last');
      const txt = el('span', 'txt', esc(previewOf(t)));
      last.appendChild(txt);
      if (t.muted) last.appendChild(el('span', 't-flags', icon('mute')));
      body.append(top, last);
      row.appendChild(body);
      if (t.unread > 0) row.appendChild(el('span', 'badge' + (t.muted ? ' mut' : ''), t.unread > 99 ? '99+' : String(t.unread)));
      row.addEventListener('click', () => ui.openThread(t.thread_id));
      box.appendChild(row);
    });
    ui.hydrate(box);

    const arch = (S.threads || []).filter((t) => t.archived);
    $('archived-row').hidden = !arch.length;
    $('archived-count').textContent = arch.length;

    const unread = (S.threads || []).reduce((n, t) => n + (t.archived ? 0 : Number(t.unread || 0)), 0);
    const badge = $('nav-unread');
    badge.hidden = !unread; badge.textContent = unread > 99 ? '99+' : String(unread);
    document.title = (unread ? '(' + unread + ') ' : '') + 'لمة';
  };

  /* ---------- الهيدر بتاع الشات ---------- */
  ui.renderChatHead = function () {
    const t = LM.thread(); if (!t) return;
    const title = LM.title(t);
    const other = t.kind === 'dm' ? LM.other(t) : null;
    const av = $('chat-av');
    av.className = 'avatar ' + (t.kind === 'group' ? 'grp' : '');
    av.textContent = LM.initials(title);
    av.innerHTML = '';
    av.textContent = LM.initials(title);
    if (t.kind === 'group' ? t.avatar_url : (other && other.avatar)) {
      av.setAttribute('data-av', t.kind === 'group' ? t.avatar_url : other.avatar);
      ui.hydrate(av.parentNode);
    }
    $('chat-name').textContent = title;
    const sub = $('chat-sub');
    sub.className = '';
    const typing = S.typing[t.thread_id];
    if (typing && Date.now() - typing.ts < 3200) {
      sub.className = 'typing';
      sub.textContent = (typing.name ? typing.name + ' ' : '') + 'بيكتب…';
      return;
    }
    if (t.kind === 'group') {
      sub.textContent = (t.members || []).length + ' أعضاء';
    } else if (other) {
      sub.textContent = LM.isOnline(other.id) ? 'متصل دلوقتي' : (other.last_seen ? 'آخر ظهور ' + LM.ago(other.last_seen) : other.phone || '');
    }
  };

  ui.showTyping = function () {
    const t = LM.thread(); if (!t) return;
    const sub = $('chat-sub');
    const typing = S.typing[t.thread_id];
    if (typing) { sub.className = 'typing'; sub.textContent = (typing.name ? typing.name + ' ' : '') + 'بيكتب…'; }
  };

  /* ---------- فتح محادثة ---------- */
  ui.openThread = async function (id) {
    S.threadId = id; S.reply = null;
    $('reply-bar').hidden = true;
    $('app').classList.add('open-chat');
    $('chat-empty').hidden = true;
    $('composer').hidden = false;
    ui.renderThreads();
    ui.renderChatHead();
    $('msgs').innerHTML = '<div class="day">بتحميل…</div>';
    await LM.api.loadMessages(id);
    ui.renderMessages();
    ui.scrollBottom();
    LM.api.markRead();
    LM.attachTyping(id);
    ui.updateComposerMode();
  };

  ui.scrollBottom = function () { const m = $('msgs'); if (m) m.scrollTop = m.scrollHeight + 999; };

  /* ---------- الرسايل ---------- */
  function tickFor(m) {
    const t = LM.thread(m.thread_id); if (!t) return 'check';
    const others = (t.members || []).filter((x) => x.id !== m.sender_id);
    if (!others.length) return 'check';
    const readAll = others.every((o) => o.last_read && new Date(o.last_read) >= new Date(m.created_at));
    if (readAll) return 'read';
    const deliveredAll = others.every((o) => LM.isOnline(o.id) || (o.last_seen && new Date(o.last_seen) >= new Date(m.created_at)));
    return deliveredAll ? 'delivered' : 'sent';
  }

  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }

  function quoteEl(m) {
    if (!m.reply_to) return null;
    const src = S.messages.find((x) => x.id === Number(m.reply_to));
    const name = src ? (src.sender_id === S.me.id ? 'أنت' : (LM.profile(src.sender_id).name || '')) : '';
    const body = src ? (src.deleted_at ? 'رسالة متمسوحة' : (src.kind === 'image' ? '📷 صورة' : src.kind === 'voice' ? '🎤 رسالة صوتية' : src.kind === 'sticker' ? 'ستيكر' : src.body)) : 'رسالة';
    const q = el('div', 'quote');
    const txt = el('div', 'q-txt');
    txt.append(el('b', null, esc(name)), el('small', null, esc(body)));
    q.appendChild(txt);
    q.addEventListener('click', () => {
      if (!src) return;
      const node = document.querySelector('[data-mid="' + src.id + '"]');
      if (node) { node.scrollIntoView({ block: 'center', behavior: 'smooth' }); node.style.transition = 'background .4s'; }
    });
    return q;
  }

  function bubbleFor(m) {
    const mine = m.sender_id === S.me.id;
    const t = LM.thread(m.thread_id);
    const row = el('div', 'row ' + (mine ? 'me' : 'other'));
    row.dataset.mid = m.id;
    const bub = el('div', 'bub');

    if (!mine && t && t.kind === 'group') bub.appendChild(el('span', 'who', esc(LM.profile(m.sender_id).name || '')));

    if (m.deleted_at) {
      bub.classList.add('deleted');
      bub.appendChild(el('div', 'txt', '🚫 الرسالة دي اتمسحت'));
    } else {
      const q = quoteEl(m); if (q) bub.appendChild(q);
      const meta = el('div', 'meta');
      meta.appendChild(el('span', null, LM.timeOf(m.created_at)));
      if (mine) meta.appendChild(el('span', 'tick ' + tickFor(m), icon(tickFor(m) === 'sent' ? 'check' : 'checks')));

      if (m.kind === 'image') {
        const img = el('img', 'm-img'); img.alt = 'صورة';
        img.addEventListener('click', () => LM.media.lightbox(m.media_url));
        bub.appendChild(img);
        LM.media.url(m.media_url).then((u) => { if (u) img.src = u; });
        if (m.body) bub.appendChild(el('div', 'txt', linkify(m.body)));
        bub.appendChild(meta);
      } else if (m.kind === 'voice') {
        bub.appendChild(LM.media.voiceEl(m.media_url, (m.media_meta && m.media_meta.duration) || 0));
        bub.appendChild(meta);
      } else if (m.kind === 'sticker') {
        const st = LM.media.stickerById(m.body);
        const card = el('div', 'sticker-card');
        card.style.cssText = 'font-size:56px;line-height:1;text-align:center;padding:6px 10px';
        card.innerHTML = '<div>' + (st ? st.e : '🙂') + '</div>' + (st && st.t ? '<div style="font-size:13px;color:var(--mut);margin-top:2px">' + esc(st.t) + '</div>' : '');
        bub.classList.add('emoji-only');
        bub.appendChild(card);
        bub.appendChild(meta);
      } else if (m.kind === 'call') {
        bub.appendChild(el('div', 'txt', esc(m.body || '📞 مكالمة')));
        bub.appendChild(meta);
      } else {
        const txt = el('div', 'txt', linkify(m.body || ''));
        if ((m.body || '').trim() && [...(m.body || '').trim()].length <= 4 && /^\p{Emoji}/u.test((m.body || '').trim())) {
          bub.classList.add('emoji-only');
          bub.appendChild(el('div', null, esc(m.body)));
          bub.appendChild(meta);
        } else {
          bub.appendChild(txt);
          bub.appendChild(meta);
        }
      }
    }

    const reacts = S.reactions[m.id];
    if (reacts && reacts.length) {
      const wrap = el('div', 'reacts');
      const groups = {};
      reacts.forEach((r) => { groups[r.emoji] = (groups[r.emoji] || 0) + 1; });
      Object.keys(groups).forEach((e) => wrap.appendChild(el('span', 'react', esc(e) + (groups[e] > 1 ? ' ' + groups[e] : ''))));
      bub.appendChild(wrap);
    }

    row.appendChild(bub);
    attachContext(row, m);
    return row;
  }

  function attachContext(row, m) {
    let timer = null, moved = false;
    const open = () => { if (!m.deleted_at) ui.messageMenu(m); };
    row.addEventListener('contextmenu', (e) => { e.preventDefault(); open(); });
    row.addEventListener('touchstart', (e) => { moved = false; timer = setTimeout(() => { if (!moved) open(); }, 480); }, { passive: true });
    row.addEventListener('touchmove', () => { moved = true; clearTimeout(timer); }, { passive: true });
    row.addEventListener('touchend', () => clearTimeout(timer));
    row.addEventListener('dblclick', () => {
      LM.api.react(m.id, '❤️').then(() => ui.renderMessages());
    });
  }

  ui.renderMessages = function () {
    const box = $('msgs'); if (!box) return;
    const frag = document.createDocumentFragment();
    let lastDay = '';
    (S.messages || []).forEach((m) => {
      const day = new Date(m.created_at).toDateString();
      if (day !== lastDay) { lastDay = day; frag.appendChild(el('div', 'day', esc(LM.dayLabel(m.created_at)))); }
      frag.appendChild(bubbleFor(m));
    });
    if (!S.messages.length) frag.appendChild(el('div', 'day', 'مفيش رسايل لسه — اكتب أول رسالة'));
    box.innerHTML = '';
    box.appendChild(frag);
    ui.hydrate(box);
  };

  ui.messageMenu = function (m) {
    const mine = m.sender_id === S.me.id;
    const scrim = el('div', 'scrim center-scrim');
    const menu = el('div', 'menu');
    const emo = el('div', '', '');
    emo.style.cssText = 'display:flex;justify-content:space-around;padding:10px 6px;font-size:23px;border-bottom:1px solid var(--line)';
    ['❤️', '😂', '👍', '😮', '😢', '🙏'].forEach((e) => {
      const b = el('button', '', e); b.style.cssText = 'width:auto;padding:4px 6px;border:0';
      b.addEventListener('click', async () => { scrim.remove(); await LM.api.react(m.id, e); ui.renderMessages(); });
      emo.appendChild(b);
    });
    menu.appendChild(emo);
    const add = (label, ic, fn, danger) => {
      const b = el('button', danger ? 'danger' : '', icon(ic) + '<span>' + esc(label) + '</span>');
      b.addEventListener('click', () => { scrim.remove(); fn(); });
      menu.appendChild(b);
    };
    add('رد', 'reply', () => ui.setReply(m));
    if (m.kind === 'text' || m.kind === 'image') add('انسخ', 'copy', () => { navigator.clipboard.writeText(m.body || '').then(() => LM.toast('اتنسخ')).catch(() => {}); });
    if (mine) add('امسح', 'trash', async () => {
      if (!confirm('تمسح الرسالة دي للكل؟')) return;
      await LM.api.deleteMessage(m.id);
      const i = S.messages.findIndex((x) => x.id === m.id);
      if (i > -1) { S.messages[i].deleted_at = new Date().toISOString(); S.messages[i].body = ''; }
      ui.renderMessages();
    }, true);
    scrim.appendChild(menu);
    $('overlays').appendChild(scrim);
    scrim.addEventListener('click', (e) => { if (e.target === scrim) scrim.remove(); });
  };

  ui.setReply = function (m) {
    S.reply = m.id;
    $('reply-bar').hidden = false;
    $('rb-name').textContent = m.sender_id === S.me.id ? 'أنت' : (LM.profile(m.sender_id).name || '');
    $('rb-body').textContent = m.kind === 'image' ? '📷 صورة' : m.kind === 'voice' ? '🎤 رسالة صوتية' : m.kind === 'sticker' ? 'ستيكر' : (m.body || '');
    $('input').focus();
  };

  ui.afterSend = async function (row) {
    S.reply = null; $('reply-bar').hidden = true;
    if (row && !S.messages.some((x) => Number(x.id) === Number(row.id))) {
      S.messages.push({ ...row, id: Number(row.id) });
      S.messages.sort((a, b) => a.id - b.id);
      ui.renderMessages(); ui.scrollBottom();
    }
    await LM.api.loadThreads();
    ui.updateComposerMode();
  };

  /* ---------- الكتابة والإرسال ---------- */
  ui.updateComposerMode = function () {
    const has = ($('input').value || '').trim().length > 0;
    $('composer').classList.toggle('mic-mode', !has);
    $('btn-send').style.display = has ? 'grid' : 'none';
    $('btn-mic').style.display = has ? 'none' : 'grid';
  };

  ui.wireComposer = function () {
    const input = $('input');
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
      ui.updateComposerMode();
      LM.sendTyping();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('composer').requestSubmit(); }
    });

    $('composer').addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = input.value.trim();
      if (!body || !S.threadId) return;
      input.value = ''; input.style.height = 'auto';
      ui.updateComposerMode();
      try {
        const row = await LM.api.send({ body: body, kind: 'text', reply: S.reply });
        await ui.afterSend(row);
      } catch (err) { LM.toast('الرسالة مبعتتش: ' + (err.message || '')); }
    });

    $('btn-mic').addEventListener('click', () => {
      if (LM.media.isRecording()) LM.media.stopRec();
      else LM.media.startRec();
    });
    $('rec-cancel').addEventListener('click', () => LM.media.cancelRec());

    $('btn-attach').addEventListener('click', () => {
      ui.closePanels();
      ui.menu([
        { label: 'صورة من الجهاز', icon: 'image', onClick: () => LM.media.pickImage(false) },
        { label: 'كاميرا', icon: 'camera', onClick: () => LM.media.pickImage(true) },
        { label: 'ستيكر', icon: 'sticker', onClick: () => ui.toggleStickers() }
      ]);
    });
    $('btn-camera').addEventListener('click', () => LM.media.pickImage(true));
    $('btn-emoji').addEventListener('click', () => ui.toggleEmoji());
    $('btn-sticker').addEventListener('click', () => ui.toggleStickers());
    $('rb-close').addEventListener('click', () => { S.reply = null; $('reply-bar').hidden = true; });
  };

  ui.toggleEmoji = function () {
    const existing = document.getElementById('emoji-panel');
    ui.closePanels();
    if (existing) return;
    const p = el('div', 'panel'); p.id = 'emoji-panel';
    const grid = el('div', 'panel-grid');
    LM.media.emojiList.forEach((e) => {
      const b = el('button', '', e);
      b.addEventListener('click', () => {
        const inp = $('input');
        inp.value += e; inp.focus(); ui.updateComposerMode();
      });
      grid.appendChild(b);
    });
    p.appendChild(grid);
    document.getElementById('chat-pane').appendChild(p);
  };

  ui.toggleStickers = function () {
    const existing = document.getElementById('sticker-panel');
    ui.closePanels();
    if (existing) return;
    const p = el('div', 'panel'); p.id = 'sticker-panel';
    p.appendChild(el('div', 'panel-title', '<span>ستيكرز لمة</span><span>' + LM.media.stickers.length + ' ستيكر</span>'));
    const grid = el('div', 'stick-grid');
    LM.media.stickers.forEach((s) => {
      const b = el('button');
      b.innerHTML = '<div style="font-size:40px;line-height:1">' + s.e + '</div><div style="font-size:11px;color:var(--mut)">' + esc(s.t) + '</div>';
      b.addEventListener('click', async () => {
        ui.closePanels();
        try { const row = await LM.api.send({ kind: 'sticker', body: s.id, reply: S.reply }); await ui.afterSend(row); }
        catch (e) { LM.toast('الستيكر مبعتش'); }
      });
      grid.appendChild(b);
    });
    p.appendChild(grid);
    document.getElementById('chat-pane').appendChild(p);
  };

  /* ---------- منيو المحادثة ---------- */
  ui.openChatMenu = function () {
    const t = LM.thread(); if (!t) return;
    ui.menu([
      { label: 'معلومات المحادثة', icon: 'info', onClick: () => ui.openChatInfo() },
      { label: 'بحث في المحادثة', icon: 'search', onClick: () => ui.searchInChat() },
      { label: t.muted ? 'شيل الكتم' : 'اكتم المحادثة', icon: 'mute', onClick: async () => { await LM.api.setFlags(t.thread_id, { muted: !t.muted }); await LM.api.loadThreads(); LM.toast(t.muted ? 'الكتم اتشال' : 'المحادثة اتكتمت'); } },
      { label: t.archived ? 'شيل من المؤرشفة' : 'أرشف المحادثة', icon: 'archive', onClick: async () => { await LM.api.setFlags(t.thread_id, { archived: !t.archived }); await LM.api.loadThreads(); LM.toast(t.archived ? 'رجعت للقايمة' : 'اتأرشفت'); if (!t.archived) ui.back(); } },
      { label: 'امسح الرسايل عندي', icon: 'trash', onClick: async () => { if (!confirm('تمسح كل رسايل المحادثة من عندك؟')) return; await LM.api.clearChat(t.thread_id); S.messages = []; ui.renderMessages(); await LM.api.loadThreads(); LM.toast('اتمسحت'); } }
    ]);
  };

  ui.searchInChat = function () {
    const box = el('div');
    const inp = el('input'); inp.placeholder = 'دوّر في الرسايل…';
    const res = el('div');
    box.append(inp, res);
    const s = ui.sheet('بحث في المحادثة', box);
    inp.addEventListener('input', () => {
      const q = inp.value.trim();
      res.innerHTML = '';
      if (!q) return;
      (S.messages || []).filter((m) => (m.body || '').includes(q)).slice(-30).reverse().forEach((m) => {
        const row = el('div', 'row-line');
        const txt = el('div', 'rl-txt');
        txt.append(el('b', null, esc((LM.profile(m.sender_id).name || '') + ' · ' + LM.timeOf(m.created_at))), el('small', null, esc(m.body || '')));
        row.appendChild(txt);
        row.addEventListener('click', () => {
          s.close();
          const node = document.querySelector('[data-mid="' + m.id + '"]');
          if (node) node.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
        res.appendChild(row);
      });
      if (!res.children.length) res.appendChild(el('div', 'sec-label', 'مفيش نتايج'));
    });
    setTimeout(() => inp.focus(), 100);
  };

  ui.openChatInfo = async function () {
    const t = LM.thread(); if (!t) return;
    const info = await LM.api.threadInfo(t.thread_id);
    const box = el('div');
    const head = el('div', 'prof');
    const wrap = el('div', 'av-wrap');
    wrap.appendChild(avatarEl(LM.title(t), t.kind === 'group' ? t.avatar_url : (LM.other(t) || {}).avatar));
    head.appendChild(wrap);
    head.appendChild(el('b', null, esc(LM.title(t))));
    head.appendChild(el('small', null, t.kind === 'group' ? (info.members || []).length + ' أعضاء' : 'محادثة فردية'));
    box.appendChild(head);
    if (t.kind === 'group') {
      const nameInp = el('input'); nameInp.value = t.name || '';
      const save = el('button', 'btn primary', 'حفظ اسم الجروب');
      const f = el('div', 'field'); f.append(el('span', null, 'اسم الجروب'), nameInp, save);
      save.addEventListener('click', async () => {
        await LM.api.setGroup(t.thread_id, nameInp.value.trim(), null);
        await LM.api.loadThreads(); ui.renderChatHead(); LM.toast('اتحفظ');
      });
      box.appendChild(f);
    }
    box.appendChild(el('div', 'sec-label', 'الأعضاء'));
    (info.members || []).forEach((m) => {
      const row = el('div', 'row-line');
      row.appendChild(avatarEl(m.name, m.avatar));
      const txt = el('div', 'rl-txt');
      txt.append(el('b', null, esc(m.name) + (m.id === S.me.id ? ' (أنت)' : '')), el('small', null, esc(m.about || m.phone || '')));
      row.appendChild(txt);
      if (m.id !== S.me.id) {
        const b = el('button', 'ic sm', icon('phone'));
        b.addEventListener('click', () => {
          LM.api.openDM(m.id).then((tid) => { ui.closePanels(); document.querySelectorAll('.scrim').forEach((x) => x.remove()); ui.openThread(tid); });
        });
        row.appendChild(b);
      }
      box.appendChild(row);
    });
    if (t.kind === 'group') {
      const add = el('button', 'btn ghost', '＋ ضيف حد للجروب');
      add.addEventListener('click', () => ui.openAddMember(t.thread_id));
      box.appendChild(add);
    }
    ui.sheet('معلومات المحادثة', box, { wide: true });
    ui.hydrate(box);
  };

  /* ---------- محادثة جديدة / جروب / إضافة عضو ---------- */
  ui.openNewChat = function () {
    const box = el('div');
    const inp = el('input'); inp.placeholder = 'دوّر على حد بالاسم أو الرقم…';
    const list = el('div');
    const gname = el('input'); gname.placeholder = 'اسم الجروب';
    const picks = el('div');
    const make = el('button', 'btn primary', 'اعمل الجروب');
    box.append(inp, list, el('div', 'sec-label', 'أو اعمل جروب جديد'), gname, picks, make);

    const render = () => {
      const q = inp.value.trim();
      list.innerHTML = ''; picks.innerHTML = '';
      const others = S.profiles.filter((p) => p.id !== S.me.id);
      const shown = others.filter((p) => !q || (p.name || '').includes(q) || (p.phone || '').includes(q));
      if (!shown.length) list.appendChild(el('div', 'sec-label', others.length ? 'مفيش نتايج' : 'مفيش حد مسجل غيرك لسه'));
      shown.forEach((p) => {
        const row = el('div', 'row-line');
        row.appendChild(avatarEl(p.name, p.avatar));
        const txt = el('div', 'rl-txt');
        txt.append(el('b', null, esc(p.name)), el('small', null, esc(p.phone || '')));
        row.appendChild(txt);
        row.addEventListener('click', async () => {
          try { const tid = await LM.api.openDM(p.id); s.close(); await LM.api.loadThreads(); ui.openThread(tid); }
          catch (e) { LM.toast('مش قادر أفتح المحادثة'); }
        });
        list.appendChild(row);
      });
      others.forEach((p) => {
        const row = el('label', 'row-line');
        const cb = el('input'); cb.type = 'checkbox'; cb.value = p.id; cb.style.width = 'auto';
        row.appendChild(cb);
        row.appendChild(el('span', 'rl-txt', esc(p.name)));
        picks.appendChild(row);
      });
      ui.hydrate(list);
    };
    inp.addEventListener('input', render);
    make.addEventListener('click', async () => {
      const name = gname.value.trim();
      if (!name) return LM.toast('اكتب اسم الجروب');
      const ids = Array.from(picks.querySelectorAll('input:checked')).map((c) => c.value);
      try { const tid = await LM.api.createGroup(name, ids); s.close(); await LM.api.loadThreads(); ui.openThread(tid); }
      catch (e) { LM.toast(e.message || 'مش قادر أعمل الجروب'); }
    });
    render();
    const s = ui.sheet('محادثة جديدة', box, { wide: true });
  };

  ui.openAddMember = function (threadId) {
    const t = LM.thread(threadId);
    const have = new Set((t.members || []).map((m) => m.id));
    const box = el('div');
    const list = S.profiles.filter((p) => !have.has(p.id));
    if (!list.length) box.appendChild(el('div', 'sec-label', 'كل المسجلين موجودين في الجروب'));
    list.forEach((p) => {
      const row = el('div', 'row-line');
      row.appendChild(avatarEl(p.name, p.avatar));
      const txt = el('div', 'rl-txt');
      txt.append(el('b', null, esc(p.name)), el('small', null, esc(p.phone || '')));
      row.appendChild(txt);
      row.addEventListener('click', async () => {
        try { await LM.api.addMember(threadId, p.id); LM.toast('اتضاف ' + p.name); await LM.api.loadThreads(); s.close(); }
        catch (e) { LM.toast(e.message || 'مش قادر أضيفه'); }
      });
      box.appendChild(row);
    });
    const s = ui.sheet('ضيف حد للجروب', box);
    ui.hydrate(box);
  };

  /* ---------- رجوع ---------- */
  ui.back = function () {
    $('app').classList.remove('open-chat');
    S.threadId = null; S.reply = null;
    $('composer').hidden = true; $('reply-bar').hidden = true;
    $('chat-empty').hidden = false;
    $('msgs').innerHTML = '';
    $('chat-name').textContent = 'لمة';
    $('chat-sub').textContent = 'اختار محادثة';
    $('chat-av').textContent = '';
    ui.closePanels();
    ui.renderThreads();
  };

  /* ---------- التنقل بين التابات ---------- */
  ui.setPane = function (pane) {
    S.view = pane;
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('is-on', b.dataset.pane === pane));
    ['chats', 'status', 'calls', 'settings'].forEach((p) => { const n = $('pane-' + p); if (n) n.hidden = p !== pane; });
    $('fab').hidden = pane !== 'chats';
    $('btn-search').hidden = pane === 'settings';
    if (pane === 'status') ui.refreshStatus();
    if (pane === 'calls') ui.refreshCalls();
    if (pane === 'settings') ui.renderSettings();
    if (pane === 'chats') ui.renderThreads();
  };

  ui.wireChrome = function () {
    document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => ui.setPane(b.dataset.pane)));
    $('btn-back').addEventListener('click', ui.back);
    $('fab').addEventListener('click', ui.openNewChat);
    $('btn-chat-menu').addEventListener('click', ui.openChatMenu);
    $('btn-call').addEventListener('click', () => LM.calls.start(S.threadId, 'audio'));
    $('btn-vcall').addEventListener('click', () => LM.calls.start(S.threadId, 'video'));
    $('ch-id').addEventListener('click', ui.openChatInfo);
    $('btn-search').addEventListener('click', () => {
      const box = $('lp-search'); box.hidden = !box.hidden;
      if (!box.hidden) $('q').focus();
    });
    $('q').addEventListener('input', () => ui.renderThreads());
    $('q-clear').addEventListener('click', () => { $('q').value = ''; ui.renderThreads(); });
    $('archived-row').addEventListener('click', () => {
      const arch = (S.threads || []).filter((t) => t.archived);
      if (!arch.length) return;
      const box = el('div');
      arch.forEach((t) => {
        const row = el('div', 'row-line');
        row.appendChild(avatarEl(LM.title(t), t.avatar_url));
        const txt = el('div', 'rl-txt');
        txt.append(el('b', null, esc(LM.title(t))), el('small', null, esc(previewOf(t))));
        row.appendChild(txt);
        row.addEventListener('click', () => { s.close(); ui.openThread(t.thread_id); });
        box.appendChild(row);
      });
      const s = ui.sheet('المحادثات المؤرشفة', box);
      ui.hydrate(box);
    });
    $('btn-menu').addEventListener('click', () => {
      ui.menu([
        { label: 'محادثة جديدة', icon: 'plus', onClick: ui.openNewChat },
        { label: 'الحالات', icon: 'status', onClick: () => ui.setPane('status') },
        { label: 'الإعدادات', icon: 'settings', onClick: () => ui.setPane('settings') },
        { label: S.me && S.me.is_admin ? 'لوحة الإدارة' : 'كود الأدمن', icon: 'lock', onClick: () => ui.openAdmin() }
      ]);
    });

    // الباب المخفي: خمس دوسات على الهيدر
    let taps = [];
    $('lp-brand').addEventListener('click', () => {
      const now = Date.now(); taps = taps.filter((t) => now - t < 4000); taps.push(now);
      if (taps.length >= 5) { taps = []; ui.openAdmin(); }
    });

    $('btn-send').style.display = 'none';
    ui.updateComposerMode();
  };
})();
