/* Real data layer for the redesigned Interview Companion.
   The prototype (Claude Design, 20/11/2026) read sample files from data/ and kept edits in the browser.
   This file replaces that with the dev server (jobsearch-api.js):
   - GET  /api/companion            applications (+ jd), interview packs, questions, customer stories, state files
   - POST /api/applications/<id>    status, next step, history: written into content/_applications/<id>.json
   - POST /api/state/<key>          study, ticks, shortlist, storyNotes, debriefs, apt, goal: content/_state/<key>.json
   Files are the truth, so Claude Code and the page read and write the same thing. */
'use strict';
(() => {
  const FILE_KEYS = ['study', 'ticks', 'shortlist', 'storyNotes', 'debriefs', 'apt', 'goal', 'eligibility']; // goal = weekly target (27/11/2026); eligibility = their standing answers for the pre-flight (28/11/2026)
  const timers = {};
  const post = (url, body) =>
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
      .catch(() => IC.toast && IC.toast('Not saved to file: is the dev server running?'));

  /* store: same API; the keys above are also written to files (debounced). */
  const localSet = store.set.bind(store);
  store.set = (k, v) => {
    localSet(k, v);
    if (k.startsWith('sim:')) { // the go-to-market model of every pack goes in one file: content/_state/sims.json
      clearTimeout(timers.sims);
      timers.sims = setTimeout(() => post('/api/state/sims', allSims()), 400);
      return;
    }
    if (!FILE_KEYS.includes(k)) return;
    clearTimeout(timers[k]);
    timers[k] = setTimeout(() => post('/api/state/' + k, v), 400);
  };

  const allSims = () => Object.fromEntries((IC.data?.interviews || []).map((p) => [p.id, store.get('sim:' + p.id, {})]).filter(([, v]) => Object.keys(v).length));

  /* One-time import of what the classic app kept in this browser. */
  function migrateClassic(data) {
    if (store.get('migratedClassic', false)) return;
    const OLD = { todo: 'todo', learning: 'progress', done: 'mastered' };
    const study = { ...store.get('study', {}) };
    const ticks = { ...store.get('ticks', {}) };
    let changed = false;
    data.interviews.forEach((p) => {
      let old;
      try { old = JSON.parse(localStorage.getItem('interview-companion:' + p.id) || 'null'); } catch { old = null; }
      if (!old) return;
      Object.entries(old.status || {}).forEach(([qid, s]) => { const k = p.id + ':' + qid; if (OLD[s] && !study[k]) { study[k] = OLD[s]; changed = true; } });
      const ids = new Set((p.toVerify || []).map((v) => v.id));
      const t = new Set(ticks[p.id] || []);
      Object.entries(old.checked || {}).forEach(([id, on]) => { if (on && ids.has(id) && !t.has(id)) { t.add(id); changed = true; } });
      ticks[p.id] = [...t];
    });
    if (changed) { store.set('study', study); store.set('ticks', ticks); }
    try {
      const st = JSON.parse(localStorage.getItem('interview-companion:customer-stories') || 'null');
      if (st) {
        const first = data.interviews[0]?.id;
        const stars = Object.keys(st.star || {}).filter((id) => st.star[id]);
        if (first && stars.length) { const sl = { ...store.get('shortlist', {}) }; sl[first] = [...new Set([...(sl[first] || []), ...stars])]; store.set('shortlist', sl); }
        const notes = Object.fromEntries(Object.entries(st.notes || {}).filter(([, v]) => v));
        if (Object.keys(notes).length) store.set('storyNotes', { ...notes, ...store.get('storyNotes', {}) });
      }
      const gia = JSON.parse(localStorage.getItem('gia:history') || 'null');
      const NAME = { Reasoning: 'reasoning', 'Perceptual Speed': 'perceptual', 'Number Speed & Accuracy': 'number', 'Word Meaning': 'word', 'Spatial Visualisation': 'spatial' };
      if (Array.isArray(gia) && gia.length && !store.get('apt', []).length) {
        const year = new Date().getFullYear();
        const apt = gia.filter((h) => NAME[h.name] && h.n).map((h) => {
          const m = String(h.when || '').match(/(\d{2})\/(\d{2})/);
          const date = m ? `${year}-${m[2]}-${m[1]}` : new Date().toISOString().slice(0, 10);
          return { test: NAME[h.name], mode: 'test', date, correct: h.ok, attempted: h.n, score: Math.round((h.ok / h.n) * 100), from: 'classic trainer' };
        });
        if (apt.length) store.set('apt', apt);
      }
    } catch { /* nothing to import */ }
    store.set('migratedClassic', true);
  }

  /* One-time import of the go-to-market model values typed in the classic app (separate flag: added later). */
  function migrateSims(data) {
    if (store.get('migratedSims', false)) return;
    let any = false;
    data.interviews.forEach((p) => {
      let old;
      try { old = JSON.parse(localStorage.getItem('interview-companion:' + p.id) || 'null'); } catch { old = null; }
      if (old && old.sim && Object.keys(old.sim).length && !Object.keys(store.get('sim:' + p.id, {})).length) { localSet('sim:' + p.id, old.sim); any = true; }
    });
    if (any) post('/api/state/sims', allSims());
    store.set('migratedSims', true);
  }

  IC.profile = () => (IC.data && IC.data.profile) || {}; // profile.json (see profile.example.json)
  IC.loadData = async () => {
    const r = await fetch('/api/companion', { cache: 'no-store' });
    if (!r.ok) throw new Error('companion api');
    const d = await r.json();
    // Files win over this browser; a key with no file yet keeps the browser value and is written out.
    FILE_KEYS.forEach((k) => {
      if (d.state && d.state[k] !== undefined) localSet(k, d.state[k]);
      else { const v = store.get(k, undefined); if (v !== undefined) post('/api/state/' + k, v); }
    });
    if (d.state && d.state.sims) Object.entries(d.state.sims).forEach(([id, v]) => localSet('sim:' + id, v));
    const questions = {};
    for (const [id, list] of Object.entries(d.questions || {})) questions[id] = list.map(IC.parseFrontMatter);
    const data = { applications: d.applications, interviews: d.interviews, questions, stories: d.stories, storiesTotal: d.stories.length, cvFiles: d.cvFiles || [], profile: d.profile || {}, source: 'files' };
    IC.data = IC.data || data; // allSims() needs the pack list during the import
    migrateClassic(data);
    migrateSims(data);
    return data;
  };

  /* Applications come straight from the files; edits are written back. */
  IC.apps = () => IC.data.applications.map((a) => ({ ...a, history: a.history || [] }));
  IC.setApp = (id, patch) => {
    const a = IC.data.applications.find((x) => x.id === id);
    if (!a) return;
    const { addHistory, addEvents, ...rest } = patch;
    const next = { ...rest };
    // events[] (typed log for the dashboard, 27/11/2026). An interview round already on file gets its date filled in, not duplicated.
    if (addEvents && addEvents.length) {
      const ev = (a.events || []).map((e) => ({ ...e }));
      addEvents.forEach((e) => {
        const same = e.type === 'interview' ? ev.find((x) => x.type === 'interview' && +x.round === +e.round) : ev.find((x) => x.type === e.type && x.date === e.date && (x.note || '') === (e.note || ''));
        if (same) { if (!same.date && e.date) Object.assign(same, e); } else ev.push({ rec: new Date().toISOString(), ...e }); // rec = when it was recorded: the order inside one day
      });
      next.events = ev;
    }
    if (addHistory) {
      const have = new Set((a.history || []).map((h) => h.date + '|' + h.event));
      const add = addHistory.filter((h) => !have.has(h.date + '|' + h.event)).map(({ local, ...h }) => h);
      if (add.length) next.history = [...(a.history || []), ...add];
    }
    Object.assign(a, next);
    post('/api/applications/' + id, next).then((saved) => { if (saved && saved.id) Object.assign(a, saved); });
  };

  /* Position analysis → application (To send / Archive), Claude Code 28/11/2026. The server writes the file and its history line;
     the same position updates its own application, never a duplicate. Returns the application. */
  IC.createFromAnalysis = async (result, { status = 'draft', edits = {} } = {}) => {
    const ro = { ...result.analysis.role, ...edits };
    const r = await fetch('/api/applications/from-analysis', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ analysisId: result.id || null, appId: result.appId || null, status, role: { company: ro.company, title: ro.title, location: ro.location || '' }, jdText: result.jdText || '' }) });
    const app = await r.json().catch(() => ({ error: 'HTTP ' + r.status }));
    if (!r.ok || app.error) throw new Error(app.error || 'HTTP ' + r.status);
    const i = IC.data.applications.findIndex((x) => x.id === app.id);
    if (i >= 0) IC.data.applications[i] = { ...IC.data.applications[i], ...app }; else IC.data.applications.push(app);
    return app;
  };

  /* Files linked to an application, newest first (from CV & Cover Letter/). */
  IC.filesFor = (a) => {
    const keys = (a.fileMatch || []).map((k) => k.toLowerCase());
    if (!keys.length) return [];
    return (IC.data.cvFiles || [])
      .filter((f) => keys.some((k) => f.name.toLowerCase().includes(k)))
      .sort((x, y) => (y.modified || '').localeCompare(x.modified || ''));
  };

  /* Minimal Markdown for job descriptions: headings, bullets, bold, paragraphs. */
  IC.md = (src) => {
    const inline = (s) => IC.esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\*(.+?)\*/g, '<i>$1</i>');
    const out = []; let list = false;
    String(src || '').split('\n').forEach((line) => {
      const h = line.match(/^(#{1,4})\s+(.*)/); const li = line.match(/^\s*[-*]\s+(.*)/);
      if (!li && list) { out.push('</ul>'); list = false; }
      if (h) out.push(`<h${Math.min(h[1].length + 1, 4)} class="md-h">${inline(h[2])}</h${Math.min(h[1].length + 1, 4)}>`);
      else if (li) { if (!list) { out.push('<ul class="md-ul">'); list = true; } out.push(`<li>${inline(li[1])}</li>`); }
      else if (line.trim()) out.push(`<p>${inline(line)}</p>`);
    });
    if (list) out.push('</ul>');
    return `<div class="md">${out.join('')}</div>`;
  };

  /* Reload the files when the window gets focus (Claude Code may have changed them). */
  document.addEventListener('pointerdown', () => { IC._pressed = true; }, true);
  IC.released = async () => { for (let i = 0; IC._pressed && i < 40; i++) await new Promise((r) => setTimeout(r, 60)); };
  ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => setTimeout(() => { IC._pressed = false; }, 30), true));
  let busy = false;
  window.addEventListener('focus', async () => {
    if (busy || !IC.data || ['live', 'study', 'debrief'].includes(IC.route?.name) || IC.apt?.run) return;
    if (document.activeElement && ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
    busy = true;
    /* 01/12: redraw only if something changed, and never between the press and the release of a click (the first click on coming back was lost) */
    try { const next = await IC.loadData(); await IC.released(); if (JSON.stringify(next) !== IC._dataSig) { IC._dataSig = JSON.stringify(next); IC.data = next; IC.rerender(); } } catch { /* keep what is on screen */ }
    busy = false;
  });
})();
