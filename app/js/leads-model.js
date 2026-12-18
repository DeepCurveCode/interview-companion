/* Lead pipeline · the model (Claude Design, 01/12/2026). Pure rules, no drawing:
   order of the leads, conditions, "already applied", the day plan, the next action, the learning numbers and the text Codex reads.
   Reads IC.leads (the data calls: mocked in the prototype, real files in the app). */
'use strict';
(() => {
const M = (IC.leadsModel = {});
const day = (s) => (s ? new Date(String(s).slice(0, 10) + 'T12:00:00') : null);
const iso = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
M.iso = iso; M.day = day;
M.today = () => { const t = IC.today(); t.setHours(12, 0, 0, 0); return t; };
M.addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
M.weekday = (d) => DOW[day(d).getDay()];
M.isWeekend = (d) => [0, 6].includes(new Date(d).getDay());
/* The next working day (weekends off by default). */
M.nextWorkDay = (from, weekendsOff = true) => { let d = M.addDays(from, 1); while (weekendsOff && M.isWeekend(d)) d = M.addDays(d, 1); return d; };

/* Kinds of role the search looks for: profile.json "lanes" ({ id: label }) wins over these defaults. */
const LANES0 = { 'sales-leadership': 'Sales leadership', 'enterprise-ae': 'Enterprise AE', 'gtm-country-ai': 'GTM / country lead in AI', other: 'Other' };
Object.defineProperty(M, 'LANES', { get() { const p = IC.profile && IC.profile().lanes; return p && typeof p === 'object' ? { ...p, other: p.other || 'Other' } : LANES0; } });
M.SOURCES = { 'company-careers': 'Company careers page', ats: 'ATS page', 'job-board': 'Job board', recruiter: 'Recruiter', other: 'Other' };
M.MODES = { 'on-site': 'On-site', hybrid: 'Hybrid', remote: 'Remote', 'not-stated': 'Not stated' };

/* ---------- conditions: the ad against their standing answers (same rules and words as Pre-flight) */
const LANG_SENT = /[^.\n]*\b(italian|spanish|english|french|german|portuguese|dutch|polish|arabic|swedish|danish|norwegian|finnish|greek|turkish|russian|mandarin|chinese|japanese|hebrew|czech|hungarian|romanian)\b[^.\n]*(fluen|proficien|native|mandatory|required|speak|language)[^.\n]*/gi;
const YEARS_SENT = /[^.\n]*\b\d+\s*\+?\s*years?\b[^.\n]*\b(experience|sales|selling|manag\w*|leading|leadership|closing|quota)\b[^.\n]*/gi; // port: only years of work asked for, not any number of years
const VISA = /[^.\n]*\b(visas?|work permit|right to work|sponsorship|(?:legally )?authori[sz]ed to work|work authori[sz]ation)\b[^.\n]*/i; // port: «executive sponsor» is not a visa
M.conditions = (lead) => {
  const auto = IC.cv && IC.cv.autoBlocker; // exposed by cv-creation.js (one-line edit)
  /* port: an ad open in several places («Remote, Spain; Remote, United Kingdom») is judged on the one that suits them */
  const places = String(lead.location || '').split(';').map((x) => x.trim()).filter(Boolean);
  const best = places.length > 1 ? places.find((x) => (IC.profile().preferredPlaces || []).some((p) => x.toLowerCase().includes(String(p).toLowerCase()))) || places.find((x) => !/united kingdom|\buk\b|london|united states|\busa?\b|switzerland/i.test(x)) || places[0] : lead.location || '';
  const ro = { location: best };
  const jd = lead.jd || '';
  const asks = [];
  if (lead.location || lead.workMode === 'on-site') asks.push({ kind: 'location', text: `${lead.workMode === 'on-site' ? 'On-site' : M.MODES[lead.workMode] || ''} · ${lead.location || 'place not stated'}`, quote: lead.location || '' });
  const visa = jd.match(VISA); asks.push({ kind: 'work-authorization', text: visa ? visa[0].trim() : 'Right to work', quote: visa ? visa[0].trim() : '' });
  /* port: «Portuguese is a plus» is not a condition, and in «German or Spanish» one the user speaks is enough */
  const speak = IC.cv && IC.cv.elig ? IC.cv.elig().languages || [] : [];
  const NAMES = /\b(italian|spanish|english|french|german|portuguese|dutch|polish|arabic|swedish|danish|norwegian|finnish|greek|turkish|russian|mandarin|chinese|japanese|hebrew|czech|hungarian|romanian)\b/gi;
  const asked = (s) => {
    let t = s.split(/;|\.\s/).filter((x) => !/\b(plus|advantage|nice to have|bonus|ideally)\b/i.test(x) || /\bplus (at least )?one\b/i.test(x)).join('; ');
    const mine = (w) => speak.some((x) => x.toLowerCase() === w.toLowerCase());
    if (/\b(one of|either|or)\b/i.test(t)) { const other = (t.match(NAMES) || []).filter((w) => !/english/i.test(w)); if (other.some(mine)) t = t.replace(NAMES, (w) => (mine(w) ? w : '')); }
    return t.trim();
  };
  (jd.match(LANG_SENT) || []).map((s) => ({ s: s.trim(), a: asked(s.trim()) })).filter((x) => (x.a.match(NAMES) || []).length).slice(0, 2).forEach((x) => asks.push({ kind: 'language', text: x.a, show: x.s, quote: x.a }));
  (jd.match(YEARS_SENT) || []).slice(0, 1).forEach((s) => asks.push({ kind: 'experience-years', text: s.trim(), quote: s.trim() }));
  const rows = asks.map((b) => { const a = auto ? auto(b, ro) : null; return { ...b, text: b.show || b.text, state: a ? a.state : null, why: a ? a.why : 'Check it in the ad' }; }).filter((r) => r.state || r.kind !== 'work-authorization' || r.quote);
  const no = rows.filter((r) => r.state === 'no'), check = rows.filter((r) => r.state === 'check' || !r.state);
  const state = no.length ? 'no' : check.length ? 'check' : 'ok';
  const line = state === 'no' ? `${no.length} not met · ${no.map((r) => r.why).join('; ')}` : state === 'check' ? `${check.length} to verify · ${check.map((r) => r.why).join('; ')}` : `All met · ${rows.map((r) => r.why).join('; ')}`;
  return { state, line, rows };
};

/* ---------- already there? Company + title against their applications, by code */
const norm = (s) => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const words = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 2));
const sameTitle = (a, b) => { const A = words(a), B = words(b); if (!A.size || !B.size) return false; let k = 0; A.forEach((w) => B.has(w) && k++); return k / Math.max(A.size, B.size) >= 0.75; }; // max: the same job, not just a similar word set
M.alreadyThere = (lead, apps) => {
  const co = apps.filter((a) => norm(a.company).split(' ')[0] === norm(lead.company).split(' ')[0] && a.status !== 'archived');
  const own = (a) => a.analysisId === lead.id || a.fromLead === lead.id; // the application this lead itself created (Yes)
  const same = co.find((a) => !own(a) && sameTitle(a.role, lead.title));
  const other = co.filter((a) => a !== same && !own(a));
  return { same: same || null, other };
};

