/* Full-screen modes: Live interview · Study · Debrief */
'use strict';
(() => {
const { esc, icon, store } = IC;
const V = IC.views, ACT = IC.act;

const secsOf = (q) => { const m = String(q.minutes || '').match(/(\d+(?:\.\d+)?)/); return m ? Math.round(parseFloat(m[1]) * 60) : 120; };
const shortOf = (q) => (q.sections?.Short || '').split('\n').filter((l) => l.trim().startsWith('-')).map((l) => l.replace(/^\s*-\s*/, ''));

/* Keyword match: question keywords weigh most, then topic/label, then the question text. */
function scoreQ(q, terms) {
  let s = 0;
  const kw = (q.keywords || []).map((k) => k.toLowerCase());
  for (const t of terms) {
    if (kw.some((k) => k === t)) s += 6; else if (kw.some((k) => k.startsWith(t) || k.includes(t))) s += 4;
    if ((q.topic + ' ' + (q.label || '')).toLowerCase().includes(t)) s += 3;
    if (q.question.toLowerCase().includes(t)) s += 1;
    if ((q.keyMessages || []).join(' ').toLowerCase().includes(t)) s += 1;
  }
  return s;
}

/* ============================================================== LIVE */
const L = (IC.live = { q: null, query: '', start: 0, follow: false, tab: 'answer', hideTimer: store.get('liveHideTimer', false) });

V.live = (r) => {
  const pid = r.parts[1] || IC.data.interviews[0]?.id; const p = IC.pack(pid);
  IC.title(`Live · ${p.company}`);
  const qs = IC.questions(pid).filter((q) => q.status !== 'draft'); // approved only — DO NOT CHANGE
  if (!L.q || !qs.find((q) => q.id === L.q)) L.q = qs[0]?.id;
  const terms = IC.words(L.query).filter((t) => t.length > 1);
  let matches = [];
  if (terms.length) { matches = qs.map((q) => ({ q, s: scoreQ(q, terms) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s); if (matches[0]) L.q = matches[0].q.id; }
  const q = qs.find((x) => x.id === L.q);
  const pinned = (p.results || []).filter((x) => x.pin);
  const numHits = terms.length ? (p.results || []).filter((x) => terms.some((t) => (x.label + ' ' + x.detail + ' ' + x.value).toLowerCase().includes(t))).slice(0, 3) : [];
  const storyHits = terms.length ? (p.stories || []).filter((s) => terms.some((t) => (s.title + ' ' + s.summary).toLowerCase().includes(t))).slice(0, 2) : [];
  const reg = IC.registerFor ? IC.registerFor(p.company) : [];

  IC.keys = (e, typing) => {
    if (e.key === 'Escape') { if (typing) { L.query = ''; e.target.blur(); IC.rerender(); } else IC.go(`#/i/${pid}`); return; }
    if (typing) return;
    if (/^[1-9]$/.test(e.key) && qs[+e.key - 1]) { pick(qs[+e.key - 1].id); e.preventDefault(); }
    else if (e.key === '/') { e.preventDefault(); document.getElementById('lq')?.focus(); }
    else if (e.key.toLowerCase() === 'f') { L.follow = !L.follow; IC.rerender(); }
    else if (e.key.toLowerCase() === 'r') { L.start = Date.now(); tick(); }
    else if (e.key.toLowerCase() === 't') { L.hideTimer = !L.hideTimer; store.set('liveHideTimer', L.hideTimer); IC.rerender(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { const i = qs.findIndex((x) => x.id === L.q); if (qs[i + 1]) pick(qs[i + 1].id); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { const i = qs.findIndex((x) => x.id === L.q); if (qs[i - 1]) pick(qs[i - 1].id); }
  };
  clearInterval(IC._timer); IC._timer = setInterval(tick, 1000);
  IC.after(() => { tick(); if (L._focus) { const f = document.getElementById('lq'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); L._focus = false; } });

  const bullets = q ? shortOf(q) : [];
  return `<div class="live-shell ${L.tab !== 'answer' ? 'show-side' : ''}" data-tab="${L.tab}">
    <header class="live-top">
      <a class="btn ghost sm" href="#/i/${pid}" aria-label="Exit live mode">${icon('x')}<span class="hide-sm">Exit</span></a>
      <span class="onair"><span class="live-dot"></span>Live</span>
      <b style="font-size:var(--fs-15)">${esc(p.company)}</b><span class="faint hide-md">${esc(p.stage)} · ${esc(p.format || '')}</span>
      <span style="flex:1"></span>
      <span class="faint hide-md" style="font-size:var(--fs-12)"><kbd>1</kbd>–<kbd>${qs.length}</kbd> topics · <kbd>/</kbd> search · <kbd>F</kbd> follow-ups · <kbd>R</kbd> restart timer</span>
      ${IC.recBtn ? IC.recBtn(pid, 'btn ghost sm') : ''}<button class="btn ghost sm icon-only" data-act="theme" aria-label="Toggle theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}</button>
    </header>
    <div class="live-grid">
      <nav class="live-topics" aria-label="Topics">
        ${qs.map((x, i) => `<button class="topic-btn" data-act="livePick" data-q="${x.id}" aria-pressed="${x.id === L.q}">${esc(x.label || x.topic)}<kbd>${i + 1}</kbd></button>`).join('')}
        <p class="faint hide-sm" style="font-size:var(--fs-12);margin-top:8px">Approved answers only. Drafts stay in Prepare.</p>
      </nav>
      <main class="live-center">
        <label class="live-search">${icon('search', 'lg')}<span class="sr">Keyword</span><input id="lq" value="${esc(L.query)}" placeholder="Type a keyword: berlin, coaching, background…" autocomplete="off" data-input="liveQuery">${L.query ? `<button class="btn ghost sm" data-act="liveClear" aria-label="Clear">${icon('x', 'sm')}</button>` : '<kbd class="hide-sm">/</kbd>'}</label>
        ${terms.length && !matches.length ? `<p class="match-hint">No answer matches “${esc(L.query)}”. Showing the last one. ${numHits.length || storyHits.length ? 'Numbers and stories below.' : ''}</p>` : terms.length && matches.length > 1 ? `<p class="match-hint">Also matches: ${matches.slice(1, 4).map((m) => `<button class="chip" data-act="livePick" data-q="${m.q.id}">${esc(m.q.label || m.q.topic)}</button>`).join(' ')}</p>` : ''}
        ${q ? `<p class="live-q">${esc(q.question)}</p>
        ${(q.numbers || []).length ? `<div class="live-nums">${q.numbers.map(([v, l]) => `<span class="npill"><span class="v">${esc(v)}</span><span class="l">${esc(l)}</span></span>`).join('')}</div>` : ''}
        ${L.follow ? `<div class="drawer"><div class="row between" style="margin-bottom:10px"><span class="overline">Follow-ups</span><button class="btn sm" data-act="liveFollow">Back to answer <kbd>F</kbd></button></div><ul class="drawer-list">${(q.followups || []).map((f) => `<li>${esc(f)}</li>`).join('') || '<li class="faint">No follow-ups prepared.</li>'}</ul></div>`
          : `<ul class="live-bullets">${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`}
        ${numHits.length || storyHits.length ? `<div class="grid g2">${numHits.map((n) => `<div class="live-story"><span class="mono" style="font-size:var(--fs-20);color:var(--accent);font-weight:600">${esc(n.value)}</span> <span class="muted">${esc(n.label)}</span></div>`).join('')}${storyHits.map((s) => `<div class="live-story"><b>${esc(s.title)}</b> <span class="faint num">${esc(s.period)}</span><p class="muted" style="font-size:var(--fs-14)">${esc(s.why)}</p></div>`).join('')}</div>` : ''}
        <div class="live-foot">
          ${L.hideTimer ? `<button class="btn ghost sm" data-act="liveTimer">${icon('clock', 'sm')}Show timer</button>` : `<div class="timer" id="timer" aria-hidden="true"><span id="tval">0:00</span><span class="timer-track"><i id="tbar" style="width:0"></i></span><span class="faint">target ${esc(q.minutes || '~2 min')}</span><button class="btn ghost sm" data-act="liveTimer" aria-label="Hide timer">${icon('eye', 'sm')}</button></div>`}
          <span style="flex:1"></span>
          <button class="btn" data-act="liveFollow" aria-pressed="${L.follow}">${L.follow ? 'Answer' : `Follow-ups · ${(q.followups || []).length}`} <kbd class="hide-sm">F</kbd></button>
        </div>` : `<div class="empty">${icon('message')}<b>No approved answers yet</b><span>Approve an answer in Q&amp;A to see it here.</span></div>`}
      </main>
      <aside class="live-side" aria-label="Key numbers and questions to ask">
        <section ${L.tab === 'ask' ? 'style="display:none"' : ''}><div class="overline" style="margin-bottom:10px">Key numbers</div><div class="keynum">${pinned.map((x) => `<span class="v">${esc(x.value)}</span><span class="l">${esc(x.label)}</span>`).join('')}</div>
          ${reg.length ? `<div class="overline" style="margin:18px 0 8px">Already said to others</div>${reg.slice(0, 2).map((e) => `<p style="font-size:var(--fs-13);margin-bottom:6px"><b>${esc(e.to)}:</b> ${e.html}</p>`).join('')}` : ''}</section>
        <section ${L.tab === 'numbers' ? 'style="display:none"' : ''}><div class="overline" style="margin-bottom:10px">Ask them</div><ol class="asks">${(p.asks || []).slice(0, 6).map((a) => `<li>${esc(a.text)}</li>`).join('')}</ol>${p.asksClosing ? `<p class="proof" style="margin-top:12px;font-size:var(--fs-14)"><b>Close · </b>${esc(p.asksClosing)}</p>` : ''}</section>
      </aside>
    </div>
    <nav class="live-tabbar" aria-label="Live panels">${[['answer', 'Answer', 'message'], ['numbers', 'Numbers', 'hash'], ['ask', 'Ask them', 'help']].map(([k, l, ic]) => `<button data-act="liveTab" data-v="${k}" aria-pressed="${L.tab === k}">${icon(ic)}${l}</button>`).join('')}</nav>
  </div>`;
  function pick(id) { L.q = id; L.query = ''; L.follow = false; L.start = Date.now(); L.tab = 'answer'; IC.rerender(); }
  function tick() {
    const el = document.getElementById('tval'); if (!el || !q) return;
    if (!L.start) L.start = Date.now();
    const s = Math.floor((Date.now() - L.start) / 1000); const target = secsOf(q);
    el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    document.getElementById('tbar').style.width = Math.min(100, (s / target) * 100) + '%';
    document.getElementById('timer').classList.toggle('over', s > target);
  }
};
ACT.livePick = (el) => { L.q = el.dataset.q; L.query = ''; L.follow = false; L.start = Date.now(); L.tab = 'answer'; IC.rerender(); };
ACT.liveFollow = () => { L.follow = !L.follow; IC.rerender(); };
ACT.liveClear = () => { L.query = ''; L._focus = true; IC.rerender(); };
ACT.liveTab = (el) => { L.tab = el.dataset.v; IC.rerender(); };
ACT.liveTimer = () => { L.hideTimer = !L.hideTimer; store.set('liveHideTimer', L.hideTimer); IC.rerender(); };
IC.change.liveQuery = (el) => { L.query = el.value; L._focus = true; const prev = L.q; clearTimeout(IC._lq); IC._lq = setTimeout(() => { IC.rerender(); if (L.q !== prev) L.start = Date.now(); }, 120); };

/* ============================================================== STUDY */
const S = (IC.study = { reveal: false, hint: false, full: false });
V.study = (r) => {
  const pid = r.parts[1] || IC.data.interviews[0]?.id; const p = IC.pack(pid);
  IC.title(`Study · ${p.company}`);
  const only = r.q.only || 'all';
  const all = IC.questions(pid);
  const qs = only === 'todo' ? all.filter((q) => IC.studyStatus(pid, q.id) !== 'mastered') : all;
  let i = Math.max(0, qs.findIndex((q) => q.id === r.q.q)); if (i < 0) i = 0;
  const q = qs[i];
  const go = (n) => { S.reveal = false; S.hint = false; S.full = false; const t = qs[n]; if (t) IC.go(`#/study/${pid}?q=${t.id}${only !== 'all' ? '&only=' + only : ''}`); };
  const set = (v) => { const s = store.get('study', {}); s[pid + ':' + q.id] = v; store.set('study', s); IC.rerender(); IC.toast(`${q.topic}: ${{ todo: 'to study', progress: 'in progress', mastered: 'mastered' }[v]}`); };
  IC.keys = (e, typing) => {
    if (typing || !q) return;
    if (e.key === ' ') { e.preventDefault(); S.reveal = !S.reveal; IC.rerender(); }
    else if (e.key.toLowerCase() === 'h') { S.hint = !S.hint; IC.rerender(); }
    else if (e.key === 'ArrowRight') go(i + 1);
    else if (e.key === 'ArrowLeft') go(i - 1);
    else if (e.key === '1') set('todo'); else if (e.key === '2') set('progress'); else if (e.key === '3') set('mastered');
    else if (e.key === 'Escape') IC.go(`#/i/${pid}/qa`);
  };
  IC.studyGo = go; IC.studySet = set;
  const status = q ? IC.studyStatus(pid, q.id) : 'todo';
  const mastered = all.filter((x) => IC.studyStatus(pid, x.id) === 'mastered').length;
  return `<div style="min-height:100vh;background:var(--bg)"><header class="live-top" style="background:var(--bg);border-bottom:0">
      <a class="btn ghost sm" href="#/i/${pid}/qa">${icon('x')}<span class="hide-sm">Exit</span></a><b>Study<span class="hide-sm"> · ${esc(p.company)}</span></b>
      <span style="flex:1"></span><span class="num faint hide-sm" style="font-size:var(--fs-13)">${mastered}/${all.length} mastered</span>${IC.recBtn ? IC.recBtn(pid, 'btn ghost sm', 'practice') : ''}
      <div class="seg"><button data-act="studyOnly" data-pid="${pid}" data-v="all" aria-pressed="${only === 'all'}">All</button><button data-act="studyOnly" data-pid="${pid}" data-v="todo" aria-pressed="${only === 'todo'}">Not mastered</button></div>
    </header>
    <div class="study-shell">
    ${!q ? `<div class="empty" style="padding:64px">${icon('trophy')}<b>Everything here is mastered</b><a class="btn" href="#/study/${pid}">Review all</a></div>` : `
    <div class="row between" style="margin-bottom:var(--s-4)"><div class="progress-dots" aria-label="Question ${i + 1} of ${qs.length}">${qs.map((x, n) => `<button data-act="studyJump" data-n="${n}" class="${n === i ? 'cur' : IC.studyStatus(pid, x.id)}" aria-label="Question ${n + 1}"></button>`).join('')}</div><span class="num faint">${i + 1} / ${qs.length}</span></div>
    <article class="flash">
      <div class="row between"><span class="overline">${esc(q.topic)} · ${esc(q.minutes || '')}</span>${IC.truth(q.status)}</div>
      <h1 class="flash-q">${esc(q.question)}</h1>
      ${S.hint && !S.reveal ? `<div class="hint"><b>Hint · </b>${esc((q.keyMessages || [])[0] || '')}<br><span class="faint" style="font-size:var(--fs-13)">Keywords: ${esc((q.keywords || []).join(', '))}</span></div>` : ''}
      ${S.reveal ? `<div class="stack s3">${(q.numbers || []).length ? `<div class="chips">${q.numbers.map(([v, l]) => `<span class="npill"><span class="v">${esc(v)}</span><span class="l">${esc(l)}</span></span>`).join('')}</div>` : ''}
        <ul class="bullets short-list">${shortOf(q).map((b) => `<li>${esc(b)}</li>`).join('')}</ul>
        <button class="btn sm ghost" style="align-self:flex-start" data-act="studyFull">${S.full ? 'Hide' : 'Show'} the full answer</button>
        ${S.full ? `<div class="answer-body">${(q.sections?.Answer || '').split(/\n\s*\n/).map((x) => `<p>${esc(x)}</p>`).join('')}</div>` : ''}</div>`
        : `<button class="reveal" data-act="studyReveal">${icon('eye', 'lg')}<span>Say it out loud first, then reveal</span><span><kbd>Space</kbd> reveal · <kbd>H</kbd> hint</span></button>`}
    </article>
    <div class="study-status" role="group" aria-label="Set status" style="margin-top:var(--s-4)">
      <button class="s-todo" data-act="studySet" data-v="todo" aria-pressed="${status === 'todo'}"><span class="study-dot"></span>To study <kbd class="hide-sm">1</kbd></button>
      <button class="s-progress" data-act="studySet" data-v="progress" aria-pressed="${status === 'progress'}"><span class="study-dot progress"></span>In progress <kbd class="hide-sm">2</kbd></button>
      <button class="s-mastered" data-act="studySet" data-v="mastered" aria-pressed="${status === 'mastered'}"><span class="study-dot mastered"></span>Mastered <kbd class="hide-sm">3</kbd></button>
    </div>
    <div class="row between" style="margin-top:var(--s-4)"><button class="btn" data-act="studyPrev" ${i === 0 ? 'disabled' : ''}>${icon('back', 'sm')}Previous <kbd class="hide-sm">←</kbd></button><button class="btn" data-act="studyNext" ${i === qs.length - 1 ? 'disabled' : ''}>Next <kbd class="hide-sm">→</kbd>${icon('right', 'sm')}</button></div>`}
  </div></div>`;
};
ACT.studyReveal = () => { S.reveal = true; IC.rerender(); };
ACT.studyFull = () => { S.full = !S.full; IC.rerender(); };
ACT.studySet = (el) => IC.studySet(el.dataset.v);
ACT.studyNext = () => { const r = IC.route; const all = document.querySelectorAll('.progress-dots button'); const cur = [...all].findIndex((b) => b.classList.contains('cur')); IC.studyGo(cur + 1); };
ACT.studyPrev = () => { const all = document.querySelectorAll('.progress-dots button'); const cur = [...all].findIndex((b) => b.classList.contains('cur')); IC.studyGo(cur - 1); };
ACT.studyJump = (el) => IC.studyGo(+el.dataset.n);
ACT.studyOnly = (el) => { S.reveal = false; IC.go(`#/study/${el.dataset.pid}${el.dataset.v === 'todo' ? '?only=todo' : ''}`); };

/* ============================================================== DEBRIEF */
V.debrief = (r) => {
  const pid = r.parts[1] || IC.data.interviews[0]?.id; const p = IC.pack(pid);
  IC.title(`Debrief · ${p.company}`);
  const app = IC.apps().find((a) => a.interviewId === pid);
  const qs = IC.questions(pid);
  const D = (IC._db = IC._db && IC._db.pid === pid ? IC._db : store.get('debriefDraft:' + pid, null) || { pid, step: 1, asked: [], mood: '', improve: '', nextStep: app?.nextStep || '', status: app?.status || 'interview', who: (p.people || []).filter((x) => x.stage === p.stage).map((x) => `${x.name}, ${x.role}`).join('; ') });
  const save = () => store.set('debriefDraft:' + pid, D);
  IC._dbSave = save;
  const step = D.step;
  const known = qs.map((q) => ({ id: q.id, text: q.question, topic: q.topic }));
  let body = '';
  if (step === 1) {
    body = `<h2 class="page-title" style="font-size:var(--fs-24)">Which questions came up?</h2><p class="muted" style="margin:6px 0 var(--s-4)">Tap the ones you prepared, add the ones you didn't. Then one tap for how each went.</p>
      <div class="chips" style="margin-bottom:var(--s-4)">${known.map((k) => `<button class="chip" data-act="dbToggle" data-id="${k.id}" aria-pressed="${D.asked.some((a) => a.id === k.id)}">${esc(k.topic)}</button>`).join('')}</div>
      <form class="row" data-act="noop" onsubmit="return false" style="flex-wrap:nowrap;margin-bottom:var(--s-4)"><input class="input" id="dbNew" placeholder="A question you weren't ready for…" aria-label="Add a question"><button class="btn" data-act="dbAdd">${icon('plus', 'sm')}Add</button></form>
      <div class="asked">${D.asked.length ? D.asked.map((a, n) => `<div class="asked-row"><div><p style="font-size:var(--fs-15)">${esc(a.text)}</p>${a.id ? '' : '<span class="truth draft" style="margin-top:4px">new question</span>'}</div><div class="rate" role="group" aria-label="How it went">${[['well', 'Went well'], ['fine', 'Fine'], ['improve', 'To improve']].map(([k, l]) => `<button class="${k}" data-act="dbRate" data-n="${n}" data-v="${k}" aria-pressed="${a.rate === k}">${l}</button>`).join('')}</div></div>`).join('') : `<div class="empty">${icon('message')}<span>No questions added yet</span></div>`}</div>`;
  } else if (step === 2) {
    body = `<h2 class="page-title" style="font-size:var(--fs-24)">How did it go?</h2><p class="muted" style="margin:6px 0 var(--s-4)">Your gut feeling now, in one tap. It's what you'll want to remember before the next round.</p>
      <div class="mood" role="group" aria-label="Overall">${[['Went well', 'Felt in control'], ['Mixed', 'Some good, some shaky'], ['Hard', 'Need to rework']].map(([k, s]) => `<button data-act="dbMood" data-v="${k}" aria-pressed="${D.mood === k}">${k}<span>${s}</span></button>`).join('')}</div>
      <label class="field" style="margin-top:var(--s-5)">What to improve for the next round<textarea class="textarea" data-input="dbField" data-k="improve" placeholder="e.g. the Google Sheets question: have the bridge ready">${esc(D.improve)}</textarea></label>
      <label class="field" style="margin-top:var(--s-4)">Who you met<input class="input" data-input="dbField" data-k="who" value="${esc(D.who)}"></label>`;
  } else {
    body = `<h2 class="page-title" style="font-size:var(--fs-24)">What happens next?</h2><p class="muted" style="margin:6px 0 var(--s-4)">This updates the application: status, next step and history.</p>
      <label class="field">Next step<textarea class="textarea" data-input="dbField" data-k="nextStep">${esc(D.nextStep)}</textarea></label>
      <label class="field" style="margin-top:var(--s-4)">Application status<select class="select" data-change="dbStatus">${Object.entries(IC.STATUS_LABEL).map(([k, v]) => `<option value="${k}" ${D.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="card sunk" style="margin-top:var(--s-5)"><div class="overline" style="margin-bottom:8px">Summary</div><p style="font-size:var(--fs-14)">${D.asked.length} question${D.asked.length === 1 ? '' : 's'} logged · ${D.asked.filter((a) => a.rate === 'improve').length} to improve · felt “${esc(D.mood || '—')}”</p></div>`;
  }
  return `<div style="min-height:100vh;background:var(--bg)"><header class="live-top" style="background:var(--bg);border-bottom:0"><a class="btn ghost sm" href="#/i/${pid}">${icon('x')}<span class="hide-sm">Close</span></a><b>Debrief · ${esc(p.company)} · ${esc(p.stage)}</b><span style="flex:1"></span><span class="faint" style="font-size:var(--fs-13)">${icon('clock', 'sm')} about 3 minutes · saved as you go</span></header>
    <div class="debrief"><div class="stepper" aria-label="Step ${step} of 3">${[1, 2, 3].map((n) => `<div class="${n <= step ? 'on' : ''}"></div>`).join('')}</div>
      ${body}
      <div class="row between" style="margin-top:var(--s-8)"><button class="btn" data-act="dbStep" data-v="${step - 1}" ${step === 1 ? 'disabled' : ''}>${icon('back', 'sm')}Back</button>
      ${step < 3 ? `<button class="btn primary lg" data-act="dbStep" data-v="${step + 1}">Next ${icon('right', 'sm')}</button>` : `<button class="btn primary lg" data-act="dbSave">${icon('check', 'sm')}Save debrief</button>`}</div></div></div>`;
};
ACT.noop = () => {};
ACT.dbToggle = (el) => { const D = IC._db; const q = IC.questions(D.pid).find((x) => x.id === el.dataset.id); const i = D.asked.findIndex((a) => a.id === q.id); if (i >= 0) D.asked.splice(i, 1); else D.asked.push({ id: q.id, text: q.question, rate: '' }); IC._dbSave(); IC.rerender(); };
ACT.dbAdd = () => { const f = document.getElementById('dbNew'); const t = f.value.trim(); if (!t) { f.focus(); return; } IC._db.asked.push({ id: '', text: t, rate: '' }); IC._dbSave(); IC.rerender(); document.getElementById('dbNew')?.focus(); };
ACT.dbRate = (el) => { IC._db.asked[+el.dataset.n].rate = el.dataset.v; IC._dbSave(); IC.rerender(); };
ACT.dbMood = (el) => { IC._db.mood = el.dataset.v; IC._dbSave(); IC.rerender(); };
ACT.dbStep = (el) => { IC._db.step = Math.max(1, Math.min(3, +el.dataset.v)); IC._dbSave(); IC.rerender(); };
IC.change.dbField = (el) => { IC._db[el.dataset.k] = el.value; IC._dbSave(); };
IC.change.dbStatus = (el) => { IC._db.status = el.value; IC._dbSave(); };
ACT.dbSave = () => {
  const D = IC._db; const p = IC.pack(D.pid); const app = IC.apps().find((a) => a.interviewId === D.pid);
  const date = IC.today().toISOString().slice(0, 10);
  const log = { pid: D.pid, stage: p.stage, date, asked: D.asked, mood: D.mood, improve: D.improve, nextStep: D.nextStep, who: D.who };
  store.set('debriefs', [...store.get('debriefs', []), log]);
  if (app) {
    const over = store.get('apps', {})[app.id] || {};
    // typed events for the dashboard (27/11/2026): the round on the interview date of the pack; a rejection if that is the outcome
    const round = +String(p.stage || '').replace(/\D/g, '') || 1;
    const ivDate = p.date && String(p.date).slice(0, 10) <= date ? String(p.date).slice(0, 10) : null;
    const addEvents = [{ type: 'interview', date: ivDate, round, note: `${p.stage} · debrief logged ${date}` }];
    if (D.status === 'rejected') addEvents.push({ type: 'rejection', date, afterRound: round, dateSource: 'told', note: 'Recorded in the debrief' });
    IC.setApp(app.id, { status: D.status, nextStep: D.nextStep, addHistory: [...(over.addHistory || []), { date, event: `${p.stage} debrief: ${D.asked.length} questions, felt “${D.mood || '—'}”.` }], addEvents });
  }
  localStorage.removeItem('ic:debriefDraft:' + D.pid); IC._db = null;
  IC.toast('Debrief saved · application updated'); IC.go(`#/i/${D.pid}/log`);
};
})();
