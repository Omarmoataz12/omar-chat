/* لمة — الميديا (صور/فويس/ستيكرز) + المكالمات */
(function () {
  'use strict';
  const LM = window.LM;
  const $ = LM.$;

  /* ================= الستوريج ================= */
  const urlCache = new Map();
  const M = LM.media = {};

  M.upload = async function (blob, ext, threadId) {
    const uid = LM.state.me.id;
    const path = uid + '/' + (threadId || 'misc') + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    const { error } = await LM.sb.storage.from('chat-media').upload(path, blob, { cacheControl: '31536000', upsert: false, contentType: blob.type || undefined });
    if (error) throw error;
    return path;
  };

  M.url = async function (path) {
    if (!path) return '';
    const hit = urlCache.get(path);
    if (hit && hit.exp > Date.now() + 60000) return hit.url;
    const { data, error } = await LM.sb.storage.from('chat-media').createSignedUrl(path, 21600);
    if (error || !data) return '';
    urlCache.set(path, { url: data.signedUrl, exp: Date.now() + 21600 * 1000 });
    return data.signedUrl;
  };

  M.avatarUrl = async function (path) { return M.url(path); };

  /* ================= ستيكرز ================= */
  M.stickers = [
    { id: 's1', e: '😂', t: 'ههههه' }, { id: 's2', e: '🤣', t: 'ميت' }, { id: 's3', e: '❤️', t: 'حبيبي' },
    { id: 's4', e: '😍', t: 'يا جمالو' }, { id: 's5', e: '😎', t: 'تمام' }, { id: 's6', e: '😴', t: 'نعسان' },
    { id: 's7', e: '🥲', t: 'خلاص' }, { id: 's8', e: '😭', t: 'مش قادر' }, { id: 's9', e: '🔥', t: 'جامد' },
    { id: 's10', e: '👍', t: 'تمام كده' }, { id: 's11', e: '🙏', t: 'شكرًا' }, { id: 's12', e: '👏', t: 'برافو' },
    { id: 's13', e: '💀', t: 'مت' }, { id: 's14', e: '🤔', t: 'ليه؟' }, { id: 's15', e: '😡', t: 'عصبي' },
    { id: 's16', e: '🥳', t: 'يلا نحتفل' }, { id: 's17', e: '☕', t: 'قعدة' }, { id: 's18', e: '⚽', t: 'ماتش' },
    { id: 's19', e: '🎮', t: 'يلا لعب' }, { id: 's20', e: '📚', t: 'مذاكرة' }, { id: 's21', e: '🌙', t: 'تصبح على خير' },
    { id: 's22', e: '☀️', t: 'صباح الخير' }, { id: 's23', e: '🎉', t: 'مبروك' }, { id: 's24', e: '🙈', t: 'معلش' },
    { id: 's25', e: '💪', t: 'يلا بينا' }, { id: 's26', e: '🤝', t: 'اتفقنا' }, { id: 's27', e: '🍕', t: 'جوعان' },
    { id: 's28', e: '🚀', t: 'طاير' }, { id: 's29', e: '😇', t: 'بريء' }, { id: 's30', e: '🤯', t: 'مش معقول' }
  ];
  M.stickerById = (id) => M.stickers.find((s) => s.id === id);

  M.emojiList = ['😀','😁','😂','🤣','😊','😍','😘','😎','🤩','🥳','😏','😴','🥲','😭','😡','🤬','🤔','🙄','😬','🤯','🥺','😇','🙃','😜','🤪','😷','🤒','👍','👎','👏','🙏','💪','🤝','✌️','🤞','👌','🫶','❤️','🧡','💛','💚','💙','💜','🖤','💔','💯','🔥','✨','🎉','🎂','☕','🍕','⚽','🎮','📚','🌙','☀️','⭐','🚀','👀','💀','🤍'];

  /* ================= الصور ================= */
  M.pickImage = function (fromCamera) {
    const inp = $(fromCamera ? 'file-camera' : 'file-image');
    inp.value = '';
    inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) M.previewImage(f); };
    inp.click();
  };

  M.previewImage = function (file) {
    if (!file.type.startsWith('image/')) return LM.toast('اختار صورة');
    if (file.size > 20 * 1024 * 1024) return LM.toast('الصورة كبيرة — أقصى حاجة 20 ميجا');
    const url = URL.createObjectURL(file);
    const wrap = LM.el('div', 'prev-wrap');
    const img = LM.el('img'); img.src = url;
    const cap = LM.el('input'); cap.placeholder = 'اكتب تعليق (اختياري)'; cap.style.cssText = 'background:var(--panel);border:1px solid var(--line);border-radius:11px;padding:11px;color:var(--txt)';
    const btn = LM.el('button', 'btn primary', 'إرسال');
    wrap.append(img, cap, btn);
    const close = LM.ui.sheet('صورة', wrap);
    btn.addEventListener('click', async () => {
      btn.disabled = true; btn.textContent = 'بيرفع…';
      try {
        const ext = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
        const path = await M.upload(file, ext, LM.state.threadId);
        const meta = { w: img.naturalWidth, h: img.naturalHeight, size: file.size, mime: file.type };
        const row = await LM.api.send({ body: cap.value.trim(), kind: 'image', media: path, meta: meta, reply: LM.state.reply });
        LM.ui.afterSend(row); close();
      } catch (e) { LM.toast('الصورة مبعتتش: ' + (e.message || '')); btn.disabled = false; btn.textContent = 'إرسال'; }
    });
  };

  M.lightbox = async function (path) {
    const url = await M.url(path);
    if (!url) return LM.toast('الصورة مش متاحة');
    const box = LM.el('div', 'lightbox');
    const top = LM.el('div', 'lb-top');
    const x = LM.el('button', 'ic', LM.icon('close')); x.style.color = '#fff';
    const dl = LM.el('button', 'ic', LM.icon('doc')); dl.style.color = '#fff';
    const a = LM.el('a'); a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.appendChild(dl);
    top.append(a, x);
    const body = LM.el('div', 'lb-body');
    const img = LM.el('img'); img.src = url;
    body.appendChild(img);
    box.append(top, body);
    x.addEventListener('click', () => box.remove());
    body.addEventListener('click', (e) => { if (e.target === body) box.remove(); });
    $('overlays').appendChild(box);
  };

  /* ================= الفويس ================= */
  let rec = null, recChunks = [], recStart = 0, recTimer = null;

  function bestMime() {
    const opts = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
    if (!window.MediaRecorder) return '';
    for (const m of opts) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
    return '';
  }

  M.startRec = async function () {
    if (rec) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return LM.toast('التسجيل مش مدعوم على المتصفح ده');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const mime = bestMime();
      rec = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      recChunks = [];
      rec.ondataavailable = (e) => { if (e.data && e.data.size) recChunks.push(e.data); };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        clearInterval(recTimer);
        const dur = (Date.now() - recStart) / 1000;
        const type = rec.mimeType || mime || 'audio/webm';
        rec = null;
        $('rec-bar').hidden = true;
        if (M._recCancelled) { M._recCancelled = false; return; }
        const blob = new Blob(recChunks, { type: type });
        if (dur < 0.7 || blob.size < 1200) return LM.toast('التسجيل قصير جدًا');
        const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
        LM.toast('بيرفع الصوت…');
        try {
          const path = await M.upload(blob, ext, LM.state.threadId);
          const row = await LM.api.send({ kind: 'voice', media: path, meta: { duration: Math.round(dur), size: blob.size, mime: type }, reply: LM.state.reply });
          LM.ui.afterSend(row);
        } catch (e) { LM.toast('الصوت مبعتش: ' + (e.message || '')); }
      };
      rec.start();
      recStart = Date.now();
      $('rec-bar').hidden = false;
      $('rec-time').textContent = '0:00';
      recTimer = setInterval(() => { $('rec-time').textContent = LM.mmss((Date.now() - recStart) / 1000); }, 250);
    } catch (e) {
      LM.toast('محتاج إذن المايك من المتصفح');
    }
  };
  M.cancelRec = function () { if (!rec) return; M._recCancelled = true; try { rec.stop(); } catch (e) {} };
  M.stopRec = function () { if (!rec) return; M._recCancelled = false; try { rec.stop(); } catch (e) {} };
  M.isRecording = () => !!rec;

  /* ================= مشغل الصوت ================= */
  const players = new Map();

  M.voiceEl = function (path, duration) {
    const wrap = LM.el('div', 'm-voice');
    const btn = LM.el('button', 'pv', LM.icon('play'));
    const wave = LM.el('div', 'wave');
    for (let i = 0; i < 28; i++) {
      const bar = LM.el('i');
      bar.style.height = (25 + Math.round(Math.abs(Math.sin(i * 1.7)) * 70)) + '%';
      wave.appendChild(bar);
    }
    const dur = LM.el('span', 'dur', LM.mmss(duration));
    wrap.append(btn, wave, dur);
    const audio = new Audio();
    audio.preload = 'none';
    audio.dataset.path = path;
    players.set(wrap, { audio, path, duration });
    const toggle = async () => {
      if (!audio.src) {
        const url = await M.url(path);
        if (!url) return LM.toast('الصوت مش متاح');
        audio.src = url;
      }
      if (audio.paused) {
        document.querySelectorAll('audio').forEach((a) => { if (a !== audio) a.pause(); });
        audio.play().catch(() => LM.toast('مش قادر يشغل الصوت'));
      } else audio.pause();
    };
    btn.addEventListener('click', toggle);
    wave.addEventListener('click', toggle);
    audio.addEventListener('play', () => { btn.innerHTML = LM.icon('pause'); });
    audio.addEventListener('pause', () => { btn.innerHTML = LM.icon('play'); });
    audio.addEventListener('ended', () => { btn.innerHTML = LM.icon('play'); dur.textContent = LM.mmss(duration); wave.querySelectorAll('i').forEach((b) => b.style.opacity = '.35'); });
    audio.addEventListener('timeupdate', () => {
      const p = audio.duration ? audio.currentTime / audio.duration : 0;
      dur.textContent = LM.mmss(audio.currentTime);
      wave.querySelectorAll('i').forEach((b, i) => { b.style.opacity = i / wave.children.length <= p ? '1' : '.35'; });
    });
    return wrap;
  };

  /* ================= المكالمات ================= */
  const ICE = [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
    { urls: 'turn:openrelay.metered.ca:80', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turn:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' },
    { urls: 'turns:openrelay.metered.ca:443', username: 'openrelayproject', credential: 'openrelayproject' }
  ];

  const C = LM.calls = { current: null, chan: null, ringTimer: null, ringTimer2: null, tick: null };

  async function sig(callId, to, kind, payload) {
    const { error } = await LM.sb.from('chat_signals').insert({ call_id: callId, from_uid: LM.state.me.id, to_uid: to, kind: kind, payload: payload || null });
    if (error) { console.warn('signal failed:', kind, error.message || error); window.__sigErr = (error.message || '') + '|' + (error.code || ''); LM.toast('المكالمة مش قادرة توصل — جرّب تاني'); }
    return !error;
  }

  C.init = function () {
    if (C.chan || !LM.state.me) return;
    C.chan = LM.sb.channel('lamma-calls')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'chat_signals', filter: 'to_uid=eq.' + LM.state.me.id },
        (p) => { try { handleSignal(p.new); } catch (e) { console.warn(e); } })
      .subscribe();
  };

  async function handleSignal(s) {
    const cur = C.current;
    const from = s.from_uid;
    if (s.kind === 'invite') return onInvite(s);
    if (!cur || cur.callId !== s.call_id) {
      if (s.kind === 'hangup' || s.kind === 'cancel') return;
      return;
    }
    if (s.kind === 'accept') {
      cur.accepted = true;
      if (!cur.pc) {
        makePeer(cur);
        try {
          const offer = await cur.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: cur.kind === 'video' });
          await cur.pc.setLocalDescription(offer);
          sig(cur.callId, from, 'offer', { sdp: offer });
          showCallUI('active');
        } catch (e) { console.warn('offer', e); LM.toast('المكالمة مش قادرة تبدأ'); C.close('failed'); }
      }
      return;
    }
    if (s.kind === 'decline') { if (cur.role === 'caller') { LM.toast('المكالمة اترفضت'); LM.api.callUpdate(cur.callId, 'declined'); C.close('declined'); } return; }
    if (s.kind === 'cancel') { if (cur.role === 'callee') { LM.toast('المتصل قفل'); C.close('cancelled'); } return; }
    if (s.kind === 'hangup') { LM.toast('المكالمة اتقفلت'); C.close('ended'); return; }
    if (s.kind === 'offer' && cur.pc) {
      try {
        await cur.pc.setRemoteDescription(new RTCSessionDescription(s.payload.sdp));
        (cur.pendingIce || []).forEach((c) => cur.pc.addIceCandidate(c).catch(() => {}));
        cur.pendingIce = [];
        const ans = await cur.pc.createAnswer();
        await cur.pc.setLocalDescription(ans);
        sig(cur.callId, from, 'answer', { sdp: ans });
      } catch (e) { console.warn('offer handling', e); }
      return;
    }
    if (s.kind === 'answer' && cur.pc) {
      if (cur.pc.signalingState === 'have-local-offer') cur.pc.setRemoteDescription(new RTCSessionDescription(s.payload.sdp)).catch(() => {});
      return;
    }
    if (s.kind === 'ice' && cur.pc) {
      if (!cur.pc.remoteDescription) { (cur.pendingIce = cur.pendingIce || []).push(s.payload.c); return; }
      try { cur.pc.addIceCandidate(s.payload.c).catch(() => {}); } catch (e) {}
    }
  }

  function tone(on) {
    try {
      if (on) {
        C.ringCtx = C.ringCtx || new (window.AudioContext || window.webkitAudioContext)();
        const ctx = C.ringCtx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const osc = ctx.createOscillator(), gain = ctx.createGain();
        osc.frequency.value = 480; gain.gain.value = 0.0001;
        osc.connect(gain); gain.connect(ctx.destination); osc.start();
        C.ringOsc = osc; C.ringGain = gain;
        const beep = () => {
          if (!C.ringGain) return;
          const t = ctx.currentTime;
          C.ringGain.gain.setValueAtTime(0.0001, t);
          C.ringGain.gain.exponentialRampToValueAtTime(0.07, t + 0.06);
          C.ringGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
        };
        beep();
        C.ringTimer = setInterval(beep, 1500);
      } else {
        clearInterval(C.ringTimer);
        if (C.ringOsc) { try { C.ringOsc.stop(); } catch (e) {} C.ringOsc = null; }
        C.ringGain = null;
      }
    } catch (e) { /* ignore */ }
  }

  function overlay(html, cls) {
    const n = LM.el('div', cls || 'call');
    n.innerHTML = html;
    $('overlays').appendChild(n);
    return n;
  }
  function avatarHTML(name, avatar, cls) {
    return '<span class="avatar ' + (cls || '') + '" data-av="' + LM.esc(avatar || '') + '">' + LM.esc(LM.initials(name)) + '</span>';
  }
  function hydrateAvatars(root) {
    (root || document).querySelectorAll('[data-av]').forEach(async (el) => {
      const p = el.getAttribute('data-av');
      if (!p || el.querySelector('img')) return;
      const u = await M.url(p);
      if (u) el.innerHTML = '<img src="' + u + '" alt="">';
    });
  }
  LM.hydrateAvatars = hydrateAvatars;

  async function getUserMedia(kind) {
    const withTimeout = (p) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 12000))]);
    try {
      return await withTimeout(navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: kind === 'video' ? { facingMode: 'user', width: { ideal: 1280 } } : false
      }));
    } catch (e) {
      if (kind === 'video') {
        try {
          const st = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }));
          LM.toast('الكاميرا مش متاحة — هتكمل مكالمة صوت');
          return st;
        } catch (e2) {
          LM.toast('محتاج إذن المايك والكاميرا من المتصفح');
          return null;
        }
      }
      LM.toast('محتاج إذن المايك من المتصفح');
      return null;
    }
  }

  C.start = async function (threadId, kind) {
    if (C.current) return LM.toast('فيه مكالمة شغالة');
    const t = LM.thread(threadId);
    if (!t) return LM.toast('افتح محادثة الأول');
    if (t.kind === 'group') return LM.toast('المكالمات الجماعية لسه مش متاحة');
    const other = LM.other(t);
    if (!other) return;
    if (!LM.isOnline(other.id)) LM.toast('صاحبك مش ظاهر دلوقتي — هيفضل يرن ٤٥ ثانية');
    let callId;
    try { callId = await LM.api.callStart(threadId, kind); } catch (e) { return LM.toast('مش قادر أبدأ المكالمة'); }
    const st = await getUserMedia(kind);
    if (!st) { LM.api.callUpdate(callId, 'failed'); return; }
    C.current = { callId, threadId, kind, role: 'caller', peer: other, pc: null, localStream: st, connected: false, accepted: false };
    showCallUI('calling');
    tone(true);
    const sent = await sig(callId, other.id, 'invite', { threadId, kind, from: { id: LM.state.me.id, name: LM.state.me.name, avatar: LM.state.me.avatar } });
    window.__sig = { ok: sent, callId: callId };
    if (!sent) { LM.api.callUpdate(callId, 'failed'); C.close('failed'); return; }
    C.ringTimer2 = setTimeout(() => {
      if (C.current && !C.current.connected) {
        LM.api.callUpdate(callId, 'missed');
        sig(callId, other.id, 'cancel', {});
        LM.toast('محدش رد');
        C.close('missed');
      }
    }, 45000);
  };

  async function onInvite(s) {
    if (C.current) { sig(s.call_id, s.from_uid, 'decline', {}); return; }
    const p = s.payload || {};
    C.current = { callId: s.call_id, threadId: p.threadId, kind: p.kind || 'audio', role: 'callee', peer: p.from, pc: null, localStream: null, connected: false };
    showCallUI('incoming');
    tone(true);
    C.ringTimer2 = setTimeout(() => {
      if (C.current && !C.current.connected && C.current.role === 'callee') { LM.api.callUpdate(s.call_id, 'missed'); C.close('missed'); }
    }, 45000);
  }

  function makePeer(cur) {
    const pc = new RTCPeerConnection({ iceServers: ICE });
    cur.pc = pc;
    cur.localStream.getTracks().forEach((t) => pc.addTrack(t, cur.localStream));
    cur.remoteStream = new MediaStream();
    pc.ontrack = (e) => {
      e.streams[0].getTracks().forEach((t) => { if (!cur.remoteStream.getTracks().some((x) => x.id === t.id)) cur.remoteStream.addTrack(t); });
      const rv = document.getElementById('call-remote');
      if (rv) { rv.srcObject = cur.remoteStream; rv.play().catch(() => {}); }
    };
    pc.onicecandidate = (e) => { if (!e.candidate) return; window.__ice = (window.__ice || 0) + 1; const c = e.candidate.toJSON ? e.candidate.toJSON() : { candidate: e.candidate.candidate, sdpMid: e.candidate.sdpMid, sdpMLineIndex: e.candidate.sdpMLineIndex }; sig(cur.callId, cur.peer.id, 'ice', { c: c }); };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected' && !cur.connected) {
        cur.connected = true; cur.connectedAt = Date.now();
        LM.api.callUpdate(cur.callId, 'answered');
        showCallUI('active');
      }
      if (['failed', 'disconnected'].includes(pc.connectionState) && cur.connected) {
        LM.toast('المكالمة اتقطعت');
        C.close('ended');
      }
    };
    return pc;
  }

  C.accept = async function () {
    const cur = C.current; if (!cur) return;
    tone(false);
    const st = await getUserMedia(cur.kind);
    if (!st) { C.decline(); return; }
    cur.localStream = st;
    makePeer(cur);
    showCallUI('active');
    sig(cur.callId, cur.peer.id, 'accept', {});
  };

  C.decline = function () {
    const cur = C.current; if (!cur) return;
    tone(false);
    sig(cur.callId, cur.peer.id, 'decline', {});
    LM.api.callUpdate(cur.callId, 'declined');
    C.close('declined');
  };

  function showCallUI(mode) {
    const cur = C.current; if (!cur) return;
    const old = document.getElementById('call-root');
    if (old) old.remove();
    const name = cur.peer ? cur.peer.name : '';
    const avatar = cur.peer ? cur.peer.avatar : '';

    if (mode === 'incoming') {
      const node = overlay(
        avatarHTML(name, avatar) +
        '<b>' + LM.esc(name) + '</b>' +
        '<small>' + (cur.kind === 'video' ? 'مكالمة فيديو' : 'مكالمة صوت') + ' جاية…</small>' +
        '<div class="btns">' +
        '<button class="no" id="call-no">' + LM.icon('close') + '</button>' +
        '<button class="yes" id="call-yes">' + LM.icon(cur.kind === 'video' ? 'video' : 'phone') + '</button></div>',
        'incoming');
      node.id = 'call-root';
      hydrateAvatars(node);
      node.querySelector('#call-no').onclick = () => C.decline();
      node.querySelector('#call-yes').onclick = () => C.accept();
      return;
    }

    const video = cur.kind === 'video';
    const node = overlay(
      (video ? '<div class="call-video"><video id="call-remote" autoplay playsinline></video></div>' +
               '<div class="call-local"><video id="call-local-video" autoplay playsinline muted></video></div>' : '') +
      '<div class="call-info">' +
      (video ? '' : avatarHTML(name, avatar)) +
      '<b>' + LM.esc(name) + '</b>' +
      '<small id="call-status">' + (mode === 'calling' ? 'بيرن…' : 'بتوصل…') + '</small>' +
      '</div>' +
      '<div class="call-actions">' +
      '<button class="c-btn2" id="call-mute" title="كتم">' + LM.icon('mic') + '</button>' +
      (video ? '<button class="c-btn2" id="call-cam" title="الكاميرا">' + LM.icon('video') + '</button>' : '') +
      '<button class="c-btn2 end" id="call-end" title="إنهاء">' + LM.icon('phone') + '</button>' +
      '</div>');
    node.id = 'call-root';
    hydrateAvatars(node);

    const rv = document.getElementById('call-remote');
    if (rv && cur.remoteStream) { rv.srcObject = cur.remoteStream; rv.play().catch(() => {}); }
    const lv = document.getElementById('call-local-video');
    if (lv && cur.localStream) { lv.srcObject = cur.localStream; lv.play().catch(() => {}); }

    document.getElementById('call-end').onclick = () => {
      sig(cur.callId, cur.peer.id, 'hangup', {});
      if (cur.connected) LM.api.callUpdate(cur.callId, 'ended');
      C.close('ended');
    };
    const mute = document.getElementById('call-mute');
    let muted = false;
    mute.onclick = () => {
      muted = !muted;
      (cur.localStream ? cur.localStream.getAudioTracks() : []).forEach((t) => t.enabled = !muted);
      mute.classList.toggle('on', muted);
    };
    const cam = document.getElementById('call-cam');
    if (cam) cam.onclick = () => {
      const vt = cur.localStream.getVideoTracks()[0];
      if (vt) { vt.enabled = !vt.enabled; cam.classList.toggle('on', !vt.enabled); }
    };

    clearInterval(C.tick);
    C.tick = setInterval(() => {
      const st = document.getElementById('call-status');
      if (!st) return;
      if (cur.connected) st.textContent = LM.mmss((Date.now() - cur.connectedAt) / 1000);
      else if (mode === 'calling') st.textContent = 'بيرن…';
    }, 500);
  }

  C.close = function (reason) {
    const cur = C.current;
    tone(false);
    clearInterval(C.tick); clearTimeout(C.ringTimer2);
    if (cur) {
      try { if (cur.pc) cur.pc.close(); } catch (e) {}
      try { (cur.localStream || { getTracks: () => [] }).getTracks().forEach((t) => t.stop()); } catch (e) {}
    }
    C.current = null;
    const root = document.getElementById('call-root');
    if (root) root.remove();
    if (LM.ui && LM.ui.refreshCalls) LM.ui.refreshCalls();
  };
})();