/* ---------- freshness / ad state words (never guessed) */
M.fresh = (l) => (l.postedAt ? `Posted ${IC.fmtDate(l.postedAt)}` : l.postedText ? `Posted: “${l.postedText}”` : 'Date not stated');
M.adWord = (l) => (l.adOpen === true ? { k: 'ok', t: `Ad open · checked ${IC.rel(l.checkedAt.slice(0, 10)) || IC.fmtDate(l.checkedAt.slice(0, 10))}` } : l.adOpen === false ? { k: 'no', t: `Ad closed · checked ${IC.fmtDate(l.checkedAt.slice(0, 10))}` } : { k: 'check', t: 'Could not check the ad' });
/* quote → position in the ad (case and spaces forgiven); null = not found */
M.findQuote = (jd, q) => { if (!q) return null; const at = jd.indexOf(q); if (at >= 0) return { at, len: q.length }; const lo = jd.toLowerCase(), qq = q.toLowerCase().replace(/\s+/g, ' ').trim(); const i = lo.replace(/\s+/g, ' ').indexOf(qq); return i >= 0 ? { approx: true, q: qq } : null; };

/* ---------- the Apply link: is it the company's own page, or only a copy of the ad? (added 01/12/2026, Claude Code's request)
   Optional lead field urlKind: 'company' | 'ats' | 'copy' (proposed schema addition). Without it, decided by code: job boards and recruiters are copies. */
