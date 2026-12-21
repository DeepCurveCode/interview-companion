/* Answer coach, to practise (20/12/2026): #/coach/<interview>. Say a question, a topic or the start of your own answer, in any language:
   your prepared answer at once, then a new answer written live (scripts/coach/coach.mjs). */
'use strict';
(() => {
  const { esc, icon } = IC, V = IC.views, ACT = IC.act;
  const C = { pid: '', q: '', best: null, also: [], text: '', state: '', asked: '', pick: '' };
  const STOP = new Set('what which when where how why who the and for you your are was were did does with have has had can could would tell about from that this they them their there into will our just like describe explain give example time'.split(' '));
  const stem = (w) => w.replace(/(ies)$/, 'y').replace(/(ing|ed|es|s)$/, '');
  const words = (t) => [...new Set((t.toLowerCase().match(/[\p{L}\d]{3,}/gu) || []).filter((w) => !STOP.has(w)).map(stem))];
  const index = (pid) => { if (C.ix?.pid === pid) return C.ix; const L = IC.questions(pid).map((q) => ({ q, a: new Set(words([q.question, ...(q.alternatives || [])].join(' '))), b: new Set(words([q.topic, q.label, ...(q.keywords || []), ...(q.keyMessages || []), ...(q.followups || [])].join(' '))) })); const df = {}; L.forEach((x) => new Set([...x.a, ...x.b]).forEach((w) => (df[w] = (df[w] || 0) + 1))); return (C.ix = { pid, L, df, n: L.length }); }; // rare words weigh more
  // a topic said in other words: «my job experience», «I want to work here because…»
  const SAME = [[/\b(my|your|job|work|professional) (experience|background|career|journey|history|path)\b|esperienz|percorso|carriera|parlami di|mi parli di (lei|te)|si presenti|presentati|experiencia|trayectoria|háblame de ti|hábleme de usted|preséntate|\bcareer\b|about (myself|yourself)|\bwho (i am|are you)\b|worked (in|at|for)\b/i, 'background yourself experience career'], [/\bwhy\b.*\b(us|company|here|apply|join|work|want)\b|\b(want|like|love|apply|applied|join|interested).*\b(work|join|you|company|role|here)\b|\bmotivation\b|perch[eé].*(noi|nostra|azienda|qui|lavorare|candidat)|por qu[eé].*(nosotros|empresa|aquí|trabajar|puesto)/i, 'WHYCO'], [/\b(salary|money|compensation|package|expectations?|stipendio|retribuzione|ral|salario|sueldo|retribución)\b/i, 'salary expectations'], [/\b(leave|leaving|left|quit)\b|lasciat|lasciare|dejar|dejaste|dejado/i, 'leave leaving change']];
  // the prepared answers are in one language: for a question in another one, only these topics; the rest comes from Claude (first line «#q05»)
  const foreign = (t) => !!C.lang && C.lang !== 'en' ? true : (IC.readAloud?.langOf?.(t) || 'en') !== 'en';
  const find = (pid, text) => { const co = (IC.pack(pid).company || '').split(/[\s(]/)[0].toLowerCase(), low = text.toLowerCase(); let more = SAME.filter(([r]) => r.test(text)).map((x) => x[1]).join(' ');
    const whyCo = more.includes('WHYCO') || (/\bwhy\b|perch[eé]|por qu[eé]/.test(low) && low.includes(co)) || (low.includes(co) && low.split(/\s+/).length < 4); more = more.replace('WHYCO', '');
    const T = words((foreign(text) ? '' : text) + ' ' + more), x = index(pid); if (!T.length && !whyCo) return []; const bonus = (q) => (whyCo && new RegExp(`^why\\b.*(${co}|us|role|this)`, 'i').test((q.label || '') + ' ' + (q.topic || '')) ? 6 : 0) + (more.includes('background') && /background|yourself|experience|journey|roles/i.test((q.label || '') + ' ' + q.question) ? 4 : 0); return x.L.map((r) => ({ q: r.q, s: T.reduce((n, w) => { const idf = Math.log(1 + x.n / (x.df[w] || x.n)); return n + (r.a.has(w) ? 2 * idf : r.b.has(w) ? idf : 0); }, bonus(r.q)) })).filter((r) => r.s > 1.2).sort((a, b) => b.s - a.s); };
  const bullets = (q) => (q.sections?.Short || '').split('\n').filter((l) => l.trim().startsWith('-')).map((l) => l.replace(/^\s*-\s*/, ''));

  V.coach = (r) => {
    const pid = r.parts[1]; const p = IC.pack(pid); if (!p) return '<div class="page">No interview</div>';
    if (C.pid !== pid) { Object.assign(C, { pid, q: '', best: null, also: [], text: '', state: '', asked: '', pick: '' }); fetch('/api/coach?pid=' + pid).catch(() => {}); }
    IC.title(`Coach · ${p.company}`);
    IC.after(() => { paint(); micBtn(); const t = document.getElementById('coachQ'); if (t) { t.value = C.q; t.focus(); } });
    return `<div class="coach"><header class="coach-top"><a class="btn ghost sm icon-only" href="#/i/${pid}/qa" aria-label="Close">${icon('x')}</a><b>Coach · ${esc(p.company)}</b><span class="truth draft">practice</span><span style="flex:1"></span><button class="btn ghost sm" data-act="coachNew">New question <kbd>Esc</kbd></button></header>
      <div class="coach-mic"><button class="btn primary lg" id="coachMic" data-act="coachMic"></button><span class="seg" role="group" aria-label="Language of the question">${[['auto', 'Auto'], ['en', 'EN'], ['it', 'IT'], ['es', 'ES']].map(([k, l]) => `<button data-act="coachLang" data-v="${k}" aria-pressed="${lang() === k}">${l}</button>`).join('')}</span></div>
      <textarea id="coachQ" class="coach-q" rows="2" placeholder="Press Speak and say the question. You can also type it." data-input="coachQ"></textarea>
      ${/aws|amazon/i.test(pid + p.company) ? '<p class="coach-note">Amazon asks candidates not to use AI tools during interviews. Use this page only to practise.</p>' : ''}
      <div id="coachOut"></div></div>`;
  };
  // points of the prepared answer already said turn grey: what is left is still missing
  const said = (b) => { if (!/\b(i|my|we|i've|i'm)\b/i.test(C.q) || C.q.split(/\s+/).length < 8) return false; const T = new Set([...words(C.q), ...(C.q.match(/\d+/g) || [])]), w = [...new Set([...words(b), ...(b.match(/\d+/g) || [])])]; return w.length > 1 && w.filter((x) => T.has(x)).length / w.length >= 0.5; };
  const paint = () => {
    const o = document.getElementById('coachOut'); if (!o) return; const q = C.best;
    const mine = q ? `<section class="coach-card"><div class="overline">Prepared answer · ${esc(q.label || q.topic)}</div><ul>${bullets(q).map((b) => `<li ${said(b) ? 'class="said"' : ''}>${esc(b)}</li>`).join('') || `<li>${esc((q.sections?.Answer || '').split('\n')[0])}</li>`}</ul>${C.also.length ? `<div class="row" style="gap:6px;flex-wrap:wrap">${C.also.map((x) => `<button class="chip" data-act="coachPick" data-q="${x.id}">${esc(x.label || x.topic)}</button>`).join('')}</div>` : ''}</section>` : '';
    const fresh = C.state ? `<section class="coach-card new"><div class="overline">${/^\s*((i|i've|i'm|we)\b|ho |sono |voglio |vorrei |he |soy |quiero |llevo |lavoro |trabajo ).{20,}/i.test(C.asked) ? 'Go on with' : 'New answer'}${C.state === 'wait' ? ' · writing…' : ''}</div>${(C.body || '').split('\n').filter((l) => l.trim()).map((l) => `<p ${/^(If they push|Careful|Attenzione|Se insistono|Cuidado|Si insisten)/i.test(l) ? 'class="push"' : ''}>${esc(l)}</p>`).join('')}</section>` : '';
    o.innerHTML = mine + fresh || `<p class="faint" style="padding:8px 4px">Press Speak and say a question, a topic (“my job experience”, “why ${esc(IC.pack(C.pid).company)}”) or the start of an answer: after a pause you see how to go on. English, Italian, Spanish and more.</p>`;
  };
  const pickId = () => { // «#q05» on the first line: the prepared answer Claude found closest
    const m = /^\s*#(\w+)[ \t]*(\n|$)/.exec(C.text); C.body = m ? C.text.slice(m[0].length) : /^\s*#?\w{0,5}$/.test(C.text) ? '' : C.text;
    const q = m && m[2] && IC.questions(C.pid).find((x) => x.id === m[1]); if (q && q !== C.best && (!C.best || foreign(C.q))) { C.also = C.best ? [C.best, ...C.also].slice(0, 3) : C.also; C.best = q; }
  };
  let timer = 0, ctl = null;
  async function ask() {
    clearTimeout(timer); const q = C.q.trim(); if (q.length < 3 || q === C.asked) return; C.asked = q; ctl?.abort(); const me = (ctl = new AbortController()); C.text = C.body = ''; C.state = 'wait'; paint();
    try {
      const r = await fetch('/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pid: C.pid, q }), signal: me.signal }); if (!r.ok) throw new Error(await r.text());
      const rd = r.body.getReader(), d = new TextDecoder(); for (;;) { const { done, value } = await rd.read(); if (done) break; if (me !== ctl) return; C.text += d.decode(value, { stream: true }); pickId(); paint(); }
      if (me === ctl) { C.state = (C.body || '').trim() ? 'done' : ''; paint(); }
    } catch (e) { if (me === ctl && e.name !== 'AbortError') { C.text = C.body = 'No answer: ' + e.message; C.state = 'done'; paint(); } }
  }
  const show = (t) => { const el = document.getElementById('coachQ'); if (el) el.value = t; C.q = t; const L = find(C.pid, t); C.best = L[0]?.q || null; C.also = L.slice(1, 4).map((x) => x.q); paint(); };
  document.addEventListener('input', (e) => { if (e.target.id !== 'coachQ') return; if (M.on) hush(); C.lang = ''; C.q = e.target.value; const L = find(C.pid, C.q); C.best = L[0]?.q || null; C.also = L.slice(1, 4).map((x) => x.q); paint(); clearTimeout(timer); const n = C.q.trim().split(/\s+/).length; if (C.q.trim().length > 2) timer = setTimeout(ask, n > 1 ? 1100 : 2000); });
  const fresh = () => { clearTimeout(timer); ctl?.abort(); ctl = null; Object.assign(C, { q: '', best: null, also: [], text: '', body: '', state: '', asked: '', lang: '' }); const t = document.getElementById('coachQ'); if (t) { t.value = ''; t.focus(); } paint(); };
  ACT.coachNew = () => { const again = M.used; hush(); fresh(); if (again) speak(); };

  /* ---------------- microphone: one press, say the question; the text appears while you speak and the answer starts when you stop */
  const lang = () => IC.store.get('coachLang', 'auto'); ACT.coachLang = (el) => { IC.store.set('coachLang', el.dataset.v); document.querySelectorAll('[data-act=coachLang]').forEach((b) => b.setAttribute('aria-pressed', b === el)); };
  const M = { on: false, used: false, run: 0 }, RATE = 16000;
  IC.coachMic = M;
  const micBtn = () => { const b = document.getElementById('coachMic'); if (!b) return; b.classList.toggle('on', M.on); b.innerHTML = M.on ? `<i id="coachLvl"></i>${M.ready ? 'Listening… press to finish' : 'One moment…'}` : `${icon('mic', 'sm')}Speak`; };
  const wav = (f) => { const b = new ArrayBuffer(44 + f.length * 2), v = new DataView(b), s = (o, t) => [...t].forEach((c, n) => v.setUint8(o + n, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + f.length * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, f.length * 2, true); f.forEach((x, n) => v.setInt16(44 + n * 2, Math.max(-1, Math.min(1, x)) * 32767, true)); return b; };
  const take = (a, z) => { const out = new Float32Array(Math.max(0, z - a)); let p = 0; for (const c of M.pcm) { const i = Math.max(a, p), j = Math.min(z, p + c.length); if (j > i) out.set(c.subarray(i - p, j - p), i - a); p += c.length; } return out; };
  const hush = () => { M.run++; M.on = false; M.ready = false; M.stream?.getTracks().forEach((t) => t.stop()); M.ctx?.close().catch(() => {}); M.ctx = M.stream = null; micBtn(); };
  // the Coach only listens: no output device is opened (sinkId none) and no echo cancellation, which on a Mac switches the
  // speakers to the voice processing of calls; either one made a click on Speak (21/12/2026)
  const silent = () => { try { return new AudioContext({ sampleRate: RATE, sinkId: { type: 'none' } }); } catch { return new AudioContext({ sampleRate: RATE }); } };
  async function speak() {
    if (M.on) return; const run = ++M.run; const mine = () => run === M.run; Object.assign(M, { on: true, used: true, ready: false, pcm: [], n: 0, first: -1, last: 0, floor: 0.01, end: false, lang: '' }); IC.readAloud?.stop(); micBtn();
    try {
      const [s] = await Promise.all([navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }), fetch('/api/coach/hear')]);
      if (!mine()) { s.getTracks().forEach((t) => t.stop()); return; }
      M.stream = s; const ctx = (M.ctx = silent()); await ctx.resume();
      await ctx.audioWorklet.addModule(URL.createObjectURL(new Blob(["registerProcessor('tap',class extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(1600);this.n=0}process(i){const c=i[0][0];if(c)for(const x of c){this.b[this.n++]=x;if(this.n===1600){this.port.postMessage(this.b.slice());this.n=0}}return true}})"], { type: 'text/javascript' })));
      const tap = new AudioWorkletNode(ctx, 'tap'); ctx.createMediaStreamSource(s).connect(tap); tap.connect(ctx.destination); M.ready = true; micBtn();
      tap.port.onmessage = (e) => { // 0.1 s of sound
        if (!mine() || !M.on) return; const c = e.data; let m = 0; for (const x of c) m += x * x; const v = Math.sqrt(m / c.length); M.pcm.push(c); M.n += c.length;
        M.floor = Math.min(0.02, v < M.floor ? v * 0.5 + M.floor * 0.5 : M.floor * 1.005); if (v > Math.max(0.006, M.floor * 3)) { if (M.first < 0) M.first = Math.max(0, M.n - 8000); M.last = M.n; }
        const l = document.getElementById('coachLvl'); if (l) l.style.transform = `scale(${(0.6 + Math.min(1, v * 10)).toFixed(2)})`;
        if (M.first >= 0 && M.n - M.last > 1.1 * RATE) M.end = true; // a pause: the question is finished
        if (M.first < 0 && M.n > 20 * RATE) { hush(); IC.toast('I heard nothing. Press Speak and try again.'); } else if (M.n > 90 * RATE) M.end = true;
      };
      let got = 0, text = '';
      while (mine()) {
        await new Promise((k) => setTimeout(k, 60)); if (!mine()) return; if (M.first < 0) { if (M.end) { hush(); return; } continue; }
        const z = Math.min(M.n, M.last + 4800); const fresh = M.last > got;
        if (fresh && (M.end || M.n - Math.max(got, M.first + 6000) > 0.7 * RATE)) {
          const r = await fetch(`/api/coach/hear?lang=${M.lang || lang()}&co=${encodeURIComponent(IC.pack(C.pid).company)}`, { method: 'POST', body: wav(take(M.first, z)) }); if (!r.ok) throw new Error(await r.text());
          const { text: t, lang: l } = await r.json(); if (!mine()) return; C.lang = l; if (z - M.first > 2.5 * RATE) M.lang = l; // the language is sure now: from here it is faster
          got = z; if (t) { text = t; show(text); } continue;
        }
        if (M.end && !fresh) { hush(); if (text) ask(); else IC.toast('I did not understand. Press Speak and try again.'); return; }
      }
    } catch (e) { if (!mine()) return; hush(); IC.toast(e.name === 'NotAllowedError' ? 'Allow the microphone for this page in Chrome, then press Speak again.' : e.name === 'NotFoundError' ? 'No microphone found.' : 'The microphone did not work: ' + e.message); }
  }
  ACT.coachMic = () => { if (!M.on) { fresh(); speak(); } else if (M.first >= 0) M.end = true; else hush(); };
  addEventListener('hashchange', () => { if (M.on && !location.hash.startsWith('#/coach/')) hush(); });
  ACT.coachPick = (el) => { const all = [C.best, ...C.also]; C.best = all.find((x) => x.id === el.dataset.q); C.also = all.filter((x) => x !== C.best); paint(); };
  addEventListener('keydown', (e) => { if (!location.hash.startsWith('#/coach/')) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); ACT.coachNew(); } if (e.key === 'Enter' && e.target.id === 'coachQ' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } }, true);
  /* a small window beside the call, opened from the interview page */
  ACT.coachOpen = (el) => { if (IC.onTop?.can && !IC.onTop.framed && IC.store.get('coachOnTop', false)) { IC.onTop.open(`#/coach/${el.dataset.pid}`, true).catch(() => { IC.store.set('coachOnTop', false); ACT.coachOpen(el); }); return; } // pinned last time: straight on top
    const w = 460, h = Math.min(900, screen.availHeight); if (!open(`${location.pathname}#/coach/${el.dataset.pid}`, 'coach', `popup,width=${w},height=${h},left=${screen.availWidth - w},top=0`)) location.hash = `#/coach/${el.dataset.pid}`; };
  IC.coachBtn = (pid) => `<button class="btn" data-act="coachOpen" data-pid="${esc(pid)}" title="Practise with suggested answers">${icon('message')}Coach</button>`;
})();
