/* Today (home), Applications (list · detail · pipeline), Practice hub (phone). */
'use strict';
(() => {
const { esc, icon, store } = IC;
const V = IC.views, ACT = IC.act;

IC.STAGES = [
  { id: 'draft', label: 'To send', color: 'var(--ink-3)' },
  { id: 'applied', label: 'Applied', color: 'var(--inference)' },
  { id: 'contact', label: 'In touch', color: '#7A4CB0' },
  { id: 'interview', label: 'Interview', color: 'var(--live)' },
  { id: 'offer', label: 'Offer', color: 'var(--fact)' },
];
const CLOSED = [{ id: 'rejected', label: 'Rejected' }, { id: 'closed', label: 'Closed' }];
const STATUS_LABEL = { draft: 'To send', applied: 'Applied', contact: 'In touch', interview: 'Interview', offer: 'Offer', rejected: 'Rejected', closed: 'Closed' };
IC.STATUS_LABEL = STATUS_LABEL;
const statusPill = (s) => `<span class="status ${s}">${STATUS_LABEL[s] || s}</span>`;
IC.statusPill = statusPill;

/* Furthest stage an application reached: drives the funnel. */
const RANK = { draft: 0, applied: 1, contact: 2, interview: 3, offer: 4 };
const reached = (a) => {
  if (RANK[a.status] !== undefined) return RANK[a.status];
  if (a.interviewed) return 3;
  return 1; // rejected / closed after applying
};
const lastActivity = (a) => (a.history || []).map((h) => IC.parseDate(h.date)).filter(Boolean).sort((x, y) => y - x)[0] || IC.parseDate(a.date);
const quietDays = (a) => { const d = lastActivity(a); return d ? IC.daysBetween(d, IC.today()) : 0; };
const STALL_DAYS = 10;

function funnel(apps, compact) {
  const counts = IC.STAGES.map((s, i) => apps.filter((a) => reached(a) >= i && a.status !== 'draft' ? true : a.status === 'draft' && i === 0).length);
  // "To send" counts only drafts; later steps count everything that reached them.
  counts[0] = apps.filter((a) => a.status === 'draft').length;
  const sent = apps.filter((a) => a.status !== 'draft').length;
  const steps = IC.STAGES.map((s, i) => {
    const n = counts[i];
    const base = i <= 1 ? sent : counts[i - 1];
    const conv = i >= 2 ? (base ? `${IC.pct(n, base)}% of ${IC.STAGES[i - 1].label.toLowerCase()}` : '—') : i === 1 ? 'sent' : 'drafts';
    const max = Math.max(1, sent, counts[0]);
    return `<a class="funnel-step" href="#/apps?view=board"><span class="lbl">${s.label}</span><span class="n">${n}</span><span class="funnel-bar"><i style="width:${(n / max) * 100}%;background:${s.color}"></i></span>${compact ? '' : `<span class="conv">${conv}</span>`}</a>`;
  });
  return `<div class="funnel" aria-label="Pipeline funnel">${steps.join('')}</div>`;
}
IC.funnel = funnel;

/* ============================================================== TODAY */
V.today = () => {
  IC.title('Today');
  const t = IC.today();
  const apps = IC.apps();
  // The hero shows the most recent pack that is still open; a closed process only if none is open.
  const p = IC.data.interviews.find((x) => IC.interviewState(x).kind !== 'closed') || IC.data.interviews[0];
  const st = IC.interviewState(p);
  const rd = IC.readiness(p.id);
  const app = apps.find((a) => a.interviewId === p.id);
  const qs = IC.questions(p.id);
  const toStudy = qs.filter((q) => IC.studyStatus(p.id, q.id) !== 'mastered');
  const toConfirm = apps.filter((a) => a.statusToConfirm);
  const nexts = apps.filter((a) => a.nextStep && !['rejected', 'closed'].includes(a.status)).sort((a, b) => (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0));
  const quiet = apps.filter((a) => ['applied', 'contact'].includes(a.status) && quietDays(a) >= STALL_DAYS);
  const ticks = store.get('ticks', {})[p.id] || [];
  const open = (p.toVerify || []).filter((v) => !ticks.includes(v.id));
  const hist = store.get('apt', []);

  // ---- hero: the next interview, or the debrief that is due
  let hero;
  const head = `<span class="overline">${st.kind === 'upcoming' || st.kind === 'today' ? 'Next interview' : st.kind === 'debrief' ? 'Last interview · debrief due' : st.kind === 'closed' ? 'Last interview · process closed' : 'Interview in progress'}</span>
    <div class="hero-company">${esc(p.company)}</div>
    <div class="muted">${esc(p.role)} · ${esc(p.stage)} · ${esc(p.format || '')}</div>`;
  if (st.kind === 'upcoming' || st.kind === 'today') {
    hero = `<section class="hero"><div>${head}
      <div class="countdown"><span class="big">${st.kind === 'today' ? 'Today' : st.n}</span><span class="muted">${st.kind === 'today' ? 'Good luck. Everything you need is one tap away.' : `day${st.n === 1 ? '' : 's'} to go · ${IC.fmtDate(p.date)}`}</span></div>
      <div class="hero-actions"><a class="btn live lg" href="#/live/${p.id}"><span class="live-dot"></span>Go live</a><a class="btn lg" href="#/study/${p.id}">${icon('cards')}Study ${toStudy.length} answer${toStudy.length === 1 ? '' : 's'}</a><a class="btn ghost lg" href="#/i/${p.id}">Open prep ${icon('right', 'sm')}</a></div>
    </div>${readyBlock(p, rd)}</section>`;
  } else if (st.kind === 'debrief') {
    hero = `<section class="hero needs"><div>${head}
      <div class="countdown"><span class="big">${-st.n}d</span><span class="muted">since the call on ${IC.fmtDate(p.date)}. Log it while you remember: questions asked, how it went, next step.</span></div>
      <div class="hero-actions"><a class="btn primary lg" href="#/debrief/${p.id}">${icon('pen')}Debrief in 3 minutes</a><a class="btn ghost lg" href="#/i/${p.id}">Open prep ${icon('right', 'sm')}</a></div>
    </div><div class="stack s3"><span class="overline">Next step on file</span><p style="font-size:var(--fs-17)">${esc(app?.nextStep || '—')}</p></div></section>`;
  } else if (st.kind === 'closed' && IC.updatesHero) {
    hero = IC.updatesHero(); // no interview coming up: latest updates across the job search (27/11/2026)
  } else if (st.kind === 'closed') {
    hero = `<section class="hero"><div>${head}
      <div class="countdown"><span class="big">${icon('check', 'lg')}</span><span class="muted">${esc(p.stage)} on ${IC.fmtDate(p.date)}. The prep stays here: answers, company and go-to-market are ready to reuse.</span></div>
      <div class="hero-actions"><a class="btn lg" href="#/apps/${app ? app.id : ''}">Open the application</a><a class="btn ghost lg" href="#/i/${p.id}">Open prep ${icon('right', 'sm')}</a></div>
    </div><div class="stack s3"><span class="overline">Next step</span><p style="font-size:var(--fs-17)">${esc(app?.nextStep || '—')}</p></div></section>`;
  } else {
    const log = st.logs[st.logs.length - 1];
    hero = `<section class="hero"><div>${head}
      <div class="countdown"><span class="big">${icon('check', 'lg')}</span><span class="muted">${esc(p.stage)} logged ${IC.fmtDate(log.date)} · felt “${esc(log.mood || '—')}”.</span></div>
      <div class="hero-actions"><a class="btn lg" href="#/i/${p.id}/log">See the log</a><a class="btn ghost lg" href="#/i/${p.id}">Open prep ${icon('right', 'sm')}</a></div>
    </div><div class="stack s3"><span class="overline">Next step</span><p style="font-size:var(--fs-17)">${esc(log.nextStep || app?.nextStep || '—')}</p></div></section>`;
  }

  const taskList = nexts.length ? nexts.map((a) => `<div class="task"><span class="ws-avatar" style="background:${IC.colorFor(a.company)}">${IC.initials(a.company)}</span><div class="task-main"><div class="row between"><a class="task-title" href="#/apps/${a.id}" style="color:var(--ink);text-decoration:none">${esc(a.company)}</a>${statusPill(a.status)}</div><p class="task-text">${esc(a.nextStep)}</p></div></div>`).join('') : `<div class="empty">${icon('check')}<b>No next steps on file</b></div>`;

  const practice = (() => {
    const by = {}; hist.forEach((h) => { (by[h.test] = by[h.test] || []).push(h); });
    const tried = Object.keys(by);
    const untried = IC.APT_TESTS ? IC.APT_TESTS.filter((x) => !tried.includes(x.id)) : [];
    if (untried.length) return { title: untried[0].name, text: `Not tried yet. ${Math.round(untried[0].secs / 60)} minutes.`, href: `#/aptitude?run=${untried[0].id}` };
    const weakest = IC.aptWeakest();
    return weakest ? { title: weakest.name, text: `Your weakest format: best ${weakest.best}%.`, href: `#/aptitude?run=${weakest.id}` } : null;
  })();

  return IC.topbar(`<b>Today</b>`, `<a class="btn sm hide-sm" href="#/cv/new">${icon('plus', 'sm')}Application</a>`) + `<div class="page">
    <div class="page-head" style="margin-bottom:var(--s-5)"><div><div class="greet">Good ${new Date().getHours() < 13 ? 'morning' : new Date().getHours() < 19 ? 'afternoon' : 'evening'}, ${esc(IC.profile().firstName || '')}</div><div class="greet-sub">${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][t.getDay()]} ${IC.fmtDate(t)}${store.get('clock', '') ? ' <span class="truth assumption">prototype clock</span>' : ''}</div></div></div>
    ${hero}
    ${IC.leadsStrip ? IC.leadsStrip() : ''}
    ${IC.dashStrip ? `<div style="margin-top:var(--s-4)">${IC.dashStrip()}</div>` : ''}
    <div class="grid g-main" style="margin-top:var(--s-5)">
      <section class="card"><div class="card-head"><h2 class="card-title">Next steps</h2><a class="btn sm ghost" href="#/apps">All applications ${icon('right', 'sm')}</a></div>${taskList}</section>
      <div class="stack">
        <section class="card"><div class="card-head"><h2 class="card-title">Statuses to confirm</h2><span class="num faint">${toConfirm.length}</span></div>
          ${toConfirm.length ? toConfirm.map((a) => `<a class="task" href="#/apps/${a.id}">${esc(a.company)}</a>`).join('') : `<p class="muted" style="font-size:var(--fs-14)">${icon('check', 'sm')} All statuses confirmed. Rebuilt statuses show a <span class="confirm-flag">?</span> until you confirm them.</p>`}
        </section>
        <section class="card"><div class="card-head"><h2 class="card-title">Gone quiet</h2><span class="faint" style="font-size:var(--fs-12)">no news for ${STALL_DAYS}+ days</span></div>
          ${quiet.length ? quiet.map((a) => `<div class="task"><div class="task-main"><a class="task-title" href="#/apps/${a.id}">${esc(a.company)}</a><p class="stall">${icon('clock', 'sm')} ${quietDays(a)} days</p></div></div>`).join('') : `<p class="muted" style="font-size:var(--fs-14)">Nothing stalled. Every active application moved in the last ${STALL_DAYS} days.</p>`}
        </section>
      </div>
    </div>
    <div class="grid g3" style="margin-top:var(--s-4)">
      ${st.kind === 'closed' ? '' : `<section class="card"><div class="card-head"><h2 class="card-title">To study · ${esc(p.company)}</h2><a class="btn sm ghost" href="#/study/${p.id}">Study</a></div>
        ${toStudy.length ? `<div class="stack s2">${toStudy.map((q) => `<a href="#/study/${p.id}?q=${q.id}" class="row" style="text-decoration:none;color:var(--ink);font-size:var(--fs-14);flex-wrap:nowrap"><span class="study-dot ${IC.studyStatus(p.id, q.id)}"></span><span>${esc(q.topic)}</span><span class="faint num" style="margin-left:auto">${esc(q.minutes || '')}</span></a>`).join('')}</div>` : `<div class="empty">${icon('check')}<b>All answers mastered</b></div>`}
      </section>
      <section class="card"><div class="card-head"><h2 class="card-title">Open points · ${esc(p.company)}</h2><span class="num faint">${open.length}</span></div>
        ${open.slice(0, 3).map((v) => `<p class="row" style="flex-wrap:nowrap;align-items:flex-start;font-size:var(--fs-14);margin-bottom:8px">${IC.truth('to verify')}<span>${esc(v.text.split(/[.:]/)[0])}</span></p>`).join('')}
        <a class="btn sm" href="#/i/${p.id}/open">Close open points</a>
      </section>`}
      <section class="card"><div class="card-head"><h2 class="card-title">Practice</h2><a class="btn sm ghost" href="#/aptitude">Aptitude</a></div>
        ${practice ? `<p class="overline">Suggested next</p><p style="font:500 var(--fs-20)/1.2 var(--font-display);margin:6px 0 4px">${esc(practice.title)}</p><p class="muted" style="font-size:var(--fs-14)">${esc(practice.text)}</p><a class="btn sm primary" style="margin-top:12px" href="${practice.href}">Start</a>` : ''}
      </section>
    </div>
    <section class="card" style="margin-top:var(--s-4)"><div class="card-head"><h2 class="card-title">Pipeline</h2><a class="btn sm ghost" href="#/apps?view=board">Board ${icon('right', 'sm')}</a></div>${funnel(apps)}
      <p class="faint" style="font-size:var(--fs-12);margin-top:10px">All ${apps.length} applications. Conversion counts every application that reached a stage, rejected ones included.</p></section>
  </div>`;
};

function readyBlock(p, rd) {
  return `<div class="stack s3"><div class="ready">${IC.ring(rd)}<div><div class="overline">Readiness</div><div class="ready-label" style="color:${rd.color}">${rd.level}</div></div></div>
    <div class="ready-rows">${rd.rows.map((r) => `<a class="ready-row" href="${r.go}" style="text-decoration:none;color:var(--ink-2)"><span>${r.label}</span><span class="num">${r.shown}</span><span class="bar"><i style="width:${r.of ? (r.have / r.of) * 100 : 100}%"></i></span></a>`).join('')}</div></div>`;
}
IC.readyBlock = readyBlock;

/* ============================================================== APPLICATIONS */
const FILTERS = [
  { id: 'active', label: 'Active', f: (a) => !['rejected', 'closed'].includes(a.status) },
  { id: 'confirm', label: 'To confirm', f: (a) => a.statusToConfirm },
  ...IC.STAGES.map((s) => ({ id: s.id, label: s.label, f: (a) => a.status === s.id })),
  ...CLOSED.map((s) => ({ id: s.id, label: s.label, f: (a) => a.status === s.id })),
  { id: 'all', label: 'All', f: () => true },
];

V.apps = (r) => {
  IC.title('Applications');
  const apps = IC.apps();
  // Journey opens only from its own link (sidebar or the switch); «Applications» shows the remembered List or Pipeline.
  const view = r.q.view || (store.get('appsView', 'list') === 'journey' ? 'list' : store.get('appsView', 'list'));
  const filter = r.q.f || store.get('appsFilter', 'active');
  const q = (r.q.q || '').toLowerCase();
  const id = r.parts[1];
  const fl = FILTERS.find((x) => x.id === filter) || FILTERS[0];
  const list = apps.filter(fl.f).filter((a) => !q || [a.company, a.role, a.location, (a.keywords || []).join(' ')].join(' ').toLowerCase().includes(q)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const sel = apps.find((a) => a.id === id);
  const reachedInterview = apps.filter((a) => reached(a) >= 3).length;
  const sent = apps.filter((a) => a.status !== 'draft').length;

  const kpis = `<div class="kpis">
    <div class="kpi"><div class="v">${apps.length}</div><div class="l">applications</div></div>
    <div class="kpi"><div class="v">${apps.filter(FILTERS[0].f).length}</div><div class="l">active</div></div>
    <div class="kpi"><div class="v">${reachedInterview}<span class="faint" style="font-size:var(--fs-15)"> · ${IC.pct(reachedInterview, sent)}%</span></div><div class="l">reached an interview</div></div>
    ${(() => { const R = IC.journey && IC.journey.ratioModel ? IC.journey.ratioModel(window.DASH.model(apps)) : null; const B = R && R.basis; return B && B.per ? `<a class="kpi" href="#/apps?view=journey" title="Applications sent at least 14 days ago, ${B.label}: ${B.k} interviews from ${B.n} CVs"><div class="v">1 / ${Math.round(B.per * 10) / 10}</div><div class="l">interview per CVs sent</div></a>` : `<div class="kpi"><div class="v">${apps.filter((a) => a.status === 'draft').length}</div><div class="l">to send</div></div>`; })()}
    <div class="kpi" ${apps.some((a) => a.statusToConfirm) ? '' : 'style="opacity:.7"'}><div class="v">${apps.filter((a) => a.statusToConfirm).length}</div><div class="l">status to confirm</div></div>
  </div>`;

  const head = `<div class="page-head"><div><h1 class="page-title">Applications</h1><p class="page-sub">Every application, its analysis and the next step. Claude Code writes the same files.</p></div>
    <div class="row"><div class="seg" role="group" aria-label="View"><button data-act="appsView" data-v="list" aria-pressed="${view === 'list'}">${icon('list', 'sm')}List</button><button data-act="appsView" data-v="board" aria-pressed="${view === 'board'}">${icon('kanban', 'sm')}Pipeline</button><button data-act="appsView" data-v="journey" aria-pressed="${view === 'journey'}">${icon('sparkle', 'sm')}Journey</button></div></div></div>`;

  // Journey dashboard (Claude Design, 27/11/2026). Not when an application is open: its links go to #/apps/<id>.
  if (view === 'journey' && !id) return IC.topbar(`<a href="#/apps?view=list">Applications</a><span>/</span><b>Journey</b>`) + `<div class="page wide">${head}${IC.views.journey(r)}</div>`;
  if (view === 'board') return IC.topbar(`<b>Applications</b>`) + `<div class="page wide">${head}${kpis}<section class="card" style="margin-bottom:var(--s-4)">${funnel(apps)}</section>${board(apps)}</div>`;

  const chips = `<div class="chips scroll" role="group" aria-label="Filter by status">${FILTERS.map((x) => { const n = apps.filter(x.f).length; return `<button class="chip" data-act="appsFilter" data-v="${x.id}" aria-pressed="${x.id === fl.id}">${x.label} <span class="n">${n}</span></button>`; }).join('')}</div>`;
  const items = list.length ? list.map((a) => `<a class="list-item" href="#/apps/${a.id}${r.q.f ? '?f=' + r.q.f : ''}" ${a.id === id ? 'aria-current="true"' : ''}>
      <span class="li-title"><span>${esc(a.company)}</span>${a.statusToConfirm ? '<span class="confirm-flag" title="Status rebuilt from files: confirm it">?</span>' : ''}</span>${statusPill(a.status)}
      <span class="li-sub">${esc(a.role)}</span>
      <span class="li-meta">${a.tier ? `<span class="tier">${esc(a.tier)}-TIER</span>` : ''}<span class="num">${IC.fmtDate(a.date, false)}</span></span>
    </a>`).join('') : `<div class="empty" style="margin:12px">${icon('search')}<b>No applications match</b><span>Change the filter or the search.</span></div>`;

  return IC.topbar(sel ? `<a href="#/apps" class="row">${icon('back', 'sm')}Applications</a><span>/</span><b>${esc(sel.company)}</b>` : `<b>Applications</b>`) + `<div class="page wide">${head}${sel ? '' : kpis}
    <div class="toolbar"><div class="input-wrap" style="flex:1;min-width:220px;max-width:420px">${icon('search')}<input class="input" placeholder="Search company, role, keywords…" value="${esc(r.q.q || '')}" data-input="appsSearch" aria-label="Search applications"></div>${chips}</div>
    <div class="split ${sel ? 'has-detail' : ''}"><div class="list-pane"><div class="list">${items}</div></div>
    <div class="detail-pane">${sel ? detail(sel) : `<div class="card flat empty" style="min-height:420px">${icon('briefcase')}<b>Pick an application</b><span>Its next step, analysis, files and history open here.</span></div>`}</div></div>
  </div>`;
};

function board(apps) {
  const cols = [...IC.STAGES, ...CLOSED];
  return `<div class="board">${cols.map((c) => {
    const items = apps.filter((a) => a.status === c.id);
    return `<section class="col" aria-label="${c.label}"><div class="col-head"><b>${c.label}</b><span class="num faint">${items.length}</span></div>
      ${items.map((a) => { const qd = quietDays(a); const stalled = ['applied', 'contact'].includes(a.status) && qd >= STALL_DAYS; return `<a class="bcard" href="#/apps/${a.id}?view=list"><b>${esc(a.company)}</b><span class="r">${esc(a.role)}</span><span class="row">${a.tier ? `<span class="tier">${esc(a.tier)}</span>` : ''}${a.match ? `<span class="match"><span class="match-bar"><i style="width:${a.match}%"></i></span>${a.match}</span>` : ''}<span class="num faint" style="font-size:var(--fs-12);margin-left:auto">${IC.fmtDate(a.date, false)}</span></span>${stalled ? `<span class="stall">${icon('clock', 'sm')}quiet ${qd} days</span>` : ''}</a>`; }).join('') || '<p class="faint" style="font-size:var(--fs-13);padding:4px">Empty</p>'}
    </section>`;
  }).join('')}</div>`;
}

function detail(a) {
  const hasAnalysis = (a.strengths || []).length || (a.gaps || []).length || a.positioning;
  const tab = IC.route.q.tab || (hasAnalysis ? 'analysis' : 'history');
  const tabs = [['analysis', 'Analysis'], ['jd', 'Job description'], ['files', 'Files', IC.filesFor(a).length], ['history', 'History', a.history.length], ['outreach', 'Outreach', (a.contacts || []).length], ['notes', 'Notes']];
  const T = (id) => `#/apps/${a.id}?tab=${id}`;
  const body = {
    analysis: () => {
      const s = a.strengths || [], g = a.gaps || [];
      if (!s.length && !g.length && !a.positioning) return `<div class="empty">${icon('file')}<b>No analysis yet</b><span>Claude Code adds strengths, gaps, keywords and positioning when it tailors the CV.</span></div>`;
      return `<div class="stack s6">
        ${a.positioning ? `<div><div class="overline" style="margin-bottom:6px">Positioning</div><p style="font:500 var(--fs-20)/1.35 var(--font-display)">${esc(a.positioning)}</p></div>` : ''}
        <div class="grid g2"><div><div class="overline" style="margin-bottom:8px;color:var(--fact)">What matches · ${s.length}</div><ul class="bullets plus">${s.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>
        <div><div class="overline" style="margin-bottom:8px;color:var(--verify)">Gaps to bridge · ${g.length}</div><ul class="bullets minus">${g.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div></div>
        ${a.keywords?.length ? `<div><div class="overline" style="margin-bottom:8px">ATS keywords · ${a.keywords.length}</div><div class="kw">${a.keywords.map((k) => `<span>${esc(k)}</span>`).join('')}</div></div>` : ''}
        ${a.angle ? `<div><div class="overline" style="margin-bottom:6px">Angle</div><p class="muted">${esc(a.angle)}</p></div>` : ''}
      </div>`;
    },
    jd: () => (IC.cv && IC.cv.appTab && IC.cv.appTab(a)) || (a.jd ? IC.md(a.jd) : `<div class="empty">${icon('file')}<b>No job description on file</b><span>Claude Code saves it as <span class="mono">content/_applications/${esc(a.id)}.jd.md</span>.</span></div>`), // analysed view: cv-creation.js (28/11/2026)
    files: () => { const fl = IC.filesFor(a); return `<div class="stack s3"><p class="muted" style="font-size:var(--fs-14)">Files in <span class="mono">CV &amp; Cover Letter/</span> whose name contains ${(a.fileMatch || []).map((f) => `<span class="mono">${esc(f)}</span>`).join(', ') || '—'}. Newest first.</p>${fl.length ? `<ul class="file-list">${fl.map((f) => `<li><a href="/cv-files/${encodeURIComponent(f.name)}" target="_blank" rel="noopener">${icon('file', 'sm')}<span class="fl-name">${esc(f.name)}</span><span class="fl-date mono">${IC.fmtDate(f.modified.slice(0, 10))}</span></a></li>`).join('')}</ul>` : `<div class="empty">${icon('file')}<span>No file matches yet.</span></div>`}</div>`; },
    history: () => `<ol class="timeline">${a.history.slice().reverse().map((h) => `<li class="${h.local ? 'local' : ''}"><div class="when">${h.date ? IC.fmtDate(h.date) : 'date not known'}${h.local ? ' · logged here' : ''}</div><div style="font-size:var(--fs-14)">${esc(h.event).replace(/(€\s?\d[\d.,]*\s?K?)/g, (m) => IC.money(m))}</div></li>`).join('')}</ol>`,
    outreach: () => IC.outreachTab(a),
    notes: () => `<div class="empty">${icon('lock')}<span>${esc(a.notes || 'No notes')}</span></div>`,
  };
  const pack = a.interviewId && IC.pack(a.interviewId);
  return `<article class="card detail">
    <div class="detail-head"><div style="min-width:0"><div class="overline" style="color:var(--accent)">${esc(a.location || '')}</div><h2 class="detail-company">${esc(a.company)}</h2><p class="detail-role">${esc(a.role)}</p></div>
      <div class="stack s2" style="align-items:flex-end"><label class="sr" for="st">Status</label><select id="st" class="select" style="width:auto" data-change="appStatus" data-id="${a.id}">${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}" ${a.status === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      ${a.statusToConfirm ? `<button class="btn sm" data-act="confirmStatus" data-id="${a.id}"><span class="confirm-flag">?</span>Confirm status</button>` : ''}</div></div>
    <div class="facts">
      <div><div class="fact-k">Applied</div><div class="fact-v num">${IC.fmtDate(a.date)}</div></div>
      <div><div class="fact-k">Tier · match</div><div class="fact-v">${a.tier ? `<span class="tier">${esc(a.tier)}-TIER</span>` : '—'} ${a.match ? `<span class="match"><span class="match-bar"><i style="width:${a.match}%"></i></span>${a.match}%</span>` : ''}</div></div>
      <div><div class="fact-k">Recruiter</div><div class="fact-v">${esc(a.recruiter?.name || '—')}</div></div>
      <div><div class="fact-k">Role family</div><div class="fact-v">${esc(a.roleFamily || '—')}</div></div>
    </div>
    <div class="next-step">${icon('flag')}<div style="flex:1"><div class="overline" style="color:var(--accent);margin-bottom:2px">Next step</div><textarea rows="2" data-input="nextStep" data-id="${a.id}" aria-label="Next step">${esc(a.nextStep || '')}</textarea></div></div>
    ${pack ? `<div class="row" style="margin-top:12px"><a class="btn primary" href="#/i/${pack.id}">${icon('layers')}Open interview prep</a><a class="btn" href="#/debrief/${pack.id}">${icon('pen')}Debrief a round</a></div>` : a.status === 'interview' ? `<button class="btn" style="margin-top:12px" data-act="createPack" data-id="${a.id}">${icon('plus')}Create interview pack from template</button>` : ''}
    <div class="tabs" role="tablist" style="margin-top:var(--s-5)">${tabs.map(([id, l, n]) => `<a class="tab" role="tab" href="${T(id)}" aria-selected="${tab === id}">${l}${n ? `<span class="n">${n}</span>` : ''}</a>`).join('')}</div>
    <div style="padding-top:var(--s-5)">${(body[tab] || body.analysis)()}</div>
  </article>`;
}

ACT.createPack = async (el) => {
  const a = IC.apps().find((x) => x.id === el.dataset.id); if (!a) return;
  el.disabled = true;
  try {
    const r = await fetch('/api/interviews', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ company: a.company, role: a.role, stage: a.roundReached || 'Round 1', applicationId: a.id }) });
    const { id } = await r.json();
    IC.data = await IC.loadData(); IC.toast(`Interview pack created: content/${id}/`); IC.go('#/i/' + id);
  } catch { el.disabled = false; IC.toast('Could not create the pack: is the dev server running?'); }
};
ACT.appsView = (el) => { store.set('appsView', el.dataset.v); IC.go('#/apps?view=' + el.dataset.v); };
ACT.appsFilter = (el) => { store.set('appsFilter', el.dataset.v); IC.go('#/apps?f=' + el.dataset.v); };
ACT.confirmStatus = (el) => { IC.setApp(el.dataset.id, { statusToConfirm: false }); IC.rerender(); IC.toast('Status confirmed'); };
IC.change.appsSearch = (el) => { clearTimeout(IC._st); IC._st = setTimeout(() => { const pos = el.selectionStart; history.replaceState(null, '', '#/apps?q=' + encodeURIComponent(el.value)); IC.rerender(); const n = document.querySelector('[data-input="appsSearch"]'); n.focus(); n.setSelectionRange(pos, pos); }, 180); };
IC.change.appStatus = (el) => {
  const a = IC.apps().find((x) => x.id === el.dataset.id); const prev = a.status;
  IC.setApp(a.id, { status: el.value, statusToConfirm: false });
  IC.rerender(); IC.toast(`${a.company}: ${STATUS_LABEL[el.value]}`, () => IC.setApp(a.id, { status: prev }));
};
IC.change.nextStep = (el) => { clearTimeout(IC._ns); IC._ns = setTimeout(() => IC.setApp(el.dataset.id, { nextStep: el.value }), 300); };

/* ============================================================== PRACTICE HUB (phone tab) */
V.practice = () => {
  IC.title('Practice');
  const p = IC.data.interviews[0];
  const card = (href, ic, title, text) => `<a class="card" href="${href}" style="text-decoration:none;color:var(--ink);display:flex;gap:14px;align-items:flex-start">${icon(ic, 'lg')}<div><b>${title}</b><p class="muted" style="font-size:var(--fs-14);margin-top:2px">${text}</p></div></a>`;
  return IC.topbar('<b>Practice</b>') + `<div class="page"><h1 class="page-title" style="margin-bottom:var(--s-5)">Practice</h1><div class="stack s3">
    ${card(`#/study/${p.id}`, 'cards', `Study · ${esc(p.company)}`, 'One question at a time. Answer hidden until you ask for it.')}
    ${card('#/stories', 'library', 'Story bank', `${IC.data.storiesTotal} past negotiations and the story matcher.`)}
    ${card('#/aptitude', 'target', 'Aptitude practice', 'Five timed formats, scores over time, retry your mistakes.')}
    ${card('#/register', 'ledger', 'What I said', 'Everything you have declared, to whom. Stay consistent.')}
  </div></div>`;
};
})();