const BOARDS = /(^|\.)(linkedin\.com|indeed\.[a-z.]+|glassdoor\.[a-z.]+|stepstone\.[a-z.]+|monster\.[a-z.]+|welcometothejungle\.com|infojobs\.[a-z.]+|xing\.com|totaljobs\.com|reed\.co\.uk|ziprecruiter\.com|otta\.com|wellfound\.com|jobs\.google\.com|talent\.com|jooble\.org)$/i;
M.link = (l) => {
  let host = ''; try { host = new URL(l.url).hostname.replace(/^www\./, ''); } catch { return { ok: false, copy: false, host: '' }; }
  const copy = l.urlKind ? l.urlKind === 'copy' : ['job-board', 'recruiter'].includes(l.source) || BOARDS.test(host);
  return { ok: true, copy, host };
};

/* ---------- order: conditions met first, then open ads, then the newest */
const CRANK = { ok: 0, check: 1, no: 2 }, ARANK = (v) => (v === true ? 0 : v === null ? 1 : 2);
/* port (Claude Code): inside the same conditions, Claude Code's advice comes first (yes, maybe, none, no) */
M.ADVICE = { yes: 'Claude says yes', maybe: 'Claude says maybe', no: 'Claude says no' };
const VRANK = (l) => ({ yes: 0, maybe: 1, no: 3 })[l.advice && l.advice.say] ?? 2;
const last = (l) => (l.advice && l.advice.say === 'no' ? 1 : 0); // a «no» goes last, whatever its conditions
M.order = (list) => list.slice().sort((a, b) => last(a) - last(b) || CRANK[a.cond.state] - CRANK[b.cond.state] || VRANK(a) - VRANK(b) || ARANK(a.adOpen) - ARANK(b.adOpen) || String(b.foundAt).localeCompare(String(a.foundAt)));

/* ---------- buckets: to decide · later · picked · passed · already applied */
M.buckets = (D) => {
  const today = iso(M.today());
  const apps = IC.apps();
  const out = { decide: [], later: [], picked: [], passed: [], already: [] };
  D.leads.forEach((l0) => {
    const dec = D.decisions[l0.id] || null;
    const there = M.alreadyThere(l0, apps);
    const l = { ...l0, dec, there, cond: M.conditions(l0) };
    if (dec && dec.state === 'picked') out.picked.push(l);
    else if (dec && dec.state === 'passed') out.passed.push(l);
    else if (there.same) out.already.push(l);
    else if (dec && dec.state === 'later' && dec.until > today) out.later.push(l);
    else { if (dec && dec.state === 'later') l.back = true; out.decide.push(l); }
  });
  out.decide = M.order(out.decide);
  out.later.sort((a, b) => a.dec.until.localeCompare(b.dec.until));
  return out;
};

