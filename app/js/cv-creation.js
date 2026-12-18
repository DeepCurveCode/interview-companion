/* CV creation · Position analysis (Claude Design, 28/11/2026) and the CV workspace shell.
   Routes
     #/cv                 home: paste a job description + the analysed positions (New · To send · Archived)
     #/cv/run             analysing (honest wait, cancel) or the engine error
     #/cv/a/<id>          the result: Brief (default) or X-ray (?view=xray)
     #/cv/a/<id>/cv       CV workspace shell: analysis on the left, the CV page at the side
   Data
     POST /api/jd/analyze {text}  → engine result (version, analyzedAt, engine, jdChars, checks, analysis)
     GET  /api/analyses           → saved positions;  POST /api/analyses/<id> → save one (status, edits, appId)
     IC.createFromAnalysis(result, {status:'draft'|'archived', edits})  → the application (Claude Code)
   A saved position: {id, savedAt, status:'new'|'draft'|'archived', appId, jdText, result, edits:{role:{}, kinds:{}}} */
'use strict';
(() => {
const { esc, icon, store } = IC;
const V = IC.views, ACT = IC.act;
const CV = window.CV;
const S = (IC.cv = { cache: [], job: null, loaded: false });

/* ---------- archived applications never appear in Applications, counts or Journey (single rule) */
const baseApps = IC.apps;
IC.apps = () => baseApps().filter((a) => a.status !== 'archived');

/* ---------- storage */
S.reload = async () => { try { const r = await fetch('/api/analyses', { cache: 'no-store' }); S.cache = r.ok ? await r.json() : []; } catch { S.cache = []; } S.loaded = true; };
S.list = () => S.cache;
S.get = (id) => S.cache.find((x) => x.id === id);
const save = async (rec) => { const i = S.cache.findIndex((x) => x.id === rec.id); if (i >= 0) S.cache[i] = rec; else S.cache.unshift(rec); try { await fetch('/api/analyses/' + encodeURIComponent(rec.id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) }); } catch { IC.toast('Not saved to file: is the dev server running?'); } };
/* Port (Claude Code, 28/11/2026): the server checks every new CV PDF by itself. While the CV workspace is open, new files
   and new results appear without a reload (every 15 s), and on coming back to the window. */
const refresh = async () => {
  if (!IC.data || S.checking || S.finding || S.lcBusy || S.lpBusy || (S.ed && S.ed.busy) || S.opening || !IC.route || IC.route.name !== 'cv') return;
  const a = document.activeElement; if (a && ['INPUT', 'TEXTAREA', 'SELECT'].includes(a.tagName) || a?.isContentEditable) return;
  const sig = () => JSON.stringify([S.cache.map((x) => [x.id, x.status, Object.values(x.cvChecks || {}).map((c) => c.checkedAt), x.letter && [x.letter.points?.at, x.letter.choice, x.letter.asked, Object.values(x.letter.checks || {}).map((c) => c.checkedAt)]]), (IC.data.cvFiles || []).map((f) => f.name + f.modified)]);
  const before = sig();
  try { const r = await fetch('/api/cv-files', { cache: 'no-store' }); if (r.ok) IC.data.cvFiles = await r.json(); } catch {}
  await S.reload();
  await IC.released(); if (sig() !== before) IC.rerender();
};
setInterval(() => { if (IC.route?.name === 'cv' && ['cv', 'letter'].includes(IC.route.parts[3])) refresh(); }, 15000);
window.addEventListener('focus', refresh);
window.addEventListener('hashchange', () => setTimeout(refresh, 80)); // 01/12: a CV just saved is there as soon as the page opens, not 15 seconds later
S.workspaceHref = () => { const r = S.cache.find((x) => x.status !== 'archived') || S.cache[0]; return r ? `#/cv/a/${r.id}/cv` : '#/cv'; };
S.reload().then(() => { if (IC.data && IC.route && !['live', 'study', 'debrief'].includes(IC.route.name)) IC.rerender(); }); // port: every page, so the sidebar count shows too

/* ---------- the role with hand corrections applied */
const role = (rec) => ({ ...rec.result.analysis.role, ...(rec.edits?.role || {}) });
const kindOf = (rec, key, orig) => rec.edits?.kinds?.[key] || orig;
const itemsOf = (rec) => CV.items(rec.result).map((i) => (i.key ? { ...i, cat: kindOf(rec, i.key, i.kind), kind: kindOf(rec, i.key, i.kind), flipped: kindOf(rec, i.key, i.kind) !== i.kind } : i));
const textOf = (rec) => rec.jdText || rec.result.jdText || '';
const appFor = (rec) => (rec.appId && IC.data.applications.find((a) => a.id === rec.appId)) || IC.data.applications.find((a) => a.status !== 'archived' && a.company.toLowerCase() === role(rec).company.toLowerCase() && (a.role || '').toLowerCase() === role(rec).title.toLowerCase());
const MODE = { 'on-site': 'On-site', hybrid: 'Hybrid', remote: 'Remote', unclear: 'Unclear' };
const STATUS = { new: ['New', 'applied'], draft: ['To send', 'draft'], archived: ['Archived', 'closed'] };
/* Port (Claude Code): a position already in Applications shows the application's status (Applied, Rejected…), not "New". */
const chipOf = (rec) => { if (rec.status === 'archived') return STATUS.archived; const a = appFor(rec); return a ? [IC.STATUS_LABEL?.[a.status] || a.status, a.status] : STATUS[rec.status] || STATUS.new; };

/* ============================================================== HOME: paste + list */
V.cv = (r) => {
  if (r.parts[1] === 'run') return runView();
  if (r.parts[1] === 'a') { const rec = S.get(r.parts[2]); if (!rec) return notFound(); return r.parts[3] === 'cv' ? workspace(rec, r) : r.parts[3] === 'letter' && S.letter ? S.letter(rec, r) : result(rec, r); }
  IC.title('Position analysis');
  const f = r.q.f || 'active';
  const all = S.list();
  const L = all.filter((x) => (f === 'archived' ? x.status === 'archived' : f === 'all' ? true : x.status !== 'archived'));
  const draft = store.get('jdDraft', '');
  IC.after(() => { const t = document.getElementById('jdIn'); if (t && (r.parts[1] === 'new' || !all.length)) t.focus(); });
  const card = (x) => { const ro = role(x); const st = chipOf(x); const a = appFor(x); return `<a class="pos-card" href="#/cv/a/${x.id}"><div class="pos-top"><span class="pos-co">${esc(ro.company)}</span><span class="status ${st[1]}">${st[0]}</span></div><b class="pos-title">${esc(ro.title)}</b><span class="pos-meta">${esc(levelLabel(ro.level))} · ${esc(MODE[ro.workMode] || '')}${ro.location ? ' · ' + esc(ro.location) : ''}</span><span class="pos-sum">${esc(x.result.analysis.summary)}</span><span class="pos-foot faint">${IC.fmtDate(x.savedAt.slice(0, 10))}${a && x.status !== 'archived' && a.status !== 'archived' ? ` · in Applications as ${esc(IC.STATUS_LABEL?.[a.status] || a.status)}` : x.status === 'archived' ? ' · out of Applications and Journey' : ''}</span></a>`; };
  return IC.topbar(`<span class="area-crumb" style="--a:var(--area-cv)">CV creation</span><span>/</span><b>Position analysis</b>`) + `<div class="page wide cv-home">
    <div class="page-head"><div><h1 class="page-title">Position analysis</h1><p class="page-sub">Paste a job description. In about 20 seconds it comes back cut open: the role, what is a must, the keywords, the blockers and what they are really hiring for, each linked to its sentence.</p></div></div>
    <section class="paste ${S.job && S.job.error ? '' : ''}">
      <label for="jdIn" class="sr">Job description</label>
      <textarea id="jdIn" class="paste-in" placeholder="Paste the whole job description here, as you copied it from LinkedIn or the careers page. Noise like “About the job” or “Show more” is fine." data-input="jdDraft">${esc(draft)}</textarea>
      <div class="paste-bar"><span class="faint paste-count" id="jdCount">${wordCount(draft)}</span><span class="spacer"></span><span class="faint hide-sm"><kbd>⌘</kbd> <kbd>↵</kbd></span><button class="btn primary lg" data-act="cvAnalyse">${icon('scan')}Analyse</button></div>
      <div id="jdWarn">${draft ? warnHTML(draft) : ''}</div>
      ${window.__MOCK__ ? `<div class="samples"><span class="proto-tag">Prototype samples</span>${Object.keys(window.__MOCK__.jds || {}).map((k) => `<button class="chip" data-act="cvSample" data-k="${k}">${esc(window.__MOCK__.analyses[k].analysis.role.company)}</button>`).join('')}</div>` : ''}
    </section>
    <div class="row between" style="margin:var(--s-8) 0 var(--s-3)"><h2 class="section-h">Analysed positions</h2><div class="chips">${[['active', 'Active', all.filter((x) => x.status !== 'archived').length], ['archived', 'Archived', all.filter((x) => x.status === 'archived').length], ['all', 'All', all.length]].map(([k, l, n]) => `<a class="chip" href="#/cv?f=${k}" aria-pressed="${f === k}">${l} <span class="n">${n}</span></a>`).join('')}</div></div>
    ${L.length ? `<div class="pos-grid">${L.map(card).join('')}</div>` : `<div class="empty">${icon(f === 'archived' ? 'archive' : 'scan')}<b>${f === 'archived' ? 'Nothing archived' : 'No positions analysed yet'}</b><span>${f === 'archived' ? 'Archived positions stay here, out of Applications and Journey. You can send any of them later.' : 'Your first analysis appears here.'}</span></div>`}
  </div>`;
};
const wordCount = (t) => { const n = (String(t).match(/\S+/g) || []).length; return n ? `${n} words` : ''; };
function warnHTML(t) {
  const n = (String(t).match(/\S+/g) || []).length;
  if (n && n < 60) return `<p class="paste-warn">${icon('alert', 'sm')}Only ${n} words: that looks too short for a job description. Paste the whole posting.</p>`;
  if (n >= 60 && !/(responsib|requir|qualif|experience|you will|you'll|the role|what you)/i.test(t)) return `<p class="paste-warn">${icon('alert', 'sm')}This does not read like a job description (no responsibilities or requirements found). <button class="btn sm ghost" data-act="cvAnalyse" data-force="1">Analyse anyway</button></p>`;
  return '';
}
IC.change.jdDraft = (el) => { store.set('jdDraft', el.value); const c = document.getElementById('jdCount'); if (c) c.textContent = wordCount(el.value); clearTimeout(S._w); S._w = setTimeout(() => { const w = document.getElementById('jdWarn'); if (w) w.innerHTML = warnHTML(el.value); }, 400); };
ACT.cvSample = (el) => { const t = window.__MOCK__.jds[el.dataset.k]; store.set('jdDraft', t); const i = document.getElementById('jdIn'); i.value = t; IC.change.jdDraft(i); i.focus(); };
document.addEventListener('keydown', (e) => { if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && e.target.id === 'jdIn') { e.preventDefault(); ACT.cvAnalyse(e.target); } });

/* ============================================================== ANALYSING (honest wait) */
ACT.cvAnalyse = (el) => {
  const text = el && el.dataset && el.dataset.text ? el.dataset.text : (document.getElementById('jdIn')?.value || store.get('jdDraft', ''));
  const n = (text.match(/\S+/g) || []).length;
  if (n < 60) { const w = document.getElementById('jdWarn'); if (w) w.innerHTML = warnHTML(text) || `<p class="paste-warn">${icon('alert', 'sm')}Paste a job description first.</p>`; document.getElementById('jdIn')?.focus(); return; }
  if (!(el && el.dataset && el.dataset.force) && warnHTML(text) && !(el && el.dataset && el.dataset.text)) { document.getElementById('jdWarn').innerHTML = warnHTML(text); return; }
  start(text, { replace: el?.dataset?.replace || null, appId: el?.dataset?.app || null });
};
function start(text, opt = {}) {
  const ctrl = new AbortController();
  S.job = { text, start: Date.now(), ctrl, error: null, ...opt };
  IC.go('#/cv/run');
  const timeout = setTimeout(() => ctrl.abort('timeout'), 120000);
  fetch('/api/jd/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text }), signal: ctrl.signal })
    .then(async (r) => { const d = await r.json().catch(() => ({ error: 'The engine returned an empty answer.' })); if (!r.ok || d.error) throw new Error(d.error || 'The engine failed (HTTP ' + r.status + ').'); if (!d.analysis) throw new Error('The engine returned an empty answer.'); return d; })
    .then(async (res) => {
      clearTimeout(timeout); if (S.job?.ctrl !== ctrl) return;
      const ro = res.analysis.role;
      const prev = opt.replace && S.get(opt.replace);
      const id = prev ? prev.id : uniqueId(IC.slug(`${ro.company} ${ro.title}`).slice(0, 60));
      const rec = prev ? { ...prev, result: res, jdText: res.jdText || text, savedAt: new Date().toISOString(), reanalysed: true } : { id, savedAt: new Date().toISOString(), status: 'new', appId: opt.appId || null, jdText: res.jdText || text, result: res, edits: { role: {}, kinds: {} } };
      await save(rec); store.set('jdDraft', ''); S.job = null;
      IC.go(`#/cv/a/${rec.id}?reveal=1`);
    })
    .catch((e) => { clearTimeout(timeout); if (S.job?.ctrl !== ctrl) return; if (e.name === 'AbortError' && ctrl.signal.reason !== 'timeout') return; S.job.error = ctrl.signal.reason === 'timeout' ? 'No answer after 2 minutes. The engine may be busy or offline.' : e.message; if (IC.route.name === 'cv' && IC.route.parts[1] === 'run') IC.rerender(); });
}
const uniqueId = (base) => { let id = base || 'position'; let k = 2; while (S.get(id)) id = `${base}-${k++}`; return id; };
ACT.cvCancel = () => { if (S.job) { S.job.ctrl.abort('cancel'); S.job = null; } IC.go('#/cv'); IC.toast('Analysis cancelled · your text is kept'); };
ACT.cvRetry = () => { const t = S.job?.text; const o = { replace: S.job?.replace, appId: S.job?.appId }; S.job = null; start(t, o); };

/* Readable JD while waiting: same text, light structure (title, short lines as headings). */
CV.readable = (text) => esc(text).split('\n').map((l) => { const t = l.trim(); if (!t) return ''; if (/^#\s/.test(t)) return `<h3 class="rd-h1">${t.replace(/^#\s+/, '')}</h3>`; if (/^\*.*\*$/.test(t)) return `<p class="rd-meta">${t.slice(1, -1)}</p>`; if (t.length < 48 && !/[.,;:]$/.test(t)) return `<h4 class="rd-h">${t}</h4>`; return `<p>${t}</p>`; }).join('');

function runView() {
  const j = S.job;
  if (!j) return (IC.go('#/cv'), '');
  IC.title(j.error ? 'Analysis failed' : 'Analysing…');
  if (!j.error) { clearInterval(IC._timer); IC._timer = setInterval(() => { const s = Math.floor((Date.now() - j.start) / 1000); const el = document.getElementById('elapsed'); if (!el) return clearInterval(IC._timer); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; const n = document.getElementById('waitNote'); if (n) n.textContent = s < 30 ? 'Usually 20–25 seconds. The whole result arrives at once.' : s < 60 ? 'Taking a little longer than usual.' : 'Still working. It stops by itself at 2 minutes.'; }, 1000); }
  IC.keys = (e) => { if (e.key === 'Escape' && !j.error) ACT.cvCancel(); };
  return IC.topbar(`<span class="area-crumb" style="--a:var(--area-cv)">CV creation</span><span>/</span><a href="#/cv">Position analysis</a><span>/</span><b>${j.error ? 'Could not analyse' : 'Analysing'}</b>`) + `<div class="page wide">
    ${j.error ? `<section class="cv-error card" role="alert"><div class="row" style="align-items:flex-start;flex-wrap:nowrap;gap:14px">${icon('alert', 'lg')}<div><h2 class="card-title display" style="margin-bottom:6px">The analysis did not come back</h2><p>${esc(j.error)}</p><p class="faint" style="margin-top:6px;font-size:var(--fs-13)">Your pasted text is kept below. Nothing was saved.</p></div></div>
      <div class="row" style="margin-top:var(--s-4)"><button class="btn primary" data-act="cvRetry">${icon('refresh', 'sm')}Try again</button><a class="btn" href="#/cv" data-act="cvEditText">Edit the text</a></div></section>`
    : `<section class="wait"><div class="wait-head"><div><span class="overline">Reading the job description</span><div class="wait-time"><span class="mono" id="elapsed">0:00</span><span class="faint" id="waitNote">Usually 20–25 seconds. The whole result arrives at once.</span></div></div><button class="btn" data-act="cvCancel">${icon('x', 'sm')}Cancel <kbd class="hide-sm">esc</kbd></button></div></section>`}
    <article class="jd-read ${j.error ? '' : 'scanning'}"><div class="scanband" aria-hidden="true"></div>${CV.readable(j.text)}</article>
  </div>`;
}
ACT.cvEditText = () => { store.set('jdDraft', S.job?.text || ''); S.job = null; IC.go('#/cv'); };

/* ============================================================== RESULT (Brief · X-ray) */
const levelLabel = (lv) => (CV.LEVELS.find(([k]) => k === lv) || [0, 'Level unclear'])[1];
function result(rec, r) {
  const view = r.q.view === 'xray' ? 'xray' : 'brief';
  const ro = role(rec); const a = rec.result.analysis; const res = rec.result;
  const items = itemsOf(rec); const T = textOf(rec);
  const app = appFor(rec);
  IC.title(`${ro.company} · Position analysis`);
  const miss = (res.checks?.quotesMissing || []).length;
  const reveal = r.q.reveal ? 'cv-reveal' : '';
  if (r.q.reveal) history.replaceState(null, '', location.hash.replace(/[?&]reveal=1/, ''));
  bindKeys(rec, view);
  const banners = [
    rec.status === 'archived' ? `<div class="banner arch">${icon('archive')}<span><b>Archived ${rec.archivedAt ? IC.fmtDate(rec.archivedAt.slice(0, 10)) : ''}.</b> Kept here, out of Applications and Journey.</span><button class="btn sm" data-act="cvToSend" data-id="${rec.id}">To send</button><button class="btn sm ghost" data-act="cvUnarchive" data-id="${rec.id}">Unarchive</button></div>` : '',
    app && rec.status !== 'archived' ? `<div class="banner linked">${icon('briefcase')}<span>In Applications as <b>${esc(IC.STATUS_LABEL?.[app.status] || app.status)}</b>${app.date ? ' since ' + IC.fmtDate(app.date) : ''}.</span><a class="btn sm" href="#/apps/${app.id}">Open application</a></div>` : '',
    miss ? `<div class="banner miss">${icon('alert')}<span>${miss} quote${miss > 1 ? 's' : ''} could not be found in the job description. ${miss > 1 ? 'Those items are' : 'That item is'} shown without a highlight, marked <span class="miss-tag">quote not found</span>.</span></div>` : '',
    rec.reanalysed ? `<div class="banner">${icon('refresh')}<span>Analysed again ${IC.fmtDate(rec.savedAt.slice(0, 10))}. Your corrections were kept.</span></div>` : '',
  ].join('');
  const sendBtn = app && rec.status !== 'archived' ? '' : `<button class="btn primary" data-act="cvToSend" data-id="${rec.id}">${icon('send', 'sm')}To send</button>`;
  return IC.topbar(`<span class="area-crumb" style="--a:var(--area-cv)">CV creation</span><span>/</span><a href="#/cv">Position analysis</a><span>/</span><b>${esc(ro.company)}</b>`, `<div class="seg hide-sm" role="group" aria-label="View"><a class="segb" href="#/cv/a/${rec.id}" aria-pressed="${view === 'brief'}">${icon('brief', 'sm')}Brief</a><a class="segb" href="#/cv/a/${rec.id}?view=xray" aria-pressed="${view === 'xray'}">${icon('xray', 'sm')}X-ray <kbd>X</kbd></a></div>`) + `<div class="page wide cv-result ${reveal}">
    ${banners}
    <section class="role-card">
      <div class="rc-left">${roleHead(rec, ro)}</div>
      <div class="rc-right"><p class="summary">${esc(a.summary)}</p>
        <div class="row cv-actions">${sendBtn}${rec.status !== 'archived' ? `<button class="btn" data-act="cvArchive" data-id="${rec.id}">${icon('archive', 'sm')}Archive</button>` : ''}<button class="btn ghost" data-act="cvCopy" data-id="${rec.id}">${icon('copy', 'sm')}Copy for the CV brief</button><button class="btn ghost" data-act="cvAgain" data-id="${rec.id}">${icon('refresh', 'sm')}Analyse again</button></div>
        <a class="ws-link-cv" href="#/cv/a/${rec.id}/cv">${icon('page', 'sm')}Open the CV workspace${icon('right', 'sm')}</a></div>
    </section>
    <div class="seg show-sm" role="group" aria-label="View" style="margin-bottom:var(--s-4)"><a class="segb" href="#/cv/a/${rec.id}" aria-pressed="${view === 'brief'}">Brief</a><a class="segb" href="#/cv/a/${rec.id}?view=xray" aria-pressed="${view === 'xray'}">X-ray</a></div>
    ${view === 'xray' ? xray(rec, items, T, a) : brief(rec, items, a)}
    <p class="engine-foot">Analysed ${IC.fmtDate(res.analyzedAt.slice(0, 10))} · ${Math.round((res.engine?.durationMs || 0) / 1000)} s · ${esc(res.engine?.model || '')} · ${res.checks?.quotesFound ?? '—'} of ${res.checks?.quotes ?? '—'} quotes found in the text · keyword counts by code · <span class="hide-sm">keys: <kbd>J</kbd> <kbd>K</kbd> move · <kbd>↵</kbd> source · <kbd>X</kbd> X-ray</span></p>
  </div>`;
}
function notFound() { IC.title('Not found'); return IC.topbar('<b>Position analysis</b>') + `<div class="page"><div class="empty">${icon('alert')}<b>This analysis is not here any more</b><a class="btn" href="#/cv">Back to Position analysis</a></div></div>`; }

/* ---- role card: editable in place ---- */
function roleHead(rec, ro) {
  const li = CV.levelIndex(ro.level); const ed = rec.edits?.role || {};
  const E = (k, v, cls = '') => `<span class="edit ${ed[k] !== undefined ? 'edited' : ''} ${cls}" contenteditable="true" spellcheck="false" data-edit="${k}" data-id="${rec.id}" role="textbox" aria-label="${k}">${esc(v || '')}</span>`;
  const fact = (k, label, v, editable) => v || editable ? `<span class="fchip"><span class="k">${label}</span><b>${editable ? E(k, v) : esc(v)}</b></span>` : '';
  return `<div class="ov-row"><span class="overline">${E('company', ro.company, 'co')}${ro.team ? ' · ' + esc(ro.team) : ''}</span><span class="status ${chipOf(rec)[1]}">${esc(chipOf(rec)[0])}</span></div>
  <h1 class="role-title">${E('title', ro.title)}</h1>
  <div class="facts-row">${fact('location', 'Where', ro.location, true)}
    <span class="fchip"><span class="k">Mode</span><select class="mini-sel ${ed.workMode ? 'edited-sel' : ''}" data-change="cvMode" data-id="${rec.id}" aria-label="Work mode">${Object.entries(MODE).map(([k, l]) => `<option value="${k}" ${ro.workMode === k ? 'selected' : ''}>${l}</option>`).join('')}</select></span>
    ${fact('reportsTo', 'Reports to', ro.reportsTo)}${fact('manages', 'Manages', ro.manages)}${fact('travel', 'Travel', ro.travel)}${ro.languages?.length ? `<span class="fchip"><span class="k">Languages</span><b>${esc(ro.languages.join(', '))}</b></span>` : ''}${fact('employmentType', 'Type', ro.employmentType)}${ro.salary ? `<span class="fchip sal"><span class="k">Salary in the JD</span><b>${esc(ro.salary)}</b></span>` : ''}</div>
  <div class="lvl-wrap"><div class="lvl" role="radiogroup" aria-label="Level">${CV.LEVELS.map((l, k) => `<button class="${k === li ? 'cur' : ''} ${k < li ? 'past' : ''}" role="radio" aria-checked="${k === li}" data-act="cvLevel" data-id="${rec.id}" data-v="${l[0]}" title="${l[1]}"></button>`).join('')}</div>
  <div class="lvl-lab">${CV.LEVELS.map((l, k) => `<span class="${k === li ? 'cur' : ''}">${l[1]}</span>`).join('')}</div>${ed.level ? `<span class="edited-note">Level corrected by you · engine said “${esc(levelLabel(rec.result.analysis.role.level))}”</span>` : ro.level === 'unclear' ? '<span class="edited-note">The JD does not make the level clear: click to set it.</span>' : ''}</div>`;
}
const setRole = async (id, k, v) => { const rec = S.get(id); const orig = rec.result.analysis.role[k]; rec.edits = rec.edits || { role: {}, kinds: {} }; if (v === orig || v === '') delete rec.edits.role[k]; else rec.edits.role[k] = v; await save(rec); };
document.addEventListener('focusout', (e) => { const el = e.target.closest && e.target.closest('[data-edit]'); if (!el) return; const v = el.textContent.replace(/\s+/g, ' ').trim(); setRole(el.dataset.id, el.dataset.edit, v).then(() => IC.rerender()); });
document.addEventListener('keydown', (e) => { const el = e.target.closest && e.target.closest('[data-edit]'); if (el && e.key === 'Enter') { e.preventDefault(); el.blur(); } if (el && e.key === 'Escape') { el.textContent = role(S.get(el.dataset.id))[el.dataset.edit] || ''; el.blur(); } });
ACT.cvLevel = (el) => setRole(el.dataset.id, 'level', el.dataset.v).then(() => IC.rerender());
IC.change.cvMode = (el) => setRole(el.dataset.id, 'workMode', el.value).then(() => IC.rerender());
ACT.cvFlip = async (el) => { const rec = S.get(el.dataset.id); const it = itemsOf(rec).find((i) => i.key === el.dataset.key); const orig = rec.result.analysis.requirements[+el.dataset.key.slice(3)].kind; const next = it.kind === 'must' ? 'nice' : 'must'; rec.edits.kinds = rec.edits.kinds || {}; if (next === orig) delete rec.edits.kinds[el.dataset.key]; else rec.edits.kinds[el.dataset.key] = next; await save(rec); IC.rerender(); };

/* ---- shared blocks ---- */
const itemRow = (rec, i, extra = '') => `<div class="it ${i.loc ? '' : 'missing'}" data-id="${i.id}" tabindex="-1"><span class="sw sw-${i.cat}"></span><span class="t">${esc(i.text)}${extra}${i.loc ? '' : '<span class="miss-tag">quote not found</span>'}</span></div>`;
const reqRow = (rec, i) => `<div class="it req-${i.kind} ${i.loc ? '' : 'missing'}" data-id="${i.id}" tabindex="-1"><span class="t">${esc(i.text)}<span class="req-cat">${i.category}</span>${i.flipped ? '<span class="edited-tag">moved by you</span>' : ''}${i.loc ? '' : '<span class="miss-tag">quote not found</span>'}</span><button class="flip" data-act="cvFlip" data-id="${rec.id}" data-key="${i.key}" title="Make it ${i.kind === 'must' ? 'nice to have' : 'a must'}" aria-label="Make it ${i.kind === 'must' ? 'nice to have' : 'a must'}">${i.kind === 'must' ? '→ nice' : '→ must'}</button></div>`;
/* ---- Pre-flight, tickable (Claude Code, 28/11/2026, user request): each blocker is Yes · To verify · No.
   Their standing answers (content/_state/eligibility.json, editable under the list) tick the usual ones by themselves:
   relocation, EU right to work (only for places inside the EU/EEA), languages, years. A hand tick always wins (edits.preflight). */
const ELIG0 = { relocate: false, euWorkRight: false, ukWorkRight: false, languages: ['English'], basic: [], salesSince: null, peopleSince: null }; // defaults; yours come from profile.json → eligibility
const elig = () => ({ ...ELIG0, ...(IC.profile().eligibility || {}), ...store.get('eligibility', {}) });
const EU_PLACES = /\b(austria|belgium|bulgaria|croatia|cyprus|czech|czechia|denmark|estonia|finland|france|germany|greece|hungary|ireland|italy|latvia|lithuania|luxembourg|malta|netherlands|poland|portugal|romania|slovakia|slovenia|spain|sweden|norway|iceland|liechtenstein|iberia|emea|europe|eu|berlin|munich|hamburg|frankfurt|paris|madrid|barcelona|m[aá]laga|milan|rome|turin|amsterdam|dublin|lisbon|porto|vienna|brussels|warsaw|prague|stockholm|copenhagen|helsinki|athens|budapest)\b/i;
const NON_EU = /\b(uk|u\.k\.|united kingdom|england|scotland|london|manchester|switzerland|zurich|z[uü]rich|geneva|united states|usa|u\.s\.|new york|san francisco|canada|toronto|dubai|uae|israel|tel aviv|singapore|india|australia|japan|china)\b/i;
const LANGS = /\b(italian|spanish|english|french|german|portuguese|dutch|polish|arabic|swedish|danish|norwegian|finnish|greek|turkish|russian|mandarin|chinese|japanese|hebrew|czech|hungarian|romanian)\b/gi;
function autoBlocker(b, ro) {
  const P = elig(); const t = `${b.text} ${b.quote || ''}`; const year = new Date().getFullYear();
  if (b.kind === 'work-authorization') {
    if (!P.euWorkRight) return null;
    const where = `${ro.location || ''} ${t}`;
    const UK = /\b(uk|u\.k\.|united kingdom|england|scotland|london|manchester)\b/i;
    if (UK.test(where)) {
      if (P.ukWorkRight) return { state: 'ok', why: 'UK right to work' };
      if (/\b(ireland|dublin)\b/i.test(where)) return { state: 'check', why: 'UK or Ireland: from Ireland you need no visa' };
      if (/(unable|not able|cannot|can't|do not|don't|no)\b[^.]{0,40}(visa|sponsor)|without (the need for )?(visa )?sponsorship/i.test(t)) return { state: 'no', why: 'UK: they do not sponsor a visa, and you would need one' };
      if (/(can|do|will|able to)\b[^.]{0,20}sponsor/i.test(t)) return { state: 'check', why: 'UK: you need a visa, and the ad says they can sponsor it' };
      return { state: 'check', why: 'UK: you need a sponsored visa. Ask before applying' };
    }
    if (NON_EU.test(where)) return { state: 'check', why: 'Outside the EU: your EU right to work may not cover it' };
    return EU_PLACES.test(where) ? { state: 'ok', why: 'EU right to work' } : { state: 'check', why: 'The place is not clear: check the work permit' };
  }
  if (b.kind === 'location') return P.relocate ? { state: 'ok', why: 'You can relocate' } : null;
  if (b.kind === 'language') {
    const asked = [...new Set((t.match(LANGS) || []).map((l) => l[0].toUpperCase() + l.slice(1).toLowerCase()))];
    if (!asked.length) return null;
    const fluent = P.languages.map((l) => l.toLowerCase()), basic = P.basic.map((l) => l.toLowerCase());
    const no = asked.filter((l) => !fluent.includes(l.toLowerCase()) && !basic.includes(l.toLowerCase())), weak = asked.filter((l) => basic.includes(l.toLowerCase()));
    if (no.length) return { state: 'no', why: `${no.join(', ')}: not among your languages` };
    if (weak.length) return { state: 'check', why: `${weak.join(', ')}: your level is basic` };
    return { state: 'ok', why: `You speak ${asked.join(', ')}` };
  }
  if (b.kind === 'experience-years') {
    const n = Math.max(0, ...((t.match(/(\d+)\s*\+?\s*years?/gi) || []).map((x) => parseInt(x, 10))));
    if (!n) return null;
    const ppl = /\b(people|team|manag|lead)/i.test(t); const since = ppl ? P.peopleSince : P.salesSince; const have = year - since;
    return have >= n ? { state: 'ok', why: `${n}+ asked · you have ${have} (${ppl ? 'leading teams' : 'selling'} since ${since})` } : { state: 'check', why: `${n}+ asked · you have ${have} since ${since}` };
  }
  return null;
}
IC.cv.autoBlocker = autoBlocker; IC.cv.elig = elig; // lead pipeline (Claude Design, 01/12/2026): Leads reuse the same rules and words
const PF = { ok: ['Yes', '✓'], check: ['To verify', '?'], no: ['No', '✕'] };
const preflight = (items, rec) => {
  const b = items.filter((i) => i.cat === 'blocker');
  if (!b.length) return `<p class="faint" style="font-size:var(--fs-14)">No hard conditions in the text.</p>`;
  const ro = role(rec); const man = rec.edits?.preflight || {};
  const rows = b.map((i, k) => { const key = 'b' + k; const a = autoBlocker(i, ro); const st = man[key] || a?.state || null;
    const why = man[key] ? 'Set by you' : a ? `${a.why} · from your answers` : 'Tick it: does this hold for you?';
    return `<div class="pf it ${st ? 'pf-' + st : ''} ${i.loc ? '' : 'missing'}" data-id="${i.id}" tabindex="-1"><span class="box" aria-hidden="true">${st ? PF[st][1] : ''}</span><span class="pf-main"><span class="kind">${esc(i.kind.replace(/-/g, ' '))}</span>${esc(i.text)}<span class="pf-why">${esc(why)}</span></span>
      <span class="pf-seg" role="group" aria-label="Does it hold for you?">${Object.entries(PF).map(([s, [l]]) => `<button class="pf-b ${s}" data-act="pfSet" data-id="${rec.id}" data-key="${key}" data-v="${s}" aria-pressed="${st === s}" title="${man[key] === s ? 'Click again to go back to the automatic answer' : l}">${l}</button>`).join('')}</span></div>`; });
  const sts = b.map((i, k) => man['b' + k] || autoBlocker(i, ro)?.state || null);
  const no = sts.filter((s) => s === 'no').length, ck = sts.filter((s) => s === 'check').length, open = sts.filter((s) => !s).length;
  const sum = no ? `<p class="pf-sum no">${no} not met: consider Archive.</p>` : ck || open ? `<p class="pf-sum check">${[ck ? `${ck} to verify` : '', open ? `${open} to tick` : ''].filter(Boolean).join(' · ')}${ck ? ': ask the recruiter before you write the CV.' : '.'}</p>` : `<p class="pf-sum ok">All met: go ahead with the CV.</p>`;
  const P = elig();
  const form = `<details class="pf-elig"><summary>Your standing answers</summary><div class="pf-elig-f">
    <label><input type="checkbox" data-change="eligSet" data-k="relocate" ${P.relocate ? 'checked' : ''}> I can relocate</label>
    <label><input type="checkbox" data-change="eligSet" data-k="euWorkRight" ${P.euWorkRight ? 'checked' : ''}> I have the right to work in the EU</label>
    <label><input type="checkbox" data-change="eligSet" data-k="ukWorkRight" ${P.ukWorkRight ? 'checked' : ''}> I have the right to work in the UK without a visa</label>
    <label>Fluent languages <input class="input" data-change="eligSet" data-k="languages" value="${esc(P.languages.join(', '))}"></label>
    <label>Basic languages <input class="input" data-change="eligSet" data-k="basic" value="${esc(P.basic.join(', '))}"></label>
    <label>Selling B2B since <input class="input" type="number" data-change="eligSet" data-k="salesSince" value="${P.salesSince}"></label>
    <label>Leading teams since <input class="input" type="number" data-change="eligSet" data-k="peopleSince" value="${P.peopleSince}"></label>
    <span class="faint">Saved in content/_state/eligibility.json. They tick the pre-flight of every position; a tick by hand always wins.</span></div></details>`;
  return sum + `<div class="preflight">${rows.join('')}</div>` + form;
};
ACT.pfSet = async (el) => { const rec = S.get(el.dataset.id); rec.edits = rec.edits || { role: {}, kinds: {} }; const m = { ...(rec.edits.preflight || {}) }; if (m[el.dataset.key] === el.dataset.v) delete m[el.dataset.key]; else m[el.dataset.key] = el.dataset.v; rec.edits.preflight = m; await save(rec); IC.rerender(); };
IC.change.eligSet = (el) => { const P = elig(); const k = el.dataset.k; P[k] = el.type === 'checkbox' ? el.checked : ['languages', 'basic'].includes(k) ? el.value.split(',').map((s) => s.trim()).filter(Boolean) : +el.value; store.set('eligibility', P); IC.rerender(); };
const intents = (a, items) => `<div class="intents">${a.hiringIntent.map((h, k) => `<div class="intent" data-intent="${k}" tabindex="-1"><span class="overline" style="color:var(--hypo)">Inference</span><b>${esc(h.text)}</b>${h.basis.map((b) => `<span class="ev">“${esc(b)}”</span>`).join('')}</div>`).join('')}</div>`;
const keywords = (rec, a) => { const mode = store.get('kwMode', 'cloud'); const max = Math.max(...a.keywords.map((k) => k.count || 1)); const G = { role: 'Role', 'sales-motion': 'Sales motion', 'product-domain': 'Product domain', skill: 'Skill', 'tool-method': 'Tool / method', market: 'Market', other: 'Other' };
  const head = `<div class="row between" style="margin-bottom:10px"><h3 class="blk-h">Keywords <span class="n">${a.keywords.length}</span></h3><div class="seg sm" role="group" aria-label="Keywords view"><button data-act="kwMode" data-v="cloud" aria-pressed="${mode === 'cloud'}">Cloud</button><button data-act="kwMode" data-v="ats" aria-pressed="${mode === 'ats'}">ATS list</button></div></div>`;
  if (mode === 'ats') { const groups = [...new Set(a.keywords.map((k) => k.group))]; return head + `<table class="ats">${groups.map((g) => `<tr><td colspan="2" class="grp">${G[g] || g}</td></tr>` + a.keywords.filter((k) => k.group === g).sort((x, y) => y.count - x.count).map((k) => `<tr data-kwb="${a.keywords.indexOf(k)}"><td><label class="ats-l"><input type="checkbox" disabled aria-label="Covered by the CV (comes with the CV workspace)"> ${esc(k.term)}${k.variants?.length ? ` <span class="faint">· ${esc(k.variants.join(', '))}</span>` : ''}</label></td><td class="n">${k.count}×</td></tr>`).join('')).join('')}</table><p class="faint" style="font-size:var(--fs-12);margin-top:6px">The ticks fill in when the CV workspace checks your CV.</p>`; }
  return head + `<div class="cloud">${a.keywords.map((k, n) => `<button data-kwb="${n}" style="font-size:${12 + ((k.count || 1) / max) * 16}px;font-weight:${k.count >= 4 ? 650 : 500}" title="${esc(G[k.group] || k.group)} · ${k.count}×">${esc(k.term)}<span class="c">${k.count}</span></button>`).join('')}</div>`; };
ACT.kwMode = (el) => { store.set('kwMode', el.dataset.v); IC.rerender(); };

function brief(rec, items, a) {
  const must = items.filter((i) => i.cat === 'must'), nice = items.filter((i) => i.cat === 'nice');
  const sk = (g, l) => { const L = items.filter((i) => i.cat === 'skill' && i.group === g); return L.length ? `<div class="sk-g"><span class="overline">${l}</span><div class="sk-chips">${L.map((i) => `<span class="sk it ${i.loc ? '' : 'missing'}" data-id="${i.id}" tabindex="-1">${esc(i.text)}</span>`).join('')}</div></div>` : ''; };
  return `<div class="brief-grid">
    <section class="b-pre"><h3 class="blk-h">Pre-flight <span class="faint">· blockers</span></h3>${preflight(items, rec)}</section>
    <section class="b-int"><h3 class="blk-h">What they’re really hiring for <span class="inf">inference · with the phrases it rests on</span></h3>${intents(a, items)}</section>
    <section class="card b-req"><div class="row between"><h3 class="blk-h">Requirements</h3><span class="faint" style="font-size:var(--fs-12)">${must.length} must · ${nice.length} nice</span></div>${must.map((i) => reqRow(rec, i)).join('')}${nice.length ? `<div class="overline" style="margin:14px 0 4px">Nice to have</div>${nice.map((i) => reqRow(rec, i)).join('')}` : ''}</section>
    <section class="card b-kw">${keywords(rec, a)}</section>
    <section class="card b-do"><h3 class="blk-h">What you’ll do <span class="n">${a.responsibilities.length}</span></h3>${items.filter((i) => i.cat === 'resp').map((i) => itemRow(rec, i)).join('')}</section>
    <section class="card b-sk"><h3 class="blk-h">Skills &amp; tools</h3>${sk('hard', 'Hard skills')}${sk('soft', 'Soft skills')}${sk('tools', 'Tools & methods')}</section>
    <section class="card b-co"><h3 class="blk-h">About the company</h3>${a.company.about ? `<p>${esc(a.company.about)}</p>` : ''}${a.company.product ? `<p class="faint" style="margin-top:6px"><b>Product:</b> ${esc(a.company.product)}</p>` : ''}${items.filter((i) => i.cat === 'company').map((i) => itemRow(rec, i)).join('')}</section>
  </div>`;
}

function xray(rec, items, T, a) {
  const counts = {}; items.forEach((i) => (counts[i.cat] = (counts[i.cat] || 0) + 1));
  const off = store.get('xrayOff', []);
  const cats = ['must', 'nice', 'blocker', 'intent', 'resp', 'skill', 'company'];
  const blk = (t, n, inner) => `<div class="blk"><h3 class="blk-h">${t} <span class="n">${n}</span></h3>${inner}</div>`;
  const must = items.filter((i) => i.cat === 'must'), nice = items.filter((i) => i.cat === 'nice');
  return `<div class="xray">
    <div class="jdpane" id="jdPane"><div class="legend-row" role="group" aria-label="Highlighter colours">${cats.map((c) => `<button class="lchip" data-act="lens" data-c="${c}" aria-pressed="${!off.includes(c)}"><span class="sw sw-${c}"></span>${CV.CATS[c].label}<span class="n">${counts[c] || 0}</span></button>`).join('')}</div>
      <div class="${off.length ? 'lens-off ' + off.map((c) => 'off-' + c).join(' ') : ''}">${CV.jdHTML(T, items, { keywords: a.keywords })}</div></div>
    <div class="anat" id="anat">
      ${blk('Blockers', counts.blocker || 0, preflight(items, rec))}
      ${blk('Requirements', must.length + nice.length, must.map((i) => reqRow(rec, i)).join('') + (nice.length ? `<div class="overline" style="margin:10px 0 4px">Nice to have</div>${nice.map((i) => reqRow(rec, i)).join('')}` : ''))}
      ${blk('What they’re really hiring for · inference', a.hiringIntent.length, intents(a, items))}
      ${blk('What you’ll do', counts.resp || 0, items.filter((i) => i.cat === 'resp').map((i) => itemRow(rec, i)).join(''))}
      ${blk('Skills & tools', counts.skill || 0, items.filter((i) => i.cat === 'skill').map((i) => itemRow(rec, i, ` <span class="req-cat">${i.group}</span>`)).join(''))}
      ${blk('About the company', counts.company || 0, items.filter((i) => i.cat === 'company').map((i) => itemRow(rec, i)).join(''))}
      <div class="blk">${keywords(rec, a)}</div>
    </div></div>`;
}
ACT.lens = (el) => { const off = new Set(store.get('xrayOff', [])); off.has(el.dataset.c) ? off.delete(el.dataset.c) : off.add(el.dataset.c); store.set('xrayOff', [...off]); IC.rerender(); };

/* ---- two-way linking: item ⇄ sentence (hover / focus), keyword ⇄ occurrences ---- */
const clearOn = () => document.querySelectorAll('.cv-result .on').forEach((e) => e.classList.remove('on'));
function lightItem(id, scroll) {
  const rec = S.get(IC.route.parts[2]); if (!rec) return; const items = itemsOf(rec); const it = items.find((x) => x.id === id);
  document.querySelectorAll(`.cv-result [data-id="${id}"]`).forEach((x) => x.classList.add('on'));
  const marks = document.querySelectorAll(`.cv-result mark[data-ids~="${id}"]`); marks.forEach((m) => m.classList.add('on'));
  if (it && it.intent !== undefined) document.querySelectorAll(`.cv-result [data-intent="${it.intent}"]`).forEach((x) => x.classList.add('on'));
  const p = document.getElementById('jdPane'); if (scroll && p && marks[0]) p.scrollTo({ top: marks[0].offsetTop - p.clientHeight / 3, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
document.addEventListener('mouseover', (e) => {
  if (!e.target.closest || !e.target.closest('.cv-result')) return;
  const it = e.target.closest('.it[data-id]'); const mk = e.target.closest('mark[data-ids]'); const iv = e.target.closest('[data-intent]'); const kb = e.target.closest('[data-kwb],[data-kw]');
  if (!it && !mk && !iv && !kb) return; clearOn();
  if (it) { lightItem(it.dataset.id, false); return; }
  if (iv) { iv.classList.add('on'); const rec = S.get(IC.route.parts[2]); itemsOf(rec).filter((i) => i.intent === +iv.dataset.intent).forEach((i) => document.querySelectorAll(`.cv-result mark[data-ids~="${i.id}"]`).forEach((m) => m.classList.add('on'))); return; }
  if (mk) { mk.dataset.ids.split(' ').forEach((id) => lightItem(id, false)); const a = document.getElementById('anat'); const first = a && a.querySelector(`[data-id="${mk.dataset.ids.split(' ')[0]}"]`); if (first && a.scrollHeight > a.clientHeight) { const r1 = first.getBoundingClientRect(), r0 = a.getBoundingClientRect(); if (r1.top < r0.top || r1.bottom > r0.bottom) first.scrollIntoView({ block: 'nearest' }); } return; }
  if (kb) { const n = kb.dataset.kwb ?? kb.dataset.kw; document.querySelectorAll(`.cv-result [data-kw="${n}"], .cv-result [data-kwb="${n}"]`).forEach((x) => x.classList.add('on')); }
});
/* click: Brief → peek the sentence in context; X-ray → scroll the JD to it */
document.addEventListener('click', (e) => {
  const old = document.querySelector('.peek'); if (old && !e.target.closest('.peek')) old.remove();
  if (!e.target.closest || e.target.closest('button,select,[contenteditable]')) return;
  const it = e.target.closest('.cv-result .it[data-id]'); if (!it) return;
  openSource(it.dataset.id, it);
});
function openSource(id, anchor) {
  const rec = S.get(IC.route.parts[2]); if (!rec) return; const i = itemsOf(rec).find((x) => x.id === id); const T = textOf(rec);
  clearOn(); lightItem(id, true);
  if (IC.route.q.view === 'xray') return;
  document.querySelector('.peek')?.remove();
  const p = document.createElement('div'); p.className = 'peek'; p.setAttribute('role', 'dialog');
  if (!i.loc) p.innerHTML = `<div class="overline">In the job description</div><p style="margin:6px 0 0">The engine quoted <i>“${esc(i.quote)}”</i>, but this exact text is not in the job description. The item is kept; check it against the posting.</p>`;
  else { const a0 = Math.max(0, T.lastIndexOf('\n', i.loc.at - 1)); const b0 = T.indexOf('\n', i.loc.at + i.loc.len); p.innerHTML = `<div class="row between"><span class="overline">In the job description</span><a class="btn sm ghost" href="#/cv/a/${rec.id}?view=xray&focus=${id}">See in X-ray</a></div><p style="margin:6px 0 0"><span class="ctx">${esc(T.slice(a0, i.loc.at).trimStart())}</span><mark class="hl hl-${i.cat} on">${esc(T.slice(i.loc.at, i.loc.at + i.loc.len))}</mark><span class="ctx">${esc(T.slice(i.loc.at + i.loc.len, b0 < 0 ? undefined : b0))}</span></p>`; }
  const r = anchor.getBoundingClientRect(); const W = Math.min(480, innerWidth - 24);
  p.style.width = W + 'px'; p.style.left = Math.max(12, Math.min(r.left, innerWidth - W - 12)) + 'px';
  document.body.appendChild(p); const h = p.offsetHeight; p.style.top = (r.bottom + h + 12 > innerHeight ? Math.max(12, r.top - h - 8) : r.bottom + 8) + 'px';
}
/* keyboard: J / K move through items, Enter opens the source, X toggles the view */
function bindKeys(rec, view) {
  IC.after(() => { const f = IC.route.q.focus; if (f) setTimeout(() => { clearOn(); lightItem(f, true); document.querySelector(`.cv-result [data-id="${f}"]`)?.scrollIntoView({ block: 'center' }); }, 50); });
  IC.keys = (e, typing) => {
    if (typing) return;
    const list = [...document.querySelectorAll('.cv-result .it[data-id]')].filter((x) => x.offsetParent);
    const cur = list.findIndex((x) => x.classList.contains('on'));
    if (e.key === 'j' || e.key === 'k') { e.preventDefault(); const n = list[Math.max(0, Math.min(list.length - 1, cur + (e.key === 'j' ? 1 : -1)))] || list[0]; clearOn(); lightItem(n.dataset.id, true); n.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && cur >= 0) openSource(list[cur].dataset.id, list[cur]);
    else if (e.key === 'x') IC.go(`#/cv/a/${rec.id}${view === 'xray' ? '' : '?view=xray'}`);
    else if (e.key === 'Escape') { document.querySelector('.peek')?.remove(); clearOn(); }
  };
}

/* ---- actions ---- */
/* Port (Claude Code, 28/11/2026): the real IC.createFromAnalysis (server.js) writes content/_applications/<id>.json + .jd.md with a history line.
   Archive writes no application for a position that has none: the analysed position alone is archived (content/_analyses), so nothing
   new lands in Applications. A position already "To send" is moved to archived (and back on Undo / Unarchive). */
const toApp = (rec, status) => IC.createFromAnalysis({ ...rec.result, id: rec.id, appId: rec.appId || appFor(rec)?.id || null, jdText: textOf(rec) }, { status, edits: rec.edits?.role || {} });
ACT.cvToSend = async (el) => {
  const rec = S.get(el.dataset.id);
  let app; try { app = await toApp(rec, 'draft'); } catch (e) { IC.toast('Not added to Applications: ' + e.message); return; }
  rec.status = 'draft'; rec.appId = app.id; delete rec.archivedAt; await save(rec);
  IC.rerender(); IC.toast(`${role(rec).company} added to Applications as To send`);
};
ACT.cvArchive = async (el) => {
  const rec = S.get(el.dataset.id); const prev = rec.status;
  const app = rec.appId ? IC.data.applications.find((a) => a.id === rec.appId) : appFor(rec);
  const wasDraft = app && app.status === 'draft';
  if (wasDraft) { try { await toApp(rec, 'archived'); rec.appId = app.id; } catch (e) { IC.toast('Not archived: ' + e.message); return; } }
  rec.status = 'archived'; rec.archivedAt = new Date().toISOString(); await save(rec);
  IC.go('#/cv'); IC.toast(`${role(rec).company} archived · kept in Position analysis`, async () => { rec.status = prev; delete rec.archivedAt; if (wasDraft) await toApp(rec, 'draft').catch(() => {}); await save(rec); IC.rerender(); });
};
ACT.cvUnarchive = async (el) => {
  const rec = S.get(el.dataset.id); const app = rec.appId && IC.data.applications.find((a) => a.id === rec.appId);
  if (app && app.status === 'archived') { try { await toApp(rec, 'draft'); } catch (e) { IC.toast('Not unarchived: ' + e.message); return; } rec.status = 'draft'; } else rec.status = 'new';
  delete rec.archivedAt; await save(rec); IC.rerender();
};
ACT.cvAgain = (el) => { const rec = S.get(el.dataset.id); start(textOf(rec), { replace: rec.id, appId: rec.appId }); };
ACT.cvCopy = async (el) => {
  const md = briefMarkdown(S.get(el.dataset.id));
  try { await navigator.clipboard.writeText(md); IC.toast('Copied as Markdown · paste it into your CV brief'); }
  catch { const sc = document.createElement('div'); sc.className = 'scrim'; sc.innerHTML = `<div class="palette" role="dialog" aria-label="Copy for the CV brief" style="padding:16px;gap:10px"><b>Copy for the CV brief</b><textarea class="textarea" style="min-height:50vh;font:13px/1.5 var(--font-mono)">${esc(md)}</textarea><button class="btn" onclick="this.closest('.scrim').remove()">Close</button></div>`; document.body.appendChild(sc); sc.querySelector('textarea').select(); }
};
function briefMarkdown(rec) {
  const a = rec.result.analysis; const ro = role(rec); const items = itemsOf(rec);
  const L = (arr) => arr.map((x) => `- ${x}`).join('\n');
  return [`# ${ro.title} · ${ro.company}`, '', `**In one sentence:** ${a.summary}`, '',
    `**Level:** ${levelLabel(ro.level)} · **Where:** ${ro.location || '—'} · **Mode:** ${MODE[ro.workMode] || ro.workMode}${ro.manages ? ` · **Manages:** ${ro.manages}` : ''}${ro.reportsTo ? ` · **Reports to:** ${ro.reportsTo}` : ''}${ro.salary ? ` · **Salary (JD):** ${ro.salary}` : ''}`, '',
    '## Must have', L(items.filter((i) => i.cat === 'must').map((i) => `${i.text} — “${i.quote}”`)), '', '## Nice to have', L(items.filter((i) => i.cat === 'nice').map((i) => `${i.text} — “${i.quote}”`)), '',
    '## What you’ll do', L(a.responsibilities.map((x) => x.text)), '',
    '## Keywords (count in the JD)', L(a.keywords.slice().sort((x, y) => y.count - x.count).map((k) => `${k.term} (${k.count})`)), '',
    '## Blockers', L(a.blockers.map((b) => `${b.text} — “${b.quote}”`)) || '- none', '',
    '## What they are really hiring for (inference)', L(a.hiringIntent.map((h) => `${h.text} — based on: ${h.basis.map((b) => `“${b}”`).join('; ')}`)), '',
    '## Skills', `Hard: ${a.skills.hard.map((s) => s.name).join(', ')}`, `Soft: ${a.skills.soft.map((s) => s.name).join(', ')}`, `Tools & methods: ${a.skills.tools.map((s) => s.name).join(', ')}`].join('\n');
}

/* ============================================================== CV WORKSPACE: the CV next to its analysis + the adherence check
   Shell by Claude Design (28/11/2026); the check by Claude Code (28/11/2026): POST /api/cv-check runs scripts/cv-check on the PDF shown.
   Coverage of every requirement (AI, on their subscription) + keywords, rules §2.4, figures §3/§4 and pages (code). No scores. */
const nm = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
/* The CV PDFs of a position: the application's own files (fileMatch); else every PDF whose name contains the company (spaces, case and punctuation ignored). Cover letters are left out. */
const cvFilesFor = (rec, app) => {
  let L = app ? IC.filesFor(app) || [] : [];
  if (!L.length) { const c = nm(role(rec).company); L = c ? (IC.data.cvFiles || []).filter((f) => nm(f.name).includes(c)).sort((x, y) => (y.modified || '').localeCompare(x.modified || '')) : []; }
  return L.filter((f) => /\.pdf$/i.test(f.name) && !/cover\s*letter|coverletter/i.test(f.name));
};
const CK = { covered: ['Covered', 'ok', '✓'], partial: ['Partly', 'part', '◐'], missing: ['Missing', 'miss', '✕'], unchecked: ['Not checked', 'unk', '?'], addressed: ['Addressed', 'ok', '✓'], 'not-addressed': ['Not addressed', 'miss', '✕'], 'not-applicable': ['Not on a CV', 'unk', '–'] };
function workspace(rec, r) {
  const ro = role(rec); const items = itemsOf(rec); const app = appFor(rec);
  IC.title(`${ro.company} · CV workspace`);
  const files = cvFilesFor(rec, app);
  const v = Math.min(+(r.q.v || 0), Math.max(0, files.length - 1)); const file = files[v];
  const zoom = store.get('cvZoom', 100); const pane = r.q.pane || 'cv'; const view = store.get('cvView', 'hl'); // 'hl' = page with highlights (28/11), 'pdf' = the browser's PDF viewer
  const ck = file && rec.cvChecks && rec.cvChecks[file.name];
  const stale = ck && file.modified && ck.fileModified !== file.modified;
  const busy = S.checking && S.checking.id === rec.id && S.checking.file === (file && file.name);
  const byKey = ck ? Object.fromEntries(ck.coverage.map((c) => [c.key, c])) : {};
  const gapsN = ck ? ck.coverage.filter((c) => c.status !== 'covered').length + ck.blockers.filter((b) => b.status === 'not-addressed').length + ck.keywords.filter((k) => !k.cv).length : 0;
  const ev = ck && ck.evidence; const evFresh = ev && ev.forCheck === ck.checkedAt;
  const evBusy = S.finding && S.finding.id === rec.id && S.finding.file === (file && file.name);
  const evKeys = new Set(ev ? ev.items.map((i) => i.key) : []);
  const must = items.filter((i) => i.cat === 'must'), nice = items.filter((i) => i.cat === 'nice');
  const pill = (st) => { const k = CK[st] || CK.unchecked; return `<span class="ck-pill ${k[1]}"><i aria-hidden="true">${k[2]}</i>${k[0]}</span>`; };
  const quote = (c) => c.cvQuote ? `<p class="ck-q"><span class="overline">In the CV</span>“${esc(c.cvQuote)}”${c.found ? '' : ' <span class="miss-tag">not found in the PDF text</span>'}</p>` : '';
  /* Their notes (Claude Code, 01/12/2026, user request): on any requirement the user writes what the user really did; Claude Code puts it in the CV. Kept in edits.cvNotes, so a new check never loses them. */
  const notes = rec.edits?.cvNotes || {};
  const noteBox = (key, text, st) => { const n = notes[key] || {}; return `<div class="cv-note"><label for="nt-${key}">${n.done ? '✓ Your note is in the CV. Change it if you want.' : st === 'covered' || st === 'addressed' ? 'Want to say it better? Write it here' : 'You have this? Write what you did, in your own words'}</label><textarea id="nt-${key}" class="textarea" rows="3" data-input="cvNote" data-id="${rec.id}" data-key="${key}" data-req="${esc(text)}" placeholder="e.g. I have used Salesforce every day for eight years">${esc(n.text || '')}</textarea><span class="cv-note-s" id="nts-${key}" role="status">${n.text ? (n.done ? '' : 'Saved') : ''}</span></div>`; };
  const openNotes = Object.entries(notes).filter(([, n]) => n.text && !n.done);
  const notesBar = `<section class="cv-notes ${openNotes.length ? '' : 'none'}" id="cvNotesBar"><b>${openNotes.length} note${openNotes.length === 1 ? '' : 's'} for the CV</b><span>Open a requirement and write what you did. Then press the button: Claude Code is woken up and puts it in the CV.</span>${openNotes.length ? `<button class="btn primary" data-act="cvNotesSend" data-id="${rec.id}">Update the CV with my notes</button>` : ''}</section>`;
  const cover = (i) => { const c = byKey[i.key];
    if (!c) return `<div class="cov-row ${i.kind === 'must' ? 'm' : ''}"><span class="t">${esc(i.text)}</span><span class="cov" title="Run the check to see whether the CV covers it">—</span></div>`;
    return `<details class="cov-row ck ${i.kind === 'must' ? 'm' : ''} st-${c.status}" data-hl="${i.key}"><summary><span class="t">${esc(i.text)}${evKeys.has(i.key) ? '<span class="fx-dot" title="Options to fix it in «To fix»">fix</span>' : ''}</span>${pill(c.status)}</summary><div class="ck-body"><p class="ck-note">${esc(c.note)}</p>${quote(c)}${noteBox(i.key, i.text, c.status)}</div></details>`; };
  const tally = (L) => { const n = (s) => L.filter((i) => byKey[i.key]?.status === s).length; return `<b class="ok">${n('covered')}</b> covered · <b class="part">${n('partial')}</b> partly · <b class="miss">${n('missing')}</b> missing`; };
  const kwMissing = ck ? ck.keywords.filter((k) => !k.cv).sort((a, b) => b.jd - a.jd) : [];
  const kwHave = ck ? ck.keywords.filter((k) => k.cv).sort((a, b) => b.jd - a.jd) : [];
  const head = ck ? `<section class="ck-sum ${stale ? 'stale' : ''}">
      <div class="ck-tally"><span class="overline">Must-haves</span><span>${tally(must)}</span></div>
      ${nice.length ? `<div class="ck-tally"><span class="overline">Nice to have</span><span>${tally(nice)}</span></div>` : ''}
      <p class="ck-line">${esc(ck.summary)}</p>
      ${stale ? `<p class="ck-stale">${icon('alert', 'sm')}The CV changed after this check. <button class="btn sm" data-act="cvCheck" data-id="${rec.id}" data-file="${esc(file.name)}">Check again</button></p>` : ''}
      ${gapsN && !evBusy && !evFresh ? `<button class="btn sm primary" data-act="cvEvidence" data-id="${rec.id}" data-file="${esc(file.name)}">${icon('search', 'sm')}Find evidence for the ${gapsN} gap${gapsN > 1 ? 's' : ''}</button><span class="ck-meta">Looks in your CV rules, your company reference, your past CVs and your deals for facts that show each gap. About 30 seconds.</span>` : ''}
      ${evBusy ? `<div class="wait-time"><span class="mono" id="evElapsed">0:00</span><span class="faint">Looking in your material… usually 25–35 seconds.</span></div>` : ''}
      <span class="ck-meta">${ck.auto ? 'Checked automatically' : 'Checked'} ${IC.fmtDate(ck.checkedAt.slice(0, 10))} · ${Math.round(ck.engine.durationMs / 1000)} s · ${esc(ck.engine.model)} · rules ${esc(ck.rulesVersion || '—')}. A borderline item can change between two checks.</span></section>`
    : busy ? `<section class="ck-sum busy" aria-live="polite"><span class="overline">Checking the CV against the position</span><div class="wait-time"><span class="mono" id="ckElapsed">0:00</span><span class="faint">Usually 15–25 seconds.</span></div></section>`
    : file ? `<section class="ck-sum cta"><b>Does this CV cover the position?</b><span>Each requirement against the CV, with the line that covers it; then keywords, the rules of your CV instructions, figures and pages.</span><button class="btn primary" data-act="cvCheck" data-id="${rec.id}" data-file="${esc(file.name)}">${icon('scan', 'sm')}Check adherence</button><span class="ck-meta">About 15–25 seconds, on your Claude subscription.</span></section>` : '';
  const codeChecks = ck ? `
    <section class="ck-blk"><h3 class="blk-h">Blockers</h3>${ck.blockers.length ? ck.blockers.map((b) => `<details class="cov-row ck st-${b.status}" data-hl="blk${b.index}"><summary><span class="t">${esc(b.text)}</span>${pill(b.status)}</summary><div class="ck-body"><p class="ck-note">${esc(b.note)}</p>${quote(b)}${noteBox('blk' + b.index, b.text, b.status)}</div></details>`).join('') : '<p class="faint">No hard conditions in the job description.</p>'}</section>
    <section class="ck-blk"><h3 class="blk-h">Keywords <span class="n">${ck.keywords.length}</span></h3>
      ${kwMissing.length ? `<p class="ck-sub">Not in the CV <span class="n">${kwMissing.length}</span></p><div class="ck-kws">${kwMissing.map((k) => `<span class="ck-kw miss" title="${k.jd}× in the job description, 0 in the CV">${esc(k.term)}<sup>${k.jd}</sup></span>`).join('')}</div>` : '<p class="ck-sub ok">Every keyword appears in the CV.</p>'}
      ${kwHave.length ? `<details class="ck-more"><summary class="ck-sub">In the CV <span class="n">${kwHave.length}</span></summary><div class="ck-kws">${kwHave.map((k) => `<span class="ck-kw" title="${k.jd}× in the job description, ${k.cv}× in the CV">${esc(k.term)}<sup>${k.jd}·${k.cv}</sup></span>`).join('')}</div></details>` : ''}
      <p class="ck-meta">Counted by code: times in the job description · times in the CV.</p></section>
    <section class="ck-blk"><h3 class="blk-h">Your CV rules <span class="faint">· §2.4</span></h3>${ck.lint.length ? ck.lint.map((l) => `<div class="ck-flag"><b>${esc(l.match)}</b> → ${esc(l.action)}<span>${esc(l.line)}</span></div>`).join('') : '<p class="ck-sub ok">No rule flags.</p>'}</section>
    <section class="ck-blk"><h3 class="blk-h">Figures <span class="faint">· §3 and §4</span></h3>${ck.figures.length ? `<p class="ck-sub">Not among your fixed facts: check them</p>${ck.figures.map((f) => `<div class="ck-flag"><b>${esc(f.value)}</b><span>${esc(f.line)}</span></div>`).join('')}` : '<p class="ck-sub ok">Every figure matches your fixed facts.</p>'}</section>
    <section class="ck-blk"><h3 class="blk-h">Pages</h3><p class="ck-sub ${ck.pages === 2 ? 'ok' : 'miss'}">${ck.pages} page${ck.pages === 1 ? '' : 's'}${ck.pages === 2 ? ' ✓' : ': your rule is exactly two'} · ${ck.words} words</p></section>` : '';
  if (evBusy) IC.after(() => { clearInterval(IC._timer); IC._timer = setInterval(() => { const el = document.getElementById('evElapsed'); if (!el) return clearInterval(IC._timer); const s = Math.floor((Date.now() - S.finding.start) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000); });
  if (busy) IC.after(() => { clearInterval(IC._timer); IC._timer = setInterval(() => { const el = document.getElementById('ckElapsed'); if (!el) return clearInterval(IC._timer); const s = Math.floor((Date.now() - S.checking.start) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000); });
  return IC.topbar(`<span class="area-crumb" style="--a:var(--area-cv)">CV creation</span><span>/</span><a href="#/cv/a/${rec.id}">${esc(ro.company)}</a><span>/</span><b>CV workspace</b>`) + `<div class="ws-cv pane-${pane} ${ev && ev.items.length ? 'with-fix' : ''}">
    <div class="ws-tabs-sm" role="tablist"><a role="tab" href="#/cv/a/${rec.id}/cv?pane=an&v=${v}" aria-selected="${pane === 'an'}">Analysis</a><a role="tab" href="#/cv/a/${rec.id}/cv?pane=cv&v=${v}" aria-selected="${pane === 'cv'}">CV</a></div>
    <aside class="ws-an"><div class="ws-an-head"><span class="overline">${esc(ro.company)}</span><b>${esc(ro.title)}</b><div class="row" style="gap:4px"><a class="btn sm ghost" href="#/cv/a/${rec.id}">Full analysis ${icon('right', 'sm')}</a><a class="btn sm ghost" href="#/cv/a/${rec.id}/letter">Cover letter ${icon('right', 'sm')}</a></div></div>
      ${head}
      ${ev && ev.items.length ? toFix(rec, file, ck, ev, evFresh) : ''}
      ${ck ? notesBar : ''}
      <div class="cov-legend"><span>Requirement</span><span>In the CV</span></div>
      ${must.map(cover).join('')}${nice.length ? `<div class="overline" style="margin:12px 0 4px">Nice to have</div>${nice.map(cover).join('')}` : ''}
      ${codeChecks}
      <div class="ws-later"><b>Coming later</b><ul><li>The sceptical recruiter (Codex): why a screener would reject this CV</li><li>The judges: a blind comparison of CV versions</li></ul></div></aside>
    <section class="ws-doc"><div class="doc-bar">
      <label class="sr" for="cvVer">Version</label><select id="cvVer" class="mini-sel" data-change="cvVer" data-id="${rec.id}">${files.length ? files.map((f, k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${esc(f.name)}</option>`).join('') : '<option>No CV for this position yet</option>'}</select>
      ${file && ck ? `<div class="seg sm" role="group" aria-label="View"><button aria-pressed="${view === 'hl'}" data-act="cvView" data-v="hl" title="The CV with the passages that cover each requirement in colour">Highlights</button><button aria-pressed="${view === 'pdf'}" data-act="cvView" data-v="pdf">PDF</button></div>` : ''}<span class="spacer"></span>${file && !busy ? `<button class="btn sm ${ck && !stale ? 'ghost' : 'primary'}" data-act="cvCheck" data-id="${rec.id}" data-file="${esc(file.name)}">${icon(ck ? 'refresh' : 'scan', 'sm')}${ck ? 'Check again' : 'Check adherence'}</button>` : ''}<button class="btn sm ghost icon-only" data-act="cvZoom" data-d="-10" aria-label="Zoom out">${icon('zout')}</button><span class="mono faint" style="font-size:var(--fs-12)">${zoom}%</span><button class="btn sm ghost icon-only" data-act="cvZoom" data-d="10" aria-label="Zoom in">${icon('zin')}</button>
      ${file ? `<a class="btn sm" href="/cv-files/${encodeURIComponent(file.name)}" target="_blank" rel="noopener">Open</a>` : ''}</div>
      <div class="doc-scroll">${file && ck && view === 'hl' ? `<div class="hl-doc" style="--z:${zoom / 100}" data-id="${rec.id}" data-file="${esc(file.name)}" data-mod="${esc(file.modified || '')}" aria-label="CV with the passages that cover each requirement"></div>` : ''}<div class="a4" style="--z:${zoom / 100}" ${file && ck && view === 'hl' ? 'hidden' : ''}>${file ? `<iframe title="CV" src="/cv-files/${encodeURIComponent(file.name)}#view=FitH&toolbar=0"></iframe>` : `<div class="a4-empty"><span class="overline">Page 1 · A4</span><div class="skl skl-h"></div><div class="skl skl-s"></div><div class="skl-gap"></div>${'<div class="skl"></div>'.repeat(4)}<div class="skl skl-s"></div><div class="skl-gap"></div><div class="skl skl-m"></div>${'<div class="skl"></div>'.repeat(5)}<div class="a4-msg">${icon('page', 'lg')}<b>Your CV for ${esc(ro.company)} opens here</b><span>The newest PDF in CV &amp; Cover Letter whose name contains “${esc(ro.company.replace(/\s*\(.*\)/, ''))}” (as Claude Desktop names it: ${esc(IC.profile().filePrefix || "Your_Name")}_CV_&lt;Company&gt;_&lt;Role&gt;.pdf). None yet.</span></div></div>`}</div></div>
    </section></div>`;
}
/* «To fix» (Claude Code, 28/11/2026, user request): for every gap 2–3 options built on their own facts; the user picks one, can rewrite
   the final text or leave it out. Then: copy for Claude Desktop, or ask Claude Code «apply the fixes for <company>». */
const keepOut = (it, f) => { const o = it.options[Math.min((f || {}).opt ?? 0, Math.max(0, it.options.length - 1))]; return !!o && /^keep (the term )?out/i.test(o.proposal) && (f || {}).text == null; }; // the engine itself advises adding nothing
const isOut = (it, f) => !!(f || {}).skip || keepOut(it, f);
const VERD = { visibility: ['Evidence found', 'ok'], confirm: ['Ask you first', 'part'], 'real-gap': ['Real gap', 'miss'], unanswered: ['No answer', 'unk'] };
function toFix(rec, file, ck, ev, fresh) {
  const fx = ck.fixes || {};
  const card = (it) => {
    const f = fx[it.key] || {}; const opt = Math.min(f.opt ?? 0, Math.max(0, it.options.length - 1)); const o = it.options[opt] || { proposal: '', placement: '', sources: [] };
    const text = f.text ?? o.proposal; const d = `data-id="${rec.id}" data-file="${esc(file.name)}" data-key="${esc(it.key)}"`;
    return `<div class="fx ${f.skip ? 'skip' : ''}">
      <div class="fx-head"><span class="fx-gap">${esc(it.gap)}</span><span class="ck-pill ${(VERD[it.verdict] || VERD.unanswered)[1]}">${(VERD[it.verdict] || VERD.unanswered)[0]}</span></div>
      <span class="fx-kind">${esc(it.kind || '')}</span>
      ${it.how ? `<p class="fx-how">${esc(it.how)}</p>` : ''}${it.question ? `<p class="fx-q">${icon('alert', 'sm')}<span><b>To confirm:</b> ${esc(it.question)}</span></p>` : ''}
      <div class="fx-opts" role="radiogroup" aria-label="Options">${it.options.map((x, n) => `<label class="fx-opt ${n === opt ? 'on' : ''}"><input type="radio" name="fx-${esc(it.key)}" data-change="fxOpt" ${d} value="${n}" ${n === opt ? 'checked' : ''}><span><b>Option ${n + 1}</b> ${esc(x.proposal).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')}<span class="fx-where">${icon('right', 'sm')}${esc(x.placement)}</span><details class="fx-src"><summary>Sources · ${x.sources.length}</summary>${x.sources.map((s) => `<span>${esc(s.ref)} · “${esc(s.quote)}”${s.found ? '' : ' <span class="miss-tag">not found in the material</span>'}</span>`).join('')}</details></span></label>`).join('')}</div>
      ${keepOut(it, f) && !f.skip ? `<p class="fx-q">${icon('check', 'sm')}<span>This option adds nothing to the CV: the point stays as it is, and it counts as left out.</span></p>` : ''}<div class="fx-final" ${keepOut(it, f) ? 'hidden' : ''}><div class="row between"><label class="overline" for="fxt-${esc(it.key)}">Final text${f.text != null && f.text !== o.proposal ? ' · edited by you' : ''}</label><button class="btn sm ghost" data-act="fxCopyOne" ${d}>${icon('copy', 'sm')}Copy text</button></div><textarea id="fxt-${esc(it.key)}" class="textarea" rows="3" data-input="fxText" ${d}>${esc(text)}</textarea></div>
      <label class="fx-skip"><input type="checkbox" data-change="fxSkip" ${d} ${f.skip ? 'checked' : ''}><span><b>Leave it out</b> · the CV stays as it is on this point. It is not sent to Claude Desktop or Claude Code; they only read that you left it out on purpose.</span></label></div>`;
  };
  const n = ev.items.filter((i) => !isOut(i, fx[i.key])).length;
  return `<section class="tofix"><div class="row between"><h3 class="blk-h">To fix <span class="n">${ev.items.length}</span></h3><span class="ck-meta">${Math.round((ev.engine?.durationMs || 0) / 1000)} s · ${esc(ev.engine?.model || '')}</span></div>
    ${fresh ? '' : `<p class="ck-stale">${icon('alert', 'sm')}The CV was checked again after this search. <button class="btn sm" data-act="cvEvidence" data-id="${rec.id}" data-file="${esc(file.name)}">Find evidence again</button></p>`}
    <p class="ck-meta">Pick an option, rewrite it if you like, or leave it out. Nothing here is written to the CV until you send it.</p>
    ${ev.items.map(card).join('')}
    <div class="fx-out"><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="fxCopy" data-for="desktop" data-id="${rec.id}" data-file="${esc(file.name)}">${icon('copy', 'sm')}Copy ${n} fix${n === 1 ? '' : 'es'} for Claude Desktop</button><button class="btn" data-act="fxCopy" data-for="code" data-id="${rec.id}" data-file="${esc(file.name)}">${icon('copy', 'sm')}Copy for Claude Code</button></div>
      <span class="ck-meta">Each button copies a ready message: paste it into that app and send. Claude Code also rebuilds the .docx and the PDF itself. Your choices are saved.</span></div></section>`;
}
const fixesOf = (el) => { const rec = S.get(el.dataset.id); const ck = rec.cvChecks[el.dataset.file]; ck.fixes = ck.fixes || {}; return { rec, ck, f: (ck.fixes[el.dataset.key] = ck.fixes[el.dataset.key] || {}) }; };
const saveFixes = (rec, file) => { clearTimeout(S._fx); S._fx = setTimeout(() => fetch('/api/cv-fixes', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ analysisId: rec.id, file, fixes: rec.cvChecks[file].fixes }) }).catch(() => IC.toast('Not saved to file: is the dev server running?')), 500); };
IC.change.fxOpt = (el) => { const { rec, f } = fixesOf(el); f.opt = +el.value; delete f.text; saveFixes(rec, el.dataset.file); IC.rerender(); };
IC.change.fxText = (el) => { const { rec, f } = fixesOf(el); f.text = el.value; saveFixes(rec, el.dataset.file); };
IC.change.fxSkip = (el) => { const { rec, f } = fixesOf(el); f.skip = el.checked; saveFixes(rec, el.dataset.file); IC.rerender(); };
ACT.cvEvidence = async (el) => {
  const rec = S.get(el.dataset.id); const file = el.dataset.file; if (!rec || S.finding) return;
  S.finding = { id: rec.id, file, start: Date.now() }; IC.rerender();
  try {
    const r = await fetch('/api/cv-evidence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ analysisId: rec.id, file }) });
    const d = await r.json().catch(() => ({ error: 'The search returned an empty answer.' }));
    if (!r.ok || d.error) throw new Error(d.error || 'HTTP ' + r.status);
    await S.reload(); // the server saved it with the check
    IC.toast(`${d.items.length} gaps · options ready in «To fix»`);
  } catch (e) { IC.toast('The search did not run: ' + e.message); }
  S.finding = null; IC.rerender();
};
const plain = (t) => String(t || '').replace(/\*\*(.+?)\*\*/g, '$1');
const noteTimers = {};
IC.change.cvNote = (el) => { const { id, key, req } = el.dataset; const s = document.getElementById('nts-' + key); if (s) s.textContent = 'Saving…'; clearTimeout(noteTimers[id + key]);
  noteTimers[id + key] = setTimeout(async () => {
    let cur = S.get(id); try { const L = await (await fetch('/api/analyses', { cache: 'no-store' })).json(); cur = L.find((x) => x.id === id) || cur; } catch { /* what is on screen */ }
    const all = { ...(cur.edits?.cvNotes || {}) }; const text = el.value.trim();
    if (text) all[key] = { text, req, at: new Date().toISOString(), done: false }; else delete all[key];
    await save({ ...cur, edits: { ...(cur.edits || {}), cvNotes: all } });
    const t = document.getElementById('nts-' + key); if (t) t.textContent = text ? 'Saved' : '';
  }, 700); };
ACT.cvNotesSend = async (el) => { try { const r = await fetch('/api/leads/op', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'request', kind: 'notes', analysisId: el.dataset.id }) }); if (!r.ok) throw new Error(r.status); el.disabled = true; el.textContent = 'Sent · Claude Code is updating the CV'; IC.toast('Sent to Claude Code'); } catch { IC.toast('Not sent: is the server on?'); } };
ACT.cvNotesCopy = (el) => { const rec = S.get(el.dataset.id); const ro = role(rec); const L = Object.values(rec.edits?.cvNotes || {}).filter((n) => n.text && !n.done);
  copyText(`Aggiorna il CV ${ro.company} · ${ro.title} (${rec.id}) con le mie note:\n\n${L.map((n) => `- ${n.req}\n  ${n.text}`).join('\n')}`, 'Notes for Claude Code', 'Copied · paste it into Claude Code'); };
async function copyText(txt, label, okMsg) {
  try { await navigator.clipboard.writeText(txt); IC.toast(okMsg); }
  catch { const sc = document.createElement('div'); sc.className = 'scrim'; sc.innerHTML = `<div class="palette" role="dialog" aria-label="${esc(label)}" style="padding:16px;gap:10px"><b>${esc(label)}</b><span class="ck-meta">Copy did not work here: the text is selected, press Cmd+C.</span><textarea class="textarea" style="min-height:50vh;font:13px/1.5 var(--font-mono)">${esc(txt)}</textarea><button class="btn" onclick="this.closest('.scrim').remove()">Close</button></div>`; document.body.appendChild(sc); sc.querySelector('textarea').select(); }
}
ACT.fxCopyOne = (el) => {
  const rec = S.get(el.dataset.id); const ck = rec.cvChecks[el.dataset.file]; const it = ck.evidence.items.find((i) => i.key === el.dataset.key); const f = (ck.fixes || {})[el.dataset.key] || {};
  copyText(plain(f.text ?? (it.options[f.opt ?? 0] || {}).proposal), 'Final text', 'Text copied');
};
ACT.fxCopy = (el) => {
  const rec = S.get(el.dataset.id); const file = el.dataset.file; const ck = rec.cvChecks[file]; const ev = ck.evidence; const fx = ck.fixes || {}; const ro = role(rec); const code = el.dataset.for === 'code';
  const use = ev.items.filter((i) => !isOut(i, fx[i.key])); const out = ev.items.filter((i) => isOut(i, fx[i.key]));
  const how = code
    ? ['Apply these fixes to my CV (Interview Companion, CV workspace). The same choices are saved in `Interview Companion/content/_analyses/' + rec.id + '.cv-check.json` under checks["' + file + '"] (evidence + fixes).',
      'Steps: 1) copy the current .docx, .pdf and build script to a dated backup; 2) edit the build script `<Company>_<Role>_cv_build.js` in the briefs folder for this CV (if there is none, tell me before doing anything else); 3) rebuild the .docx with node and the PDF with LibreOffice (`soffice --headless --convert-to pdf`), same file names, in `CV & Cover Letter/`; 4) check with pdfinfo that it is exactly two pages; 5) the app re-checks the new PDF by itself: tell me what changed in the check.',
      'Use each final text as written; adapt only for length and tell me what you cut. Items marked "Ask me first" need my confirmation before you use them. Show qualities through actions; do not add adjectives about me. Follow the CV rules file (profile.json → folders.cvRules).']
    : ['Apply these fixes to this CV, rebuild the .docx and the PDF with the same file name, keep exactly two pages. Use each final text as written; adapt only for length and tell me what you cut. Items marked "Ask me first" need my confirmation before you use them. Show qualities through actions; do not add adjectives about me.'];
  const md = [`# CV fixes · ${ro.title} · ${ro.company}`, `CV file: ${file} (checked ${ck.checkedAt.slice(0, 10)}) · Position analysis ${rec.id}`, '', ...how.flatMap((h) => [h, '']),
    ...use.map((i, k) => { const f = fx[i.key] || {}; const o = i.options[f.opt ?? 0] || {}; return [`## ${k + 1}. ${i.gap} (${i.kind})${i.verdict === 'confirm' ? ' · Ask me first' : i.verdict === 'real-gap' ? ' · real gap' : ''}`, `- Text: ${f.text ?? o.proposal}`, `- Where: ${o.placement || '—'}`, `- Sources: ${(o.sources || []).map((s) => `${s.ref}: "${s.quote}"`).join('; ') || '—'}`, i.question ? `- Question for you: ${i.question}` : ''].filter(Boolean).join('\n'); }),
    out.length ? `\nLeft out on purpose (leave the CV as it is on these points): ${out.map((i) => i.gap).join(' · ')}` : ''].join('\n');
  copyText(md, code ? 'Fixes for Claude Code' : 'Fixes for Claude Desktop', code ? 'Copied · paste it into Claude Code' : 'Copied · paste it into Claude Desktop');
};
IC.change.cvVer = (el) => IC.go(`#/cv/a/${el.dataset.id}/cv?v=${el.value}`);
ACT.cvView = (el) => { store.set('cvView', el.dataset.v); IC.rerender(); };
ACT.cvZoom = (el) => { store.set('cvZoom', Math.max(50, Math.min(160, store.get('cvZoom', 100) + +el.dataset.d))); IC.rerender(); };
ACT.cvCheck = async (el) => {
  const rec = S.get(el.dataset.id); const file = el.dataset.file; if (!rec || !file || S.checking) return;
  S.checking = { id: rec.id, file, start: Date.now() }; IC.rerender();
  try {
    const r = await fetch('/api/cv-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ analysisId: rec.id, file }) });
    const d = await r.json().catch(() => ({ error: 'The check returned an empty answer.' }));
    if (!r.ok || d.error) throw new Error(d.error || 'HTTP ' + r.status);
    rec.cvChecks = { ...(rec.cvChecks || {}), [file]: d };
    const m = d.coverage.filter((c) => c.kind === 'must');
    IC.toast(`Checked · ${m.filter((c) => c.status === 'covered').length} of ${m.length} must-haves covered`);
  } catch (e) { IC.toast('The check did not run: ' + e.message); }
  S.checking = null; IC.rerender();
};

/* ============================================================== Application → Job description tab */
IC.cv.appTab = (a) => {
  const rec = S.cache.find((x) => x.appId === a.id) || S.cache.find((x) => x.id === a.analysisId);
  if (rec) { const ro = role(rec); const items = itemsOf(rec); const must = items.filter((i) => i.cat === 'must');
    return `<div class="stack s4"><div class="banner linked" style="margin:0">${icon('scan')}<span>Analysed ${IC.fmtDate(rec.savedAt.slice(0, 10))} · ${must.length} must-haves · ${rec.result.analysis.keywords.length} keywords</span><a class="btn sm primary" href="#/cv/a/${rec.id}">Open analysis</a><a class="btn sm" href="#/cv/a/${rec.id}?view=xray">X-ray</a></div>
      <p class="summary" style="font-size:var(--fs-17)">${esc(rec.result.analysis.summary)}</p>
      <div><span class="overline">Must have</span><ul class="bullets" style="margin-top:6px">${must.map((i) => `<li>${esc(i.text)}</li>`).join('')}</ul></div>
      <details><summary class="overline" style="cursor:pointer">The job description, highlighted</summary><div class="jdpane flat cv-result">${CV.jdHTML(textOf(rec), items, { keywords: rec.result.analysis.keywords })}</div></details></div>`; }
  if (a.jd) return `<div class="stack s4"><div class="banner" style="margin:0">${icon('scan')}<span>Not analysed yet.</span><button class="btn sm primary" data-act="cvAnalyse" data-text="${esc(a.jd)}" data-app="${esc(a.id)}">Analyse this job description</button></div>${IC.md(a.jd)}</div>`;
  return null;
};

/* ⌘K: analysed positions are searchable too */

/* shared with the Cover letter workspace (cover-letter.js, 28/11/2026) */
Object.assign(S, { role, appFor, copyText, plain, save, textOf });
})();
