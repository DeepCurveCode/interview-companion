/* Lead pipeline (Claude Design, 01/12/2026). Screens under #/leads:
     #/leads              Decide: one lead at a time + "Up next" (all leads to decide) + today's plan on the side
     #/leads/l/<id>       the same, on one lead
     #/leads/plan         the day: each chosen job, five steps, one next action
     #/leads/send/<appId> Ready to send: form, files, standing answers, "I sent it"
     #/leads/later · /passed · /already · /learn
   Also: IC.leadsStrip() on Today, IC.leadsUI.newCount() for the sidebar.
   Data calls: IC.leads.* (list, decide, undo, progress, sent, rules, setTarget …), see the README.
   Ad text, why/watch quotes and run errors are data: always escaped, never followed. */
'use strict';
(() => {
const { esc, icon } = IC;
const V = IC.views, ACT = IC.act;
const M = IC.leadsModel;

Object.assign(IC.ICONS, {
  inbox: '<path d="M4 13h4l1.5 3h5L16 13h4"/><path d="M5.5 5h13L21 13v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5z"/>',
  later: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  no: '<circle cx="12" cy="12" r="8.5"/><path d="m6 6 12 12"/>',
  yes: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  ext: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
  folder: '<path d="M3 7a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/>',
  learn: '<path d="M4 19V5M4 19h16"/><path d="M8 15v-4M12 15V8M16 15v-6"/>',
  quote: '<path d="M7 7h4v4H8v2a2 2 0 0 0 2 2M14 7h4v4h-3v2a2 2 0 0 0 2 2"/>',
});

/* ------------------------------------------------------------------ state */
const U = (IC.leadsUI = { D: null, loaded: false, open: null, adOpen: false, picker: null, pick: null, note: '', reason: null, whyEdit: null, find: '', scroll: {}, busy: new Set(), fresh: new Set(), known: null });
U.reload = async () => {
  try { U.D = await IC.leads.list(); U.err = null; } catch (e) { U.D = { leads: [], errors: [], runs: [], decisions: {}, reasons: [] }; U.err = e.message; }
  U.loaded = true; resume();
};
const again = () => { if (IC.data && IC.route && !['live', 'study', 'debrief', 'remote'].includes(IC.route.name)) IC.rerender(); };

/* everything a screen needs, computed once per render */
function ctx() {
  const D = U.D; const B = M.buckets(D);
  const all = IC.leads.progressAll();
  const P = {};
  B.picked.forEach((l) => { if (!l.dec.appId) l.dec = { ...l.dec, appId: 'pending-' + l.id }; P[l.dec.appId] = { ...(all[l.dec.appId] || {}), analysis: l.dec.analysis || 'done' }; });
  const S = IC.leads.settings();
  const day = M.dayPlan(B.picked, P, S);
  return { D, B, P, S, day };
}
U.newCount = () => (U.loaded && IC.data ? M.buckets(U.D).decide.length : 0);

/* ------------------------------------------------------------------ small parts */
const SYM = { ok: '✓', check: '?', no: '✕' };
const CWORD = { ok: 'Yes', check: 'To verify', no: 'No' }; // same words as Pre-flight
const hhmm = (s) => { const d = new Date(s); return s && !isNaN(d) ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''; }; // port: local time
const dshort = (s) => IC.fmtDate(String(s).slice(0, 10), false);
const dayName = (s) => { const n = IC.daysBetween(M.today(), M.day(s)); return n === 0 ? 'today' : n === 1 ? 'tomorrow' : n === -1 ? 'yesterday' : Math.abs(n) < 7 ? M.weekday(s) : dshort(s); };
const kbd = (k) => `<kbd class="ld-kbd" aria-hidden="true">${k}</kbd>`;
const condMark = (c, W = CWORD) => `<span class="ld-cond ld-c-${c.state}"><span class="ld-sym" aria-hidden="true">${SYM[c.state]}</span>${W[c.state]}</span>`;
const adMark = (l) => { const a = M.adWord(l); return `<span class="ld-ad ld-c-${a.k}"><span class="ld-sym" aria-hidden="true">${SYM[a.k]}</span>${esc(a.t)}</span>`; };
const laneChip = (l) => `<span class="ld-lane">${esc(M.LANES[l.lane] || M.LANES.other)}</span>`;
/* Apply: opens the page in a new tab; when the user comes back, "Did you send it?" */
/* port (01/12, their question): «Apply» only when the CV of that job is ready; before, the same link is «Open the ad» and nothing is asked when the user comes back */
const cvReady = (l) => { const d = l.dec; const p = d && d.state === 'picked' && d.appId ? IC.leads.progressAll()[d.appId] : null; return !!(p && p.cv && p.cv.file); };
/* 01/12, user request: the form opens from every lead, before the CV; what it asks is already written there */
const FORM_LETTER = { no: 'Cover letter: not asked', optional: 'Cover letter: optional', required: 'Cover letter: required', unknown: 'Cover letter: look in the form' };
const formUrl = (l) => (l.form && l.form.url) || l.url;
const formLine = (l) => (l.form && FORM_LETTER[l.form.letter] ? `<span class="ld-form ld-form-${l.form.letter}">${FORM_LETTER[l.form.letter]}</span>` : '');
const applyBtn = (l, big = true) => { const k = M.link(l); const rd = cvReady(l); if (!k.ok) return `<span class="ld-nolink">${icon('alert', 'sm')}No link in this lead</span>`;
  return `<span class="ld-apply-w"><a class="btn ld-btn ld-apply ${rd ? '' : 'ld-apply-off'} ${big ? 'ld-apply-big' : ''}" href="${esc(formUrl(l))}" target="_blank" rel="noopener noreferrer" ${rd ? `data-apply="${esc(l.id)}"` : ''}>${icon('ext')}${rd ? 'Apply' : l.form && l.form.url ? 'Open the form' : 'Open the ad'}<span class="sr"> at ${esc(l.company)} (opens a new tab)</span></a>${big ? `<span class="ld-cvst ${rd ? 'ok' : ''}">${rd ? '✓ CV ready' : l.dec && l.dec.state === 'picked' ? 'CV on its way' : 'CV not prepared yet'}</span>` : ''}${k.copy ? `<span class="ld-copy">${icon('alert', 'sm')}<span>This link is only a copy of the ad on <b>${esc(k.host)}</b>. Look for the company's own form.</span></span>` : ''}</span>`; };
const modeWord = (l) => M.MODES[l.workMode] || 'Not stated';
const appOf = (id) => IC.apps().find((a) => a.id === id);
const histEnd = (a) => { const h = (a.history || []).slice(-1)[0]; return h ? h.date : a.date; };
const otherNotice = (a) => `You applied here on ${dshort(a.date)}${a.status === 'rejected' ? `: rejected ${dshort(histEnd(a))}` : `: ${(IC.STATUS_LABEL || {})[a.status] || a.status}`} · ${esc(a.role)}`;

function runsLine(D) {
  const out = [];
  const r = (D.runs || []).slice().sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))[0];
  const now = IC.store.get('clock', '') ? IC.today().getTime() : Date.now();
  if (!r) out.push(`<div class="ld-run">${icon('later')}<span>The search has not run yet. Leads appear here after its first run.</span></div>`);
  else {
    const errs = (r.errors || []).map((e) => `<li>${esc(e)}</li>`).join('');
    // two shapes of `skipped` (06/12/2026): counts { n, why } as in «ISTRUZIONI per Codex», or one entry per role { company, title, reason } (lots 03 and 04)
    const counted = (r.skipped || []).filter((s) => s && s.why != null);
    const perRole = (r.skipped || []).filter((s) => s && s.why == null && (s.company || s.title || s.reason));
    const sk = counted.map((s) => `${s.n ?? ''} ${esc(String(s.why).replace('duplicate of an application', 'duplicates of your applications skipped'))}`.trim());
    if (perRole.length) sk.push(`<details class="ld-run-skip"><summary>${perRole.length} not kept</summary><ul>${perRole.map((s) => `<li><b>${esc(s.company || '')}</b>${s.title ? ` · ${esc(s.title)}` : ''}${s.reason ? `: ${esc(s.reason)}` : ''}</li>`).join('')}</ul></details>`);
    if (!r.finishedAt) out.push(`<div class="ld-run ld-run-on">${icon('refresh')}<span><b>Search running</b> · started ${dayName(r.startedAt)} at ${hhmm(r.startedAt)} · ${r.found} found so far${errs ? ` · <b>problems so far:</b><ul class="ld-run-err">${errs}</ul>` : ''}</span></div>`);
    else {
      const old = now - new Date(r.finishedAt).getTime() > 864e5;
      const what = r.found ? `${r.found} new` : 'nothing new';
      out.push(`<div class="ld-run ${old ? 'ld-run-old' : ''} ${errs ? 'ld-run-bad' : ''}">${icon(errs ? 'alert' : old ? 'later' : 'check')}<span><b>${old ? 'Last search' : 'Search finished'}</b> ${dayName(r.finishedAt)} at ${hhmm(r.finishedAt)} · ${what}${sk.length ? ' · ' + sk.join(' · ') : ''}${old ? ' · <b>more than a day ago</b>. The app does not start the search: Codex does.' : ''}${errs ? ` · <b>finished with errors:</b><ul class="ld-run-err">${errs}</ul>` : ''}</span></div>`);
    }
  }
  (D.errors || []).length && out.push(`<div class="ld-run ld-run-bad" role="alert">${icon('alert')}<span><b>${D.errors.length} file${D.errors.length > 1 ? 's' : ''} could not be read</b>${D.errors.map((e) => `<br><span class="mono">${esc(e.file)}</span>: ${esc(e.error)}`).join('')}</span></div>`);
  U.err && out.push(`<div class="ld-run ld-run-bad" role="alert">${icon('alert')}<span><b>The lead folder could not be read.</b> ${esc(U.err)}</span></div>`);
  return `<div class="ld-runs">${out.join('')}</div>`;
}

function tabs(C, cur) {
  const T = [['decide', 'To decide', '#/leads', C.B.decide.length], ['plan', "Today's plan", '#/leads/plan', C.day.due.length], ['later', 'Later', '#/leads/later', C.B.later.length], ['passed', 'Not for me', '#/leads/passed', C.B.passed.length], ['already', 'Already applied', '#/leads/already', C.B.already.length], ['learn', 'What the search learns', '#/leads/learn', null]];
  return `<nav class="ld-tabs" aria-label="Leads">${T.map(([k, l, h, n]) => `<a class="ld-tab" href="${h}" ${cur === k ? 'aria-current="page"' : ''}>${l}${n !== null ? `<span class="ld-n">${n}</span>` : ''}</a>`).join('')}</nav>`;
}
const shell = (C, cur, body, title = 'Leads') => {
  IC.title(title);
  return IC.topbar(`<span class="area-crumb" style="--a:var(--area-job)">Job search</span><span>/</span>${cur === 'decide' ? '<b>Leads</b>' : `<a href="#/leads">Leads</a><span>/</span><b>${esc(title)}</b>`}`) + `<div class="page ld-page"><div id="ld-live" class="sr" role="status" aria-live="polite"></div>${runsLine(C.D)}${tabs(C, cur)}${body}</div>`;
};

/* ------------------------------------------------------------------ the ad, with one sentence marked */
const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const quoteRe = (q) => new RegExp(String(q).trim().split(/\s+/).map(escRe).join('\\s+'), 'i');
const found = (jd, q) => !!q && quoteRe(q).test(jd || '');
function adHtml(jd, q) {
  let s = String(jd || '');
  if (q) { const m = quoteRe(q).exec(s); if (m) s = s.slice(0, m.index) + '\u0001' + m[0] + '\u0002' + s.slice(m.index + m[0].length); }
  const out = []; let list = false, inMark = false;
  s.split('\n').forEach((raw) => {
    let line = esc(raw).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
    if (inMark) line = '\u0001' + line;
    const opens = line.lastIndexOf('\u0001') > line.lastIndexOf('\u0002');
    if (opens) line += '\u0002';
    inMark = opens;
    line = line.replace('\u0001', '<mark class="ld-hit" id="ld-hit" tabindex="-1">').replace(/\u0001/g, '<mark class="ld-hit">').replace(/\u0002/g, '</mark>');
    const h = raw.match(/^#{1,4}\s+/), li = raw.match(/^\s*[-*•]\s+/);
    if (!li && list) { out.push('</ul>'); list = false; }
    if (h) out.push(`<h4 class="ld-ad-h">${line.replace(/^#{1,4}\s+/, '')}</h4>`);
    else if (li) { if (!list) { out.push('<ul>'); list = true; } out.push(`<li>${line.replace(/^\s*[-*•]\s+/, '')}</li>`); }
    else if (raw.trim()) out.push(`<p>${line}</p>`);
  });
  if (list) out.push('</ul>');
  return out.join('');
}

/* ------------------------------------------------------------------ one lead */
function leadCard(C, l) {
  const sel = U.open && U.open.id === l.id ? U.open : null;
  const q = sel ? l[sel.kind][sel.i].quote : null;
  const item = (kind, x, i) => { const ok = found(l.jd, x.quote); const on = sel && sel.kind === kind && sel.i === i;
    return `<li><button class="ld-q ${on ? 'on' : ''}" data-act="ldQuote" data-id="${l.id}" data-kind="${kind}" data-i="${i}" aria-pressed="${on}"><span class="ld-q-t">${esc(x.text)}</span>${ok ? `<span class="ld-q-go">${icon('quote', 'sm')}Show in the ad</span>` : `<span class="ld-nf">Quote not found in the ad</span>`}</button></li>`; };
  const there = l.there || { other: [] };
  const dec = l.dec;
  let status = '';
  if (dec && dec.state === 'later' && !l.back) status = `<div class="ld-note">${icon('later')}<span>You said <b>Later</b>. It comes back ${dayName(dec.until)} (${dshort(dec.until)}).</span></div>`;
  if (l.back) status = `<div class="ld-note ld-note-back">${icon('later')}<span><b>Back from Later</b>: you asked to see it again ${dshort(dec.until) === dshort(M.iso(M.today())) ? 'today' : 'on ' + dshort(dec.until)}.</span></div>`;
  if (dec && dec.state === 'passed') status = U.whyEdit === l.id ? `<div class="ld-note ld-note-edit">${icon('no')}<span>You said <b>Not for me</b>. Edit why:</span>${whyEditor(C, l)}</div>` : `<div class="ld-note">${icon('no')}<span>You said <b>Not for me</b>${dec.reason ? `: ${esc(dec.reason)}` : ' (no reason given)'}. Nothing was deleted.${dec.note ? `<span class="ld-whynote">${esc(dec.note)}</span>` : ''}</span><button class="btn ghost ld-btn" data-act="ldWhyEdit" data-id="${l.id}">${icon('pen', 'sm')}Edit why</button></div>`;
  if (dec && dec.state === 'picked') { const p = C.P[dec.appId] || {}; const n = M.next(l, p); status = `<section class="ld-mine"><div class="ld-mine-h"><span>${icon('yes')}<b>In your plan</b> for ${dayName(M.planDay(l, p))}</span><a class="ld-link" href="#/leads/plan">Open the plan</a></div>${prep(l, p) || cvFile(p)}${nextBtn2(l, p)}${opens(l, p)}</section>`; }
  /* 02/12/2026, user request: the company already rejected their → one click to set the lead aside */
  const rej = there.other.filter((a) => a.status === 'rejected').sort((x, y) => String(histEnd(y) || y.date).localeCompare(String(histEnd(x) || x.date)))[0];
  if (rej && !(dec && ['passed', 'picked'].includes(dec.state))) status = `<div class="ld-note ld-note-bad">${icon('alert')}<span><b>${esc(l.company)} rejected you</b>${histEnd(rej) ? ` on ${dshort(histEnd(rej))}` : ''} for ${esc(rej.role)}.</span><button class="btn ld-btn" data-act="ldPass" data-id="${l.id}" data-r="company rejected me">${icon('no', 'sm')}Not for me: they rejected me</button></div>` + status;
  if (there.same) status = `<div class="ld-note ld-note-there">${icon('briefcase')}<span><b>Already applied</b> to this job on ${dshort(there.same.date)} · ${esc((IC.STATUS_LABEL || {})[there.same.status] || there.same.status)}</span><a class="btn" href="#/apps/${there.same.id}">Open the application</a></div>`;
  /* port (01/12, user request): the position first; what happened before with this company goes to the bottom */
  const others = there.other.length ? `<section class="ld-past"><h2>Before, at ${esc(l.company)}</h2><ul>${there.other.map((a) => `<li><a href="#/apps/${a.id}">${esc(a.role)}</a><span>applied ${dshort(a.date)} · ${esc(a.status === 'rejected' ? (histEnd(a) ? `rejected ${dshort(histEnd(a))}` : 'rejected') : (IC.STATUS_LABEL || {})[a.status] || a.status)}</span></li>`).join('')}</ul></section>` : '';
  const closed = l.adOpen === false ? `<div class="ld-note ld-note-bad">${icon('alert')}<span><b>The ad is closed</b> (checked ${dshort(l.checkedAt)}). You can still read the copy saved by the search.</span></div>` : '';
  const c = l.cond;
  return `<article class="ld-card" aria-labelledby="ld-title">
    <header class="ld-head"><div class="ld-head-l">
      <div class="ld-co">${esc(l.company)} ${laneChip(l)}</div>
      <h1 class="ld-title" id="ld-title">${esc(l.title)}</h1>
      <p class="ld-meta"><span>${icon('pin', 'sm')}${esc(l.location || 'Place not stated')}</span><span>${esc(modeWord(l))}</span><span>${esc(M.fresh(l))}</span>${adMark(l)}</p>
      </div><div class="ld-applyrow">${applyBtn(l)}${formLine(l)}${l.form && l.form.url && M.link(l).ok ? `<a class="btn ld-btn ld-jdbtn" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${icon('ext', 'sm')}Open the ad</a>` : ''}<button class="btn ld-btn ld-jdbtn" data-act="ldJd">${icon('down', 'sm')}Job description</button></div>
    </header>
    ${l.form && l.form.asks ? `<p class="ld-formnote"><b>The form also asks:</b> ${esc(l.form.asks)}</p>` : ''}
    ${closed}${status}${l.advice && M.ADVICE[l.advice.say] ? `<div class="ld-note ld-advice ld-advice-${l.advice.say}">${icon(l.advice.say === 'yes' ? 'yes' : l.advice.say === 'no' ? 'no' : 'later')}<span><b>${M.ADVICE[l.advice.say]}.</b> ${esc(l.advice.why)}</span></div>` : ''}
    <section class="ld-adbox" id="ld-jd">
      <button class="ld-jdh" data-act="ldAd" aria-expanded="${U.adOpen}" aria-controls="ld-jdt"><span>Job description</span><span class="ld-jdh-s">${U.adOpen ? 'Close' : 'Open and read it here'} ${icon(U.adOpen ? 'up' : 'down', 'sm')}</span></button>
      ${U.adOpen ? `<div class="ld-adtext" id="ld-jdt" aria-label="The job description, as saved from the company's page">${q && !found(l.jd, q) ? `<p class="ld-nf">This sentence is not in the saved ad, word for word: “${esc(q)}”</p>` : ''}${adHtml(l.jd, q)}<button class="btn ld-btn" data-act="ldAd">${icon('up', 'sm')}Close the job description</button></div>` : ''}
    </section>
    <details class="ld-conds ld-c-${c.state}" ${c.state !== 'ok' ? 'open' : ''}>
      <summary><span class="ld-conds-k">Your conditions</span>${condMark(c)}<span class="ld-conds-line">${esc(c.line.replace(/^[^·]*·\s*/, ''))}</span></summary>
      <ul>${c.rows.map((r) => `<li class="ld-c-${r.state || 'check'}"><span class="ld-sym" aria-hidden="true">${SYM[r.state || 'check']}</span><span><b>${CWORD[r.state || 'check']}</b> · ${esc(r.why)}<span class="ld-from">From the ad: “${esc(r.text)}”</span></span></li>`).join('')}</ul>
      <a class="ld-link" href="#/cv">Your standing answers live in Pre-flight (CV creation)</a>
    </details>
    <div class="ld-two">
      <section class="ld-why"><h2>Why it fits</h2><ul>${(l.why || []).slice(0, 3).map((x, i) => item('why', x, i)).join('') || '<li class="faint">The search gave no reasons.</li>'}</ul></section>
      <section class="ld-watch"><h2>Points to check</h2><ul>${(l.watch || []).slice(0, 3).map((x, i) => item('watch', x, i)).join('') || '<li class="faint">Nothing flagged.</li>'}</ul></section>
    </div>
    ${others}
  </article>`;
}

/* 09/12/2026, user request: a reason chip no longer closes the lead at once. The user picks a reason (optional), writes as many lines as the user needs
   (optional), then confirms. The same fields edit the reason later, from Not for me or from the lead itself. */
function whyFields(reasons) {
  return `<div class="ld-chips" role="group" aria-label="Reason">${reasons.map((r, i) => `<button class="ld-chip" data-act="ldReason" data-r="${esc(r)}" aria-pressed="${U.reason === r}">${i < 9 ? kbd(i + 1) : ''}${esc(r)}</button>`).join('')}</div>
    <label class="ld-noteline">Why, in your words <span class="faint">(optional, several lines are fine)</span><textarea class="textarea" rows="3" data-input="ldNote" placeholder="e.g. the ad is all in Italian and the scope does not match my experience">${esc(U.note)}</textarea></label>`;
}
function whyEditor(C, l) {
  return `<div class="ld-whyedit" role="group" aria-label="Edit why it is not for you">${whyFields(C.D.reasons || [])}
    <div class="ld-bar-end"><button class="btn primary ld-btn" data-act="ldWhySave" data-id="${l.id}">Save</button><button class="btn ghost ld-btn" data-act="ldWhyClose">Cancel</button></div></div>`;
}
const whyShown = (dec) => `${dec.reason ? `<b>${esc(dec.reason)}</b>` : '<span class="faint">No reason</span>'}${dec.note ? `<span class="ld-whynote">${esc(dec.note)}</span>` : ''}`;

function decisionBar(C, l) {
  const reasons = (C.D.reasons || []);
  if (U.picker === 'later') return `<div class="ld-bar ld-bar-pick" role="group" aria-label="Bring it back">
    <span class="ld-bar-q">Bring it back</span>
    ${[['1', 'Tomorrow', 1], ['2', 'In 3 days', 3], ['3', 'Next week', 7]].map(([k, t, n]) => `<button class="btn ld-btn" data-act="ldLater" data-id="${l.id}" data-n="${n}">${t} ${kbd(k)}</button>`).join('')}
    <button class="btn ghost ld-btn" data-act="ldPickClose">Cancel ${kbd('Esc')}</button></div>`;
  if (U.picker === 'passed') return `<div class="ld-bar ld-bar-pick ld-bar-why" role="group" aria-label="Why not for you?">
    <span class="ld-bar-q">Why not? <span class="faint">Pick a reason, write why if it helps, then confirm. Both optional; they teach the next search and you find them again in Not for me.</span></span>
    ${whyFields(reasons)}
    <div class="ld-bar-end"><button class="btn primary ld-btn" data-act="ldPass" data-id="${l.id}">${icon('no', 'sm')}Confirm: not for me ${kbd('⌘ Enter')}</button><button class="btn ghost ld-btn" data-act="ldPickClose">Cancel ${kbd('Esc')}</button></div></div>`;
  const u = IC.leads.lastUndo();
  return `<div class="ld-bar" role="group" aria-label="Decide">
    <button class="btn ld-btn ld-yes" data-act="ldYes" data-id="${l.id}" aria-label="Yes: into the plan, and prepare the CV">${icon('yes')}Yes, prepare the CV ${kbd('Y')}</button>
    ${l.form && l.form.letter === 'no' ? '' : `<button class="btn ld-btn ld-yes ld-yes2" data-act="ldYes" data-letter="1" data-id="${l.id}" aria-label="Yes: into the plan, prepare the CV and the cover letter">${icon('yes')}Yes, CV + cover letter</button>`}
    <button class="btn ld-btn ld-later" data-act="ldPick" data-p="later">${icon('later')}Later ${kbd('L')}</button>
    <button class="btn ld-btn ld-no" data-act="ldPick" data-p="passed">${icon('no')}Not for me ${kbd('N')}</button>
    ${u ? `<button class="btn ghost ld-btn ld-undo" data-act="ldUndo">${icon('undo')}Undo ${kbd('U')}</button>` : ''}
  </div>`;
}

const freshN = (L) => L.filter((l) => U.fresh.has(l.id)).length;
function queue(C, cur) {
  const L = C.B.decide;
  return `<aside class="ld-queue" aria-label="Up next: leads to decide">
    <h2 class="ld-side-h">Up next <span class="ld-n">${L.length}</span>${freshN(L) ? `<button class="ld-newnote" data-act="ldFresh">${freshN(L)} new</button>` : ''}</h2>
    <ol class="ld-qlist" data-pane="queue">${L.map((l, i) => `<li class="ld-qi ${l.back ? 'ld-qi-back' : ''}" ${cur && cur.id === l.id ? 'aria-current="true"' : ''}><a class="ld-qi-a" href="#/leads/l/${encodeURIComponent(l.id)}" ${cur && cur.id === l.id ? 'aria-current="true"' : ''}>${U.fresh.has(l.id) ? '<span class="ld-newtag">New</span>' : ''}
      <span class="ld-qi-co">${esc(l.company)}</span><span class="ld-qi-t">${esc(l.title)}</span>
      <span class="ld-qi-m">${condMark(l.cond, { ok: 'Conditions met', check: 'To verify', no: 'Not met' })}${l.advice && M.ADVICE[l.advice.say] ? `<span class="ld-adv ld-adv-${l.advice.say}">${M.ADVICE[l.advice.say]}</span>` : ''}${l.adOpen === false ? '<span class="ld-ad ld-c-no"><span class="ld-sym" aria-hidden="true">✕</span>Ad closed</span>' : l.adOpen === null ? '<span class="ld-ad ld-c-check"><span class="ld-sym" aria-hidden="true">?</span>Not checked</span>' : ''}${l.back ? '<span class="ld-back">Back from Later</span>' : ''}</span></a>${formLine(l)}${applyBtn(l, false)}</li>`).join('') || '<li class="ld-qempty">Nothing left to decide.</li>'}</ol>
    ${L.length > 1 ? `<p class="ld-hint">${kbd('↑')} ${kbd('↓')} move</p>` : ''}
  </aside>`;
}

function sidePlan(C) {
  const d = C.day;
  const jobs = d.due.slice(0, 4);
  return `<aside class="ld-side" aria-label="Today's plan">
    <h2 class="ld-side-h">Today's plan</h2>
    <p class="ld-goal">${d.weekend ? 'Weekend: nothing planned.' : `Goal: send ${d.target} · <b>${d.sentToday.length} sent</b>${d.done ? ' · goal reached' : ''}`}</p>
    ${jobs.length ? `<ul class="ld-mini">${jobs.map(({ l, p }) => { const n = M.next(l, p); return `<li><b>${esc(l.company)}</b><span>${esc(n.label)}</span></li>`; }).join('')}</ul>` : `<p class="faint">Nothing to send today yet. Say Yes to a lead and it goes here.</p>`}
    <a class="btn ld-btn" href="#/leads/plan">Open the plan ${icon('right', 'sm')}</a>
  </aside>`;
}

V.leads = (r) => {
  if (!U.loaded || !IC.data) { IC.title('Leads'); return IC.topbar('<b>Leads</b>') + `<div class="page ld-page"><p class="ld-loading">Reading the lead files…</p></div>`; }
  const C = ctx(); const sub = r.parts[1];
  if (sub === 'plan') return planView(C);
  if (sub === 'send') return sendView(C, decodeURIComponent(r.parts[2] || ''));
  if (sub === 'later' || sub === 'passed' || sub === 'already') return listView(C, sub);
  if (sub === 'learn') return learnView(C);
  /* decide */
  const want = sub === 'l' ? decodeURIComponent(r.parts[2] || '') : null;
  const everyone = [...C.B.decide, ...C.B.later, ...C.B.picked, ...C.B.passed, ...C.B.already];
  let l = want ? everyone.find((x) => x.id === want) : C.B.decide[0];
  if (want && !l) l = C.B.decide[0];
  if (l && want) U.fresh.delete(l.id);
  if (U.cur !== (l && l.id)) { U.cur = l && l.id; U.picker = null; U.note = ''; if (!U.open || U.open.id !== U.cur) { U.open = null; U.adOpen = false; } }
  let main;
  if (!C.D.leads.length) main = `<div class="ld-empty">${icon('inbox', 'lg')}<h1>No leads yet</h1><p>When the search runs, each job it finds appears here, one at a time. You decide in seconds: Yes, Later or Not for me.</p><p class="faint">The search runs outside the app (Codex). The line on top says when it last ran.</p></div>`;
  else if (!l) main = `<div class="ld-empty">${icon('yes', 'lg')}<h1>All decided</h1><p>Nothing left to decide. ${C.day.due.length ? `Your next step: <b>${esc(C.day.due[0].l.company)}</b> · ${esc(M.next(C.day.due[0].l, C.day.due[0].p).label)}.` : ''}</p><div class="row wrap"><a class="btn primary ld-btn" href="#/leads/plan">Open today's plan</a>${C.B.later.length ? `<a class="btn ld-btn" href="#/leads/later">Later (${C.B.later.length})</a>` : ''}</div></div>`;
  else {
    const decidable = !(l.dec && l.dec.state === 'picked') && !l.there.same;
    main = `${leadCard(C, l)}${decidable ? decisionBar(C, l) : ''}`;
  }
  IC.keys = (e, typing) => keysDecide(e, typing, C, l);
  IC.after(() => restore());
  return shell(C, 'decide', `<div class="ld-desk">${queue(C, l)}<div class="ld-main">${main}</div>${sidePlan(C)}</div>`, l ? l.company : 'Leads');
};

/* ------------------------------------------------------------------ keys */
function keysDecide(e, typing, C, l) {
  if (e.key === 'Escape' && U.picker) { U.picker = null; IC.rerender(); return; }
  if (U.picker === 'passed' && l && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); return ACT.ldPass({ dataset: { id: l.id } }); }
  if (typing) return;
  const k = e.key.toLowerCase(); const L = C.B.decide; const i = l ? L.findIndex((x) => x.id === l.id) : -1;
  const go = (n) => { const x = L[n]; if (x) { e.preventDefault(); location.hash = '#/leads/l/' + encodeURIComponent(x.id); } };
  if (['arrowdown', 'arrowright', 'j'].includes(k)) return go(i < 0 ? 0 : Math.min(i + 1, L.length - 1));
  if (['arrowup', 'arrowleft', 'k'].includes(k)) return go(Math.max(i - 1, 0));
  if (k === 'u') return ACT.ldUndo();
  if (!l) return;
  if (k === 'a') return ACT.ldAd();
  const decidable = !(l.dec && l.dec.state === 'picked') && !l.there.same;
  if (!decidable) return;
  if (U.picker === 'later' && ['1', '2', '3'].includes(k)) return ACT.ldLater({ dataset: { id: l.id, n: { 1: 1, 2: 3, 3: 7 }[k] } });
  if (U.picker === 'passed') { if (/^[1-9]$/.test(k) && C.D.reasons[+k - 1]) return ACT.ldReason({ dataset: { r: C.D.reasons[+k - 1] } }); return; }
  if (k === 'y') return ACT.ldYes({ dataset: { id: l.id } });
  if (k === 'l') { U.picker = 'later'; return IC.rerender(); }
  if (k === 'n') { U.picker = 'passed'; U.reason = null; U.note = ''; IC.rerender(); setTimeout(() => document.querySelector('.ld-chip')?.focus(), 0); }
}

/* scrolling panes keep their place after a redraw */
document.addEventListener('scroll', (e) => { const p = e.target.closest && e.target.closest('[data-pane]'); if (p) U.scroll[p.dataset.pane] = p.scrollTop; }, true);
function restore() {
  document.querySelectorAll('[data-pane]').forEach((p) => { if (U.scroll[p.dataset.pane] != null) p.scrollTop = U.scroll[p.dataset.pane]; });
  const cur = document.querySelector('.ld-qi[aria-current]'); if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (U.jump) { U.jump = false; const h = document.getElementById('ld-hit'); if (h) { h.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); h.focus({ preventScroll: true }); } }
}