/* ---------- steps of a chosen job, from progress (read from files, never ticked) */
M.STEPS = ['Chosen', 'Analysed', 'CV ready', 'Letter', 'Sent'];
M.stepsOf = (p) => {
  const done = [true, p.analysis === 'done', !!(p.cv && p.cv.file && p.cv.checked && !p.cv.toFix), !!(p.letter && (p.letter.ready || p.letter.asked === false)), !!p.sent];
  const cur = done.indexOf(false);
  return { done, cur: cur < 0 ? 5 : cur };
};
/* the one next action */
M.next = (l, p) => {
  const aid = l.dec.analysisId; const app = l.dec.appId;
  if (p.sent) return { k: 'sent', label: `Sent ${IC.fmtDate(p.sent.date)}`, href: `#/apps/${app}` };
  if (p.analysis === 'running') return { k: 'wait', label: 'Analysing the ad…', sub: 'About 25 seconds. You can do something else.' };
  if (p.analysis === 'failed') return { k: 'retry', label: 'Analysis failed · Try again', act: 'ldRetry' };
  if (p.analysis !== 'done') return { k: 'retry', label: 'Start the analysis', act: 'ldRetry' };
  if ((!p.cv || !p.cv.file) && l.dec.cvReq) return { k: 'cvwait', label: l.dec.cvReq.state === 'working' ? 'Claude Code is writing the CV' : 'CV requested', href: `#/cv/a/${aid}`, at: l.dec.cvReq.at };
  if (!p.cv || !p.cv.file) return { k: 'cv', label: 'Prepare the CV', href: `#/cv/a/${aid}`, sub: 'Claude Code is woken up and writes it. The step turns green by itself when the CV is ready.' }; // port, user request of 01/12
  if (!p.cv.checked) return { k: 'go', label: 'Check the CV', href: `#/cv/a/${aid}/cv` };
  if (p.cv.toFix) return { k: 'go', label: `${p.cv.toFix} fix${p.cv.toFix > 1 ? 'es' : ''} open in the CV`, href: `#/cv/a/${aid}/cv` };
  if (!p.letter || p.letter.asked === null || p.letter.asked === undefined) return { k: 'ask', label: 'Does the form ask for a letter?' };
  if (p.letter.asked && !p.letter.ready && p.letter.req) return { k: 'cvwait', label: p.letter.req.state === 'working' ? 'Claude Code is writing the letter' : 'Cover letter requested', href: `#/cv/a/${aid}/letter`, at: p.letter.req.at, letter: true };
  if (p.letter.asked && !p.letter.ready) return { k: 'letter', label: 'Prepare the cover letter', href: `#/cv/a/${aid}/letter`, aid, sub: 'Claude Code is woken up and writes it. Usually 5 minutes.' }; // user request of 01/12
  return { k: 'send', label: 'Ready to send', href: `#/leads/send/${app}` };
};

/* ---------- the day */
/* user rule of 01/12: a job whose CV is ready is in today's plan until it is sent, whatever day it was planned for; the same from the moment the user asks for the CV */
M.planDay = (l, p) => { const today = iso(M.today()); const d = l.dec.planFor || today; return d > today && !(p && p.sent) && ((p && p.cv && p.cv.file) || l.dec.cvReq) ? today : d; };
M.dayPlan = (picked, P, settings) => {
  const T = M.today(); const today = iso(T);
  const jobs = picked.map((l) => ({ l, p: P[l.dec.appId] || {} }));
  const open = jobs.filter((j) => !j.p.sent);
  const due = open.filter((j) => M.planDay(j.l, j.p) <= today).sort((a, b) => (a.l.dec.planFor || '').localeCompare(b.l.dec.planFor || ''));
  const carried = due.filter((j) => j.l.dec.planFor && j.l.dec.planFor < today);
  const later = open.filter((j) => M.planDay(j.l, j.p) > today);
  const sentToday = jobs.filter((j) => j.p.sent && j.p.sent.date === today);
  // a weekend counts as «nothing planned» only when nothing is due or sent: if the user works on a Saturday or Sunday, the plan shows as on any day (06/12/2026)
  const weekend = settings.weekendsOff && M.isWeekend(T) && !due.length && !sentToday.length;
  const target = settings.daily;
  const nextDay = iso(M.nextWorkDay(T, settings.weekendsOff));
  const tomorrow = open.filter((j) => (j.l.dec.planFor || today) <= nextDay);
  return { today, due, carried, later, sentToday, weekend, target, done: sentToday.length >= target, nextDay, tomorrow };
};
/* where a new Yes goes: today if there is room, else the next working day with room */
M.planDateForNew = (picked, P, settings) => {
  const open = picked.filter((l) => !(P[l.dec.appId] || {}).sent);
  let d = M.today(); if (settings.weekendsOff && M.isWeekend(d)) d = M.nextWorkDay(d, true);
  for (let k = 0; k < 30; k++) { const s = iso(d); const n = open.filter((l) => (l.dec.planFor || '') === s).length; if (n < settings.daily) return s; d = M.nextWorkDay(d, settings.weekendsOff); }
  return iso(d);
};

