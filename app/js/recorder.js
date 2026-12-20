/* Record an interview (20/12/2026): a real call or a practice round. The audio is saved on this computer every few seconds,
   written down here (whisper.cpp) and then analysed by Claude Code. Default: only my own voice.
   The others are recorded only after they agreed. */
'use strict';
(() => {
  const { store, icon, esc } = IC, ACT = IC.act;
  Object.assign(IC.ICONS, {
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    recstop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  });
  const api = async (path, body, opts = {}) => { const r = await fetch('/api/recordings' + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': opts.type || 'application/json' }, body: opts.raw ? body : JSON.stringify(body) }); const j = await r.json().catch(() => ({})); if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.status = r.status; e.next = j.next; throw e; } return j; };
  const mmss = (s) => { s = Math.max(0, Math.round(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const qs = (o) => new URLSearchParams(o).toString();

  /* ---------------- recording */
  const R = { on: false };
  IC.recorder = R;
  const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);

  async function openMic() {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    R.micNode?.disconnect(); R.mic?.getTracks().forEach((t) => { t.onended = null; t.stop(); });
    R.mic = s; R.micNode = R.ctx.createMediaStreamSource(s); R.micNode.connect(R.micIn); R.lost = false; R.quiet = performance.now();
    s.getAudioTracks()[0].onended = () => reconnect();
  }
  async function reconnect() { // headphones unplugged: go on with the microphone that is left
    if (!R.on) return; R.lost = true; pill();
    for (let n = 0; n < 40 && R.on && R.lost; n++) { try { await openMic(); IC.toast('Microphone changed. Still recording.'); } catch { await new Promise((k) => setTimeout(k, 1500)); } }
    pill();
  }
  async function start({ pid, kind, mode, consent }) {
    if (R.on || R.starting) return; R.starting = true;
    const p = IC.pack(pid);
    try {
      let tab = null;
      if (mode === 'both') {
        tab = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }, systemAudio: 'include' });
        if (!tab.getAudioTracks().length) { tab.getTracks().forEach((t) => t.stop()); throw new Error('No sound was shared. Choose the tab of the call and switch on «Also share tab audio».'); }
      }
      const ctx = new AudioContext(); await ctx.resume();
      Object.assign(R, { ctx, pid, kind, mode, tab, company: p.company, n: 0, queue: [], sending: false, failed: 0, peak: 0, quiet: performance.now(), closing: false, lost: false });
      R.micIn = ctx.createGain(); R.meter = ctx.createAnalyser(); R.meter.fftSize = 1024; R.micIn.connect(R.meter);
      await openMic();
      const out = ctx.createMediaStreamDestination();
      if (tab) {
        out.channelCount = 2; const merge = ctx.createChannelMerger(2);
        const mono = (node) => { const g = ctx.createGain(); g.channelCount = 1; g.channelCountMode = 'explicit'; node.connect(g); return g; };
        mono(R.micIn).connect(merge, 0, 0); mono(ctx.createMediaStreamSource(new MediaStream(tab.getAudioTracks()))).connect(merge, 0, 1); merge.connect(out);
        tab.getAudioTracks()[0].onended = () => { if (R.on) { IC.toast('The call is no longer shared: only your voice is being recorded now.'); R.tabLost = true; pill(); } };
        R.tabLost = false;
      } else { out.channelCount = 1; R.micIn.connect(out); }
      const mime = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const rec = new MediaRecorder(out.stream, { ...(mime ? { mimeType: mime } : {}), audioBitsPerSecond: tab ? 96000 : 48000 });
      const meta = await api('/start', { pid, stage: p.stage, kind, mode, consent, mime: rec.mimeType || mime });
      Object.assign(R, { rec, id: meta.id, on: true, t0: Date.now() });
      rec.ondataavailable = (e) => { if (e.data.size) { R.queue.push(e.data); flush(); } };
      rec.onerror = () => stop();
      rec.start(5000);
      R.timer = setInterval(tick, 250); pill(); IC.rerender();
    } catch (e) {
      free(); IC.toast(e.name === 'NotAllowedError' ? 'Recording not started: the browser has no permission. Allow the microphone and try again.' : e.name === 'NotFoundError' ? 'No microphone found.' : e.message);
    } finally { R.starting = false; }
  }
  async function flush() { // one piece at a time, in order; a failed piece stays in the queue
    if (R.sending) return; R.sending = true;
    while (R.queue.length) {
      const blob = R.queue[0];
      try { await api(`/chunk?${qs({ pid: R.pid, id: R.id, n: R.n })}`, blob, { raw: true, type: 'application/octet-stream' }); R.queue.shift(); R.n++; if (R.failed) { R.failed = 0; pill(); } }
      catch (e) { if (e.status === 410 || e.status === 400) { R.queue = []; R.failed = 99; pill(); break; } R.failed++; pill(); await new Promise((k) => setTimeout(k, Math.min(8000, 800 * R.failed))); }
    }
    R.sending = false;
  }
  function free() {
    clearInterval(R.timer); [R.mic, R.tab].forEach((s) => s?.getTracks().forEach((t) => { t.onended = null; t.stop(); })); R.ctx?.close().catch(() => {});
    Object.assign(R, { on: false, mic: null, tab: null, ctx: null, micNode: null, rec: null });
    document.getElementById('recPill')?.remove();
  }
  async function stop() {
    if (!R.on || R.closing) return; R.closing = true; pill();
    const { rec, pid, id } = R;
    await new Promise((k) => { rec.onstop = k; try { rec.stop(); } catch { k(); } setTimeout(k, 4000); });
    R.on = false; // the microphone goes off now; the last pieces are still being sent
    [R.mic, R.tab].forEach((s) => s?.getTracks().forEach((t) => { t.onended = null; t.stop(); }));
    const end = Date.now() + 60000; while ((R.queue.length || R.sending) && Date.now() < end) { flush(); await new Promise((k) => setTimeout(k, 150)); }
    const lost = R.queue.length;
    let ok = true; try { await api('/finish', { pid, id }); } catch { ok = false; }
    free(); IC.toast(lost || !ok ? 'The app did not answer at the end: check the recording in the Log tab.' : 'Saved. The transcript is being written: you find it in the Log tab.');
    await load(pid); IC.rerender();
  }
  const tick = () => {
    if (!R.on) return; const a = new Float32Array(R.meter.fftSize); R.meter.getFloatTimeDomainData(a); let m = 0; for (const x of a) m = Math.max(m, Math.abs(x));
    R.peak = Math.max(m, R.peak * 0.8); if (m > 0.01) R.quiet = performance.now();
    const t = document.getElementById('recTime'); if (t) t.textContent = mmss((Date.now() - R.t0) / 1000);
    const l = document.getElementById('recLevel'); if (l) l.style.width = Math.min(100, Math.round(Math.sqrt(R.peak) * 120)) + '%';
    const w = warning(); if (w !== R.warned) pill();
  };
  const warning = () => (R.failed > 2 ? 'Not being saved: is the app still running?' : R.lost ? 'Microphone lost…' : performance.now() - R.quiet > (R.n < 3 ? 12000 : 180000) ? 'I hear nothing from the microphone' : R.tabLost ? 'Only your voice' : '');
  function pill() {
    if (!R.on && !R.closing) return; let el = document.getElementById('recPill');
    if (!el) { el = document.createElement('div'); el.id = 'recPill'; el.className = 'rec-pill'; el.setAttribute('role', 'status'); document.body.append(el); }
    R.warned = warning();
    el.classList.toggle('warn', !!R.warned);
    el.innerHTML = `<span class="rec-dot"></span><b class="num" id="recTime">${mmss((Date.now() - R.t0) / 1000)}</b><span class="rec-level" aria-hidden="true"><i id="recLevel"></i></span><span class="rec-what">${R.closing ? 'Saving…' : esc(R.warned || `${R.kind === 'practice' ? 'Practice' : R.mode === 'both' ? 'Everyone' : 'My voice'} · ${R.company}`)}</span>${R.closing ? '' : `<button class="btn sm" data-act="recStop">${icon('recstop', 'sm')}Stop</button>`}`;
  }
  addEventListener('beforeunload', (e) => { if (R.on || R.queue?.length) { e.preventDefault(); e.returnValue = ''; } });
  ACT.recStop = () => stop();

  /* ---------------- the question before starting */
  const ASK = 'I’d like to record our call for my own notes. Is that OK with you?';
  const D = {};
  const close = () => { document.getElementById('recBox')?.remove(); removeEventListener('keydown', onKey, true); };
  const onKey = (e) => { if (!document.getElementById('recBox')) return; if (e.key === 'Escape') { e.stopPropagation(); close(); } else e.stopPropagation(); };
  function dialog() {
    document.getElementById('recBox')?.remove();
    const w = document.createElement('div'); w.id = 'recBox'; w.className = 'scrim'; const both = D.mode === 'both', p = IC.pack(D.pid);
    const opt = (k, v, t, s) => `<button class="rec-opt" data-act="recSet" data-k="${k}" data-v="${v}" aria-pressed="${D[k] === v}"><b>${t}</b><span>${s}</span></button>`;
    w.innerHTML = `<div class="rec-box" role="dialog" aria-modal="true" aria-label="Record"><div class="row between"><h2 class="card-title display">Record · ${esc(p.company)}</h2><button class="btn ghost sm icon-only" data-act="recClose" aria-label="Close">${icon('x')}</button></div>
      <div class="rec-opts">${opt('kind', 'interview', 'The real interview', 'During the call')}${opt('kind', 'practice', 'Practice', 'I answer out loud, alone')}</div>
      ${D.kind === 'interview' ? `<div class="overline">Which voices</div><div class="rec-opts">${opt('mode', 'me', 'Only my voice', 'Wear headphones, so the others are not heard')}${opt('mode', 'both', 'Everyone on the call', 'Only if they all agreed')}</div>` : ''}
      ${D.kind === 'interview' && both ? `<div class="rec-note"><p>In many countries, Germany for example, recording people who did not agree is a crime. Ask at the start of the call:</p><p class="rec-say">“${ASK}”</p><label class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:10px"><input type="checkbox" data-change="recConsent" ${D.consent ? 'checked' : ''} style="width:20px;height:20px"><span><b>I told everyone, and they agreed</b></span></label><p class="faint">Chrome then asks what to share: choose the tab of the call and switch on the tab audio. The image is not saved.</p></div>` : `<p class="faint" style="font-size:var(--fs-13)">${D.kind === 'practice' ? 'Read a question, answer, go to the next one.' : 'The questions are not recorded: add them in the debrief, or repeat them in your answer.'}</p>`}
      <p class="faint" style="font-size:var(--fs-13)">The audio stays on this computer. For the analysis, Claude reads the written text.</p>
      <div class="row between" style="gap:10px"><label class="btn ghost sm" style="cursor:pointer">${icon('file', 'sm')}Add a file I already have<input type="file" accept="audio/*,video/*" data-change="recFile" hidden></label><button class="btn primary lg" data-act="recGo" ${both && D.kind === 'interview' && !D.consent ? 'disabled' : ''}>${icon('mic', 'sm')}Start recording</button></div></div>`;
    w.onmousedown = (e) => { if (e.target === w) close(); };
    document.body.append(w); w.querySelector('[data-act=recGo]').focus();
  }
  ACT.recOpen = (el) => {
    if (R.on) { IC.toast('A recording is already running'); return; }
    if (!canRecord()) { IC.toast('This browser cannot record here. Open the app in Chrome on the Mac.'); return; }
    Object.assign(D, { pid: el.dataset.pid, kind: el.dataset.kind || 'interview', mode: 'me', consent: false }); addEventListener('keydown', onKey, true); dialog();
  };
  ACT.recClose = close;
  ACT.recSet = (el) => { D[el.dataset.k] = el.dataset.v; dialog(); };
  IC.change.recConsent = (el) => { D.consent = el.checked; dialog(); };
  ACT.recGo = () => { const o = { ...D, mode: D.kind === 'practice' ? 'me' : D.mode }; close(); start(o); };
  IC.change.recFile = async (el) => {
    const f = el.files[0]; if (!f) return; const { pid, kind } = D;
    if (kind === 'interview' && !confirm('If other people speak in this file: did they agree to be recorded?')) { el.value = ''; return; }
    close(); IC.toast('Copying the file…');
    try { await api(`/upload?${qs({ pid, kind, stage: IC.pack(pid).stage || '', name: f.name })}`, f, { raw: true, type: f.type || 'audio/mp4' }); IC.toast('Added. The transcript is being written: you find it in the Log tab.'); await load(pid); IC.rerender(); } catch (e) { IC.toast(e.message); }
  };
  IC.recBtn = (pid, cls = 'btn', kind = 'interview') => `<button class="${cls}" data-act="recOpen" data-pid="${esc(pid)}" data-kind="${kind}" title="Record and analyse">${icon('mic', 'sm')}<span class="rec-lbl">Record</span></button>`;

  /* ---------------- the list in the Log tab */
  const C = { list: {}, tools: {}, asked: {} };
  async function load(pid) { try { const d = await api(`?${qs({ pid })}`); const s = JSON.stringify(d.recordings); const changed = s !== C.list[pid]?.s; C.list[pid] = { s, L: d.recordings }; C.tools = d.tools; return changed; } catch { C.list[pid] = C.list[pid] || { s: '', L: [] }; return false; } }
  const STATE = { recording: ['Recording now', 'to-verify'], interrupted: ['Interrupted', 'hypothesis'], transcribing: ['Writing the transcript…', 'inference'], stuck: ['Transcript not finished', 'hypothesis'], failed: ['Transcript failed', 'to-verify'] };
  const stateOf = (m) => (m.state !== 'ready' ? STATE[m.state] : m.result ? ['Analysed', 'fact'] : m.analysis?.state === 'working' ? ['Claude is reading it…', 'inference'] : m.analysis?.state === 'none' ? ['No speech found', 'hypothesis'] : ['Waiting for the analysis', 'inference']);
  const what = (m) => `${m.kind === 'practice' ? 'Practice' : 'Interview'} · ${m.mode === 'both' ? 'everyone' : m.mode === 'file' ? 'file' : 'my voice'}`;
  const row = (m) => { const [l, c] = stateOf(m); return `<div class="rec-row"><div style="min-width:0;flex:1"><b>${IC.fmtDate(m.startedAt.slice(0, 10))} <span class="num">${new Date(m.startedAt).toTimeString().slice(0, 5)}</span></b> <span class="muted">· ${what(m)}${m.stats ? ` · <span class="num">${mmss(m.stats.seconds)}</span>` : ''}</span>${m.error ? `<p class="faint" style="font-size:var(--fs-13)">${esc(m.error)}</p>` : ''}</div><span class="truth ${c}">${l}</span>${['interrupted', 'stuck', 'failed'].includes(m.state) ? `<button class="btn sm" data-act="recOp" data-op="retry" data-pid="${m.pid}" data-id="${m.id}">${m.state === 'interrupted' ? 'Use what was saved' : 'Try again'}</button>` : ''}${m.state === 'ready' || m.hasAudio ? `<button class="btn sm primary" data-act="recShow" data-pid="${m.pid}" data-id="${m.id}">Open</button>` : ''}${m.state !== 'recording' && m.state !== 'transcribing' ? `<button class="btn ghost sm icon-only" data-act="recOp" data-op="delete" data-pid="${m.pid}" data-id="${m.id}" aria-label="Delete">${icon('x', 'sm')}</button>` : ''}</div>`; };
  IC.recordingsBlock = (p) => {
    const c = C.list[p.id];
    if (!C.asked[p.id] || Date.now() - C.asked[p.id] > 4000) { C.asked[p.id] = Date.now(); load(p.id).then((ch) => { if (ch && location.hash.startsWith(`#/i/${p.id}/log`)) IC.rerender(); }); }
    const L = c?.L || [];
    return `<section class="card" style="margin-bottom:var(--s-6)" data-ra-skip><div class="card-head"><h2 class="card-title display">Recordings</h2>${IC.recBtn(p.id, 'btn sm')}</div>${L.length ? `<div class="stack s2">${L.map(row).join('')}</div>` : `<p class="muted" style="font-size:var(--fs-14)">${c ? 'Nothing recorded yet. Record the call or a practice round: you get the transcript and an analysis of your answers.' : 'Loading…'}</p>`}</section>`;
  };
  setInterval(async () => { const m = /^#\/i\/([^/]+)\/log/.exec(location.hash); if (!m || document.hidden) return; const L = C.list[m[1]]?.L || []; if (L.some((x) => x.state === 'recording' || x.state === 'transcribing' || (x.state === 'ready' && !x.result && x.analysis?.state !== 'none')) && await load(m[1])) IC.rerender(); }, 5000);
  ACT.recOp = async (el) => {
    const { pid, id, op } = el.dataset;
    if (op === 'delete' && !confirm('Delete this recording, its transcript and its analysis? This cannot be undone.')) return;
    if (op === 'deleteAudio' && !confirm('Delete only the audio? The transcript and the analysis stay.')) return;
    try { await api('/op', { pid, id, op }); if (op !== 'retry') hide(); IC.toast(op === 'retry' ? 'Writing the transcript…' : 'Deleted'); } catch (e) { IC.toast(e.message); }
    await load(pid); IC.rerender();
  };

  /* ---------------- one recording: player, analysis, transcript */
  const hide = () => document.getElementById('recSheet')?.remove();
  ACT.recHide = hide; addEventListener('hashchange', hide);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.getElementById('recSheet')) { e.stopPropagation(); hide(); } }, true);
  const at = (t) => (t === undefined || t === null ? '' : `<button class="rec-at num" data-act="recSeek" data-t="${+t}">${mmss(t)}</button>`);
  const V = { well: ['Went well', 'fact'], fine: ['Fine', 'inference'], improve: ['To improve', 'hypothesis'] };
  const ul = (t, L) => (L?.length ? `<section><h3 class="overline">${t}</h3><ul class="bullets">${L.map((x) => `<li>${esc(typeof x === 'string' ? x : x.text)} ${at(x.t)}</li>`).join('')}</ul></section>` : '');
  const analysis = (m) => { const a = m.result; if (!a) return `<p class="muted">${m.analysis?.state === 'none' ? 'No speech was found in this recording.' : 'The analysis is written by Claude Code: it starts when the chat is open and watching.'}</p>`; return `${a.summary ? `<p style="font-size:var(--fs-17)">${esc(a.summary)}</p>` : ''}${ul('What worked', a.worked)}${ul('What to change', a.improve)}${a.questions?.length ? `<section><h3 class="overline">Question by question</h3><div class="stack s3">${a.questions.map((q) => `<div class="rec-q"><div class="row between" style="gap:10px;flex-wrap:nowrap;align-items:flex-start"><b>${esc(q.q)}</b><span class="truth ${(V[q.verdict] || V.fine)[1]}">${(V[q.verdict] || V.fine)[0]}</span></div>${q.why ? `<p class="muted">${esc(q.why)} ${at(q.t)}</p>` : ''}${q.better ? `<p class="rec-say">${esc(q.better)}</p>` : ''}${q.qid ? `<a class="btn sm" href="#/i/${m.pid}/qa/${esc(q.qid)}">Prepared answer</a>` : ''}</div>`).join('')}</div></section>` : ''}${ul('Facts to keep the same next time', a.check)}${ul('Next', a.next)}`; };
  ACT.recShow = async (el) => {
    const { pid, id } = el.dataset; await load(pid); const m = C.list[pid].L.find((x) => x.id === id); if (!m) return;
    const tr = await api(`/transcript?${qs({ pid, id })}`).catch(() => ({ lines: [] })); hide();
    const s = m.stats || {}, box = document.createElement('aside'); box.id = 'recSheet'; box.className = 'sheet rec-sheet'; box.setAttribute('aria-label', 'Recording');
    const stat = (v, l) => (v ? `<div><b class="num">${v}</b><span>${l}</span></div>` : '');
    box.innerHTML = `<div class="sheet-head"><div style="flex:1"><h2 class="card-title display">${IC.fmtDate(m.startedAt.slice(0, 10))}</h2><p class="muted" style="font-size:var(--fs-14)">${what(m)}${m.stage ? ` · ${esc(m.stage)}` : ''}</p></div><button class="btn ghost sm icon-only" data-act="recHide" aria-label="Close">${icon('x')}</button></div>
      ${m.hasAudio ? `<audio controls preload="metadata" src="/api/recordings/audio?${qs({ pid, id })}"></audio>` : ''}
      <div class="sheet-body"><div class="rec-stats">${stat(mmss(s.seconds), 'length')}${stat(mmss(s.talk), 'I speak')}${stat(s.wpm, 'words a minute')}${s.longest ? `<div><b class="num">${mmss(s.longest)}</b><span>longest answer ${m.hasAudio ? at(s.longestAt) : ''}</span></div>` : ''}</div>
      ${analysis(m)}
      <details ${m.result ? '' : 'open'}><summary><b>Transcript</b></summary><div class="rec-lines">${tr.lines.map((l) => `<p data-t="${l.t}" ${l.who === 'them' ? 'class="them"' : ''}>${at(l.t)} ${m.mode === 'both' ? `<b>${l.who === 'them' ? 'They' : 'Me'}:</b> ` : ''}${esc(l.text)}</p>`).join('') || '<p class="faint">Empty</p>'}</div></details>
      <div class="row" style="gap:8px">${m.hasAudio && m.state === 'ready' ? `<button class="btn sm" data-act="recOp" data-op="deleteAudio" data-pid="${pid}" data-id="${id}">Delete only the audio</button>` : ''}<button class="btn sm" data-act="recOp" data-op="delete" data-pid="${pid}" data-id="${id}">Delete everything</button></div></div>`;
    document.body.append(box);
    const au = box.querySelector('audio'); if (au) au.ontimeupdate = () => { let cur = null; box.querySelectorAll('.rec-lines p[data-t]').forEach((p) => { p.classList.remove('now'); if (+p.dataset.t <= au.currentTime + 0.1) cur = p; }); if (!au.paused) cur?.classList.add('now'); };
  };
  ACT.recSeek = (el) => { const a = document.querySelector('#recSheet audio'); if (a) { a.currentTime = +el.dataset.t; a.play(); } };
})();