/* ------------------------------------------------------------------ decisions */
const nextAfter = (C, id) => { const L = C.B.decide; const i = L.findIndex((x) => x.id === id); const n = L[i + 1] || L[i - 1]; return n ? '#/leads/l/' + encodeURIComponent(n.id) : '#/leads'; };
const byId = (id) => U.D.leads.find((x) => x.id === id);
async function after(id, msg) { const C = ctx(); const h = nextAfter(C, id); await U.reload(); U.picker = null; U.note = ''; IC.toast(msg, () => U.undo()); if (location.hash === h) IC.rerender(); else location.hash = h; }

ACT.ldPick = (el) => { U.picker = el.dataset.p; U.reason = null; U.note = ''; IC.rerender(); };
ACT.ldPickClose = () => { U.picker = null; U.reason = null; U.note = ''; IC.rerender(); };
/* a reason chip only selects (click again to clear); the note keeps what the user typed */
ACT.ldReason = (el) => { const r = el.dataset.r; U.reason = U.reason === r ? null : r; IC.rerender(); setTimeout(() => document.querySelector(`.ld-chip[data-r="${CSS.escape(r)}"]`)?.focus(), 0); };
ACT.ldWhyEdit = (el) => { const d = ((U.D && U.D.decisions) || {})[el.dataset.id] || {}; U.whyEdit = el.dataset.id; U.reason = d.reason || null; U.note = d.note || ''; IC.rerender(); setTimeout(() => document.querySelector('.ld-whyedit textarea')?.focus(), 0); };
ACT.ldWhyClose = () => { U.whyEdit = null; U.reason = null; U.note = ''; IC.rerender(); };
ACT.ldWhySave = async (el) => { const id = el.dataset.id; await IC.leads.patch(id, { reason: U.reason, note: U.note.trim(), noteAt: new Date().toISOString() }); U.whyEdit = null; U.reason = null; U.note = ''; await U.reload(); IC.toast(`Saved · ${byId(id).company}`); IC.rerender(); };
IC.change.ldNote = (el) => { U.note = el.value; };
ACT.ldJd = () => { if (!U.adOpen) { U.adOpen = true; IC.rerender(); } setTimeout(() => document.getElementById('ld-jd')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }), 60); };
ACT.ldAd = () => { U.adOpen = !U.adOpen; if (!U.adOpen) U.open = null; IC.rerender(); if (U.adOpen) setTimeout(() => document.getElementById('ld-jd')?.scrollIntoView({ block: 'start' }), 40); };
ACT.ldQuote = (el) => { const s = { id: el.dataset.id, kind: el.dataset.kind, i: +el.dataset.i }; const same = U.open && U.open.id === s.id && U.open.kind === s.kind && U.open.i === s.i; U.open = same ? null : s; U.adOpen = true; U.jump = !same; IC.rerender(); };
ACT.ldLater = async (el) => { const id = el.dataset.id; const until = M.iso(M.addDays(M.today(), +el.dataset.n)); const ctxB = ctx(); const h = nextAfter(ctxB, id); await IC.leads.decide(id, { state: 'later', until, reason: null, note: '' }); U.picker = null; await U.reload(); IC.toast(`Later: back ${dayName(until)} · ${byId(id).company}`, () => U.undo()); location.hash === h ? IC.rerender() : (location.hash = h); };
ACT.ldPass = async (el) => { const id = el.dataset.id; const reason = el.dataset.r !== undefined ? el.dataset.r || null : U.reason; const ctxB = ctx(); const h = nextAfter(ctxB, id); await IC.leads.decide(id, { state: 'passed', reason, note: U.note.trim() }); U.picker = null; U.note = ''; U.reason = null; await U.reload(); IC.toast(`Not for me${reason ? ' · ' + reason : ''} · ${byId(id).company}`, () => U.undo()); location.hash === h ? IC.rerender() : (location.hash = h); };
ACT.ldYes = async (el) => {
  const id = el.dataset.id; const C = ctx(); const h = nextAfter(C, id);
  const planFor = M.planDateForNew(C.B.picked, C.P, C.S);
  await IC.leads.decide(id, { state: 'picked', planFor, analysis: 'running', reason: null, note: '', cvReq: { at: new Date().toISOString(), state: 'requested' }, ...(el.dataset.letter ? { letterToo: true } : {}) });
  await U.reload();
  IC.toast(`In your plan · ${byId(id).company}. Analysing the ad, then the CV: when it is ready, it is in Today's plan`, () => U.undo());
  analyse(id);
  const l = byId(id);
  if (!el.dataset.letter && !(l.form && l.form.letter === 'no')) askLetter(l, h);
  else location.hash === h ? IC.rerender() : (location.hash = h);
};
/* 01/12, user request: the lead must not disappear before the user can ask for the letter */
function askLetter(l, h) {
  const say = { optional: 'It is optional in the form.', required: 'The form requires it.' }[l.form && l.form.letter] || 'I could not read the form: you can look first.';
  const sc = document.createElement('div'); sc.className = 'scrim ld-scrim'; sc.id = 'ld-askl';
  sc.innerHTML = `<div class="ld-dlg" role="dialog" aria-modal="true" aria-labelledby="ld-askl-h"><p class="rd-k">✓ CV requested · ${esc(l.company)}</p><h2 id="ld-askl-h">The cover letter too?</h2><p>${say}</p>
    <div class="ld-bar-end"><button class="btn ld-btn ld-yes" data-v="yes">${icon('yes')}Yes, prepare the cover letter</button><button class="btn ld-btn" data-v="no">No, only the CV</button>${l.form && l.form.url ? `<a class="btn ld-btn" href="${esc(l.form.url)}" target="_blank" rel="noopener noreferrer">${icon('ext', 'sm')}Open the form</a>` : ''}</div>
    <p class="faint">You can change your mind later, in Today's plan.</p></div>`;
  document.body.appendChild(sc);
  const done = async (v) => { sc.remove(); if (v === 'yes') await ACT.ldLetterAsk({ dataset: { id: l.id } }); location.hash === h ? IC.rerender() : (location.hash = h); };
  sc.querySelectorAll('[data-v]').forEach((b) => (b.onclick = () => done(b.dataset.v)));
  sc.addEventListener('keydown', (e) => { if (e.key === 'Escape') done('no'); });
  sc.querySelector('[data-v]').focus();
}
ACT.ldLetterAsk = async (el) => {
  if (!el.dataset.aid) { // the ad is still being analysed: remembered, and sent when the analysis is done
    const id = el.dataset.id; const d = (await IC.leads.list()).decisions[id];
    if (d && d.analysis !== 'done') { await IC.leads.patch(id, { letterToo: true }); await U.reload(); IC.toast('Cover letter requested'); IC.rerender(); return; }
    if (d) { await IC.leads.letter(d.appId, true); await IC.leads.letterRequest(d.analysisId); await U.reload(); IC.toast('Cover letter requested'); IC.rerender(); return; }
  }
  if (el.dataset.app) await IC.leads.letter(el.dataset.app, true); await IC.leads.letterRequest(el.dataset.aid); await U.reload(); IC.toast('Cover letter requested'); IC.rerender(); };
