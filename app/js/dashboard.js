/* Job-search dashboard ("Journey"): Applications → Journey view, plus the strip on Today.
   One function per piece, so each ports into app/js/ on its own:
     V.journey(r)            the page
     IC.dashStrip()          the compact strip on Today
     J.lede / J.pace / J.conversion / J.speed / J.silence / J.works / J.coming   the numbers layer
   Drawing lives in dash-views.js (river, metro, outcome bar); rules in dash-model.js. */
'use strict';
(() => {
const { esc, icon, store } = IC;
const D = window.DASH, V = IC.views, ACT = IC.act;
const J = (IC.journey = {});
const OUTL = { open: 'Open', rejected: 'Rejected', silent: 'Silence: no reply', draft: 'To send', offer: 'Offer' };

const model = () => { const M = D.model(IC.apps()); return { M, S: D.stats(M) }; };
/* ---------- weekly goal (27/11/2026): saved in content/_state/goal.json as { start, changes: [{ from, target }] }.
   A new target applies from the current week on; past weeks keep the target they had. Weeks start on Monday. */
const GOAL_START_OF = () => (((IC.profile && IC.profile().journey) || {}).goalStart) || new Date().toISOString().slice(0, 10); // first Monday of the weekly goal (profile.journey.goalStart)
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const goal = () => { const g = store.get('goal', null); return g && Array.isArray(g.changes) && g.changes.length ? g : { start: GOAL_START_OF(), changes: [{ from: GOAL_START_OF(), target: store.get('weeklyTarget', 5) }] }; };
const targetFor = (w) => { const g = goal(); const k = iso(w); const ch = g.changes.slice().sort((a, b) => a.from.localeCompare(b.from)); return (ch.filter((c) => c.from <= k).pop() || ch[0]).target; };
const target = () => targetFor(D.weekStart(D.TODAY()));
/* daily plan (06/12/2026): goal.json `daily` = CVs to send per working day; shown next to the weekly count */
const dailyT = () => +(goal().daily || 0);
J.sentToday = (M) => { const k = iso(D.TODAY()); return M.filter((m) => m.outcome !== 'draft' && m.sent && iso(m.sent) === k).length; };
const dayLine = (M) => { const t = dailyT(); if (!t) return ''; const n = J.sentToday(M); return `today ${n}/${t}${n >= t ? ' · done' : ''}`; };
J.goalWeeks = (M) => {
  const cur = D.weekStart(D.TODAY()).getTime();
  return D.weeks(D.day(goal().start || GOAL_START_OF()), D.TODAY()).map((w) => {
    const n = M.filter((m) => m.outcome !== 'draft' && m.sent && D.weekStart(m.sent).getTime() === w.getTime()).length;
    const t = targetFor(w);
    return { w, n, t, met: n >= t, current: w.getTime() === cur };
  });
};
J.goalSummary = (M) => {
  const W = J.goalWeeks(M); const done = W.filter((x) => !x.current); const met = done.filter((x) => x.met).length;
  let streak = 0; for (let i = done.length - 1; i >= 0 && done[i].met; i--) streak++;
  return { W, done, met, streak, cur: W.find((x) => x.current) };
};
const pctN = (a, b) => (b ? `${Math.round((a / b) * 100)}%` : '—');

/* ---------- groups the outcome bar, the stations and the filters open */
J.groups = (M) => ({
  open: M.filter((m) => m.outcome === 'open'),
  interview: M.filter((m) => m.rounds > 0),
  rejected: M.filter((m) => m.outcome === 'rejected' && m.rounds === 0),
  silent: M.filter((m) => m.outcome === 'silent' && m.rounds === 0),
  follow: M.filter((m) => m.quietBand === 'follow' || m.quietBand === 'likely'),
  ...Object.fromEntries(D.STAGES.map((_, i) => [`stop${i}`, M.filter((m) => m.outcome !== 'open' && m.outcome !== 'draft' && m.stage === i)])),
  ...Object.fromEntries(D.STAGES.map((_, i) => [`reach${i}`, M.filter((m) => m.outcome !== 'draft' && m.stage >= i)])),
  ...Object.fromEntries(J.goalWeeks ? J.goalWeeks(M).map((x) => [`week${iso(x.w)}`, M.filter((m) => m.outcome !== 'draft' && m.sent && D.weekStart(m.sent).getTime() === x.w.getTime())]) : []),
});

/* ---------- the sentence written from the data */
J.lede = (S, M) => {
  const fu = M.filter((m) => m.quietBand === 'follow' || m.quietBand === 'likely').sort((a, b) => b.quiet - a.quiet);
  const lastWeek = S.thisWeek;
  return `<p class="dash-lede"><b>${S.n}</b> applications since March, <b>${S.thisMonth}</b> this month and <b>${lastWeek}</b> this week. <b class="ok">${S.open}</b> are still open${fu.length ? `; <b>${fu.length}</b> are waiting for a follow-up, starting with ${esc(fu[0].company)}` : ''}.</p>`;
};

/* ============================================================== THE PAGE */
V.journey = (r) => {
  IC.title('Journey · Applications');
  const { M, S } = model();
  const G = J.groups(M);
  const hl = r.q.hl || '';
  const filt = [['', 'All', S.n], ['open', 'Open', G.open.length], ['interview', 'Interviews', G.interview.length], ['rejected', 'Rejected', G.rejected.length], ['silent', 'Silence', G.silent.length], ['follow', 'To follow up', G.follow.length]];
  const hit = hl ? new Set((G[hl] || []).map((m) => m.id)) : null;
  IC.after(() => {
    if (hit) document.querySelectorAll('.chart [data-app]').forEach((g) => g.classList.toggle('hit', hit.has(g.dataset.app)));
    // open scrolled to today (phone, and narrow windows where the river scrolls sideways)
    document.querySelectorAll('#riverScroll, .river-scroll.only-desk').forEach((sc) => { sc.scrollLeft = sc.scrollWidth; });
  });
  return `
  <div class="dash" style="gap:var(--s-6)">
    <section class="card" style="padding:var(--s-6)">
      <div class="row between" style="align-items:flex-start;gap:var(--s-5)">${J.lede(S, M)}${J.pace(S, M)}</div>
      <div style="margin-top:var(--s-5)">${outcomeBarClickable(S)}</div>
      <p class="faint" style="font-size:var(--fs-12);margin-top:8px">${S.n} sent · ${S.draft} to send. “Reached an interview” counts every process with at least one round, whatever happened next. Silence = no reply, recorded as closed.</p>
    </section>

    ${J.goalCard(M)}

    ${J.ratio(M, S)}

    <section class="card" style="padding:var(--s-6)">
      <div class="row between" style="margin-bottom:var(--s-3)"><div><span class="overline">The river · every application, from CV to outcome</span><h2 class="takeaway" style="margin-top:4px">${riverTitle(M)}</h2></div>
        <div class="chips" role="group" aria-label="Highlight">${filt.map(([k, l, n]) => `<a class="chip" href="#/apps?view=journey${k ? '&hl=' + k : ''}" aria-pressed="${hl === k}">${l} <span class="n">${n}</span></a>`).join('')}</div></div>
      <p class="swipe-hint">Newest first · scroll ← for wave 1</p><div class="river-scroll only-desk"><div class="river-inner">${D.river(M, 1080).replace('<svg class="chart"', `<svg class="chart${hit ? ' dim' : ''}"`)}</div></div>
      <div class="river-scroll only-phone" id="riverScroll"><div class="river-inner">${D.river(M, 1080, { newestFirst: true }).replace('<svg class="chart"', `<svg class="chart${hit ? ' dim' : ''}"`)}</div></div>
      ${riverKey()}
      <p class="faint" style="font-size:var(--fs-12);margin-top:8px">The pause is folded so both waves get room: the scale breaks at the zig-zag edges. Outcomes recorded without their real date fade out before the fold instead of ending on an invented day.</p>
    </section>

    <section class="card" style="padding:var(--s-6)">
      <span class="overline">The line · where each process stopped</span><h2 class="takeaway" style="margin:4px 0 var(--s-3)">${lineTitle(S)}</h2>
      <div class="river-scroll"><div class="metro-inner">${D.metro(M, 1080)}</div></div>
      <div class="row" style="margin-top:6px">${D.STAGES.map((s, i) => G[`stop${i}`].length ? `<a class="chip" href="#/apps?view=journey&sheet=stop${i}">${G[`stop${i}`].length} stopped at ${esc(s.split(' ·')[0])}</a>` : '').join('')}</div>
    </section>

    <div class="section-title" style="margin:var(--s-2) 0 0"><h2>The numbers</h2><span class="hint">Every rate with its n. Small samples say so.</span></div>
    <div class="grid dash-grid">
      ${J.conversion(S)}
      ${J.speed(S, M)}
      ${J.silence(M)}
      ${J.coming(M)}
      ${J.works(M)}
    </div>
  </div>${r.q.sheet ? sheet(G[r.q.sheet] || [], sheetTitle(r.q.sheet)) : ''}`;
};

function outcomeBarClickable(S) { return D.outcomeBar(S).replace(/href="#\/apps\?out=(\w+)"/g, (_, k) => `href="#/apps?view=journey&sheet=${k}"`); }
function riverTitle(M) {
  const w1 = M.filter((m) => m.sent && m.sent < D.PAUSE.from), w2 = M.filter((m) => m.sent && m.sent > D.PAUSE.to && m.outcome !== 'draft');
  const w1s = w1.filter((m) => m.outcome === 'silent').length;
  const w2r = w2.filter((m) => m.replied).length;
  return `Wave 1: ${w1s} of ${w1.length} ended in silence. Wave 2: ${w2r} of ${w2.length} have already had an answer`;
}
function lineTitle(S) {
  const before = S.stopAt[0] + S.stopAt[1];
  return `${before} of ${S.closed} closed processes stopped before an interview; of those who reached round 1, ${S.reach[3]} of ${S.reach[2]} got to the hiring manager`;
}
function sheetTitle(k) {
  const T = { open: 'Open', interview: 'Reached an interview', rejected: 'Rejected without an interview', silent: 'Silence', follow: 'To follow up' };
  if (T[k]) return T[k];
  const wk = k.match(/^week(\d{4}-\d{2}-\d{2})$/); if (wk) return `Sent in the week of ${D.fmt(D.day(wk[1]))}`;
  const m = k.match(/^(stop|reach)(\d)$/); if (m) return `${m[1] === 'stop' ? 'Stopped at' : 'Reached'} ${D.STAGES[+m[2]]}`;
  return k;
}
function riverKey() {
  return `<div class="keyrow" style="margin-top:var(--s-3)">
  <span><svg viewBox="0 0 18 14"><line x1="0" x2="14" y1="7" y2="7" stroke="var(--live)" stroke-width="3.4" stroke-linecap="round"/><path d="M12,4 L18,7 L12,10" fill="var(--live)"/></svg>open</span>
  <span><svg viewBox="0 0 18 14"><circle cx="9" cy="7" r="3" fill="none" stroke="var(--hypo)" stroke-width="1.5"/></svg>no news 11+ days</span>
  <span><svg viewBox="0 0 18 14"><line x1="0" x2="12" y1="7" y2="7" stroke="var(--verify)" stroke-width="3.4"/>${D.cross(14, 7, 4, 'var(--verify)', false)}</svg>rejected, on its date</span>
  <span><svg viewBox="0 0 18 14">${D.cross(9, 7, 3.6, 'var(--verify)', true)}</svg>rejected, date not known</span>
  <span><svg viewBox="0 0 22 14">${[0, 6, 12, 18].map((x, i) => `<circle cx="${x + 2}" cy="7" r="1.8" fill="var(--ink-3)" opacity="${1 - i * 0.25}"/>`).join('')}</svg>silence, fades out</span>
  <span><svg viewBox="0 0 18 14">${D.diamond(9, 7, 6, true)}</svg>interview round</span>
  <span><svg viewBox="0 0 18 14">${D.diamond(9, 7, 6, false)}</svg>round, date not known</span>
  <span><svg viewBox="0 0 18 14"><rect x="6" y="4" width="6" height="6" fill="var(--inference)"/></svg>test</span>
</div>`;
}

/* ---------- 1. Volume & pace, with a weekly target the user sets */
J.pace = (S, M) => {
  const t = target(); const p = Math.min(100, Math.round((S.thisWeek / t) * 100));
  return `<div class="pace" aria-label="Pace">
    <div class="ring" style="--p:${p};--c:${S.thisWeek >= t ? 'var(--fact)' : 'var(--hypo)'}"><span>${S.thisWeek}/${t}</span></div>
    <div><div class="overline">This week</div><div style="font-weight:650">${S.thisWeek >= t ? 'Target met' : `${t - S.thisWeek} to go`}</div>
      <label class="faint" style="font-size:var(--fs-12);display:flex;gap:6px;align-items:center;margin-top:4px">Weekly target <input type="number" min="1" max="100" value="${t}" data-change="weeklyTarget" style="width:52px" class="input mono" aria-label="Weekly target" title="A new target applies from this week on"></label>
</div>
  </div>`;
};
IC.change.weeklyTarget = (el) => {
  const n = Math.max(1, Math.min(100, +el.value || 5)); const g = goal(); const from = iso(D.weekStart(D.TODAY()));
  const changes = g.changes.filter((c) => c.from !== from).concat({ from, target: n }).sort((a, b) => a.from.localeCompare(b.from));
  store.set('goal', { ...g, start: g.start || GOAL_START_OF(), changes }); IC.rerender(); IC.toast(`Weekly target: ${n}, from this week on`);
};

/* ---------- the weekly goal, week by week */
J.goalCard = (M) => {
  const { W, done, met, streak, cur } = J.goalSummary(M);
  const max = Math.max(1, ...W.map((x) => Math.max(x.n, x.t)));
  const left = 6 - ((D.TODAY().getDay() + 6) % 7); // days after today until Sunday
  const now = (cur ? (cur.met ? `This week: target met (${cur.n} of ${cur.t})` : `This week: ${cur.t - cur.n} to go, ${left} day${left === 1 ? '' : 's'} left`) : '') + (dayLine(M) ? ` · ${dayLine(M)} (plan: ${dailyT()} a day, Monday to Friday)` : '');
  return `<section class="card" style="padding:var(--s-6)"><div class="row between" style="align-items:flex-start;gap:var(--s-4)"><div><span class="overline">Weekly goal · since ${D.fmt(D.day(goal().start || GOAL_START_OF()))}</span>
      <h2 class="takeaway" style="margin-top:4px">${done.length ? `Target met in ${met} of ${done.length} full week${done.length === 1 ? '' : 's'}` : 'First week of the goal'}${streak > 1 ? ` · ${streak} in a row` : ''}</h2>
      <p class="faint" style="font-size:var(--fs-13);margin-top:4px">${now}</p></div></div>
    <div class="goal-weeks" role="img" aria-label="${W.map((x) => `${D.fmt(x.w)}: ${x.n} of ${x.t}`).join(', ')}">${W.map((x) => `<a class="gw ${x.current ? 'cur' : ''} ${x.met ? 'met' : 'miss'}" href="#/apps?view=journey&sheet=week${iso(x.w)}" title="Week of ${D.fmt(x.w)}: ${x.n} sent, target ${x.t}">
      <span class="gw-n mono">${x.n}<span class="faint">/${x.t}</span></span>
      <span class="gw-col"><i class="gw-bar" style="height:${(x.n / max) * 100}%"></i><i class="gw-t" style="bottom:${(x.t / max) * 100}%"></i></span>
      <span class="gw-l">${D.fmt(x.w)}${x.current ? '<br>now' : ''}</span></a>`).join('')}</div>
    <p class="faint" style="font-size:var(--fs-12);margin-top:8px">Sent = the date of the CV file, Monday to Sunday. The dashed line is the target that applied that week. Change the target in the box above: it applies from this week on and is saved in the app files.</p></section>`;
};

/* ---------- CVs per interview (06/12/2026): how many CVs the user sends for each interview, and from that how many to send a day.
   Interview = invited to at least one round (recruiter screen and written interview included; a booked round counts).
   Only applications sent at least MATURE days ago count: younger ones have not had time to answer. Wave 2 (from November, the current
   CVs and market) is the basis when it has enough applications; otherwise all of them. */
const MATURE = 14;
J.ratioModel = (M) => {
  const today = D.TODAY(); const apps = IC.apps();
  const invited = (m) => { const a = apps.find((x) => x.id === m.id) || {}; return m.rounds > 0 || a.status === 'interview' || (a.events || []).some((e) => e.type === 'interview'); };
  const sent = M.filter((m) => m.outcome !== 'draft' && m.sent);
  const ripe = sent.filter((m) => D.days(m.sent, today) >= MATURE);
  const young = sent.filter((m) => D.days(m.sent, today) < MATURE);
  const wave2 = (m) => m.sent > D.PAUSE.to;
  const set = (L) => { const n = L.length, k = L.filter(invited).length; return { n, k, per: k ? n / k : null }; };
  const all = set(ripe), w2 = set(ripe.filter(wave2));
  const basis = w2.n >= 10 && w2.k ? { ...w2, label: 'after the pause' } : { ...all, label: 'all applications' };
  return { all, w2, basis, young: young.length, youngInv: young.filter(invited).length };
};
J.ratio = (M, S) => {
  const R = J.ratioModel(M); const B = R.basis;
  const want = Math.max(1, Math.min(10, +(goal().interviewsWeek || 2)));
  const per = B.per ? Math.round(B.per * 10) / 10 : null;
  const week = per ? Math.ceil(want * per) : null; const dayN = week ? Math.ceil(week / 5) : null;
  const plan = dailyT(); const expect = per && plan ? Math.round(((plan * 5) / per) * 10) / 10 : null;
  const row = (l, x) => `<tr><td>${l}</td><td class="num mono">${x.n}</td><td class="num mono">${x.k}</td><td class="num mono">${x.per ? `1 every ${Math.round(x.per * 10) / 10}` : '—'}</td></tr>`;
  return `<section class="card ratio" style="padding:var(--s-6)"><span class="overline">From CVs to interviews · applications sent at least ${MATURE} days ago</span>
    <h2 class="takeaway" style="margin-top:4px">${per ? `1 interview every ${per} CVs ${B.label} (${B.k} of ${B.n})` : 'Not enough answers yet to compute the rate'}</h2>
    <div class="ratio-grid">
      <table class="t conv"><thead><tr><th></th><th class="num">CVs</th><th class="num">interviews</th><th class="num">rate</th></tr></thead><tbody>
        ${row('After the pause (wave 2)', R.w2)}${row('All applications', R.all)}</tbody></table>
      ${per ? `<div class="ratio-calc">
        <label class="ratio-in">Interviews I want a week <input type="number" min="1" max="10" value="${want}" data-change="interviewsWeek" class="input mono" style="width:56px" aria-label="Interviews wanted a week"></label>
        <div class="ratio-out"><span class="v mono">${dayN}</span><span class="l">CVs a day, Monday to Friday (${week} a week)</span></div>
        ${expect !== null ? `<p class="faint" style="font-size:var(--fs-13)">Your plan: ${plan} a day = ${plan * 5} a week → about <b>${expect}</b> interview${expect === 1 ? '' : 's'} a week at this rate.</p>` : ''}
      </div>` : ''}
    </div>
    <p class="faint" style="font-size:var(--fs-12);margin-top:8px">Interview = invited to at least one round: recruiter screen, written interview or a booked call. ${R.young} applications sent in the last ${MATURE} days are not counted yet${R.youngInv ? ` (${R.youngInv} already has an interview)` : ''}. ${S.toReply.median !== null ? `Answers come in about ${S.toReply.median} days, so CVs sent this week turn into interviews in two to three weeks. ` : ''}Small numbers: the rate will move as answers arrive.</p></section>`;
};
IC.change.interviewsWeek = (el) => { const n = Math.max(1, Math.min(10, +el.value || 2)); store.set('goal', { ...goal(), interviewsWeek: n }); IC.rerender(); IC.toast(`${n} interview${n === 1 ? '' : 's'} a week: plan updated`); };

/* ---------- 2. Conversion, always with n */
J.conversion = (S) => {
  const rows = D.STAGES.slice(1).map((s, k) => { const i = k + 1; return { s, n: S.reach[i], of: S.reach[i - 1], all: S.reach[0] }; });
  return `<section class="card"><div class="card-head"><h3 class="card-title">${S.reach[1]} of ${S.reach[0]} got an answer; ${S.reach[2]} reached an interview</h3></div>
    <table class="t conv"><thead><tr><th>Step</th><th class="num">n</th><th class="num">of previous</th><th class="num">of all sent</th></tr></thead><tbody>
    <tr><td>Sent</td><td class="num mono">${S.reach[0]}</td><td></td><td></td></tr>
    ${rows.map((r, i) => `<tr><td><a href="#/apps?view=journey&sheet=reach${i + 1}">${esc(r.s)}</a></td><td class="num mono">${r.n}</td><td class="num mono">${pctN(r.n, r.of)} <span class="faint">of ${r.of}</span></td><td class="num mono">${pctN(r.n, r.all)}</td></tr>`).join('')}
    </tbody></table>
    <p class="faint" style="font-size:var(--fs-12);margin-top:8px">Reply = any answer from the company: an interview, a test, a contact, or an explicit rejection. ${S.open} open applications have not had time yet, so these rates will move.</p></section>`;
};

/* ---------- 3. Speed (only where both dates are known) */
J.speed = (S, M) => {
  const dated = M.filter((m) => ['rejected', 'silent'].includes(m.outcome)).length;
  const known = M.filter((m) => m.end).length;
  const item = (v, l, n) => `<div class="stat"><span class="v mono">${v === null ? '—' : v + ' d'}</span><span class="l">${l}</span><span class="n faint">n = ${n}${n < 5 ? ' · too few to judge' : ''}</span></div>`;
  return `<section class="card"><div class="card-head"><h3 class="card-title">${S.toReply.median !== null ? `Answers come in about ${S.toReply.median} days` : 'Not enough dates yet'}</h3></div>
    <div class="stats">${item(S.toReply.median, 'median days to the first answer', S.toReply.n)}${item(S.toReject.median, 'median days to a rejection', S.toReject.n)}</div>
    <p class="faint" style="font-size:var(--fs-12);margin-top:10px">Outcome dates known for ${known} of ${dated} closed applications. Missing dates are left out, never guessed.</p></section>`;
};

/* ---------- 4. Silence on open applications */
J.silence = (M) => {
  const open = M.filter((m) => m.outcome === 'open').sort((a, b) => b.quiet - a.quiet);
  const bands = [['likely', '21+ days', 'Likely closed', 'var(--verify)'], ['follow', '11–21 days', 'Follow up', 'var(--hypo)'], ['normal', '0–10 days', 'Normal', 'var(--live)']];
  return `<section class="card"><div class="card-head"><h3 class="card-title">${open.filter((m) => m.quietBand !== 'normal').length} of ${open.length} open applications have gone quiet</h3></div>
    <div class="stack s3">${bands.map(([k, d, l, c]) => { const L = open.filter((m) => m.quietBand === k); return `<div><div class="row between" style="margin-bottom:6px"><span style="font-weight:650;font-size:var(--fs-14)"><i class="dotk" style="background:${c}"></i>${l} <span class="faint" style="font-weight:500">· ${d}</span></span><span class="mono faint">${L.length}</span></div>
      ${L.length ? `<div class="stack s2">${L.map((m) => `<div class="qrow"><a href="#/apps/${m.id}" class="qn">${esc(m.company)}</a><span class="mono faint">${m.quiet} d</span>${k !== 'normal' ? `<a class="btn sm" href="#/apps/${m.id}?tab=outreach">Follow up</a>` : ''}</div>`).join('')}</div>` : `<p class="faint" style="font-size:var(--fs-13)">None</p>`}</div>`; }).join('')}</div>
    <p class="faint" style="font-size:var(--fs-12);margin-top:10px">Days since the last dated event (sent, test, interview, outreach). “Follow up” opens the Outreach tab, where the message is ready.</p></section>`;
};

/* ---------- 5. What works (interview rate by segment; n < 5 says so) */
J.works = (M) => {
  const sent = M.filter((m) => m.outcome !== 'draft');
  const seg = (title, groups) => `<div class="works-seg"><div class="overline" style="margin-bottom:8px">${title}</div>${groups.map(([label, list]) => { const n = list.length, k = list.filter((m) => m.rounds > 0).length; const small = n < 5; return `<div class="wrow ${small ? 'small' : ''}"><span class="wl" title="${esc(label)}">${esc(label)}</span><span class="wbar"><i style="width:${n ? (k / n) * 100 : 0}%"></i></span><span class="wv mono">${n ? Math.round((k / n) * 100) + '%' : '—'}</span><span class="wn faint">${k}/${n}${small ? ' · too few to judge' : ''}</span></div>`; }).join('')}</div>`;
  const w1 = sent.filter((m) => m.sent && m.sent < D.PAUSE.from), aug = sent.filter((m) => m.sent && m.sent >= D.PAUSE.from && m.sent <= D.PAUSE.to), w2 = sent.filter((m) => m.sent && m.sent > D.PAUSE.to);
  const tierA = sent.filter((m) => m.a.tier === 'A'), tierO = sent.filter((m) => m.a.tier && m.a.tier !== 'A'), tierN = sent.filter((m) => !m.a.tier);
  const ch = {}; sent.forEach((m) => { const k = m.channel || 'not recorded'; (ch[k] = ch[k] || []).push(m); });
  const con = sent.filter((m) => m.contacts > 0), nocon = sent.filter((m) => !m.contacts);
  const fam = {}; sent.forEach((m) => { const k = m.a.roleFamily || 'not recorded'; (fam[k] = fam[k] || []).push(m); });
  return `<section class="card works"><div class="card-head"><h3 class="card-title">What works: interview rate by segment</h3><span class="faint" style="font-size:var(--fs-12)">rate = reached round 1 · k/n</span></div>
    <div class="works-grid">
      ${seg('By wave', [['Wave 1 · before the pause', w1], [`During: ${D.PAUSE.label}`, aug], ['Wave 2 · after the pause', w2]])}
      ${seg('By tier', [['A-tier', tierA], ['Other tiers', tierO], ['Not tiered', tierN]])}
      ${seg('By channel', Object.entries(ch).sort((a, b) => b[1].length - a[1].length))}
      ${seg('Did I contact someone?', [['Yes: hiring manager, recruiter or referrer', con], ['No contact recorded', nocon]])}
      ${seg('By role family', Object.entries(fam).sort((a, b) => b[1].length - a[1].length).slice(0, 5))}
    </div>
    <p class="faint" style="font-size:var(--fs-12);margin-top:10px">Tier, match, role family, channel and contacts were recorded only from November on, so most segments are still small. They fill in as the Outreach tab is used.</p></section>`;
};

/* ---------- 6. Coming up (next 14 days) */
J.coming = (M) => {
  const today = D.TODAY(); const end = new Date(today.getTime() + 14 * 864e5);
  const items = [];
  M.filter((m) => m.outcome === 'open').forEach((m) => {
    const due = new Date(m.lastNews.getTime() + 11 * 864e5);
    if (m.quietBand === 'normal' && due <= end) items.push({ date: due, kind: 'Follow up', m, text: 'reaches 11 days without news' });
    if (m.quietBand !== 'normal') items.push({ date: today, kind: 'Follow up', m, text: `overdue · ${m.quiet} days without news`, overdue: true });
  });
  M.forEach((m) => m.marks.filter((k) => k.date > today && k.date <= end).forEach((k) => items.push({ date: k.date, kind: k.kind === 'test' ? 'Test' : 'Interview', m, text: k.text })));
  items.sort((a, b) => a.date - b.date);
  return `<section class="card"><div class="card-head"><h3 class="card-title">Next 14 days</h3><span class="faint mono" style="font-size:var(--fs-12)">${D.fmt(today)} → ${D.fmt(end)}</span></div>
    ${items.length ? `<div class="stack s2">${items.slice(0, 10).map((i) => `<a class="crow" href="#/apps/${i.m.id}${i.kind === 'Follow up' ? '?tab=outreach' : ''}"><span class="mono cd ${i.overdue ? 'od' : ''}">${i.overdue ? 'now' : D.fmt(i.date)}</span><span><b>${esc(i.m.company)}</b> <span class="faint">· ${i.kind}</span><br><span class="faint" style="font-size:var(--fs-12)">${esc(i.text)}</span></span></a>`).join('')}${items.length > 10 ? `<p class="faint" style="font-size:var(--fs-12)">+${items.length - 10} more</p>` : ''}</div>` : `<div class="empty">${icon('calendar')}<b>Nothing scheduled</b><span>Interviews and tests appear here when they have a date.</span></div>`}
    <p class="faint" style="font-size:var(--fs-12);margin-top:10px">${items.some((i) => i.kind !== 'Follow up') ? '' : 'No interview or test is dated in the next 14 days. '}Follow-ups are computed from the silence rule.</p></section>`;
};

/* ---------- list sheet (click-through for bars, stations, filters) */
function sheet(list, title) {
  const back = location.hash.replace(/&sheet=[^&]+/, '');
  return `<a class="scrim" href="${back}" aria-label="Close" style="padding:0"></a><aside class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <div class="sheet-head"><div style="flex:1"><div class="overline">${list.length} application${list.length === 1 ? '' : 's'}</div><h2 style="font:500 var(--fs-24)/1.2 var(--font-display);margin-top:4px">${esc(title)}</h2></div><a class="btn ghost icon-only" href="${back}" aria-label="Close">${icon('x')}</a></div>
    <div class="sheet-body" style="gap:0;padding:0">${list.sort((a, b) => (b.sent || 0) - (a.sent || 0)).map((m) => `<a class="list-item" href="#/apps/${m.id}"><span class="li-title"><span>${esc(m.company)}</span></span><span class="status ${m.outcome === 'silent' ? 'closed' : m.outcome === 'open' ? (m.a.status) : m.outcome}">${OUTL[m.outcome]}</span><span class="li-sub">${esc(m.role)}</span><span class="li-meta"><span class="num">${D.fmt(m.sent)}</span>${m.rounds ? `<span class="tier">${D.STAGES[m.stage].split(' ·')[0]}</span>` : ''}</span></a>`).join('')}</div></aside>`;
}

/* click a line or dot → open that application */
document.addEventListener('click', (e) => { const g = e.target.closest('.chart [data-app]'); if (g) { e.preventDefault(); IC.go('#/apps/' + g.dataset.app); } });
document.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const g = e.target.closest && e.target.closest('.chart [data-app]'); if (g) IC.go('#/apps/' + g.dataset.app); } });
/* tooltip */
const tip = document.createElement('div'); tip.className = 'tip'; tip.hidden = true; if (document.body) document.body.appendChild(tip); else document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
document.addEventListener('mouseover', (e) => { const g = e.target.closest && e.target.closest('.chart [data-app]'); if (!g) { tip.hidden = true; return; } const m = D.model(IC.apps()).find((x) => x.id === g.dataset.app); if (!m) return;
  tip.innerHTML = `<b>${esc(m.company)}</b>${esc(m.role)}<div class="m">Sent ${D.fmt(m.sent)} · ${OUTL[m.outcome]}${m.outcome === 'open' ? ` · no news ${m.quiet} d` : ['rejected', 'silent'].includes(m.outcome) ? ` · ${m.end ? D.fmt(m.end) : 'date not known'}` : ''}</div><div class="m">Furthest: ${D.STAGES[m.stage]}</div>`; tip.hidden = false; });
