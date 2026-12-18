/* Job-search dashboard: the data model.
   Turns applications (the real file shape) into typed facts the views draw.
   Every rule here is documented in README §Rules. No dates are invented: unknown stays null. */
'use strict';
(() => {
const D = (window.DASH = window.DASH || {});

D.TODAY = () => { const c = (window.IC && window.IC.store && window.IC.store.get('clock', '')) || ''; const d = c ? new Date(c + 'T12:00:00') : new Date(); d.setHours(12, 0, 0, 0); return d; };
const day = (s) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? new Date(s.slice(0, 10) + 'T12:00:00') : null);
D.day = day;
D.days = (a, b) => Math.round((b - a) / 86400000);
const OPEN = ['applied', 'contact', 'interview', 'offer'];

/* A period with no job search (profile.json → journey.pause), folded in the charts. */
Object.defineProperty(D, 'PAUSE', { get() { const p = ((IC.profile && IC.profile().journey) || {}).pause || { from: '2000-01-01', to: '2000-01-02', label: 'Pause', sub: '' }; return { from: day(p.from), to: day(p.to), label: p.label || 'Pause', sub: p.sub || '' }; } });

const RE = {
  silence: /\bno (reply|news)\b/i,
  reject: /\brejected\b/i,
  test: /\b(test|assessment|psychometric|written interview|GIA)\b/i,
  round: /\bround\s*(\d)\b/i,
  interview: /\binterview|call(s)?\b/i,
  sentEvent: /\b(applied|application sent|cv prepared|cv built|cv v\d|jd saved|cv draft)\b/i,
  outreach: /\b(outreach|connection request|inmail|application message|email to the recruiter)\b/i,
  reply: /\b(round|interview|test|assessment|psychometric|rejected|invited|schedules?|feedback|replied|call with)\b/i,
  self: /\b(report requested|following|portfolio|submitted)\b/i,
};

D.model = (apps) => {
  const today = D.TODAY();
  return apps.map((a) => {
    const sent = day(a.date);
    const hist = (a.history || []).map((h) => ({ date: day(h.date), text: h.event || '' }));
    // events[] (typed, since 27/11/2026) wins over parsing history text; history stays the readable log. Same rules (README §3).
    const E = Array.isArray(a.events) && a.events.length ? a.events.map((e) => ({ ...e, d: day(e.date) })) : null;
    const fieldRounds = a.roundReached ? +String(a.roundReached).replace(/\D/g, '') || 1 : a.interviewed ? 1 : 0;
    const rounds = E ? Math.max(fieldRounds, ...E.filter((e) => e.type === 'interview' && (!e.d || e.d <= today) /* a booked round is not reached yet */).map((e) => +e.round || 1)) : fieldRounds;
    const silent = a.status === 'rejected' && (E ? E.some((e) => e.type === 'closed-no-reply') : hist.some((h) => RE.silence.test(h.text)));
    let outcome = a.status === 'draft' ? 'draft' : OPEN.includes(a.status) ? 'open' : silent ? 'silent' : a.status === 'closed' ? 'silent' : 'rejected';
    if (a.status === 'offer') outcome = 'offer';
    // end date: a dated event that says rejected / no news
    const endEv = E ? E.filter((e) => e.d && ['rejection', 'closed-no-reply'].includes(e.type)).sort((x, y) => x.d - y.d).map((e) => ({ date: e.d })).pop() : hist.filter((h) => h.date && (RE.reject.test(h.text) || RE.silence.test(h.text))).pop();
    const end = ['rejected', 'silent'].includes(outcome) ? (endEv ? endEv.date : null) : null;
    // dated milestones (interviews, tests) — drawn only where the date is known
    const marks = [];
    if (E) E.filter((e) => e.d).forEach((e) => { const k = { test: 'test', interview: 'round', 'follow-up': 'outreach' }[e.type]; if (k) marks.push({ kind: k, date: e.d, text: e.note || (e.type === 'interview' ? `Round ${e.round || ''}`.trim() : e.kind || e.type) }); });
    else hist.forEach((h) => {
      if (!h.date || RE.sentEvent.test(h.text) && !RE.round.test(h.text)) return;
      if (RE.reject.test(h.text) || RE.silence.test(h.text)) return;
      if (/report requested/i.test(h.text)) return;
      if (RE.test.test(h.text) && !/schedul/i.test(h.text)) marks.push({ kind: 'test', date: h.date, text: h.text });
      else if (RE.round.test(h.text) || /interview|schedul/i.test(h.text)) marks.push({ kind: 'round', date: h.date, text: h.text });
      else if (RE.outreach.test(h.text)) marks.push({ kind: 'outreach', date: h.date, text: h.text });
    });
    const datedRounds = marks.filter((m) => m.kind === 'round').length;
    // reply = the company answered in any way: an interview, a test, a contact, or an explicit rejection
    const replied = rounds > 0 || a.status === 'contact' || marks.some((m) => m.kind === 'test') || (E && E.some((e) => ['reply', 'screen'].includes(e.type))) || outcome === 'rejected' || outcome === 'offer';
    const firstReply = E ? (() => { const r = E.filter((e) => e.d && sent && D.days(sent, e.d) >= -3 && ['reply', 'screen', 'interview', 'test', 'rejection', 'offer'].includes(e.type) && !e.self).map((e) => e.d).sort((x, y) => x - y); return r.length ? (r[0] < sent ? sent : r[0]) : null; })() : (() => { const r = hist.filter((h) => h.date && sent && D.days(sent, h.date) >= -3 && RE.reply.test(h.text) && !RE.outreach.test(h.text) && !/report requested|written interview submitted/i.test(h.text)).map((h) => h.date).sort((x, y) => x - y); return r.length ? (r[0] < sent ? sent : r[0]) : null; })();
    // stage reached: 0 sent · 1 reply · 2 round 1 · 3 round 2 (hiring manager) · 4 round 3+ / final · 5 offer
    const stage = outcome === 'offer' ? 5 : rounds >= 3 ? 4 : rounds === 2 ? 3 : rounds === 1 ? 2 : replied ? 1 : 0;
    const lastNews = [...hist.map((h) => h.date), ...(E || []).map((e) => e.d)].filter((d) => d && d <= today).sort((x, y) => y - x)[0] || sent;
    const quiet = outcome === 'open' && lastNews ? D.days(lastNews, today) : null;
    const quietBand = quiet === null ? null : quiet <= 10 ? 'normal' : quiet <= 21 ? 'follow' : 'likely';
    return { a, id: a.id, company: a.company, role: a.role, sent, outcome, silent, rounds, datedRounds, marks, end, replied, firstReply, stage, lastNews, quiet, quietBand, channel: a.channel || '', contacts: (a.contacts || []).length || a.contactsCount || 0 }; // live app: contacts[] (Claude Code, 27/11/2026)
  });
};

/* Weekly buckets (Monday-based) */
D.weekStart = (d) => { const x = new Date(d); const k = (x.getDay() + 6) % 7; x.setDate(x.getDate() - k); x.setHours(12, 0, 0, 0); return x; };
D.weeks = (from, to) => { const out = []; let w = D.weekStart(from); while (w <= to) { out.push(new Date(w)); w = new Date(w); w.setDate(w.getDate() + 7); } return out; };

D.stats = (M) => {
  const today = D.TODAY();
  const sent = M.filter((m) => m.outcome !== 'draft');
  const n = sent.length;
  const by = (o) => M.filter((m) => m.outcome === o).length;
  const reach = [0, 1, 2, 3, 4, 5].map((s) => sent.filter((m) => m.stage >= s).length);
  const wk = D.weekStart(today);
  const month = new Date(today.getFullYear(), today.getMonth(), 1);
  const thisWeek = sent.filter((m) => m.sent && m.sent >= wk).length;
  const thisMonth = sent.filter((m) => m.sent && m.sent >= month).length;
  const closed = sent.filter((m) => ['rejected', 'silent'].includes(m.outcome));
  const stopAt = [0, 1, 2, 3, 4].map((s) => closed.filter((m) => m.stage === s).length);
  const toReply = sent.filter((m) => m.firstReply && m.sent).map((m) => D.days(m.sent, m.firstReply));
  const toReject = sent.filter((m) => m.end && m.sent && m.outcome === 'rejected').map((m) => D.days(m.sent, m.end));
  const median = (xs) => { if (!xs.length) return null; const s = xs.slice().sort((a, b) => a - b); const k = s.length >> 1; return s.length % 2 ? s[k] : Math.round((s[k - 1] + s[k]) / 2); };
  const intClosed = closed.filter((m) => m.rounds > 0).length;
  return { intClosed, rejNoInt: closed.filter((m) => m.rounds === 0 && m.outcome === 'rejected').length, silNoInt: closed.filter((m) => m.rounds === 0 && m.outcome === 'silent').length, followUp: sent.filter((m) => m.quietBand === 'follow').length, likelyClosed: sent.filter((m) => m.quietBand === 'likely').length, total: M.length, n, open: by('open'), draft: by('draft'), rejected: by('rejected'), silent: by('silent'), offer: by('offer'), interviewed: sent.filter((m) => m.rounds > 0).length, beyondR1: sent.filter((m) => m.rounds >= 2).length, reach, thisWeek, thisMonth, stopAt, closed: closed.length, toReply: { median: median(toReply), n: toReply.length }, toReject: { median: median(toReject), n: toReject.length }, undated: M.filter((m) => !m.sent).length };
};

D.STAGES = ['Sent', 'Reply', 'Round 1', 'Round 2 · hiring manager', 'Round 3 · final', 'Offer'];
D.OUT = {
  open: { label: 'Open', color: 'var(--live)' },
  rejected: { label: 'Rejected', color: 'var(--verify)' },
  silent: { label: 'Silence', color: 'var(--ink-3)' },
  draft: { label: 'To send', color: 'var(--ink-3)' },
  offer: { label: 'Offer', color: 'var(--fact)' },
};
})();