ACT.ldCv = async (el) => { const id = el.dataset.id; await IC.leads.cvRequest(id); await U.reload(); IC.toast(`CV requested · ${byId(id).company}`); IC.rerender(); };
ACT.ldUndo = () => U.undo();
ACT.ldRetry = async (el) => { const id = el.dataset.id; await IC.leads.patch(id, { analysis: 'running', error: null }); await U.reload(); IC.rerender(); analyse(id); };

U.undo = async () => {
  const last = IC.leads.lastUndo(); if (!last) { IC.toast('Nothing to undo'); return; }
  const cur = U.D.decisions[last.id];
  await IC.leads.undo(last.id);
  if (cur && cur.state === 'picked' && cur.appId && !(last.prev && last.prev.state === 'picked')) IC.setApp(cur.appId, { status: 'archived', addHistory: [{ date: M.iso(M.today()), event: 'Taken back in Leads (Undo): out of Applications' }] });
  await U.reload(); U.picker = null;
  const l = byId(last.id);
  IC.toast(`Undone · ${l ? l.company : ''} is back where it was`);
  const h = '#/leads/l/' + encodeURIComponent(last.id);
  location.hash === h ? IC.rerender() : (location.hash = h);
};

/* Yes → the position analysis runs by itself (POST /api/jd/analyze, ~25 s), then the application To send (POST /api/applications/from-analysis).
   A lead that is not chosen never reaches Applications. */
