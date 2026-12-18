/* Phone remote for Live interview (Claude Code, 20/11/2026; server side in phone-remote.js).
   Laptop: Live header → "Phone" switches phone access on, shows the QR code and the PIN.
   Phone:  #/remote/<pid>: big topic buttons, previous / next, follow-ups, timer, keyword.
           Each tap is sent to the laptop, whose Live screen changes at once; the phone shows the same short answer. */
'use strict';
(() => {
  const { esc, icon } = IC;
  const V = IC.views, ACT = IC.act;
  const onMac = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname); // 13/12/2026: the phone can open the whole app; there it is neither laptop nor remote
  const R = (IC.remote = { es: null, role: null, connected: false, phones: 0, state: null, off: false });
  const send = (msg) => fetch('/api/remote/send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(msg) }).catch(() => {});
  const shortOf = (q) => (q?.sections?.Short || '').split('\n').filter((l) => l.trim().startsWith('-')).map((l) => l.replace(/^\s*-\s*/, ''));
  const approved = (pid) => IC.questions(pid).filter((q) => q.status !== 'draft'); // same list as Live: drafts never appear

  function connect() {
    if (R.es || (!onMac && !location.hash.startsWith('#/remote'))) return;
    R.role = location.hash.startsWith('#/remote') ? 'phone' : 'laptop';
    R.es = new EventSource('/api/remote/events?role=' + R.role);
    R.es.onopen = () => { R.connected = true; R.off = false; if (R.role === 'phone') { send({ type: 'hello' }); redraw(); } };
    R.es.onerror = () => { R.connected = false; if (R.role === 'phone') redraw(); };
    R.es.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch { return; } handle(m); };
  }
  const redraw = () => { if (IC.route?.name === 'remote' && !document.activeElement?.matches('input')) IC.rerender(); };

  function handle(m) {
    if (m.type === 'presence') { R.phones = m.phones; const el = document.getElementById('phone-count'); if (el) el.textContent = m.phones ? `${m.phones} phone connected` : 'No phone connected yet'; return; }
    if (R.role === 'phone') {
      if (m.type === 'state') { R.state = m; redraw(); }
      if (m.type === 'off') { R.off = true; redraw(); }
      return;
    }
    // laptop
    if (m.type === 'hello') return sendState();
    if (m.type !== 'cmd') return;
    const L = IC.live; const pid = m.pid || IC.data.interviews[0]?.id;
    const apply = () => {
      const qs = approved(pid); const i = qs.findIndex((x) => x.id === L.q);
      if (m.action === 'pick') { L.q = m.q; L.query = ''; L.follow = false; L.start = Date.now(); L.tab = 'answer'; }
      else if (m.action === 'next' && qs[i + 1]) { L.q = qs[i + 1].id; L.query = ''; L.follow = false; L.start = Date.now(); }
      else if (m.action === 'prev' && qs[i - 1]) { L.q = qs[i - 1].id; L.query = ''; L.follow = false; L.start = Date.now(); }
      else if (m.action === 'follow') L.follow = !L.follow;
      else if (m.action === 'restart') L.start = Date.now();
      else if (m.action === 'query') { L.query = m.text || ''; L.follow = false; L.start = Date.now(); }
      IC.rerender();
    };
    if (IC.route?.name !== 'live' || (IC.route.parts[1] && IC.route.parts[1] !== pid)) { IC.go('#/live/' + pid); setTimeout(apply, 60); }
    else apply();
  }

  function sendState() {
    if (R.role !== 'laptop') return;
    const live = IC.route?.name === 'live';
    send({ type: 'state', live, pid: live ? IC.route.parts[1] || IC.data.interviews[0]?.id : null, q: IC.live?.q, follow: !!IC.live?.follow, query: IC.live?.query || '' });
  }

  /* ---- laptop: wrap Live to add the Phone button and report the state after each render */
  const liveView = V.live;
  V.live = (r) => {
    const html = liveView(r);
    if (!onMac) return html;
    clearTimeout(R._st); R._st = setTimeout(sendState, 80);
    return html.replace('<button class="btn ghost sm icon-only" data-act="theme"', `<button class="btn sm ${R.phones ? 'phone-on' : ''}" data-act="phonePanel" aria-label="Phone remote">${icon('phone', 'sm')}<span class="hide-sm">Phone</span></button><button class="btn ghost sm icon-only" data-act="theme"`);
  };
  window.addEventListener('hashchange', () => { if (R.role === 'laptop') setTimeout(sendState, 120); });

  let qrLib = null;
  const loadQR = () => qrLib || (qrLib = new Promise((ok, fail) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js'; s.onload = ok; s.onerror = fail; document.head.appendChild(s); }));

  ACT.phonePanel = async () => {
    document.getElementById('phone-pop')?.remove();
    const whole = IC.route.name !== 'live'; // side bar = the whole app on the phone; Live = the remote control
    const pid = IC.route.parts[1] || IC.data.interviews[0]?.id;
    const sc = document.createElement('div'); sc.className = 'scrim'; sc.id = 'phone-pop';
    sc.addEventListener('click', (e) => { if (e.target === sc) sc.remove(); });
    document.body.appendChild(sc);
    const draw = async () => {
      let info;
      try { info = await fetch('/api/remote/info').then((r) => r.json()); } catch { info = null; }
      if (!info) { sc.innerHTML = `<div class="palette phone-panel"><b>Phone remote is not available</b><p class="muted">Restart the dev server (npm run dev).</p></div>`; return; }
      if (info.lan === false) { sc.innerHTML = `<div class="palette phone-panel" role="dialog" aria-modal="true" aria-label="Phone remote"><div class="row between"><b style="font-size:var(--fs-17)">${icon('phone')} Phone remote</b><button class="btn ghost sm icon-only" data-close aria-label="Close">${icon('x')}</button></div><p class="muted">Off in the Mac app: the server listens only on this Mac, so no phone can reach it. Use the number keys 1–6 to switch answers.</p></div>`; sc.querySelector('[data-close]').onclick = () => sc.remove(); return; }
      const base = info.name || info.urls[0];
      const url = info.urls[0] ? `${base}/remote?pin=${info.pin}${whole ? '' : `&pid=${encodeURIComponent(pid)}`}` : '';
      sc.innerHTML = `<div class="palette phone-panel" role="dialog" aria-modal="true" aria-label="Phone">
        <div class="row between"><b style="font-size:var(--fs-17)">${icon('phone')} ${whole ? 'Open on your phone' : 'Phone remote'}</b><button class="btn ghost sm icon-only" data-close aria-label="Close">${icon('x')}</button></div>
        <p class="muted">${whole ? 'The whole app on your phone, with the same data. This Mac must be on and awake.' : 'Tap a topic on the phone and this screen shows the answer.'} The phone must be on the same Wi-Fi as this Mac.</p>
        <button class="btn ${info.enabled ? '' : 'primary'}" data-toggle>${info.enabled ? 'Switch phone access off' : 'Switch phone access on'}</button>
        ${info.enabled ? (url ? `<div class="phone-qr"><div id="qr"></div><div class="stack s2"><span class="overline">Scan with the phone camera</span><span class="faint" style="font-size:var(--fs-13)">or open</span><span class="mono" style="font-size:var(--fs-13);word-break:break-all">${esc(info.urls[0])}/remote</span><span class="faint" style="font-size:var(--fs-13)">and type the PIN</span><span class="mono pin">${esc(info.pin)}</span></div></div>
          ${whole ? '<p class="faint" style="font-size:var(--fs-13)">On iPhone: Share → Add to Home Screen, and it opens like an app.</p>' : ''}<p class="faint" id="phone-count" ${whole ? 'hidden' : ''} style="font-size:var(--fs-13)">${R.phones ? `${R.phones} phone connected` : 'No phone connected yet'}</p>` : `<div class="empty">${icon('alert')}<b>No Wi-Fi address found</b><span>Connect this Mac to a Wi-Fi network.</span></div>`)
        : `<p class="faint" style="font-size:var(--fs-13)">While it is off, no other device can open the app. It also switches off when the dev server restarts. The PIN is asked once per phone.</p>`}
      </div>`;
      sc.querySelector('[data-close]').onclick = () => sc.remove();
      sc.querySelector('[data-toggle]').onclick = async () => { await fetch('/api/remote/enable', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: !info.enabled }) }); draw(); };
      if (info.enabled && url) {
        try { await loadQR(); const box = document.getElementById('qr'); box.innerHTML = ''; new window.QRCode(box, { text: url, width: 168, height: 168, correctLevel: window.QRCode.CorrectLevel.M }); }
        catch { document.getElementById('qr').innerHTML = `<div class="empty" style="width:168px">${icon('alert')}<span>QR code needs internet; type the address instead.</span></div>`; }
      }
    };
    draw();
  };

  /* ---- phone: the remote screen */
  V.remote = (r) => {
    const pid = r.parts[1] || IC.data.interviews[0]?.id; const p = IC.pack(pid);
    IC.title('Remote');
    connect();
    if (!p) return `<div class="page"><div class="empty">${icon('alert')}<b>No interview pack</b></div></div>`;
    const qs = approved(pid);
    const S = R.state; const onLive = S && S.live && S.pid === pid;
    const cur = qs.find((q) => q.id === (onLive ? S.q : null));
    const status = R.off ? ['off', 'Phone access was switched off on the laptop'] : !R.connected ? ['wait', 'Connecting…'] : !S ? ['wait', 'Waiting for the laptop: open the app there'] : onLive ? ['on', 'Laptop is in Live'] : ['idle', 'Laptop is not in Live'];
    return `<div class="remote">
      <header class="remote-top"><span class="remote-dot ${status[0]}"></span><div style="flex:1;min-width:0"><b>${esc(p.company)}</b><div class="faint" style="font-size:var(--fs-13)">${esc(status[1])}</div></div>
        ${onLive ? '' : `<button class="btn primary sm" data-act="rmt" data-a="golive" data-pid="${pid}">${icon('radio', 'sm')}Go live on laptop</button>`}</header>
      ${cur ? `<section class="remote-now"><p class="remote-q">${esc(cur.question)}</p>${S.follow ? `<div class="overline" style="margin:8px 0 4px">Follow-ups</div><ul>${(cur.followups || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : `<ul>${shortOf(cur).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`}</section>` : ''}
      <nav class="remote-topics">${qs.map((q, i) => `<button data-act="rmt" data-a="pick" data-q="${q.id}" data-pid="${pid}" aria-pressed="${cur && cur.id === q.id}"><span class="n">${i + 1}</span>${esc(q.label || q.topic)}</button>`).join('')}</nav>
      <div class="remote-ctrl">
        <button data-act="rmt" data-a="prev" data-pid="${pid}" aria-label="Previous">${icon('back')}</button>
        <button data-act="rmt" data-a="follow" data-pid="${pid}" aria-pressed="${!!(S && S.follow)}">Follow-ups</button>
        <button data-act="rmt" data-a="restart" data-pid="${pid}">${icon('clock', 'sm')}Timer</button>
        <button data-act="rmt" data-a="next" data-pid="${pid}" aria-label="Next">${icon('right')}</button>
      </div>
      <form class="remote-kw" data-pid="${pid}" onsubmit="event.preventDefault();IC.act.rmtQuery(this)"><input name="k" placeholder="Keyword: berlin, coaching…" autocomplete="off" enterkeyhint="send"><button class="btn">${icon('search', 'sm')}</button></form>
    </div>`;
  };
  ACT.rmt = (el) => { send({ type: 'cmd', action: el.dataset.a, pid: el.dataset.pid, q: el.dataset.q }); if (navigator.vibrate) navigator.vibrate(15); };
  ACT.rmtQuery = (form) => { const t = form.k.value.trim(); if (!t) return; send({ type: 'cmd', action: 'query', pid: form.dataset.pid, text: t }); form.k.value = ''; form.k.blur(); };

  // Laptop connects once the app has loaded, so a phone can open Live from anywhere.
  const start = () => { if (!IC.data) return setTimeout(start, 300); if (!document.hidden || location.hash.startsWith('#/remote')) connect(); };
  start();
  // 06/12/2026: Chrome allows only 6 open connections to 127.0.0.1:5180. Each window kept this event stream open, so with several
  // Interview Companion windows a new one waited forever and stayed white. The laptop now holds the stream only while the window is visible.
  const drop = () => { if (R.role === 'phone' || !R.es) return; R.es.close(); R.es = null; R.connected = false; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) drop(); else if (IC.data) connect(); });
  window.addEventListener('pagehide', drop);
})();