/* ---------- learning: reasons, outcomes, the text Codex reads */
M.reasonCounts = (passed) => { const by = {}; passed.forEach((l) => { const r = l.dec.reason || 'no reason given'; (by[r] = by[r] || []).push(l); }); return Object.entries(by).sort((a, b) => b[1].length - a[1].length); };
M.outcomes = (D, B, P) => {
  const rows = {}; const add = (k, f) => { rows[k] = rows[k] || { found: 0, chosen: 0, sent: 0, interview: 0, rejected: 0 }; rows[k][f]++; };
  const apps = IC.apps();
  const lanes = {}, sources = {};
  D.leads.forEach((l) => {
    const dec = D.decisions[l.id]; const p = dec && dec.appId ? P[dec.appId] || {} : {};
    const app = dec && dec.appId ? apps.find((a) => a.id === dec.appId) : null;
    [[lanes, M.LANES[l.lane] || l.lane], [sources, M.SOURCES[l.source] || l.source]].forEach(([T, k]) => {
      T[k] = T[k] || { found: 0, chosen: 0, sent: 0, interview: 0, rejected: 0 }; T[k].found++;
      if (dec && dec.state === 'picked') T[k].chosen++;
      if (p.sent) T[k].sent++;
      if (app && (app.interviewed || app.status === 'interview')) T[k].interview++;
      if (app && app.status === 'rejected') T[k].rejected++;
    });
  });
  return { lanes, sources };
};
M.codexText = (rules, counts, out, settings) => {
  const L = [];
  L.push('# Feedback for the next search', `Written by the Interview Companion on ${IC.fmtDate(M.today())}. Read this before searching.`, '');
  L.push('## Rules from the user (follow them)');
  L.push(...(rules.length ? rules.map((r) => `- ${r.text}`) : ['- No rules yet.']), '');
  L.push('## Why the user said "Not for me" (counts, most frequent first)');
  L.push(...(counts.length ? counts.map(([r, ls]) => `- ${r}: ${ls.length} (${ls.map((l) => `${l.company}, ${l.title}`).join('; ')})`) : ['- Nothing yet.']), '');
  L.push('## What happened, by kind of role (found · chosen · sent · interview · rejected)');
  Object.entries(out.lanes).forEach(([k, v]) => L.push(`- ${k}: ${v.found} · ${v.chosen} · ${v.sent} · ${v.interview} · ${v.rejected}`));
  L.push('', '## What happened, by source');
  Object.entries(out.sources).forEach(([k, v]) => L.push(`- ${k}: ${v.found} · ${v.chosen} · ${v.sent} · ${v.interview} · ${v.rejected}`));
  L.push('', 'Small numbers prove little. Do not draw conclusions below 10 sent.');
  L.push('', '## Practical', '- One lead = one <id>.json, short quotes copied word for word. Do not copy the ad: Claude Code downloads it.', '- Leave out duplicates of their applications (already-applied.json) and of every job already found (already-found.json: same link, or same company and role). Never guess a posting date.');
  return L.join('\n');
};
M.RULE_TEXT = { location: 'Do not bring me roles in places I have ruled out', 'on-site days': 'Do not bring me roles with more on-site days than hybrid', language: 'Do not bring me roles that need a language I do not speak', 'level too low': 'Do not bring me roles below first-line manager or senior AE', 'level too high': 'Do not bring me executive roles', 'product or industry': 'Do not bring me roles in this industry', company: 'Do not bring me roles from these companies', 'not a sales role': 'Do not bring me roles that are not sales', 'published pay': 'Do not bring me roles whose published pay is below my floor', 'ad old or closed': 'Do not bring me ads older than 30 days or closed', 'already applied': 'Leave out jobs I already applied to', other: 'Write your rule' };
})();