async function analyse(id) {
  if (U.busy.has(id)) return; U.busy.add(id);
  const l = byId(id);
  try {
    let rec = IC.cv.get(id);
    if (!rec) {
      const r = await fetch('/api/jd/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: l.jd }) });
      const res = await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
      if (!r.ok || res.error) throw new Error(res.error || 'HTTP ' + r.status);
      rec = { id, savedAt: new Date().toISOString(), status: 'draft', appId: null, jdText: res.jdText || l.jd, result: res, edits: { role: {}, kinds: {} }, fromLead: id };
      await fetch('/api/analyses/' + encodeURIComponent(id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(rec) });
    }
    const now = (await IC.leads.list()).decisions[id];
    if (!now || now.state !== 'picked') return; // undone meanwhile: the analysis stays in CV creation, no application
    const app = await IC.createFromAnalysis({ ...rec.result, id, appId: rec.appId || null, jdText: rec.jdText }, { status: 'draft' });
    await fetch('/api/analyses/' + encodeURIComponent(id), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...rec, appId: app.id }) });
    await IC.cv.reload();
    const late = (await IC.leads.list()).decisions[id] || now;
    if (late.letterToo) { await IC.leads.letter(app.id, true); await IC.leads.letterRequest(id); }
    await IC.leads.patch(id, { analysis: 'done', appId: app.id, analysisId: id, error: null });
    if (now.pendingSent) { await IC.leads.sent(app.id, { channel: 'Apply link', files: [], answers: '' }); await IC.leads.patch(id, { pendingSent: null }); }
  } catch (e) {
    await IC.leads.patch(id, { analysis: 'failed', error: e.message });
  } finally { U.busy.delete(id); await U.reload(); again(); }
}
function resume() { Object.values((U.D && U.D.decisions) || {}).forEach((d) => { if (d.state === 'picked' && d.analysis === 'running' && !U.busy.has(d.id)) analyse(d.id); }); }