document.addEventListener('mousemove', (e) => { if (!tip.hidden) { tip.style.left = Math.min(e.clientX + 14, innerWidth - 310) + 'px'; tip.style.top = e.clientY + 14 + 'px'; } });
window.addEventListener('hashchange', () => { tip.hidden = true; });

/* ============================================================== TODAY: LATEST UPDATES (27/11/2026)
   Replaces «Last interview · process closed» when no interview is coming up: what just happened across every
   application (from events[]), and what is next. Recomputed on every render, so it changes as the files change. */
const EV_LABEL = (e) => ({ applied: 'Applied', reply: 'Answer from the company', screen: 'Call scheduled', interview: `Interview · round ${e.round || 1}`, test: e.self ? `${e.kind ? e.kind[0].toUpperCase() + e.kind.slice(1) : 'Test'} sent` : `Test${e.kind ? ' · ' + e.kind : ''}`, 'follow-up': `Outreach${e.as ? ' to ' + e.as.toLowerCase() : ''}${e.status && e.status !== 'Sent' ? ' · ' + e.status.toLowerCase() : ''}`, rejection: 'Rejected', 'closed-no-reply': 'Closed, no reply', offer: 'Offer' }[e.type] || e.type);
const EV_COLOR = { applied: 'var(--ink-3)', reply: 'var(--live)', screen: 'var(--live)', interview: '#C9932B', test: 'var(--inference)', 'follow-up': 'var(--accent)', rejection: 'var(--verify)', 'closed-no-reply': 'var(--ink-3)', offer: 'var(--fact)' };
const EV_ORDER = { applied: 0, 'follow-up': 1, reply: 2, screen: 3, test: 4, interview: 5, rejection: 6, 'closed-no-reply': 7, offer: 8 };
J.latest = (n = 6) => {
  const todayIso = iso(D.TODAY());
  return IC.apps().flatMap((a) => (a.events || []).filter((e) => e.date && e.date <= todayIso).map((e) => ({ e, a })))
    .sort((x, y) => y.e.date.localeCompare(x.e.date) || String(y.e.rec || '').localeCompare(String(x.e.rec || '')) /* same day: the last one recorded first */ || EV_ORDER[y.e.type] - EV_ORDER[x.e.type]).slice(0, n);
};
IC.updatesHero = () => {
  const { M } = model();
  const L = J.latest(6);
  const fu = M.filter((m) => m.quietBand === 'follow' || m.quietBand === 'likely').sort((a, b) => b.quiet - a.quiet);
  const todayIso = iso(D.TODAY()); const in14 = iso(new Date(D.TODAY().getTime() + 14 * 864e5));
  const soon = IC.apps().flatMap((a) => (a.events || []).filter((e) => ['interview', 'test', 'screen'].includes(e.type) && e.date && e.date > todayIso && e.date <= in14).map((e) => ({ e, a }))).sort((x, y) => x.e.date.localeCompare(y.e.date));
  const G = J.goalSummary(M); const cur = G.cur;
  const rel = (d) => { const r = IC.rel(d); return r === 'today' || r === 'yesterday' ? r : IC.fmtDate(d, false); };
  const last = L[0];
  const head = last ? `Latest: ${esc(last.a.company)} · ${esc(EV_LABEL(last.e).toLowerCase())}, ${rel(last.e.date)}` : 'Nothing recorded yet';
  const items = L.map(({ e, a }) => `<a class="upd" href="#/apps/${a.id}${e.type === 'follow-up' ? '?tab=outreach' : ''}"><span class="upd-dot" style="background:${EV_COLOR[e.type] || 'var(--ink-3)'}"></span><span class="upd-when mono">${rel(e.date)}</span><span class="upd-main"><b>${esc(a.company)}</b> · ${esc(EV_LABEL(e))}<span class="upd-sub">${esc(a.role)}</span></span></a>`).join('');
  const next = [
    ...soon.slice(0, 2).map(({ e, a }) => `<a class="nx" href="#/apps/${a.id}"><span class="mono nx-d">${IC.fmtDate(e.date, false)}</span><span><b>${esc(a.company)}</b> · ${esc(EV_LABEL(e))}</span></a>`),
    ...fu.slice(0, 3).map((m) => `<a class="nx" href="#/apps/${m.id}?tab=outreach"><span class="mono nx-d od">${m.quiet} d</span><span><b>${esc(m.company)}</b> · follow up, no news for ${m.quiet} days</span></a>`),
  ];
  const more = fu.length > 3 ? `<a class="faint" style="font-size:var(--fs-13)" href="#/apps?view=journey&hl=follow">+${fu.length - 3} more to follow up</a>` : '';
  const goalLine = cur ? `<p class="nx-goal"><span class="mono" style="color:${cur.met ? 'var(--fact)' : 'var(--hypo)'}">${cur.n}/${cur.t}</span> sent this week · ${cur.met ? 'target met' : `${cur.t - cur.n} to go`}${dayLine(M) ? ` · ${dayLine(M)}` : ''}</p>` : '';
  return `<section class="hero updates"><div>
      <span class="overline">Latest updates</span>
      <h2 class="upd-head">${head}</h2>
      <div class="upd-list">${items || `<div class="empty">${icon('clock')}<b>No dated events yet</b></div>`}</div>
      <div class="hero-actions"><a class="btn lg" href="#/apps?view=journey">See the journey ${icon('right', 'sm')}</a><a class="btn ghost lg" href="#/apps?view=list">All applications</a></div>
    </div>
    <div class="stack s3"><span class="overline">Next up</span>${goalLine}${next.length ? `<div class="stack s2">${next.join('')}</div>` : `<p class="muted" style="font-size:var(--fs-15)">Nothing due: no follow-up, interview or test in the next 14 days.</p>`}${more}</div></section>`;
};

