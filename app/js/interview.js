/* One interview's workspace: Brief · Role · Company · People · Go-to-market · Q&A · Results & stories · Ask · Open points · Log */
'use strict';
(() => {
const { esc, icon, store } = IC;
const V = IC.views, ACT = IC.act;

IC.TABS = [
  { id: 'brief', label: 'Brief', icon: 'home' },
  { id: 'role', label: 'Role', icon: 'briefcase' },
  { id: 'jd', label: 'Job ad', icon: 'file' }, // 09/12/2026, user request: the full job description and the original ad, inside the prep
  { id: 'company', label: 'Company', icon: 'building' },
  { id: 'people', label: 'People', icon: 'user' },
  { id: 'gtm', label: 'Go-to-market', icon: 'compass' },
  { id: 'qa', label: 'Q&A', icon: 'message' },
  { id: 'results', label: 'Results & stories', icon: 'trophy' },
  { id: 'asks', label: 'Ask them', icon: 'help' },
  { id: 'open', label: 'Open points', icon: 'flag' },
  { id: 'log', label: 'Log', icon: 'notebook' },
];

V.i = (r) => {
  const pid = r.parts[1]; const p = IC.pack(pid);
  if (!p) return IC.topbar('<b>Interview</b>') + `<div class="page"><div class="empty">${icon('alert')}<b>No interview pack “${esc(pid)}”</b><a class="btn" href="#/today">Back to Today</a></div></div>`;
  const tab = r.parts[2] || 'brief';
  const T = IC.TABS.find((t) => t.id === tab) || IC.TABS[0];
  IC.title(`${p.company} · ${T.label}`);
  const rd = IC.readiness(pid);
  const st = IC.interviewState(p);
  const ticks = store.get('ticks', {})[pid] || [];
  const counts = { qa: IC.questions(pid).length, open: (p.toVerify || []).filter((v) => !ticks.includes(v.id)).length, people: (p.people || []).length, asks: (p.asks || []).length, log: store.get('debriefs', []).filter((l) => l.pid === pid).length };
  const when = st.kind === 'upcoming' ? `<span class="truth fact" style="background:var(--live-soft);color:var(--live)">${IC.rel(p.date)}</span>` : st.kind === 'debrief' ? `<a class="truth draft" href="#/debrief/${pid}" style="text-decoration:none">debrief due</a>` : st.kind === 'closed' ? `<span class="truth">process closed</span>` : '';
  const head = `<div class="ws-head"><div class="ws-head-inner">
    <div class="ws-title-row">
      <span class="ws-logo" style="background:${IC.colorFor(p.company)}">${IC.initials(p.company)}</span>
      <div style="min-width:0"><h1 class="ws-name">${esc(p.company)}</h1><div class="ws-role"><span>${esc(p.role)}</span><span class="faint">·</span><span>${esc(p.stage)}, <span class="num">${IC.fmtDate(p.date)}</span></span>${when}</div></div>
      <div class="ws-actions"><a class="row" href="#/i/${pid}/brief" style="text-decoration:none;color:var(--ink-2);gap:8px;margin-right:6px" title="Readiness">${IC.ring(rd, true)}<span style="font-size:var(--fs-13);font-weight:650;color:${rd.color}">${rd.level}</span></a>
        ${IC.recBtn ? IC.recBtn(pid) : ''}${IC.coachBtn ? IC.coachBtn(pid) : ''}<a class="btn" href="#/study/${pid}">${icon('cards')}Study</a><a class="btn live" href="#/live/${pid}"><span class="live-dot"></span>Go live</a></div>
    </div>
    <nav class="tabs ws-tabs" aria-label="${esc(p.company)} sections">${IC.TABS.map((t) => `<a class="tab" href="#/i/${pid}/${t.id}" ${t.id === T.id ? 'aria-current="page"' : ''}>${t.label}${counts[t.id] ? `<span class="n">${counts[t.id]}</span>` : ''}</a>`).join('')}</nav>
  </div></div>`;
  const body = (TABV[T.id] || TABV.brief)(p, r);
  return IC.topbar(`<a href="#/today">Interviews</a><span>/</span><b>${esc(p.company)}</b>`, `${adBtn(appOf(p), 'btn sm hide-sm')}<a class="btn sm hide-sm" href="#/i/${pid}/jd">${icon('file', 'sm')}Job ad</a>${p.cv?.file ? `<a class="btn sm" href="/cv-files/${encodeURIComponent(p.cv.file)}" target="_blank" rel="noopener" title="${esc(p.cv.file)}">${icon('file', 'sm')}CV sent</a>` : ''}${p.letter?.file ? `<a class="btn sm hide-sm" href="/cv-files/${encodeURIComponent(p.letter.file)}" target="_blank" rel="noopener" title="${esc(p.letter.file)}">${icon('file', 'sm')}Letter sent</a>` : ''}<a class="btn sm hide-sm" href="#/debrief/${pid}">${icon('pen', 'sm')}Debrief</a>`) + head + `<div class="page">${body}</div>`;
};

const src = (s) => (s ? `<p class="src">${icon('file')}<span>${esc(s)}</span></p>` : '');
/* 09/12/2026: the application behind this interview (its saved job description + link to the original ad) */
const appOf = (p) => (IC.data?.applications || []).find((a) => a.interviewId === p.id);
const adBtn = (a, cls = 'btn sm') => (a && a.link ? `<a class="${cls}" href="${esc(a.link)}" target="_blank" rel="noopener" title="${esc(a.link)}">${icon('right', 'sm')}Original ad</a>` : '');
const adLinks = (p) => { const a = appOf(p); return `<div class="row" style="gap:8px;flex-wrap:wrap"><a class="btn sm" href="#/i/${p.id}/jd">${icon('file', 'sm')}Full job description</a>${adBtn(a)}</div>`; };
const TABV = {};

/* ---------------- Brief: the interview at a glance */
TABV.brief = (p) => {
  const rd = IC.readiness(p.id);
  const pinned = (p.results || []).filter((x) => x.pin);
  const app = IC.apps().find((a) => a.interviewId === p.id);
  const reg = IC.registerFor ? IC.registerFor(p.company) : [];
  return `<div class="grid g-main">
    <div class="stack s6">
      <section class="card"><div class="card-head"><h2 class="card-title display">Five things they must remember</h2>${IC.truth(p.mustRemember?.status || 'approved')}</div>
        <ol class="must">${(p.mustRemember?.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ol>${src(p.mustRemember?.source)}</section>
      <section class="card"><div class="card-head"><h2 class="card-title">Who you meet</h2><a class="btn sm ghost" href="#/i/${p.id}/people">People ${icon('right', 'sm')}</a></div>
        <div class="stack s3">${(p.people || []).map((x) => `<div class="row" style="flex-wrap:nowrap;align-items:flex-start"><span class="ws-avatar" style="background:var(--sunken);color:var(--ink-2)">${icon('user', 'sm')}</span><div><b>${esc(x.name)}</b> <span class="faint">· ${esc(x.stage)}</span><p class="muted" style="font-size:var(--fs-14)">${esc(x.role)}</p>${(x.priorities || []).slice(0, 2).map((c) => `<p style="font-size:var(--fs-14);margin-top:4px"><b>${esc(c.criterion)}:</b> <span class="muted">${esc(c.signal)}</span></p>`).join('')}</div></div>`).join('')}</div></section>
      <section class="card"><div class="card-head"><h2 class="card-title">Next step</h2></div><p style="font-size:var(--fs-17)">${esc(app?.nextStep || '—')}</p><p class="src" style="margin-top:8px">${icon('file')}Format: ${esc(p.format || '—')}</p></section>
      ${p.joining ? `<section class="card"><div class="card-head"><h2 class="card-title">How to join</h2></div>${p.joining.when ? `<p style="font-size:var(--fs-17)"><b>${esc(p.joining.when)}</b></p>` : ''}${(p.joining.links || []).length ? `<div class="row" style="gap:8px;flex-wrap:wrap;margin-top:10px">${p.joining.links.map((l, i) => `<a class="btn sm${i === 0 ? ' primary' : ''}" href="${esc(l.url)}" target="_blank" rel="noopener" title="${esc(l.url)}">${icon('right', 'sm')}${esc(l.label)}</a>`).join('')}</div>` : ''}${(p.joining.lines || []).length ? `<ul class="bullets" style="margin-top:12px">${p.joining.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${src(p.joining.source)}</section>` : '' /* 11/12/2026: call details and links from the invitation email */}
    </div>
    <div class="stack s6">
      <section class="card">${IC.readyBlock(p, rd)}</section>
      <section class="card"><div class="card-head"><h2 class="card-title">Pinned numbers</h2><a class="btn sm ghost" href="#/i/${p.id}/results">All ${icon('right', 'sm')}</a></div>
        <div class="keynum">${pinned.map((x) => `<span class="v">${esc(x.value)}</span><span class="l">${esc(x.label)}</span>`).join('')}</div></section>
      ${reg.length ? `<section class="card"><div class="card-head"><h2 class="card-title">Already said elsewhere</h2><a class="btn sm ghost" href="#/register">Register ${icon('right', 'sm')}</a></div><div class="stack s2">${reg.slice(0, 3).map((e) => `<p style="font-size:var(--fs-14)"><span class="overline">${esc(e.to)}</span><br>${e.html}</p>`).join('')}</div></section>` : ''}
      <section class="card"><div class="card-head"><h2 class="card-title">CV sent</h2></div><p class="mono" style="font-size:var(--fs-13);word-break:break-all">${esc(p.cv?.file || '—')}</p><p class="faint" style="font-size:var(--fs-13);margin-top:4px">${esc(p.cv?.note || '')}</p>
        ${p.cv?.file ? `<div class="row" style="gap:8px;margin-top:10px;flex-wrap:wrap"><a class="btn sm primary" href="/cv-files/${encodeURIComponent(p.cv.file)}" target="_blank" rel="noopener">${icon('file', 'sm')}Open the CV</a><button class="btn sm" data-act="cvFinder" data-file="${esc(p.cv.file)}">Show in Finder</button></div>` : ''}
        ${p.letter?.file ? `<div style="margin-top:14px"><div class="overline">Cover letter sent</div><p class="mono" style="font-size:var(--fs-13);word-break:break-all;margin-top:4px">${esc(p.letter.file)}</p>${p.letter.note ? `<p class="faint" style="font-size:var(--fs-13);margin-top:4px">${esc(p.letter.note)}</p>` : ''}<div class="row" style="gap:8px;margin-top:8px"><a class="btn sm" href="/cv-files/${encodeURIComponent(p.letter.file)}" target="_blank" rel="noopener">${icon('file', 'sm')}Open the letter</a></div></div>` : ''}</section>
    </div>
  </div>`;
};

/* ---------------- Role */
TABV.jd = (p) => {
  const a = appOf(p);
  if (!a) return `<div class="empty">${icon('file')}<b>No application linked to this interview</b></div>`;
  const head = `<section class="card"><div class="card-head"><h2 class="card-title display">${esc(a.role || p.role)}</h2></div>
    <p class="muted">${esc(a.company)}${a.location ? ' · ' + esc(a.location) : ''}</p>
    <div class="row" style="gap:8px;flex-wrap:wrap;margin-top:12px">${a.link ? adBtn(a, 'btn sm primary') : `<span class="faint">Link to the original ad not on file.</span>`}<a class="btn sm" href="#/apps/${a.id}">Open the application</a></div>
    ${a.link ? `<p class="src mono" style="margin-top:8px;word-break:break-all">${esc(a.link)}</p>` : ''}</section>`;
  const body = a.jd ? `<section class="card jd-full">${IC.md(a.jd)}</section>` : `<div class="empty">${icon('file')}<b>No job description on file</b><span class="mono">content/_applications/${esc(a.id)}.jd.md</span></div>`;
  return `<div class="stack s6">${head}${body}</div>`;
};

TABV.role = (p) => {
  const pos = p.position || {};
  const colors = ['var(--live)', 'var(--accent)', 'var(--inference)', '#7A4CB0', 'var(--hypo)'];
  const reqs = pos.requirements || [];
  const fitN = (f) => reqs.filter((x) => x.fit === f).length;
  const filter = IC.route.q.fit || 'all';
  return `<div class="stack s6">
    <section class="card"><h2 class="card-title display" style="margin-bottom:8px">${esc(pos.title || p.role)}</h2><p style="font-size:var(--fs-17);max-width:70ch">${esc(pos.summary || '')}</p>${src(pos.source)}<div style="margin-top:12px">${adLinks(p)}</div></section>
    <section class="card"><div class="card-head"><h2 class="card-title">How the time splits</h2>${IC.truth(pos.timeSplitTag || 'fact')}</div>${pos.timeSplitNote ? `<p class="muted" style="font-size:var(--fs-14);margin-bottom:8px">${esc(pos.timeSplitNote)}</p>` : '' /* 11/12/2026: split can be an estimate */}
      <div class="split-bar">${(pos.timeSplit || []).map((t, i) => `<div style="flex:${t.share};background:${colors[i % 5]}" title="${esc(t.area)}">${t.share}%</div>`).join('')}</div>
      <div class="legend">${(pos.timeSplit || []).map((t, i) => `<div><i style="background:${colors[i % 5]}"></i><span><b>${esc(t.area)}</b> <span class="num faint">${t.share}%</span><br><span class="muted">${esc(t.covers)}</span></span></div>`).join('')}</div></section>
    <section class="card"><div class="card-head"><h2 class="card-title">Requirements matched to your experience</h2>
      <div class="chips">${[['all', 'All', reqs.length], ['strong', 'Strong', fitN('strong')], ['partial', 'Partial', fitN('partial')], ['gap', 'Gap', fitN('gap')]].map(([id, l, n]) => `<a class="chip" href="#/i/${p.id}/role?fit=${id}" aria-pressed="${filter === id}">${l} <span class="n">${n}</span></a>`).join('')}</div></div>
      ${reqs.filter((x) => filter === 'all' || x.fit === filter).map((x) => `<div class="req"><div><p class="jd">${esc(x.jd)}</p><p class="means">${esc(x.means)}</p></div><div><p class="ev">${esc(x.evidence)}</p>${src(x.source)}${x.bridge ? `<div class="bridge"><b>Bridge</b>${esc(x.bridge)}</div>` : ''}${(x.used || []).length ? `<p class="faint" style="font-size:var(--fs-12);margin-top:6px">Used in ${x.used.map((u) => `<a href="#/i/${p.id}/qa/${u}" class="mono">${u}</a>`).join(', ')}</p>` : ''}</div><div>${IC.truth(x.fit)}</div></div>`).join('')}</section>
    <div class="grid g2">
      <section class="card"><div class="card-head"><h2 class="card-title">JD keywords</h2></div><div class="stack s3">${(pos.keywords || []).map((g) => `<div><div class="overline" style="margin-bottom:6px">${esc(g.group)}</div><div class="kw">${g.words.map((w) => `<span>${esc(w)}</span>`).join('')}</div></div>`).join('')}</div></section>
      <section class="card"><div class="card-head"><h2 class="card-title">What they don't want</h2></div><div class="stack s3">${(pos.dontWant || []).map((d) => `<div><b>${esc(d.trait)}</b> <span class="faint">“${esc(d.jd)}”</span><p class="proof" style="margin-top:6px"><b>Antidote · </b>${esc(d.antidote)}</p></div>`).join('')}</div></section>
    </div>
    <div class="grid g2">
      <section class="card"><div class="card-head"><h2 class="card-title">Who you work with</h2></div><table class="t"><tbody>${(pos.stakeholders || []).map(([a, b]) => `<tr><td><b>${esc(a)}</b></td><td class="muted">${esc(b)}</td></tr>`).join('')}</tbody></table></section>
      <section class="card is-unverified"><div class="card-head"><h2 class="card-title">Not in the JD</h2>${IC.truth('inference')}</div><p class="faint" style="font-size:var(--fs-13);margin-bottom:8px">${esc(pos.hidden?.note || '')}</p><ul class="bullets">${(pos.hidden?.items || []).map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section>
    </div>
  </div>`;
};

/* ---------------- Company */
TABV.company = (p) => {
  const f = IC.route.q.tag || 'all';
  const all = (p.companyProfile || []).flatMap((s) => s.items);
  const tags = ['fact', 'inference', 'hypothesis', 'to verify'].filter((t) => all.some((i) => i.tag === t));
  return `<div class="row between" style="margin-bottom:var(--s-4)"><p class="muted" style="max-width:60ch">Every fact carries its reliability and its source. Dashed means not verified.</p>
    <div class="chips"><a class="chip" href="#/i/${p.id}/company" aria-pressed="${f === 'all'}">All <span class="n">${all.length}</span></a>${tags.map((t) => `<a class="chip" href="#/i/${p.id}/company?tag=${encodeURIComponent(t)}" aria-pressed="${f === t}">${IC.truth(t)} <span class="n">${all.filter((i) => i.tag === t).length}</span></a>`).join('')}</div></div>
    <div class="stack s6">${(p.companyProfile || []).map((s) => { const items = s.items.filter((i) => f === 'all' || i.tag === f); if (!items.length) return ''; return `<section class="card"><h2 class="card-title display" style="margin-bottom:8px">${esc(s.title)}</h2>${items.map((i) => `<div class="fact-item"><div class="lbl">${esc(i.label)}</div><div><div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:flex-start"><p class="txt">${esc(i.text)}</p>${IC.truth(i.tag)}</div>${src(i.source)}</div></div>`).join('')}</section>`; }).join('')}</div>`;
};

/* ---------------- People */
/* A talk, podcast or article of this person, part by part: what they say, their phrases with a translation, the original words (person.talks) */
const talkOf = (t) => `<section class="card talk"><div class="card-head"><h2 class="card-title display">${esc(t.title)}</h2>${/^https?:/.test(t.link || '') ? `<a class="btn sm" href="${esc(t.link)}" target="_blank" rel="noopener">${esc(t.linkLabel || 'Open')}</a>` : ''}</div>
  <p class="muted">${esc(t.about || '')}</p>${t.note ? `<p class="faint" style="font-size:var(--fs-13);margin-top:6px">${esc(t.note)}</p>` : ''}
  ${(t.parts || []).map((x) => `<section class="talk-part"><h3><span class="num faint">${esc(x.time || '')}</span> ${esc(x.topic)}</h3>
    <ul class="bullets">${(x.says || []).map((s) => `<li>${esc(s)}</li>`).join('')}</ul>
    ${(x.phrases || []).map((f) => `<div class="talk-phrase">${f.o ? `<p class="ra-quiet" lang="${esc(x.lang || '')}">«${esc(f.o)}»</p><p>${esc(f.e)}</p>` : `<p>«${esc(f.e)}»</p>`}</div>`).join('')}
    ${(x.original || []).length ? `<details class="ra-quiet"><summary>All the original words</summary><div lang="${esc(x.lang || '')}">${x.original.map((o) => `<p><b>${esc(o.who)}:</b> ${esc(o.text)}</p>`).join('')}</div></details>` : ''}</section>`).join('')}</section>`;
TABV.people = (p) => `<div class="stack s6">${(p.people || []).map((x) => `<section class="card"><div class="row" style="flex-wrap:nowrap;gap:14px;margin-bottom:var(--s-4)"><span class="ws-logo" style="background:var(--sunken);color:var(--ink-2)">${icon('user', 'lg')}</span><div><h2 class="card-title display">${esc(x.name)}</h2><p class="muted">${esc(x.role)} · ${esc(x.stage)}</p></div></div>
  <div class="person"><div><div class="overline" style="margin-bottom:8px;color:var(--fact)">Verified · ${(x.verified || []).length}</div><ul class="vlist">${(x.verified || []).map((v) => `<li>${esc(v.text)}${src(v.source)}</li>`).join('')}</ul>
    ${(x.unverified || []).length ? `<div class="overline" style="margin:16px 0 8px;color:var(--hypo)">Not verified · ${x.unverified.length}</div><ul class="vlist">${x.unverified.map((v) => `<li class="unv">${esc(v)}</li>`).join('')}</ul>` : ''}</div>
  <div>${(x.priorities || []).length ? `<div class="overline" style="margin-bottom:8px">What they will score</div><div class="stack s3">${x.priorities.map((c) => `<div class="card sunk" style="padding:12px 14px"><b>${esc(c.criterion)}</b><p class="muted" style="font-size:var(--fs-14);margin-top:2px">${esc(c.signal)}</p></div>`).join('')}</div>` : `<div class="empty">${icon('help')}<b>No scoring criteria yet</b><span>Ask about this person in the round before.</span></div>`}
    ${(x.avoid || []).length ? `<div class="overline" style="margin:16px 0 8px;color:var(--verify)">Avoid</div><ul class="bullets minus">${x.avoid.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div></div></section>${(x.talks || []).map(talkOf).join('')}`).join('')}</div>`;

/* ---------------- Go-to-market */
/* Standard chapters (18/12/2026): every interview has industries in the role's territory,
   sales plays by industry and executive scenarios. Missing ones are added with a "to prepare" card. */
const GTM_STD = [
  { id: 'industries', label: 'Industries', hint: (t) => `Where the role sells${t ? ': ' + t : ''}`, what: 'For each industry that matters in the territory: why now, use cases, who buys, what they measure, what blocks them, regulation, discovery questions, named customers.' },
  { id: 'plays', label: 'Sales plays', hint: () => 'By industry: target, hook, offer, proof, expand', what: 'One play per industry: target accounts, the hook, the offer (pilot, scope), the architecture or product, the proof (a public reference), how it expands.' },
  { id: 'scenarios', label: 'Executive scenarios', hint: () => 'Who, the situation, your move', what: 'Four or five executives you could meet in the territory (CEO of a bank, COO of a retailer…): their situation and what you would propose.' },
];
TABV.gtm = (p) => {
  const g0 = p.gtm || {}; const terr = g0.territory || '';
  const have = new Set((g0.chapters || []).map((c) => c.id));
  const g = { ...g0, chapters: [...(g0.chapters || []).map((c) => { const s = GTM_STD.find((x) => x.id === c.id); return s && terr && c.id === 'industries' ? { ...c, hint: s.hint(terr) } : c; }), ...GTM_STD.filter((s) => !have.has(s.id)).map((s) => ({ id: s.id, label: s.label, hint: s.hint(terr) }))] };
  const ch = IC.route.q.ch || g.chapters?.[0]?.id || 'overview';
  const blocks = (g.blocks || []).filter((b) => b.chapter === ch);
  const std = GTM_STD.find((s) => s.id === ch);
  const block = (b) => {
    const draft = IC.isUnverified(b.tag) && b.tag === 'draft';
    let inner = '';
    if (b.type === 'lines') inner = `<ul class="bullets">${b.lines.map((l) => `<li style="font-size:var(--fs-17)">${esc(l)}</li>`).join('')}</ul>`;
    else if (b.type === 'list') inner = `<ul class="bullets">${b.items.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>`;
    else if (b.type === 'table') inner = `<div class="table-wrap"><table class="t"><thead><tr>${b.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${b.rows.map((r) => `<tr>${r.map((c, i) => `<td>${i === 0 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${(b.links || []).length ? `<div class="stack s2" style="margin-top:10px">${b.links.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener" style="font-size:var(--fs-13)">${esc(t)} ↗</a>`).join('')}</div>` : ''}`;
    else if (b.type === 'steps') inner = `<div class="steps">${b.steps.map((s) => `<div class="step"><div class="when">${esc(s.when)}</div><b>${esc(s.title)}</b><p style="font-size:var(--fs-14);margin-top:6px">${esc(s.text)}</p>${s.gate ? `<p class="gate"><b>Gate · </b>${esc(s.gate)}</p>` : ''}</div>`).join('')}</div>`;
    else if (b.type === 'card') {
      /* Study card (08/12/2026): situation, sections (bullets, text or table), ready-to-say takeaway */
      const sec = (s) => `<div class="study-sec">${s.label ? `<div class="overline">${esc(s.label)}</div>` : ''}${s.text ? `<p>${esc(s.text)}</p>` : ''}${(s.items || []).length ? `<ul class="bullets">${s.items.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : ''}${s.columns ? `<div class="table-wrap"><table class="t"><thead><tr>${s.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${s.rows.map((r) => `<tr>${r.map((c, i) => `<td>${i === 0 ? `<b>${esc(c)}</b>` : esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : ''}</div>`;
      inner = `${b.useFor ? `<p class="muted study-use"><b>Use it for · </b>${esc(b.useFor)}</p>` : ''}${b.situation ? `<p class="study-situation">${esc(b.situation)}</p>` : ''}${(b.sections || []).map(sec).join('')}${b.takeaway ? `<blockquote class="study-say"><div class="overline">Say it</div>«${esc(b.takeaway)}»</blockquote>` : ''}`;
    }
    else if (b.type === 'accounts') inner = `${b.intro ? `<p class="muted" style="margin-bottom:10px">${esc(b.intro)}</p>` : ''}${b.industries.map((ind) => `<div class="acc-ind"><b>${esc(ind.name)}</b><p class="muted" style="font-size:var(--fs-14)">${esc(ind.angle || '')}</p><div class="acc-markets">${(ind.markets || []).map((m) => `<div><div class="overline">${esc(m.name)}</div><ul>${m.accounts.map((a) => `<li><b>${esc(a.name)}</b> <span class="muted">${esc(a.what)}</span></li>`).join('')}</ul></div>`).join('')}</div></div>`).join('')}`;
    return `<section class="card gtm-block ${IC.isUnverified(b.tag) && (b.tag === 'draft') ? 'is-draft' : ''}"><div class="card-head"><h2 class="card-title display">${esc(b.title)}</h2>${IC.truth(b.tag)}</div>${inner}
      ${b.note ? `<p class="note" style="margin-top:12px">${esc(b.note)}</p>` : ''}${b.proof ? `<p class="proof" style="margin-top:10px"><b>Your proof · </b>${esc(b.proof)}</p>` : ''}${src(b.source)}</section>`;
  };
  return `<div class="gtm-layout"><nav class="chapter-nav" aria-label="Chapters">${(g.chapters || []).map((c) => `<button data-act="gtmCh" data-pid="${p.id}" data-ch="${c.id}" aria-pressed="${c.id === ch}"><b>${esc(c.label)}${c.id === 'numbers' && g.model ? ` <span class="edit-tag">${icon('pen', 'sm')}editable</span>` : ''}</b><span>${esc(c.hint)}</span></button>`).join('')}</nav>
    <div class="stack s6">${ch !== 'numbers' && g.model ? `<button class="model-callout" data-act="gtmCh" data-pid="${p.id}" data-ch="numbers">${icon('pen')}<span><b>Editable numbers model</b><span>Team, quota, deal size, win rate → pipeline, customers, cost and the path to the regional goal. Change any input and everything recalculates.</span></span>${icon('right')}</button>` : ''}${ch === 'numbers' ? IC.simulator(p) : ''}${blocks.map(block).join('')}${!blocks.length && ch !== 'numbers' ? (std ? `<div class="empty">${icon('compass')}<b>${esc(std.label)}: to prepare${terr ? ' for ' + esc(terr) : ''}</b><span>${esc(std.what)} Ask Claude Code to prepare this chapter for ${esc(p.company || 'this company')}.</span></div>` : `<div class="empty">${icon('compass')}<b>No blocks in this chapter</b></div>`) : ''}</div></div>`;
};
ACT.gtmCh = (el) => IC.go(`#/i/${el.dataset.pid}/gtm?ch=${el.dataset.ch}`);

/* Editable model — logic ported 1:1 from Simulator.jsx (compute) */
const INPUTS = [
  ['Team and targets', [['aes', 'Account Executives', ''], ['quota', 'New ARR quota per AE, per year', '€'], ['myPct', 'My personal quota, % of an AE quota', '%'], ['italyPct', 'Share of the target from {A}', '%']]],
  ['Team deals', [['acv', 'Average yearly value per customer', '€'], ['win', 'Win rate: qualified opp → customer', '%'], ['qual', 'Leads that become qualified opps', '%']]],
  ['My deals (larger)', [['acvBig', 'Average yearly value per larger deal', '€'], ['winBig', 'Win rate on larger deals', '%']]],
  ['Growth', [['startArr', '{R} ARR at the start of the year', '€'], ['churn', 'ARR lost to churn', '%'], ['expansion', 'ARR added by existing customers', '%']]],
  ['Cost', [['costAe', 'Yearly cost of one AE', '€'], ['costMe', 'Yearly cost of the Regional Lead', '€'], ['marketing', 'Marketing budget for the region', '€'], ['margin', 'Gross margin', '%']]],
  ['Path to the ambition', [['companyArr', 'Company ARR today', '€'], ['ambition', 'Company ARR ambition', '€'], ['years', 'Years to reach it', 'yr'], ['seShare', '{R} share of that ARR', '%']]],
];
function compute(v) {
  const teamTarget = v.aes * v.quota, myTarget = (v.quota * v.myPct) / 100, region = teamTarget + myTarget;
  const team = { target: teamTarget, deals: teamTarget / v.acv, opps: teamTarget / v.acv / (v.win / 100), leads: teamTarget / v.acv / (v.win / 100) / (v.qual / 100), pipeline: teamTarget / (v.win / 100) };
  const me = { target: myTarget, deals: myTarget / v.acvBig, opps: myTarget / v.acvBig / (v.winBig / 100), pipeline: myTarget / (v.winBig / 100) };
  const customers = team.deals + me.deals;
  const endArr = v.startArr * (1 - v.churn / 100) + (v.startArr * v.expansion) / 100 + region;
  const cost = v.aes * v.costAe + v.costMe + v.marketing, cac = cost / customers, blendedAcv = region / customers;
  return { team, me, region, customers, endArr, growth: ((endArr - v.startArr) / v.startArr) * 100, cost, cac, payback: cac / ((blendedAcv * (v.margin / 100)) / 12), seGoal: (v.ambition * v.seShare) / 100, seCagr: (Math.pow((v.ambition * v.seShare) / 100 / v.startArr, 1 / v.years) - 1) * 100 };
}
const eur = (n) => (Number.isFinite(n) ? `€${Math.round(n).toLocaleString('en-GB')}` : '–');
const nm = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }) : '–');
IC.simulator = (p) => {
  const m = p.gtm.model; const D = m.defaults; const v = { ...D, ...store.get('sim:' + p.id, {}) }; const r = compute(v);
  const txt = (t) => t.replace('{R}', m.region).replace('{A}', m.marketA);
  return `<section class="card" id="sim"><div class="card-head"><h2 class="card-title display">Test the numbers</h2>${IC.truth('hypothesis')}</div>
    <p class="muted" style="margin-bottom:var(--s-4);max-width:70ch">Change any input; everything recalculates. Inputs with a solid border come from public material. Dashed inputs are your assumptions: replace them as you learn ${esc(p.company)}'s real numbers.</p>
    <div class="sim-out" style="margin-bottom:var(--s-5)">
      <div class="kpi"><div class="v">${eur(r.region)}</div><div class="l">New ARR target, region</div></div>
      <div class="kpi"><div class="v">${nm(r.customers)}</div><div class="l">New customers needed</div></div>
      <div class="kpi"><div class="v">${eur(r.team.pipeline + r.me.pipeline)}</div><div class="l">Pipeline needed · ${nm((r.team.pipeline + r.me.pipeline) / r.region, 1)}× coverage</div></div>
      <div class="kpi"><div class="v">${nm(r.payback, 1)} <span style="font-size:var(--fs-15)">mo</span></div><div class="l">CAC payback</div></div>
    </div>
    <div class="table-wrap" style="margin-bottom:var(--s-5)"><table class="t"><thead><tr><th>Per year</th><th style="text-align:right">Team (${v.aes} AEs)</th><th style="text-align:right">Me</th><th style="text-align:right">Region</th></tr></thead><tbody>
      ${[['New ARR target', eur(r.team.target), eur(r.me.target), eur(r.region)], ['New customers', nm(r.team.deals), nm(r.me.deals, 1), nm(r.customers)], ['Qualified opportunities', nm(r.team.opps), nm(r.me.opps), nm(r.team.opps + r.me.opps)], ['Pipeline value', eur(r.team.pipeline), eur(r.me.pipeline), eur(r.team.pipeline + r.me.pipeline)], ['Leads', nm(r.team.leads), '–', nm(r.team.leads)], ['Deals per month', `${nm(r.team.deals / v.aes / 12, 1)} per AE`, nm(r.me.deals / 12, 1), nm(r.customers / 12, 1)], ['End-of-year ARR', '', '', `${eur(r.endArr)} (${nm(r.growth)}%)`], [`${m.region} goal in ${v.years} yrs`, '', '', `${eur(r.seGoal)} · ${nm(r.seCagr)}%/yr`]].map((row) => `<tr><td>${row[0]}</td>${row.slice(1).map((c) => `<td class="num mono">${c}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <div class="row between" style="margin-bottom:10px"><b>Inputs</b><button class="btn sm" data-act="simReset" data-pid="${p.id}">${icon('undo', 'sm')}Reset to pack values</button></div>
    ${INPUTS.map(([grp, items]) => `<div class="overline" style="margin:14px 0 8px">${grp}</div><div class="sim-grid">${items.map(([k, l, u]) => { const pub = m.public?.[k]; return `<label class="sim-in ${pub ? '' : 'assumption'}"><span class="lab">${esc(txt(l))}</span><span class="fieldrow"><input type="number" value="${v[k]}" data-input="sim" data-pid="${p.id}" data-k="${k}" aria-label="${esc(txt(l))}"><span class="faint">${u}</span></span><span class="pub">${pub ? `${IC.truth('public')} ${esc(pub)}` : IC.truth('assumption')}</span></label>`; }).join('')}</div>`).join('')}
    <details style="margin-top:var(--s-4)"><summary class="muted" style="cursor:pointer">Why ${v.seShare}% for ${esc(m.region)}?</summary><p class="note" style="margin-top:8px">${esc(m.shareReasoning)}</p></details>
    ${src(m.source)}</section>`;
};
IC.change.sim = (el) => { const k = 'sim:' + el.dataset.pid; const s = store.get(k, {}); const n = Number(el.value); if (!Number.isFinite(n)) return; s[el.dataset.k] = n; store.set(k, s); clearTimeout(IC._sim); IC._sim = setTimeout(() => { const id = el.dataset.k; IC.rerender(); const f = document.querySelector(`[data-k="${id}"]`); if (f) { f.focus(); const L = f.value.length; try { f.setSelectionRange(L, L); } catch {} } }, 350); };
ACT.simReset = (el) => { store.set('sim:' + el.dataset.pid, {}); IC.rerender(); IC.toast('Model reset to the pack values'); };

/* ---------------- Q&A */
TABV.qa = (p, r) => {
  const qs = IC.questions(p.id); const qid = r.parts[3]; const q = qs.find((x) => x.id === qid);
  // keep the list where it was and bring the answer level with it (read the old DOM before it is replaced)
  const old = document.querySelector('.qa-list'); const same = old && old.dataset.pid === p.id;
  const listY = same ? old.scrollTop : null; const pageY = same && !IC._keepScroll ? window.scrollY : null;
  IC.after(() => {
    const l = document.querySelector('.qa-list'); if (!l || getComputedStyle(l).position !== 'sticky') return;
    const cur = l.querySelector('[aria-current]');
    if (listY != null) l.scrollTop = listY;
    if (cur) { const a = cur.getBoundingClientRect(), b = l.getBoundingClientRect(); if (a.top < b.top || a.bottom > b.bottom) l.scrollTop += a.top - b.top - (l.clientHeight - a.height) / 2; }
    if (pageY != null) window.scrollTo(0, Math.min(pageY, Math.max(0, l.parentElement.getBoundingClientRect().top + window.scrollY - 72)));
  });
  const list = `<div class="list qa-list" data-pid="${esc(p.id)}">${qs.map((x) => { const s = IC.studyStatus(p.id, x.id); return `<a class="q-item" href="#/i/${p.id}/qa/${x.id}" ${x.id === qid ? 'aria-current="true"' : ''} style="text-decoration:none;color:var(--ink)"><span class="study-dot ${s}" title="${s}"></span><span class="q-ord">${String(x.order).padStart(2, '0')}</span><span style="min-width:0;flex:1"><span class="q-topic">${esc(x.topic)}</span>${x.status === 'draft' ? ' ' + IC.truth('draft') : ''}<span class="q-text">${esc(x.question)}</span></span></a>`; }).join('')}
    <p class="faint" style="font-size:var(--fs-12);padding:12px 14px;border-top:1px solid var(--line)">Sample: 3 of the pack's answers. Drafts show a dashed amber border and never appear in Live.</p></div>`;
  return `<div class="qa ${q ? 'has-detail' : ''}">${list}<div class="qa-detail">${q ? IC.answerView(p, q) : `<div class="card flat empty" style="min-height:360px">${icon('message')}<b>Pick a question</b><span>Short version first, full answer below.</span></div>`}</div></div>`;
};
IC.answerView = (p, q) => {
  const s = IC.studyStatus(p.id, q.id);
  const sec = q.sections || {};
  const paras = (t) => (t || '').split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join('');
  const bullets = (t) => (t || '').split('\n').filter((l) => l.trim().startsWith('-')).map((l) => `<li>${esc(l.replace(/^\s*-\s*/, ''))}</li>`).join('');
  return `<article class="card ${q.status === 'draft' ? 'is-draft' : ''}">
    <a href="#/i/${p.id}/qa" class="btn sm ghost" style="margin:-6px 0 8px -8px" data-mobile-only>${icon('back', 'sm')}All questions</a>
    <div class="row between" style="margin-bottom:10px"><div class="row">${IC.truth(q.status)}<span class="faint" style="font-size:var(--fs-13)">${esc(q.topic)} · ${esc(q.minutes || '')}${q.confirmed ? ` · confirmed ${IC.fmtDate(q.confirmed)}` : ''}</span></div>
      <div class="seg" role="group" aria-label="Study status">${[['todo', 'To study'], ['progress', 'In progress'], ['mastered', 'Mastered']].map(([k, l]) => `<button data-act="setStudy" data-pid="${p.id}" data-q="${q.id}" data-v="${k}" aria-pressed="${s === k}">${l}</button>`).join('')}</div></div>
    <h2 class="answer-q">${esc(q.question)}</h2>
    ${(q.numbers || []).length ? `<div class="chips" style="margin:var(--s-4) 0">${q.numbers.map(([v, l]) => `<span class="npill"><span class="v">${esc(v)}</span><span class="l">${esc(l)}</span></span>`).join('')}</div>` : ''}
    <div class="grid g2" style="margin-top:var(--s-4)">
      <div><div class="overline" style="margin-bottom:8px">Short · what you say</div><ul class="bullets short-list">${bullets(sec.Short)}</ul></div>
      <div><div class="overline" style="margin-bottom:8px">Key messages</div><ul class="bullets">${(q.keyMessages || []).map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>
    </div>
    <hr class="divider">
    <details open><summary class="overline" style="cursor:pointer;margin-bottom:10px">Full answer</summary><div class="answer-body">${paras(sec.Answer)}</div></details>
    ${(() => { const dd = sec['If they dig deeper'] || sec['If she digs deeper'] || sec['If he digs deeper']; return dd ? `<details><summary class="overline" style="cursor:pointer;margin:6px 0 10px">If they dig deeper</summary><div class="answer-body">${paras(dd)}</div></details>` : '' })()}
    ${(q.followups || []).length ? `<div class="overline" style="margin:var(--s-4) 0 8px">Follow-ups</div><ul class="bullets">${q.followups.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    ${sec.Reference ? `<details><summary class="overline" style="cursor:pointer;margin:var(--s-4) 0 8px">Reference</summary><div class="answer-body muted">${paras(sec.Reference)}</div></details>` : ''}
    <div class="row" style="margin-top:var(--s-5)"><span class="faint" style="font-size:var(--fs-12)">Keywords for Live:</span><div class="kw">${(q.keywords || []).map((k) => `<span>${esc(k)}</span>`).join('')}</div></div>
    <div class="row" style="margin-top:var(--s-4)"><a class="btn" href="#/study/${p.id}?q=${q.id}">${icon('cards')}Study this</a><a class="btn" href="#/stories?q=${encodeURIComponent(q.question)}&for=${p.id}">${icon('library')}Find 3 stories</a></div>
  </article>`;
};
ACT.cvFinder = async (el) => { try { const r = await fetch('/api/leads/finder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: el.dataset.file }) }); if (!r.ok) throw new Error(); IC.toast('Shown in Finder'); } catch { IC.toast('File not found in CV & Cover Letter'); } };
ACT.setStudy = (el) => { const s = store.get('study', {}); s[el.dataset.pid + ':' + el.dataset.q] = el.dataset.v; store.set('study', s); IC.rerender(); };

/* ---------------- Results & stories */
TABV.results = (p) => {
  const groups = [...new Set((p.results || []).map((x) => x.group))];
  return `<div class="stack s6">${groups.map((g) => `<section class="card"><div class="card-head"><h2 class="card-title display">${esc(g)}</h2></div><div class="grid g3">${p.results.filter((x) => x.group === g).map((x) => `<div class="card sunk" style="padding:14px"><div class="row between"><span class="mono" style="font-size:var(--fs-24);font-weight:600;color:var(--accent)">${esc(x.value)}</span>${x.pin ? `<span class="truth fact" title="Pinned in Live">pinned</span>` : ''}</div><b style="display:block;margin-top:6px;font-size:var(--fs-14)">${esc(x.label)}</b><p class="muted" style="font-size:var(--fs-13);margin-top:2px">${esc(x.detail)}</p>${src(x.source)}</div>`).join('')}</div></section>`).join('')}
    <section class="card"><div class="card-head"><h2 class="card-title display">Stories chosen for ${esc(p.company)}</h2><a class="btn sm" href="#/stories?for=${p.id}">${icon('library', 'sm')}Story bank</a></div>
      <div class="grid g2">${(p.stories || []).map((s) => `<div class="card sunk"><div class="row between"><b>${esc(s.title)}</b><span class="num faint">${esc(s.period)}</span></div><p style="font-size:var(--fs-14);margin-top:6px">${esc(s.summary)}</p><p class="proof" style="margin-top:8px"><b>Why here · </b>${esc(s.why)}</p>${src(s.source)}</div>`).join('')}</div></section>
    ${storyDrafts(p)}
    ${refCases(p)}</div>`;
};
/* Stories ready to tell (18/12/2026, user request): for each interview, finished drafts of your own deals told for
   this business. Gaps are filled from your role and the deal type and listed under each story («Filled in — check»),
   so you can correct them before you tell it. «Use as my version» copies the draft into the story bank (storyNotes)
   only when you have no version yet. Data: interview.json → storyDrafts [{id, title, use, text, filledIn[], askYou[]}]. */
const storyDrafts = (p) => {
  const L = p.storyDrafts || [];
  const notes = store.get('storyNotes', {});
  const head = `<div class="card-head"><div><h2 class="card-title display">Stories ready to tell · ${esc(p.company)}</h2><p class="muted" style="font-size:var(--fs-14)">Finished drafts of your deals, told for this business. What I filled in is listed under each story: check it, then make it yours.</p></div><span class="faint">${L.length}</span></div>`;
  if (!L.length) return `<section class="card">${head}<div class="empty">${icon('pen')}<b>Stories ready to tell: to prepare</b><span>Ask Claude Code to write finished stories from your deals for ${esc(p.company || 'this interview')}.</span></div></section>`;
  const mins = (t) => { const w = String(t || '').split(/\s+/).filter(Boolean).length; return w ? `~${Math.max(1, Math.round(w / 140 * 2) / 2)} min · ${w} words` : ''; };
  const card = (d) => { const s = (IC.data.stories || []).find((x) => x.id === d.id); const has = String(notes[d.id] || '').trim();
    return `<details class="card sunk" style="padding:14px"><summary style="cursor:pointer;list-style:none"><div class="row between" style="align-items:flex-start;gap:10px"><b style="font-size:var(--fs-17)">${esc(d.title)}</b><span class="truth draft">draft</span></div>
      <p class="faint" style="font-size:var(--fs-13);margin-top:2px">${esc([d.use, s ? [s.size, s.year, { own: 'own deal', team: 'team deal', support: 'support' }[s.role] || s.role].filter(Boolean).join(' · ') : '', mins(d.text)].filter(Boolean).join(' · '))}</p></summary>
      <div class="answer-body" style="font-size:var(--fs-17);line-height:1.65;margin-top:10px">${String(d.text || '').split(/\n\s*\n/).map((x) => `<p>${esc(x.trim())}</p>`).join('')}</div>
      ${(d.filledIn || []).length ? `<div style="margin-top:10px"><div class="overline" style="color:var(--hypo)">Filled in — check</div><ul class="bullets" style="font-size:var(--fs-14)">${d.filledIn.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      ${(d.askYou || []).length ? `<div style="margin-top:8px"><div class="overline">Add if you remember</div><ul class="bullets" style="font-size:var(--fs-14)">${d.askYou.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
      <div class="row" style="gap:6px;margin-top:10px">${s ? `<button class="btn sm" data-act="openStory" data-id="${esc(d.id)}">${icon('library', 'sm')}The deal in the archive</button>` : ''}${has ? `<button class="btn sm" data-act="openStory" data-id="${esc(d.id)}">${icon('pen', 'sm')}You have a version · open</button>` : `<button class="btn sm primary" data-act="draftToMine" data-id="${esc(d.id)}" data-pid="${esc(p.id)}">${icon('check', 'sm')}Use as my version</button>`}</div></details>`; };
  return `<section class="card">${head}<div class="stack s3">${L.map(card).join('')}</div></section>`;
};
ACT.draftToMine = (el) => { const n = store.get('storyNotes', {}); if (String(n[el.dataset.id] || '').trim()) { IC.toast('You already have a version of this story'); return; } const d = ((IC.pack(el.dataset.pid) || {}).storyDrafts || []).find((x) => x.id === el.dataset.id); if (!d) return; n[el.dataset.id] = d.text; store.set('storyNotes', n); IC.rerender(); IC.toast('Copied into the story bank: edit it there'); };
/* Reference plays (18/12/2026, user request): public customer stories of a former employer (profile
   outreach.formerEmployers[0]) relevant to this interview's industries and buyers, written as sales plays — study
   material to learn how to present a solution and to recall similar deals of your own. Never told as your deals.
   Standard in every interview: empty → "to prepare". Data: interview.json → referenceCases. */
const refCases = (p) => {
  const L = p.referenceCases || [];
  const emp = ((IC.profile?.() || {}).outreach?.formerEmployers || [])[0] || '';
  const T = `${emp ? emp + ' reference' : 'Reference'} plays`;
  const head = `<div class="card-head"><div><h2 class="card-title display">${esc(T)}</h2><p class="muted" style="font-size:var(--fs-14)">Public ${esc(emp ? emp + ' ' : '')}customer stories for these industries and buyers: how the solution is presented, to recall a deal of yours that fits. Study material — tell your own deals.</p></div><span class="faint">${L.length}</span></div>`;
  if (!L.length) return `<section class="card">${head}<div class="empty">${icon('library')}<b>${esc(T)}: to prepare</b><span>Ask Claude Code to find public ${esc(emp ? emp + ' ' : '')}customer stories for ${esc(p.company || 'this company')}'s industries and match them to your own deals.</span></div></section>`;
  const card = (c) => `<details class="card sunk" style="padding:14px"><summary style="cursor:pointer;list-style:none"><div class="row between"><b>${esc(c.customer)}</b><span class="truth inference">${esc(c.industry)}</span></div><p class="faint" style="font-size:var(--fs-13);margin-top:2px">${esc([c.customerType, c.country, c.year].filter(Boolean).join(' · '))}</p><p style="font-size:var(--fs-14);margin-top:6px">${esc(c.situation)}</p></summary>
    <div class="stack s3" style="margin-top:10px"><p style="font-size:var(--fs-14)"><b>Solution · </b>${esc(c.solution)}</p><p style="font-size:var(--fs-14)"><b>Result · </b>${esc(c.result)}</p>
    ${(c.howToPresent || []).length ? `<div><div class="overline">How to present a story like this</div><ol class="bullets" style="font-size:var(--fs-14)">${c.howToPresent.map((l) => `<li>${esc(l)}</li>`).join('')}</ol></div>` : ''}
    ${c.bridgeToRole ? `<p class="proof"><b>For this role · </b>${esc(c.bridgeToRole)}</p>` : ''}
    ${(c.yourDeals || []).length ? `<div><div class="overline">Your deals that may fit</div><ul class="bullets" style="font-size:var(--fs-14)">${c.yourDeals.map((d) => `<li><a href="#/stories?for=${p.id}">${esc(d.title)}</a>${d.why ? ` <span class="faint">— ${esc(d.why)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
    ${c.source ? `<p class="faint" style="font-size:var(--fs-13)"><a href="${esc(c.source)}" target="_blank" rel="noopener">${esc(c.sourceTitle || c.source)}</a></p>` : ''}</div></details>`;
  return `<section class="card">${head}<div class="grid g2">${L.map(card).join('')}</div></section>`;
};

/* ---------------- Ask them */
TABV.asks = (p) => `<section class="card"><div class="card-head"><h2 class="card-title display">Questions to ask</h2><span class="faint">${(p.asks || []).length}</span></div>
  <ol class="stack s3" style="padding-left:22px;margin:0">${(p.asks || []).map((a) => `<li><p style="font-size:var(--fs-17)">${esc(a.text)}</p><p class="faint" style="font-size:var(--fs-13);margin-top:2px">Why: ${esc(a.why)}</p></li>`).join('')}</ol>
  ${p.asksClosing ? `<div class="proof" style="margin-top:var(--s-5);font-size:var(--fs-17)"><b>Closing line · </b>${esc(p.asksClosing)}</div>` : ''}</section>`;

/* ---------------- Open points */
TABV.open = (p) => {
  const ticks = store.get('ticks', {})[p.id] || [];
  const items = p.toVerify || [];
  const done = items.filter((v) => ticks.includes(v.id)).length;
  return `<section class="card"><div class="card-head"><h2 class="card-title display">Open points</h2><span class="num">${done}/${items.length} closed</span></div>
    <div class="stack s2">${items.map((v) => { const on = ticks.includes(v.id); return `<label class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:12px;padding:12px;border-radius:var(--r-md);border:1px ${on ? 'solid var(--line)' : 'dashed var(--hypo-line)'};background:${on ? 'var(--surface-2)' : 'var(--surface)'}"><input type="checkbox" ${on ? 'checked' : ''} data-change="tick" data-pid="${p.id}" data-id="${v.id}" style="width:20px;height:20px;margin-top:2px;accent-color:var(--fact)"><span style="${on ? 'text-decoration:line-through;color:var(--ink-3)' : ''}"><span class="mono faint" style="font-size:var(--fs-12)">${esc(v.id)}</span> ${esc(v.text).replace(/(€\s?\d[\d.,–-]*\s?k?\s?OTE)/gi, (m) => IC.money(m))}</span></label>`; }).join('')}</div></section>`;
};
IC.change.tick = (el) => { const t = store.get('ticks', {}); const l = new Set(t[el.dataset.pid] || []); el.checked ? l.add(el.dataset.id) : l.delete(el.dataset.id); t[el.dataset.pid] = [...l]; store.set('ticks', t); IC.rerender(); };

/* ---------------- Log (actual questions) */
TABV.log = (p) => (IC.recordingsBlock ? IC.recordingsBlock(p) : '') + logRounds(p);
const logRounds = (p) => {
  const logs = store.get('debriefs', []).filter((l) => l.pid === p.id).reverse();
  if (!logs.length) return `<div class="empty" style="padding:48px">${icon('notebook')}<b>No rounds logged yet</b><span>Right after a call, the 3-minute debrief fills this log and updates the application.</span><a class="btn primary" href="#/debrief/${p.id}">${icon('pen')}Debrief now</a></div>`;
  const R = { well: 'Went well', fine: 'Fine', improve: 'To improve' };
  return `<div class="row between" style="margin-bottom:var(--s-4)"><p class="muted">Questions you were actually asked, round by round.</p><a class="btn primary" href="#/debrief/${p.id}">${icon('pen')}New debrief</a></div>
  <div class="stack s6">${logs.map((l) => `<section class="card"><div class="card-head"><div><h2 class="card-title display">${esc(l.stage)} · ${IC.fmtDate(l.date)}</h2><p class="muted" style="font-size:var(--fs-14)">${esc(l.who || '')}</p></div><span class="truth ${l.mood === 'Went well' ? 'fact' : l.mood === 'Mixed' ? 'hypothesis' : 'to-verify'}">${esc(l.mood || '')}</span></div>
    <table class="t"><thead><tr><th>Question asked</th><th>How it went</th></tr></thead><tbody>${l.asked.map((a) => `<tr><td>${esc(a.text)}${a.note ? `<p class="faint" style="font-size:var(--fs-13)">${esc(a.note)}</p>` : ''}</td><td><span class="truth ${a.rate === 'well' ? 'fact' : a.rate === 'fine' ? 'inference' : 'hypothesis'}">${R[a.rate] || '—'}</span></td></tr>`).join('')}</tbody></table>
    ${l.improve ? `<p style="margin-top:12px"><b>To improve:</b> ${esc(l.improve)}</p>` : ''}${l.nextStep ? `<p style="margin-top:6px"><b>Next step:</b> ${esc(l.nextStep)}</p>` : ''}</section>`).join('')}</div>`;
};
})();