/* ------------------------------------------------------------------ the day */
function steps(l, p) {
  const s = M.stepsOf(p);
  const sub = [
    `${dshort(l.dec.at || M.iso(M.today()))}`,
    p.analysis === 'running' ? 'Running…' : p.analysis === 'failed' ? 'Failed' : 'Done',
    !p.cv || !p.cv.file ? 'No PDF yet' : !p.cv.checked ? 'Not checked' : p.cv.toFix ? `${p.cv.toFix} to fix` : 'PDF checked',
    !p.letter || p.letter.asked == null ? 'Asked?' : p.letter.asked === false ? 'Not asked' : p.letter.ready ? 'Ready' : 'To write',
    p.sent ? dshort(p.sent.date) : 'Not yet',
  ];
  return `<ol class="ld-steps" aria-label="Steps">${M.STEPS.map((t, i) => { const st = s.done[i] ? 'done' : i === s.cur ? 'cur' : 'todo'; const bad = (i === 1 && p.analysis === 'failed');
    return `<li class="ld-st ld-st-${bad ? 'bad' : st}" ${i === s.cur ? 'aria-current="step"' : ''}><span class="ld-dot" aria-hidden="true">${bad ? '✕' : st === 'done' ? '✓' : i + 1}</span><span class="ld-st-t">${t}</span><span class="ld-st-s">${bad ? 'Failed' : st === 'done' ? sub[i] : st === 'cur' ? sub[i] : ''}<span class="sr"> ${st === 'done' ? '(done)' : st === 'cur' ? '(now)' : '(to do)'}</span></span></li>`; }).join('')}</ol>`;
}
function nextBtn(l, p) {
  const n = M.next(l, p); const app = l.dec.appId;
  if (n.k === 'wait') return `<div class="ld-next ld-next-wait" role="status"><span class="ld-spin" aria-hidden="true"></span><span><b>${esc(n.label)}</b><br>${esc(n.sub)}</span></div>`;
  if (n.k === 'retry') return `<div class="ld-next ld-next-bad">${l.dec.error ? `<p class="ld-err">${icon('alert')}<span>${esc(l.dec.error)}</span></p>` : ''}<button class="btn primary ld-btn" data-act="ldRetry" data-id="${l.id}">${icon('refresh')}${esc(n.label)}</button></div>`;
  if (n.k === 'ask') return `<div class="ld-next"><b class="ld-next-q">${esc(n.label)}</b><div class="row wrap"><button class="btn ld-btn" data-act="ldLetter" data-app="${app}" data-v="1">Yes, it asks for one</button><button class="btn ld-btn" data-act="ldLetter" data-app="${app}" data-v="0">No letter needed</button></div><span class="faint">Open the form to check: ${l.url ? `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">the ad</a>` : 'no link'}.</span></div>`;
  if (n.k === 'cvwait') return `<div class="ld-next ld-next-wait" role="status"><span class="ld-spin" aria-hidden="true"></span><span><b>${esc(n.label)}</b><br>Asked at ${hhmm(n.at)}. Usually 5 to 10 minutes while the Claude Code chat is open in VS Code. If it is closed, the request waits.</span></div><details class="ld-more"><summary>It is not moving?</summary><button class="btn ld-btn" data-act="ldCopy" data-msg="Copied. Paste it in the Claude Code chat (Cmd + V)" data-v="${esc(`Prepara ${n.letter ? 'la lettera' : 'il CV'} per questa posizione: ${l.company} · ${l.title} (lead ${l.id})`)}">${icon('copy', 'sm')}Copy the request for the chat</button></details>`;
  if (n.k === 'cv') return `<div class="ld-next"><button class="btn primary ld-btn ld-next-go" data-act="ldCv" data-id="${esc(l.id)}">${icon('yes')}${esc(n.label)}</button><span class="faint">${esc(n.sub)}</span></div>`; // port: user request of 01/12, Claude Code writes the CV and wakes up by itself
  if (n.k === 'letter') return `<div class="ld-next"><button class="btn primary ld-btn ld-next-go" data-act="ldLetterAsk" data-aid="${esc(n.aid)}">${icon('yes')}${esc(n.label)}</button><span class="faint">${esc(n.sub)}</span></div>`; // user request of 01/12
  if (n.k === 'sent') return `<div class="ld-next ld-next-done">${icon('yes')}<span><b>${esc(n.label)}</b>${p.sent.channel ? ' · ' + esc(p.sent.channel) : ''}</span><a class="btn ld-btn" href="${n.href}">Open the application</a><button class="btn ghost ld-btn" data-act="ldUnsend" data-app="${app}">${icon('undo')}Undo “sent”</button></div>`;
  return `<div class="ld-next"><a class="btn primary ld-btn ld-next-go" href="${n.href}">${esc(n.label)} ${icon('right')}</a>${n.sub ? `<span class="faint">${esc(n.sub)}</span>` : ''}</div>`;
}
/* port (01/12, user request): everything about this job, in one row */
const opens = (l, p) => { const a = l.dec.analysisId; const app = l.dec.appId; if (!a || p.analysis !== 'done') return ''; return `<nav class="ld-opens" aria-label="Open"><span>Open</span><a href="#/cv/a/${a}">Position analysis</a><a href="#/cv/a/${a}/cv">CV${p.cv && p.cv.file ? '' : ' (not written yet)'}</a><a href="#/cv/a/${a}/letter">Cover letter</a><a href="#/apps/${app}">Application</a></nav>`; };
/* port (01/12, user request): the CV is there, the user sees it and downloads it */
const cvFile = (p) => { if (!p.cv || !p.cv.file) return ''; const u = '/cv-files/' + encodeURIComponent(p.cv.name); const w = p.cv.name.replace(/\.pdf$/i, '.docx'); const at = new Date(p.cv.modified);
  return `<div class="ld-cvfile"><div class="ld-cvfile-t">${icon('yes')}<div><b>Your CV is ready in the folder CV &amp; Cover Letter</b><span class="mono">${esc(p.cv.name)}</span><span>${dshort(M.iso(at))} at ${hhmm(p.cv.modified)}${p.cv.pages ? ` · ${p.cv.pages} pages` : ''}${p.cv.musts ? ` · ${p.cv.covered} of ${p.cv.musts} musts covered` : p.cv.checked ? '' : ' · being checked'}</span></div></div><div class="ld-cvfile-b"><a class="btn ld-btn" href="${u}" target="_blank" rel="noopener">Open</a><a class="btn ld-btn" href="${u}" download="${esc(p.cv.name)}">${icon('down', 'sm')}Download PDF</a>${p.cv.docx ? `<a class="btn ld-btn" href="/cv-files/${encodeURIComponent(w)}" download="${esc(w)}">${icon('down', 'sm')}Download Word</a>` : ''}<button class="btn ld-btn" data-act="ldFinder" data-f="${esc(p.cv.name)}">${icon('folder', 'sm')}Show in Finder</button></div></div>`; };
