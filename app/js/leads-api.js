/* Lead pipeline · real data calls (Claude Code, 01/12/2026). Replaces the prototype's mock.
     GET  /api/leads         leads + ads, broken files, search runs, their state, progress read from the real files
     POST /api/leads/op      one change at a time (decide, patch, undo, letter, sent, unsend, rules, settings, feedback): content/_state/leads.json
     POST /api/leads/finder  shows a file of CV & Cover Letter/ in Finder
   Every change is one small operation on the server, so two open windows do not overwrite each other. */
'use strict';
(() => {
  const REASONS = ['location', 'on-site days', 'language', 'level too low', 'level too high', 'product or industry', 'company', 'not a sales role', 'published pay', 'ad old or closed', 'already applied', 'company rejected me', 'other'];
  let C = { leads: [], errors: [], runs: [], state: {}, progress: {} };
  const st = () => ({ decisions: {}, undo: [], rules: [], settings: { daily: 1, weekendsOff: true }, sent: {}, ...C.state });
  const op = async (body) => {
    const r = await fetch('/api/leads/op', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
    if (!r.ok || d.error) { IC.toast && IC.toast('Not saved: ' + (d.error || 'is the server on?')); throw new Error(d.error || 'HTTP ' + r.status); }
    C.state = d.state; C.progress = d.progress; if (body.op !== 'feedback') feedback();
    return d;
  };
  /* What Codex reads before the next search: Leads (Codex)/FEEDBACK.md, rewritten after their changes. */
  let ft;
  const feedback = () => { clearTimeout(ft); ft = setTimeout(() => { try {
    const M = IC.leadsModel, U = IC.leadsUI; if (!U || !U.D || !IC.data) return;
    const D = { ...U.D, decisions: st().decisions }; const B = M.buckets(D);
    op({ op: 'feedback', text: M.codexText(st().rules, M.reasonCounts(B.passed), M.outcomes(D, B, C.progress), st().settings) }).catch(() => {});
  } catch { /* the page is not ready: written at the next change */ } }, 1500); };
  const today = () => IC.leadsModel.iso(IC.leadsModel.today());
  IC.leads = {
    pollMs: 60000,
    async list() {
      const r = await fetch('/api/leads', { cache: 'no-store' });
      if (!r.ok) throw new Error('The server did not answer (HTTP ' + r.status + ')');
      C = await r.json();
      return { leads: C.leads, errors: C.errors, runs: C.runs, decisions: st().decisions, reasons: REASONS };
    },
    async decide(id, d) { await op({ op: 'decide', id, d: { at: new Date().toISOString(), ...d } }); return st().decisions[id]; },
    async patch(id, d) { await op({ op: 'patch', id, d }); return st().decisions[id]; },
    async cvRequest(id) { await op({ op: 'cvRequest', id }); return st().decisions[id]; },
    async letterRequest(analysisId) { await op({ op: 'request', kind: 'letter', analysisId }); },
    async undo(id) { const r = await op({ op: 'undo', id: id || null }); return r.undone; },
    lastUndo() { const u = st().undo; return u[u.length - 1] || null; },
    async progress(appId) { return C.progress[appId] || {}; },
    progressAll() { return C.progress; },
    async letter(appId, asked) { await op({ op: 'letter', appId, asked: !!asked }); },
    async sent(appId, rec) {
      const date = today(); const was = st().sent[appId];
      if (was && was.date === date) return was; // already recorded today (Ready to send, then «Did you send it?»): one line only
      await op({ op: 'sent', appId, rec: { date, ...rec } });
      const ch = { 'Company portal': 'portal', 'Apply link': 'portal', LinkedIn: 'linkedin', Email: 'email' }[rec.channel] || null;
      const event = `Sent${rec.channel ? ' via ' + rec.channel : ''}${rec.files && rec.files.length ? ' · ' + rec.files.join(', ') : ''}${rec.answers ? ' · Answers to repeat: ' + rec.answers : ''}`;
      IC.setApp(appId, { status: 'applied', date, statusToConfirm: false, ...(ch ? { channel: ch } : {}), addHistory: [{ date, event }], addEvents: [{ type: 'applied', date, dateSource: 'told', ...(ch ? { channel: ch } : {}), note: event.split(' · Answers to repeat')[0] }] });
      return rec;
    },
    async unsend(appId) {
      const rec = st().sent[appId]; await op({ op: 'unsend', appId });
      const a = IC.data.applications.find((x) => x.id === appId);
      IC.setApp(appId, { status: 'draft', addHistory: [{ date: today(), event: 'Taken back: not sent yet (Leads)' }], ...(a ? { events: (a.events || []).filter((e) => !(e.type === 'applied' && rec && e.date === rec.date)) } : {}) });
    },
    async rules(next) { if (next) await op({ op: 'rules', rules: next }); return st().rules; },
    settings() { return st().settings; },
    async setTarget(n, weekendsOff) { const s = st().settings; await op({ op: 'settings', settings: { daily: Math.max(1, Math.min(10, +n || 1)), weekendsOff: weekendsOff === undefined ? s.weekendsOff : !!weekendsOff } }); return st().settings; },
    async finder(file) { const r = await fetch('/api/leads/finder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file }) }); if (!r.ok) throw new Error('not found'); },
    progressKey: () => JSON.stringify([C.progress, C.state.decisions]),
  };

  /* CV link (02/12/2026): a CV PDF published on your own website (profile.cvLink) for forms that ask for a link (scripts/cv-link/publish.mjs) */
  IC.cvLink = {
    all: {},
    async load() { try { const r = await fetch('/api/cv-link', { cache: 'no-store' }); if (r.ok) this.all = await r.json(); } catch { /* server off: no links shown */ } return this.all; },
    async act(body) {
      const r = await fetch('/api/cv-link', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const d = await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
      if (!r.ok || d.error) throw new Error(d.error || 'HTTP ' + r.status);
      this.all = d.all || this.all; return d.link;
    },
    publish(appId, file) { return this.act({ op: 'publish', appId, file }); },
    remove(appId) { return this.act({ op: 'remove', appId }); },
  };
})();