/* ============================================================== TODAY STRIP */
IC.dashStrip = () => {
  const { M, S } = model(); const t = target();
  const fu = M.filter((m) => m.quietBand === 'follow' || m.quietBand === 'likely').length;
  const G = J.goalSummary(M);
  const mini = D.outcomeBar(S).replace('class="obar"', 'class="obar mini"').replace(/href="#\/apps\?out=(\w+)"/g, (_, k) => `href="#/apps?view=journey&sheet=${k}"`);
  return `<section class="card dash-strip"><div class="row between" style="gap:var(--s-4)">
    <div><span class="overline">Job search</span><p style="font:500 var(--fs-20)/1.3 var(--font-display);margin-top:4px"><span class="mono" style="color:${S.thisWeek >= t ? 'var(--fact)' : 'var(--accent)'}">${S.thisWeek}/${t}</span> sent this week${dayLine(M) ? ` · <span class="mono">${dayLine(M)}</span>` : ''} · <span class="mono" style="color:var(--live)">${S.open}</span> open · <span class="mono" style="color:var(--hypo)">${fu}</span> to follow up</p>${G.done.length ? `<p class="faint" style="font-size:var(--fs-13);margin-top:2px">Weekly target met in ${G.met} of ${G.done.length} full weeks${G.streak > 1 ? `, ${G.streak} in a row` : ''}</p>` : ''}</div>
    <a class="btn" href="#/apps?view=journey">See the journey ${icon('right', 'sm')}</a></div>
    <div style="margin-top:var(--s-3)">${mini}</div></section>`;
};
})();