/* 01/12, user request: what Claude Code can prepare, always in the same place, one button each */
function prep(l, p) {
  const running = l.dec.analysis !== 'done';
  if (p.sent || l.dec.analysis === 'failed') return '';
  const aid = l.dec.analysisId, app = l.dec.appId, cr = l.dec.cvReq, L = p.letter || {}, f = l.form && l.form.letter;
  const row = (st, t, sub, right) => `<li class="ld-prep-r ld-prep-${st}"><span class="ld-prep-i" aria-hidden="true">${st === 'ok' ? '✓' : st === 'wait' ? '<span class="ld-spin"></span>' : st === 'off' ? '–' : ''}</span><span class="ld-prep-t"><b>${t}</b><span>${sub}</span></span><span class="ld-prep-b">${right}</span></li>`;
  const waiting = (q) => (q.state === 'working' ? 'Claude Code is writing it' : 'Asked: Claude Code starts by itself') + (q.at ? ` · asked at ${hhmm(q.at)}` : '');
  const files = (n, docx) => { const u = '/cv-files/' + encodeURIComponent(n), w = n.replace(/\.pdf$/i, '.docx'); return `<a class="btn ld-btn" href="${u}" target="_blank" rel="noopener">Open</a><a class="btn ld-btn" href="${u}" download="${esc(n)}">Download PDF</a>${docx ? `<a class="btn ld-btn" href="/cv-files/${encodeURIComponent(w)}" download="${esc(w)}">Download Word</a>` : ''}<button class="btn ld-btn" data-act="ldFinder" data-f="${esc(n)}">Show in Finder</button>`; };
  const cv = !running && p.cv && p.cv.file ? row('ok', 'CV', `Ready${p.cv.pages ? ` · ${p.cv.pages} pages` : ''}${p.cv.musts ? ` · ${p.cv.covered} of ${p.cv.musts} musts covered` : p.cv.checked ? '' : ' · being checked'}`, files(p.cv.name, p.cv.docx)) : cr ? row('wait', 'CV', waiting(cr), '') : row('todo', 'CV', 'Not prepared yet', `<button class="btn ld-btn ld-yes" data-act="ldCv" data-id="${esc(l.id)}">Prepare the CV</button>`);
  const ask = `<button class="btn ld-btn ld-yes" data-act="ldLetterAsk" data-id="${esc(l.id)}" ${running ? '' : `data-aid="${esc(aid)}" data-app="${esc(app)}"`}>Prepare the cover letter</button>`;
  const no = running ? '' : `<button class="btn ld-btn" data-act="ldLetter" data-app="${esc(app)}" data-v="0">No letter</button>`;
  const say = { no: 'The form has no field for it', optional: 'Optional in the form', required: 'The form requires it', unknown: 'Look in the form' }[f] || 'Look in the form';
  const letter = running && l.dec.letterToo ? row('wait', 'Cover letter', 'Asked: it starts with the CV', '') : L.ready ? row('ok', 'Cover letter', 'Ready', files(L.name, false)) : L.req ? row('wait', 'Cover letter', waiting(L.req), '') : L.asked === false ? row('off', 'Cover letter', f === 'no' ? say : 'You said no letter', ask.replace('ld-yes', '')) : row('todo', 'Cover letter', say, ask + (L.asked ? '' : no));
  return `<section class="ld-prep" aria-label="What Claude Code prepares"><h3>CV and cover letter</h3><ul>${cv}${letter}</ul></section>`;
}
/* the next action is already in «To prepare»: not twice */
const nextBtn2 = (l, p) => (['cv', 'cvwait', 'letter', 'ask', 'wait'].includes(M.next(l, p).k) && prep(l, p) ? '' : nextBtn(l, p));
function jobCard(l, p, carried, when) {
  const proto = IC.store.get('ldProto', {}).steps;
  const sim = proto && !p.sent && p.analysis === 'done' ? `<div class="ld-sim">Prototype: <button data-act="ldSim" data-app="${l.dec.appId}" data-w="cv">CV PDF saved (2 fixes)</button><button data-act="ldSim" data-app="${l.dec.appId}" data-w="fix">CV fixed</button><button data-act="ldSim" data-app="${l.dec.appId}" data-w="letter">Letter saved</button></div>` : '';
  return `<article class="ld-job ${p.sent ? 'ld-job-sent' : ''}">
    <header class="ld-job-h"><div><div class="ld-co">${esc(l.company)} ${laneChip(l)}</div><h3 class="ld-job-t"><a href="#/leads/l/${encodeURIComponent(l.id)}">${esc(l.title)}</a></h3></div>
    <div class="ld-job-side">${when ? `<span class="ld-when">${esc(when[0].toUpperCase() + when.slice(1))}</span>` : ''}${carried ? `<span class="ld-carry">${icon('later', 'sm')}In the plan since ${esc(dayName(l.dec.planFor))}</span>` : ''}${p.sent ? '' : applyBtn(l) + formLine(l)}</div></header>
    ${l.adOpen === false ? `<div class="ld-note ld-note-bad">${icon('alert')}<span><b>The ad closed</b> while it was in your plan (checked ${dshort(l.checkedAt)}). Check the form before you spend more time.</span></div>` : ''}
    ${steps(l, p)}
    ${prep(l, p) || cvFile(p)}${nextBtn2(l, p)}${opens(l, p)}${sim}
  </article>`;
}
function planView(C) {
  const d = C.day;
  const carriedIds = new Set(d.carried.map((j) => j.l.id));
  const head = `<div class="ld-plan-h">
    <div><h1 class="ld-h1">${M.weekday(d.today)} ${dshort(d.today)}</h1><p class="ld-goal">${d.weekend ? 'Weekend: you keep weekends off. Nothing is planned.' : `Goal: send <b>${d.target}</b> a day · <b>${d.sentToday.length}</b> sent today`}</p></div>
    <div class="ld-target" role="group" aria-label="Daily goal"><span>Send a day</span><button class="btn ld-btn icon-only" data-act="ldTarget" data-d="-1" aria-label="One less">−</button><b class="ld-target-n" aria-live="polite">${C.S.daily}</b><button class="btn ld-btn icon-only" data-act="ldTarget" data-d="1" aria-label="One more">+</button>
    <label class="ld-check"><input type="checkbox" data-change="ldWeekends" ${C.S.weekendsOff ? 'checked' : ''}> Weekends off</label></div></div>`;
  const done = d.done && !d.weekend ? `<div class="ld-done" role="status">${icon('yes', 'lg')}<div><b>Goal reached: ${d.sentToday.length} of ${d.target} sent.</b> ${d.due.length ? `${d.due.length} more ready below, if you want to send ${d.due.length > 1 ? 'them' : 'it'} today.` : ''}</div></div>` : '';
  const due = d.due.length ? d.due.map(({ l, p }) => jobCard(l, p, carriedIds.has(l.id))).join('') : '';
  const none = !C.B.picked.length ? `<div class="ld-empty">${icon('inbox', 'lg')}<h1>The plan is empty</h1><p>Say Yes to a lead and it comes here with its next step.</p><a class="btn primary ld-btn" href="#/leads">Decide leads${C.B.decide.length ? ` (${C.B.decide.length})` : ''}</a></div>` : '';
  const sent = d.sentToday.length ? `<h2 class="ld-h2">Sent today</h2>${d.sentToday.map(({ l, p }) => jobCard(l, p, false)).join('')}` : '';
  const later = d.later.length ? `<h2 class="ld-h2">Coming up</h2>${d.later.map(({ l, p }) => jobCard(l, p, false, dayName(l.dec.planFor))).join('')}` /* port: full cards, so the next action is always at hand */ : '';
  const tom = C.B.picked.length && !d.tomorrow.length && !d.weekend ? `<div class="ld-note">${icon('inbox')}<span>Nothing planned for ${dayName(d.nextDay)} yet.</span><a class="btn ld-btn" href="#/leads">Decide leads${C.B.decide.length ? ` (${C.B.decide.length})` : ''}</a></div>` : '';
  const todayEmpty = C.B.picked.length && !d.due.length && !d.weekend && !d.done ? `<div class="ld-note">${icon('yes')}<span>Nothing due today.</span></div>` : '';
  IC.after(() => restore());
  return shell(C, 'plan', `<div class="ld-plan">${head}${done}${due}${todayEmpty}${none}${tom}${later}${sent}</div>`, "Today's plan");
}
ACT.ldTarget = async (el) => { const S = IC.leads.settings(); await IC.leads.setTarget(S.daily + +el.dataset.d); IC.rerender(); };
IC.change.ldWeekends = async (el) => { const S = IC.leads.settings(); await IC.leads.setTarget(S.daily, el.checked); IC.rerender(); };
ACT.ldLetter = async (el) => { await IC.leads.letter(el.dataset.app, el.dataset.v === '1'); IC.rerender(); };
ACT.ldSim = async (el) => { await IC.leads.simulate(el.dataset.app, el.dataset.w); IC.rerender(); };
ACT.ldUnsend = async (el) => { await IC.leads.unsend(el.dataset.app); IC.toast('Back to “not sent”'); IC.rerender(); };

/* ------------------------------------------------------------------ ready to send */
const slug = (s) => String(s).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
function filesOf(l, p) {
  const f = []; // port (Claude Code): the real files found in CV & Cover Letter/
  if (p.cv && p.cv.name) f.push({ k: 'CV', name: p.cv.name, where: 'CV & Cover Letter' });
  if (p.letter && p.letter.asked !== false && p.letter.name) f.push({ k: 'Cover letter', name: p.letter.name, where: 'CV & Cover Letter' });
  return f;
}
function answersOf() {
  const E = IC.cv.elig(); const y = M.today().getFullYear();
  return [
    ['Right to work in the EU', E.euWorkRight ? 'Yes' : 'No'],
    ['Right to work in the UK', E.ukWorkRight ? 'Yes' : 'No, I need visa sponsorship'],
    ['Willing to relocate', E.relocate ? 'Yes' : 'No'],
    ['Languages', `${E.languages.join(', ')} (fluent)${E.basic.length ? ` · ${E.basic.join(', ')} (basic)` : ''}`],
    ['Years in sales', `${y - E.salesSince} (since ${E.salesSince})`],
    ['Years leading teams', `${y - E.peopleSince} (since ${E.peopleSince})`],
  ];
}
function sendView(C, appId) {
  const l = C.B.picked.find((x) => x.dec.appId === appId);
  if (!l) return shell(C, 'plan', `<div class="ld-empty">${icon('alert', 'lg')}<h1>This job is not in your plan</h1><a class="btn ld-btn" href="#/leads/plan">Back to the plan</a></div>`, 'Ready to send');
  const p = C.P[appId] || {};
  const n = M.next(l, p);
  const copy = (v) => `<button class="btn ld-btn" data-act="ldCopy" data-v="${esc(v)}" aria-label="Copy: ${esc(v)}">${icon('copy', 'sm')}Copy</button>`;
  const notReady = n.k !== 'send' && n.k !== 'sent' ? `<div class="ld-note ld-note-bad">${icon('alert')}<span>Not ready yet: ${esc(n.label)}.</span></div>` : '';
  IC.after(() => restore());
  return shell(C, 'plan', `<div class="ld-send">
    <a class="ld-link" href="#/leads/plan">${icon('left', 'sm')}Today's plan</a>
    <h1 class="ld-h1">Ready to send</h1><p class="ld-sendfor"><b>${esc(l.company)}</b> · ${esc(l.title)}</p>
    ${notReady}${p.sent ? `<div class="ld-done">${icon('yes', 'lg')}<div><b>Sent ${dshort(p.sent.date)}</b>${p.sent.channel ? ' · ' + esc(p.sent.channel) : ''}. It is in Applications as Applied.</div></div>` : ''}
    <ol class="ld-send-steps">
      <li><h2>Open the form</h2>${applyBtn(l)}${l.adOpen === false ? '<p class="ld-err">The ad was closed when last checked.</p>' : ''}</li>
      <li><h2>Attach these files</h2><ul class="ld-files">${filesOf(l, p).map((f) => `<li><span class="ld-file-k">${f.k}</span><span class="mono ld-file-n">${esc(f.name)}</span><button class="btn ld-btn" data-act="ldFinder" data-f="${esc(f.name)}">${icon('folder', 'sm')}Show in Finder</button></li>`).join('')}</ul><p class="faint">${filesOf(l, p).length ? 'In the folder CV & Cover Letter. Word version next to it, if the form asks for it.' : 'No CV found for this job yet.'}</p></li>
      ${p.cv && p.cv.name ? `<li><h2>If the form asks for a link to the CV</h2>${linkBlock(appId, p.cv.name)}</li>` : ''}
      <li><h2>Your standing answers</h2><ul class="ld-answers">${answersOf().map(([k, v]) => `<li><span class="ld-ans-k">${k}</span><span class="ld-ans-v">${esc(v)}</span>${copy(v)}</li>`).join('')}<li><span class="ld-ans-k">Salary expectation</span><span class="ld-ans-v ld-ans-empty">You fill this one. Ask Claude Code for a figure if you need it.</span></li></ul></li>
      <li class="ld-agent"><h2>Fill the form for me</h2><p>Later, an agent may fill the form with these answers. Not in this version: nothing is filled or sent for you.</p></li>
    </ol>
    ${p.sent ? '' : `<div class="ld-bar"><button class="btn primary ld-btn ld-yes" data-act="ldSent" data-app="${appId}">${icon('send')}I sent it</button><span class="faint">The app never sends anything. Tell it when you did.</span></div>`}
  </div>`, 'Ready to send');
}
function linkBlock(appId, file) {
  const lk = (IC.cvLink && IC.cvLink.all[appId]) || null;
  const busy = U.busy.has('link:' + appId);
  const url = lk ? `<span class="mono ld-link-url">${esc(lk.url)}</span>` : '';
  if (busy) return `<p class="ld-note">${icon('later')}<span>Working on it…</span></p>`;
  if (!(IC.profile().cvLink || {}).enabled) return '';
  if (!lk || lk.status === 'removed') return `<div class="ld-linkbox"><button class="btn ld-btn" data-act="ldLinkPub" data-app="${esc(appId)}" data-f="${esc(file)}">${icon('ext', 'sm')}Publish a link to the CV</button><p class="faint">Puts this CV on your own website (profile.json → cvLink), at a link only you hand out: not on any page of the site and hidden from search engines. You can remove it at any time.</p></div>`;
  if (lk.status === 'publishing' || lk.status === 'removing') { if (!U.linkPoll) U.linkPoll = setTimeout(async () => { U.linkPoll = null; await IC.cvLink.load(); again(); }, 10000); return `<div class="ld-linkbox"><p class="ld-note">${icon('later')}<span>${lk.status === 'publishing' ? 'Publishing: the site updates in 1 to 3 minutes. The link works when this turns green.' : 'Removing the link: the site updates in 1 to 3 minutes.'}</span></p>${url}</div>`; }
  if (lk.status === 'error') return `<div class="ld-linkbox"><p class="ld-note ld-note-bad">${icon('alert')}<span>${esc(lk.error || 'Something went wrong')}</span></p>${url}<button class="btn ld-btn" data-act="ldLinkPub" data-app="${esc(appId)}" data-f="${esc(file)}">Try again</button></div>`;
  const old = lk.file !== file ? `<p class="ld-note ld-note-bad">${icon('alert')}<span>The link shows an older CV (${esc(lk.file)}).</span><button class="btn ld-btn" data-act="ldLinkPub" data-app="${esc(appId)}" data-f="${esc(file)}">Update the link</button></p>` : '';
  return `<div class="ld-linkbox"><p class="ld-ok-line">${icon('yes')}<b>Link live</b><span class="faint">· same link even if you update the CV</span></p>${url}<div class="ld-link-btns"><button class="btn primary ld-btn" data-act="ldCopy" data-v="${esc(lk.url)}" data-msg="Link copied">${icon('copy', 'sm')}Copy the link</button><a class="btn ld-btn" href="${esc(lk.url)}" target="_blank" rel="noopener">${icon('ext', 'sm')}Open</a><button class="btn ghost ld-btn" data-act="ldLinkDel" data-app="${esc(appId)}">${icon('trash', 'sm')}Remove the link</button></div>${old}</div>`;
}
ACT.ldLinkPub = async (el) => { const appId = el.dataset.app; U.busy.add('link:' + appId); again(); try { await IC.cvLink.publish(appId, el.dataset.f); IC.toast('Publishing the CV link: about 2 minutes'); } catch (e) { IC.toast('Not published: ' + e.message); } U.busy.delete('link:' + appId); await IC.cvLink.load(); again(); };
ACT.ldLinkDel = async (el) => { const appId = el.dataset.app; U.busy.add('link:' + appId); again(); try { await IC.cvLink.remove(appId); IC.toast('Removing the CV link from your site'); } catch (e) { IC.toast('Not removed: ' + e.message); } U.busy.delete('link:' + appId); await IC.cvLink.load(); again(); };
ACT.ldCopy = async (el) => { try { await navigator.clipboard.writeText(el.dataset.v); IC.toast(el.dataset.msg || 'Copied'); } catch { IC.toast('Copy failed: select the text and copy it'); } };
ACT.ldFinder = async (el) => { try { await IC.leads.finder(el.dataset.f); } catch { IC.toast('File not found in CV & Cover Letter'); } };
ACT.ldSent = (el) => {
  const appId = el.dataset.app; const C = ctx(); const l = C.B.picked.find((x) => x.dec.appId === appId); const p = C.P[appId] || {};
  const sc = document.createElement('div'); sc.className = 'scrim ld-scrim'; sc.id = 'ld-dlg';
  sc.innerHTML = `<form class="ld-dlg" role="dialog" aria-modal="true" aria-labelledby="ld-dlg-h">
    <h2 id="ld-dlg-h">Sent to ${esc(l.company)}</h2><p class="faint">All optional. Today's date goes in the history.</p>
    <fieldset><legend>Where</legend><div class="ld-chips">${['Company portal', 'LinkedIn', 'Email', 'Other'].map((c, i) => `<label class="ld-chip"><input type="radio" name="ch" value="${c}" ${i === 0 ? '' : ''}>${c}</label>`).join('')}</div></fieldset>
    <fieldset><legend>Which files</legend><div class="ld-chips">${filesOf(l, p).map((f) => `<label class="ld-chip"><input type="checkbox" name="f" value="${f.k}" checked>${f.k}</label>`).join('')}</div></fieldset>
    <label class="ld-noteline">Answers to repeat later (notice, salary asked…)<textarea class="textarea" name="a" rows="3" placeholder="e.g. They asked my notice period: I wrote [your notice period]"></textarea></label>
    <div class="ld-bar-end"><button class="btn primary ld-btn" type="submit">Save: sent today</button><button class="btn ghost ld-btn" type="button" data-close>Cancel</button></div></form>`;
  document.body.appendChild(sc);
  const f = sc.querySelector('form'); const close = () => sc.remove();
  sc.querySelector('[data-close]').onclick = close; sc.addEventListener('click', (e) => { if (e.target === sc) close(); });
  sc.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
  f.onsubmit = async (e) => { e.preventDefault(); const fd = new FormData(f); await IC.leads.sent(appId, { channel: fd.get('ch') || null, files: fd.getAll('f'), answers: (fd.get('a') || '').trim() }); close(); await U.reload(); IC.toast(`Sent · ${l.company} recorded: application, brief, to-do and next step updated`, () => IC.leads.unsend(appId)); location.hash = '#/leads/plan'; };
  sc.querySelector('input,button').focus();
};

/* ------------------------------------------------------------------ lists */
function listView(C, which) {
  const L = C.B[which];
  const T = { later: 'Later', passed: 'Not for me', already: 'Already applied' }[which];
  const intro = { later: 'They come back to “To decide” on their day. Nothing was deleted.', passed: 'Kept, never deleted. Each one can come back with one click.', already: 'Jobs the search found that you had already applied to. They stay out of the plan and the counts.' }[which];
  const row = (l) => {
    let side = '';
    if (which === 'later') side = `<span class="ld-row-d">Back ${esc(dayName(l.dec.until))}</span><a class="btn ld-btn" href="#/leads/l/${encodeURIComponent(l.id)}">Decide now</a>`;
    if (which === 'passed') side = `<span class="ld-row-why">${whyShown(l.dec)}</span><button class="btn ghost ld-btn" data-act="ldWhyEdit" data-id="${l.id}">${icon('pen', 'sm')}Edit why</button><button class="btn ld-btn" data-act="ldBack" data-id="${l.id}">${icon('undo', 'sm')}Back to decide</button>`;
    if (which === 'already') side = `<span class="ld-row-d">${l.there.same ? `Applied ${dshort(l.there.same.date)} · ${esc((IC.STATUS_LABEL || {})[l.there.same.status] || l.there.same.status)}` : ''}</span>${l.there.same ? `<a class="btn ld-btn" href="#/apps/${l.there.same.id}">Open the application</a>` : ''}`;
    const hay = esc([l.company, l.title, l.location, l.dec && l.dec.reason, l.dec && l.dec.note].filter(Boolean).join(' ').toLowerCase());
    const hide = which === 'passed' && U.find && !hay.includes(U.find.toLowerCase());
    if (which === 'passed' && U.whyEdit === l.id) return `<li class="ld-li" data-t="${hay}"><a class="ld-li-main" href="#/leads/l/${encodeURIComponent(l.id)}"><b>${esc(l.company)}</b><span>${esc(l.title)}</span></a>${whyEditor(C, l)}</li>`;
    return `<li class="ld-li" data-t="${hay}"${hide ? ' hidden' : ''}><a class="ld-li-main" href="#/leads/l/${encodeURIComponent(l.id)}"><b>${esc(l.company)}</b><span>${esc(l.title)}</span><span class="ld-li-m">${esc(l.location || 'Place not stated')} · ${esc(modeWord(l))}</span></a><div class="ld-li-side">${side}${applyBtn(l, false)}</div></li>`;
  };
  const find = which === 'passed' && L.length ? `<label class="ld-find">${icon('search', 'sm')}<input class="input" type="search" aria-label="Find in Not for me" data-input="ldFind" value="${esc(U.find)}" placeholder="Find by company, role, reason or your words"></label>` : '';
  return shell(C, which, `<p class="ld-intro">${intro}</p>${find}${L.length ? `<ul class="ld-list">${L.map(row).join('')}</ul>` : `<div class="ld-empty ld-empty-sm"><p>None.</p></div>`}`, T);
}
IC.change.ldFind = (el) => { U.find = el.value; const v = el.value.trim().toLowerCase(); document.querySelectorAll('.ld-list .ld-li').forEach((li) => { li.hidden = !!v && !(li.dataset.t || '').includes(v); }); };
ACT.ldBack = async (el) => { await IC.leads.decide(el.dataset.id, { state: 'new', reason: null, note: '' }); await U.reload(); IC.toast('Back in “To decide”', () => U.undo()); IC.rerender(); };

/* ------------------------------------------------------------------ what the search learns */
function learnView(C) {
  const rules = U.rules || [];
  const counts = M.reasonCounts(C.B.passed);
  const out = M.outcomes(C.D, C.B, C.P);
  const sent = Object.values(out.lanes).reduce((s, v) => s + v.sent, 0);
  const table = (T, head) => `<div class="ld-tablewrap"><table class="ld-table"><caption>${head}</caption><thead><tr><th scope="col">${head.split(' ').pop() === 'role' ? 'Kind of role' : 'Source'}</th><th scope="col">Found</th><th scope="col">Chosen</th><th scope="col">Sent</th><th scope="col">Interview</th><th scope="col">Rejected</th></tr></thead><tbody>${Object.entries(T).map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${v.found}</td><td>${v.chosen}</td><td>${v.sent}</td><td>${v.interview}</td><td>${v.rejected}</td></tr>`).join('')}</tbody></table></div>`;
  const ruleFor = (r) => rules.find((x) => x.from === r);
  const text = M.codexText(rules, counts, out, C.S);
  IC.after(() => restore());
  return shell(C, 'learn', `<div class="ld-learn">
    <section class="ld-sec"><h2 class="ld-h2">Why you said “Not for me”</h2>
      ${counts.length ? `<ul class="ld-reasons">${counts.map(([r, ls]) => `<li><div class="ld-reason-h"><b class="ld-reason">${esc(r)}</b><span class="ld-n">${ls.length}</span>${r !== 'no reason given' ? ruleFor(r) ? '<span class="ld-ok">Rule made</span>' : `<button class="btn ld-btn" data-act="ldRule" data-r="${esc(r)}">Make it a rule</button>` : ''}</div><span class="ld-reason-l">${ls.map((l) => `<a href="#/leads/l/${encodeURIComponent(l.id)}">${esc(l.company)}, ${esc(l.title)}</a>${l.dec.note ? ` <span class="faint">“${esc(l.dec.note)}”</span>` : ''}`).join(' · ')}</span></li>`).join('')}</ul>` : '<p class="faint">Nothing yet. When you say Not for me with a reason, it is counted here.</p>'}
    </section>
    <section class="ld-sec"><h2 class="ld-h2">Your rules for the search</h2><p class="faint">Only you make rules. The search follows them next time.</p>
      ${rules.length ? `<ul class="ld-rules">${rules.map((r) => `<li><input class="input ld-rule-in" data-change="ldRuleText" data-id="${r.id}" value="${esc(r.text)}" aria-label="Rule"><button class="btn ghost ld-btn" data-act="ldRuleDel" data-id="${r.id}">${icon('trash', 'sm')}Delete</button></li>`).join('')}</ul>` : '<p class="ld-none">No rules yet.</p>'}
      <button class="btn ld-btn" data-act="ldRule" data-r="other">${icon('plus', 'sm')}Write a rule</button>
    </section>
    <section class="ld-sec"><h2 class="ld-h2">What happened next</h2>
      ${sent < 10 ? `<p class="ld-note">${icon('learn')}<span><b>${sent} sent so far.</b> Too few to compare: only counts, no percentages, until 10 are sent.</span></p>` : ''}
      ${table(out.lanes, 'By kind of role')}${table(out.sources, 'By source')}
    </section>
    <section class="ld-sec"><div class="ld-reason-h"><h2 class="ld-h2">What Codex will read next time</h2><button class="btn primary ld-btn" data-act="ldCopy" data-v="${esc(text)}">${icon('copy', 'sm')}Copy</button></div>
      <pre class="ld-codex" data-pane="codex" tabindex="0">${esc(text)}</pre>
    </section></div>`, 'What the search learns');
}
const saveRules = async (r) => { U.rules = await IC.leads.rules(r); IC.rerender(); };
ACT.ldRule = async (el) => { const r = el.dataset.r; const rules = (U.rules || []).slice(); rules.push({ id: 'r' + Date.now(), text: M.RULE_TEXT[r] || 'Write your rule', from: r === 'other' ? null : r, at: M.iso(M.today()) }); await saveRules(rules); setTimeout(() => { const ins = document.querySelectorAll('.ld-rule-in'); const last = ins[ins.length - 1]; last && (last.focus(), last.select()); }, 0); IC.toast('Rule added: edit the words if you like'); };
ACT.ldRuleDel = async (el) => { await saveRules((U.rules || []).filter((x) => x.id !== el.dataset.id)); IC.toast('Rule deleted'); };
IC.change.ldRuleText = async (el) => { await saveRules((U.rules || []).map((x) => (x.id === el.dataset.id ? { ...x, text: el.value.trim() || x.text } : x))); };
const reloadRules = U.reload; U.reload = async () => { await reloadRules(); U.rules = await IC.leads.rules(); if (!U.known && U.D) U.known = new Set(U.D.leads.map((l) => l.id)); };
const reloadLinks = U.reload; U.reload = async () => { await reloadLinks(); if (IC.cvLink) await IC.cvLink.load(); };
U.reload().then(again);

/* ------------------------------------------------------------------ Apply → "Did you send it?" when the user comes back */
document.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('[data-apply]'); if (!a) return; IC.store.set('ldAsk', { id: a.dataset.apply, at: Date.now() }); });
const comeBack = () => { if (document.visibilityState !== 'visible') return; const q = IC.store.get('ldAsk', null); if (!q || Date.now() - q.at < 1500 || document.getElementById('ld-ask')) return; askSent(q.id); };
document.addEventListener('visibilitychange', comeBack); window.addEventListener('focus', comeBack);
U.askSent = (id) => askSent(id);
function askSent(id) {
  const l = byId(id); const sd = U.D && U.D.decisions && U.D.decisions[id]; if (!l || (sd && sd.appId && (IC.leads.progressAll()[sd.appId] || {}).sent)) { IC.store.set('ldAsk', null); return; }
  const sc = document.createElement('div'); sc.className = 'scrim ld-scrim'; sc.id = 'ld-ask';
  sc.innerHTML = `<div class="ld-dlg" role="dialog" aria-modal="true" aria-labelledby="ld-ask-h"><h2 id="ld-ask-h">Did you send it?</h2><p><b>${esc(l.company)}</b> · ${esc(l.title)}</p>
    <div class="ld-bar-end"><button class="btn ld-btn ld-yes ld-ask-b" data-v="yes">${icon('yes')}Yes, I sent it</button><button class="btn ld-btn ld-ask-b" data-v="no">Not yet</button></div>
    <p class="faint">Yes puts today's date in its history and moves it to Applications as Applied. The app never sends anything.</p></div>`;
  document.body.appendChild(sc);
  const done = async (v) => { sc.remove(); IC.store.set('ldAsk', null); if (v === 'yes') await sentFromApply(id); else IC.toast('Kept as it was: not sent'); };
  sc.querySelectorAll('.ld-ask-b').forEach((b) => (b.onclick = () => done(b.dataset.v)));
  sc.addEventListener('keydown', (e) => { if (e.key === 'Escape') done('no'); });
  sc.querySelector('.ld-ask-b').focus();
}
/* Yes after Apply: a job in the plan is recorded as sent now; a lead not chosen yet becomes Yes + sent (the application exists once the analysis is done). */
async function sentFromApply(id) {
  const C = ctx(); const l = [...C.B.decide, ...C.B.later, ...C.B.picked, ...C.B.passed, ...C.B.already].find((x) => x.id === id);
  if (!l) return;
  if (l.there && l.there.same) { IC.toast('Already in Applications'); return; }
  const today = M.iso(M.today());
  const rec = { channel: 'Apply link', files: [], answers: '' };
  if (l.dec && l.dec.state === 'picked' && l.dec.analysis === 'done' && !String(l.dec.appId).startsWith('pending-')) { await IC.leads.sent(l.dec.appId, rec); IC.toast(`Sent · ${l.company} recorded: application, brief, to-do and next step updated`, () => IC.leads.unsend(l.dec.appId)); }
  else if (l.dec && l.dec.state === 'picked') { await IC.leads.patch(id, { pendingSent: today }); IC.toast(`Sent · ${l.company} goes to Applications as Applied when the analysis is done`); }
  else { await IC.leads.decide(id, { state: 'picked', planFor: today, analysis: 'running', pendingSent: today, reason: null, note: '' }); IC.toast(`Sent · ${l.company} goes to Applications as Applied when the analysis is done`, () => U.undo()); analyse(id); }
  await U.reload(); IC.rerender();
}

/* ------------------------------------------------------------------ new leads arrive by themselves while the page is open */
U.known = null;
async function poll() {
  if (!U.loaded || document.visibilityState !== 'visible') return;
  let D; try { D = await IC.leads.list(); } catch { return; }
  const ids = D.leads.map((l) => l.id);
  if (!U.known) { U.known = new Set(ids); return; }
  const add = ids.filter((id) => !U.known.has(id)); ids.forEach((id) => U.known.add(id));
  const pk = IC.leads.progressKey ? IC.leads.progressKey() : ''; const moved = pk !== U.pk; U.pk = pk; // port: a CV or a letter that appears in the folder moves its step by itself
  if (!add.length && !moved && JSON.stringify(D.runs) === JSON.stringify(U.D.runs) && D.errors.length === U.D.errors.length) return;
  add.forEach((id) => U.fresh.add(id)); U.D = D; U.rules = await IC.leads.rules();
  await IC.released(); // 01/12: never redraw between the press and the release of a click
  const busy = U.picker || document.querySelector('.scrim') || ['input', 'textarea', 'select'].includes((document.activeElement?.tagName || '').toLowerCase());
  if (!busy && IC.route && ['leads', 'today'].includes(IC.route.name)) IC.rerender();
  if (add.length) { const live = document.getElementById('ld-live'); if (live) live.textContent = `${add.length} new lead${add.length > 1 ? 's' : ''} arrived`; }
}
setInterval(poll, IC.leads.pollMs || 60000); window.addEventListener('focus', poll);
ACT.ldFresh = () => { const C = ctx(); const f = C.B.decide.find((l) => U.fresh.has(l.id)); if (f) location.hash = '#/leads/l/' + encodeURIComponent(f.id); };

/* ------------------------------------------------------------------ Today strip */
IC.leadsStrip = () => {
  if (!U.loaded || !IC.data) return '';
  const C = ctx(); const d = C.day; const first = d.due[0];
  const n = first ? M.next(first.l, first.p) : null;
  return `<section class="ld-strip" aria-label="Leads and today's sending">
    <a class="ld-strip-i" href="#/leads">${icon('inbox')}<span><b class="ld-strip-n">${C.B.decide.length}</b> lead${C.B.decide.length === 1 ? '' : 's'} to decide${freshN(C.B.decide) ? ` <span class="ld-newnote">${freshN(C.B.decide)} new</span>` : ''}</span></a>
    <a class="ld-strip-i" href="#/leads/plan">${icon('send')}<span><b class="ld-strip-n">${d.weekend ? 0 : Math.max(0, d.target - d.sentToday.length)}</b> to send today${d.done ? ' · done' : ''}</span></a>
    ${n && !d.weekend ? `<a class="ld-strip-i ld-strip-next" href="${n.href || '#/leads/plan'}"><span class="ld-strip-k">Next</span><span><b>${esc(first.l.company)}</b> · ${esc(n.label)}</span>${icon('right')}</a>` : `<span class="ld-strip-i ld-strip-next faint">${d.weekend ? 'Weekend: nothing planned' : C.B.decide.length ? 'Say Yes to a lead to plan the day' : 'Nothing planned'}</span>`}
  </section>`;
};
})();
