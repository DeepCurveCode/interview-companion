/* Interview Companion — core (redesign by Claude Design, 20/11/2026): data, local store, utils, icons, shell, router, ⌘K.
   Plain JS, no build step. Every view is a function that returns an HTML string; events are
   delegated through data-act="<handler>" attributes (see ACT). */
'use strict';
const IC = (window.IC = { views: {}, act: {}, data: null, route: null });
const ACT = IC.act;

/* ------------------------------------------------------------------ store
   Everything that today lives only in the browser. Keys are documented in README §Data. */
const MEM = {}; // fallback when browser storage is blocked (some previews, private windows)
const store = (IC.store = {
  get(k, d) { try { const raw = localStorage.getItem('ic:' + k); if (raw !== null) return JSON.parse(raw) ?? d; } catch {} return k in MEM ? MEM[k] : d; },
  set(k, v) { MEM[k] = v; try { localStorage.setItem('ic:' + k, JSON.stringify(v)); } catch {} },
});

/* ------------------------------------------------------------------ utils */
const esc = (IC.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
const attr = esc;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
IC.$ = $; IC.$$ = $$;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
IC.today = () => { const c = store.get('clock', ''); const d = c ? new Date(c + 'T09:00:00') : new Date(); d.setHours(9, 0, 0, 0); return d; };
IC.parseDate = (s) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? new Date(s.slice(0, 10) + 'T09:00:00') : null);
IC.fmtDate = (s, withYear = true) => { const d = typeof s === 'string' ? IC.parseDate(s) : s; if (!d) return '—'; return `${d.getDate()} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`; };
IC.daysBetween = (a, b) => Math.round((b - a) / 86400000);
IC.rel = (s) => { const d = IC.parseDate(s); if (!d) return ''; const n = IC.daysBetween(IC.today(), d); if (n === 0) return 'today'; if (n === 1) return 'tomorrow'; if (n === -1) return 'yesterday'; return n > 0 ? `in ${n} days` : `${-n} days ago`; };
IC.slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
IC.words = (s) => String(s || '').toLowerCase().match(/[a-zà-ú0-9€%]+/g) || [];
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
IC.pct = pct;

/* Truth tags as they appear in the data → one CSS class + label. */
IC.truth = (tag) => {
  const t = String(tag || '').toLowerCase().trim();
  const map = { fact: 'Fact', inference: 'Inference', hypothesis: 'Hypothesis', assessment: 'Assessment', 'to verify': 'To verify', draft: 'Draft', approved: 'Approved', strong: 'Strong', partial: 'Partial', gap: 'Gap', public: 'Public', assumption: 'Assumption', won: 'Won', lost: 'Lost', stalled: 'Stalled', open: 'Open', unknown: 'Unknown' };
  return `<span class="truth ${IC.slug(t)}">${esc(map[t] || tag)}</span>`;
};
IC.isUnverified = (tag) => ['hypothesis', 'assessment', 'draft', 'to verify', 'assumption'].includes(String(tag || '').toLowerCase());

/* ------------------------------------------------------------------ icons (inline stroke SVG) */
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-6h4v6"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="m3 13 9 5 9-5"/>',
  cards: '<rect x="4" y="6" width="13" height="15" rx="2"/><path d="M8 3h10a2 2 0 0 1 2 2v12"/>',
  library: '<path d="M4 4v16"/><path d="M8 4v16"/><path d="m12 4.5 4 15.5"/><path d="M16.5 4 20 19"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  ledger: '<path d="M6 3h11a2 2 0 0 1 2 2v16l-3-2-3 2-3-2-3 2V5"/><path d="M9 8h6M9 12h6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/>',
  radio: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4M19 5a10 10 0 0 1 0 14M5 19A10 10 0 0 1 5 5"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alert: '<path d="M12 4 2.5 20h19L12 4Z"/><path d="M12 10v4M12 17h.01"/>',
  file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  kanban: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="10" rx="1.5"/><rect x="17" y="4" width="4" height="13" rx="1.5"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1M10 21v-3h4v3"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/>',
  message: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.6A8 8 0 1 1 21 12Z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  notebook: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 3v18M12 8h4M12 12h4"/>',
  trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  phone: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
  pen: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/>',
  sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  hash: '<path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
};
IC.ICONS = P; // new screens add their icons here (areas.js, Claude Design handoff 28/11/2026)
const icon = (IC.icon = (n, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ''}</svg>`);

/* ------------------------------------------------------------------ data loading
   Reads the real file shapes (README §Data). Fetch first (python3 -m http.server);
   falls back to data/bundle.js when opened from file://. */
function parseFrontMatter(md) {
  const m = md.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  const meta = {}; let body = md;
  if (m) {
    body = m[2];
    m[1].split('\n').forEach((line) => {
      const i = line.indexOf(':'); if (i < 0) return;
      const k = line.slice(0, i).trim(); let v = line.slice(i + 1).trim();
      if (v.startsWith('[') || v.startsWith('"') || v === 'true' || v === 'false' || /^-?\d+(\.\d+)?$/.test(v)) { try { v = JSON.parse(v); } catch {} }
      meta[k] = v;
    });
  }
  const sections = {};
  body.split(/^## /m).slice(1).forEach((chunk) => { const nl = chunk.indexOf('\n'); sections[chunk.slice(0, nl).trim()] = chunk.slice(nl + 1).trim(); });
  return { ...meta, sections };
}
IC.parseFrontMatter = parseFrontMatter;

async function loadData() {
  const B = window.__IC_BUNDLE__;
  const useBundle = B && (window.__IC_SINGLE__ || location.protocol === 'file:');
  try {
    if (useBundle) throw new Error('bundle');
    const get = (p) => fetch('data/' + p, { cache: 'no-store' }).then((r) => { if (!r.ok) throw new Error(p); return p.endsWith('.md') ? r.text() : r.json(); });
    const index = await get('index.json');
    const applications = await get(index.applications);
    const interviews = await Promise.all(index.interviews.map(get));
    const questions = {};
    for (const [id, files] of Object.entries(index.questions)) questions[id] = (await Promise.all(files.map((f) => get('questions/' + f)))).map(parseFrontMatter);
    const stories = await get(index.stories);
    return { applications, interviews, questions, stories, storiesTotal: index.storiesTotal, source: 'files' };
  } catch (e) {
    if (!B) throw e;
    const questions = {}; for (const [id, list] of Object.entries(B.questions)) questions[id] = list.map(parseFrontMatter);
    return { ...B, questions, source: 'bundle' };
  }
}
IC.loadData = loadData;

/* Merge local edits (status, next step, debrief history) over the file data. */
IC.apps = () => {
  const over = store.get('apps', {});
  return IC.data.applications.map((a) => {
    const o = over[a.id] || {};
    return { ...a, ...o, history: [...(a.history || []), ...((o.addHistory || []).map((h) => ({ ...h, local: true })))] };
  });
};
IC.setApp = (id, patch) => { const over = store.get('apps', {}); over[id] = { ...(over[id] || {}), ...patch }; store.set('apps', over); };
IC.pack = (id) => IC.data.interviews.find((p) => p.id === id);
IC.questions = (id) => (IC.data.questions[id] || []).slice().sort((a, b) => (a.order || 0) - (b.order || 0));
IC.studyStatus = (pid, qid) => store.get('study', {})[pid + ':' + qid] || 'todo';
IC.colorFor = (name) => { const pal = ['#0E6656', '#A9482A', '#3A57A6', '#7A4CB0', '#8A5300', '#2F6B2F']; let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return pal[h % pal.length]; };
IC.initials = (s) => String(s).replace(/\(.*?\)/g, '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

/* Readiness: four signals from data that already exists. */
IC.readiness = (pid) => {
  const p = IC.pack(pid); const qs = IC.questions(pid);
  const mastered = qs.filter((q) => IC.studyStatus(pid, q.id) === 'mastered').length;
  const inprog = qs.filter((q) => IC.studyStatus(pid, q.id) === 'progress').length;
  const ticks = store.get('ticks', {})[pid] || [];
  const closed = (p.toVerify || []).filter((v) => ticks.includes(v.id)).length;
  const people = (p.people || []).filter((x) => (x.verified || []).length && (x.priorities || []).length).length;
  const shortlist = (store.get('shortlist', {})[pid] || []).length;
  const rows = [
    { k: 'answers', label: 'Answers mastered', have: mastered + inprog * 0.5, of: qs.length, shown: `${mastered}/${qs.length}`, w: 0.4, go: `#/i/${pid}/qa` },
    { k: 'open', label: 'Open points closed', have: closed, of: (p.toVerify || []).length, shown: `${closed}/${(p.toVerify || []).length}`, w: 0.25, go: `#/i/${pid}/open` },
    { k: 'people', label: 'People researched', have: people, of: (p.people || []).length, shown: `${people}/${(p.people || []).length}`, w: 0.2, go: `#/i/${pid}/people` },
    { k: 'stories', label: 'Stories shortlisted', have: Math.min(shortlist, 3), of: 3, shown: `${shortlist}/3`, w: 0.15, go: `#/stories?for=${pid}` },
  ];
  const score = Math.round(rows.reduce((s, r) => s + (r.of ? (r.have / r.of) * r.w : r.w), 0) * 100);
  const level = score >= 80 ? 'Ready' : score >= 50 ? 'Almost' : 'Not yet';
  const color = score >= 80 ? 'var(--fact)' : score >= 50 ? 'var(--hypo)' : 'var(--verify)';
  return { score, level, color, rows };
};
IC.ring = (r, sm) => `<div class="ring ${sm ? 'sm' : ''}" style="--p:${r.score};--c:${r.color}" role="img" aria-label="Readiness ${r.score}%, ${r.level}"><span>${r.score}${sm ? '' : '%'}</span></div>`;

/* Interview timing relative to the (prototype) clock. */
IC.interviewState = (p) => {
  const d = IC.parseDate(p.date); const n = d ? IC.daysBetween(IC.today(), d) : null;
  // The process ended (the linked application is rejected or closed): no countdown, no debrief due.
  const app = (IC.data?.applications || []).find((a) => a.interviewId === p.id);
  if (app && ['rejected', 'closed'].includes(app.status)) return { kind: 'closed', n, app };
  const logs = store.get('debriefs', []).filter((l) => l.pid === p.id && l.stage === p.stage);
  if (n === null) return { kind: 'tbc', n };
  if (n > 0) return { kind: 'upcoming', n };
  if (n === 0) return logs.length ? { kind: 'done', n, logs } : { kind: 'today', n }; // 08/12/2026: a round held this morning and already logged is done, not «today»
  return { kind: logs.length ? 'done' : 'debrief', n, logs };
};

/* ------------------------------------------------------------------ router */
IC.parseRoute = () => {
  const h = location.hash.replace(/^#\/?/, '') || 'today';
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const q = Object.fromEntries(new URLSearchParams(qs || ''));
  return { parts, q, name: parts[0] || 'today' };
};
IC.go = (h) => { if (location.hash === h) render(); else location.hash = h; };

const NAV = [
  { id: 'today', label: 'Today', icon: 'home', href: '#/today' },
  { id: 'apps', label: 'Applications', icon: 'briefcase', href: '#/apps' },
  // Journey: removed from the sidebar on 28/11/2026; reach it from Applications → Journey
];
// Three areas (28/11/2026): Job search · My profile (used by both CVs and interviews) · Interviews.
// Interim grouping with the current styles; the finished design comes from Claude Design.
const PROFILE = [
  { id: 'stories', label: 'Story bank', icon: 'library', href: '#/stories' },
  { id: 'register', label: 'What I said', icon: 'ledger', href: '#/register' },
];
const PRACTICE = [
  { id: 'study', label: 'Study', icon: 'cards', href: '#/study' },
  { id: 'aptitude', label: 'Aptitude', icon: 'target', href: '#/aptitude' },
];

function rail(r) {
  const cur = r.name; // Journey left the sidebar on 28/11/2026: it is a view inside Applications, which stays highlighted
  const apps = IC.apps();
  const active = apps.filter((a) => !['rejected', 'closed'].includes(a.status)).length;
  const link = (n) => `<a class="nav-link" href="${n.href}" ${cur === n.id ? 'aria-current="page"' : ''} data-tip="${n.label}" aria-label="${n.label}">${icon(n.icon)}<span class="lbl">${n.label}</span>${n.id === 'apps' ? `<span class="count">${active}</span>` : ''}${n.id === 'stories' ? `<span class="count">${IC.data.storiesTotal}</span>` : ''}</a>`;
  // Interviews: one entry per open process, with the interview icon (no company initials).
  // When every process is closed, show only the most recent one under "Last interview".
  const packs = IC.data.interviews || [];
  const openPacks = packs.filter((p) => IC.interviewState(p).kind !== 'closed');
  const shownPacks = openPacks.length ? openPacks : packs.slice(0, 1);
  const wsHead = openPacks.length ? 'Interviews' : 'Last interview';
  const ws = shownPacks.map((p) => {
    const st = IC.interviewState(p);
    const sub = st.kind === 'upcoming' ? `${p.stage} · ${IC.rel(p.date)}` : st.kind === 'debrief' ? `${p.stage} · debrief due` : st.kind === 'closed' ? `Closed · ${st.app.status === 'rejected' ? 'not selected' : 'closed'}` : `${p.stage}`;
    const tip = `${openPacks.length ? 'Interview' : 'Last interview'} · ${p.company} · ${sub}`;
    return `<a class="nav-link ws-item" href="#/i/${p.id}" ${cur === 'i' && r.parts[1] === p.id ? 'aria-current="page"' : ''} data-tip="${esc(tip)}" aria-label="${esc(tip)}">${icon('message')}<span class="lbl"><span>${esc(p.company)}</span><span class="nav-sub">${esc(sub)}</span></span></a>`;
  }).join('');
  return `<nav class="rail" aria-label="Main">
    <a class="brand" href="#/today" data-tip="Today" aria-label="Interview Companion, Today"><span class="brand-mark" aria-hidden="true"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="114" fill="#A9482A"/><path d="M120 132 H392 A40 40 0 0 1 432 172 V318 A40 40 0 0 1 392 358 H236 L162 414 V358 H120 A40 40 0 0 1 80 318 V172 A40 40 0 0 1 120 132 Z" fill="#F6F3EE"/><rect x="132" y="190" width="220" height="30" rx="15" fill="#1D1B18"/><rect x="132" y="244" width="168" height="30" rx="15" fill="#1D1B18"/><rect x="132" y="298" width="104" height="30" rx="15" fill="#A9482A"/></svg></span><span class="brand-text"><span class="brand-name">Companion</span><br><span class="brand-sub">Job search · Interviews</span></span></a>
    <button class="search-btn" data-act="palette" aria-label="Search everything" data-tip="Search (⌘K)">${icon('search')}<span class="lbl">Search</span><kbd>⌘K</kbd></button>
    <div class="nav-group"><span class="overline">Job search</span>${NAV.map(link).join('')}</div>
    <div class="nav-group"><span class="overline">My profile</span>${PROFILE.map(link).join('')}</div>
    <div class="nav-group"><span class="overline">Interviews</span>${openPacks.length ? ws : ''}${PRACTICE.map(link).join('')}${ws && !openPacks.length ? `<span class="overline nav-sub-head">${wsHead}</span>${ws}` : ''}</div><!-- open interviews first; when all are closed, "Last interview" goes last (28/11/2026) -->
    <div class="rail-foot">
      <button class="nav-link" data-act="theme" data-tip="${document.documentElement.dataset.theme === 'dark' ? 'Light theme' : 'Dark theme'}" aria-label="Switch theme">${icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon')}<span class="lbl">${document.documentElement.dataset.theme === 'dark' ? 'Light theme' : 'Dark theme'}</span></button>
      <button class="nav-link" data-act="settings" data-tip="Settings" aria-label="Settings">${icon('settings')}<span class="lbl">Settings</span></button>
    </div>
  </nav>`;
}

function bottomNav(r) {
  const cur = r.name;
  const it = (id, label, ic, href) => `<a href="${href}" ${cur === id || (id === 'i' && cur === 'i') ? 'aria-current="page"' : ''}>${icon(ic)}<span>${label}</span></a>`;
  const p = (IC.data.interviews || []).find((x) => IC.interviewState(x).kind !== 'closed') || IC.data.interviews[0];
  return `<nav class="bottom-nav" aria-label="Main">
    ${it('today', 'Today', 'home', '#/today')}
    ${it('apps', 'Jobs', 'briefcase', '#/apps')}
    ${p ? it('i', 'Interview', 'message', '#/i/' + p.id) : ''}
    <a href="#/practice" ${['practice', 'study', 'stories', 'aptitude', 'register'].includes(cur) ? 'aria-current="page"' : ''}>${icon('cards')}<span>Practice</span></a>
    <button data-act="palette">${icon('search')}<span>Search</span></button>
  </nav>`;
}

IC.topbar = (crumbs, actions = '') => `<header class="topbar" id="topbar">
  <div class="crumbs">${crumbs}</div><div class="spacer"></div>${actions}
  <button class="btn ghost icon-only hide-sm" data-act="palette" aria-label="Search (⌘K)">${icon('search')}</button>
</header>`;

/* ------------------------------------------------------------------ render */
const FULLSCREEN = ['live', 'study', 'debrief', 'remote'];
function render() {
  const r = (IC.route = IC.parseRoute());
  IC.keys = null;
  const view = IC.views[r.name] || IC.views.today;
  const app = $('#app');
  const prevScroll = IC._keepScroll ? window.scrollY : 0;
  let html;
  try { html = view(r); } catch (e) { console.error(e); html = `<div class="page"><div class="empty">${icon('alert')}<b>This screen failed to load.</b><span>${esc(e.message)}</span><a class="btn" href="#/today">Back to Today</a></div></div>`; }
  if (FULLSCREEN.includes(r.name)) app.innerHTML = html;
  else app.innerHTML = `<div class="shell">${(IC.rail || rail)(r)}<div class="main" id="main">${html}</div></div>${(IC.bottomNav || bottomNav)(r)}`; // IC.rail / IC.bottomNav: four areas (areas.js, 28/11/2026); the old rail stays as fallback
  window.scrollTo(0, IC._keepScroll ? prevScroll : 0);
  IC._keepScroll = false;
  if (IC._after) { const f = IC._after; IC._after = null; f(); }
  document.title = `${IC._title || 'Companion'} · Interview Companion`;
}
IC.render = render;
IC.rerender = () => { IC._keepScroll = true; render(); };
IC.after = (f) => { IC._after = f; };
IC.title = (t) => { IC._title = t; };

/* ------------------------------------------------------------------ toast */
IC.toast = (msg, undo) => {
  $('.toast')?.remove();
  const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
  el.innerHTML = `${icon('check', 'sm')}<span>${esc(msg)}</span>${undo ? '<button class="btn sm ghost" style="color:inherit" data-act="undo">Undo</button>' : ''}`;
  IC._undo = undo; document.body.appendChild(el);
  clearTimeout(IC._tt); IC._tt = setTimeout(() => el.remove(), 4200);
};
ACT.undo = () => { IC._undo?.(); $('.toast')?.remove(); IC.rerender(); };

/* ------------------------------------------------------------------ theme & settings */
ACT.theme = () => {
  const cur = document.documentElement.dataset.theme;
  const dark = cur === 'dark' || (cur === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  const next = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = next; store.set('theme', next); IC.rerender();
};
ACT.settings = (el) => {
  closePop();
  const rect = el.getBoundingClientRect();
  const pop = document.createElement('div'); pop.className = 'popover'; pop.id = 'pop';
  const left = Math.min(rect.left, innerWidth - 316); const top = Math.max(12, rect.top - 330);
  pop.style.left = left + 'px'; pop.style.top = top + 'px'; pop.style.position = 'fixed';
  const th = document.documentElement.dataset.theme;
  pop.innerHTML = `<div class="stack s3">
    <b>Settings</b>
    <label class="field">Theme<span class="seg">${['system', 'light', 'dark'].map((t) => `<button data-act="setTheme" data-v="${t}" aria-pressed="${th === t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</span></label>
    <label class="field">Date override <span class="faint" style="font-weight:400">Pretend today is… (leave empty for the real date)</span><input class="input" type="date" value="${store.get('clock', '')}" data-change="setClock"></label>
    <label class="row" style="font-size:var(--fs-14)"><input type="checkbox" ${store.get('blur', true) ? 'checked' : ''} data-change="setBlur"> Blur money figures until hovered (safe when sharing your screen)</label>
    <button class="btn sm" data-act="resetLocal">${icon('undo', 'sm')} Reset local data</button>
  </div>`;
  document.body.appendChild(pop);
  setTimeout(() => document.addEventListener('click', outside, { once: false }), 0);
  function outside(e) { if (!pop.contains(e.target)) { closePop(); document.removeEventListener('click', outside); } }
};
function closePop() { $('#pop')?.remove(); }
ACT.setTheme = (el) => { document.documentElement.dataset.theme = el.dataset.v; store.set('theme', el.dataset.v); closePop(); IC.rerender(); };
IC.change = {};
IC.change.setClock = (el) => { store.set('clock', el.value); closePop(); IC.rerender(); IC.toast(el.value ? `Clock set to ${IC.fmtDate(el.value)}` : 'Clock back to real time'); };
IC.change.setBlur = (el) => { store.set('blur', el.checked); document.body.classList.toggle('no-blur', !el.checked); };
ACT.resetLocal = () => { Object.keys(localStorage).filter((k) => k.startsWith('ic:') && k !== 'ic:theme').forEach((k) => localStorage.removeItem(k)); closePop(); IC.rerender(); IC.toast('Local data cleared'); };
IC.money = (s) => (store.get('blur', true) ? `<span class="priv" tabindex="0" title="Hidden while sharing. Hover or focus to see.">${esc(s)}</span>` : esc(s));

/* ------------------------------------------------------------------ ⌘K command palette */
function paletteIndex() {
  const items = [];
  const add = (kind, title, sub, href, words = '') => items.push({ kind, title, sub, href, hay: (title + ' ' + sub + ' ' + words).toLowerCase() });
  add('Go to', 'Today', 'Home: what to do today', '#/today');
  add('Go to', 'Applications', 'List of every application', '#/apps');
  add('Go to', 'Pipeline', 'Applications by stage', '#/apps?view=board');
  add('Go to', 'Story bank', `${IC.data.storiesTotal} past negotiations + story matcher`, '#/stories');
  add('Go to', 'Aptitude practice', 'Five timed formats', '#/aptitude');
  add('Go to', 'What I said', 'Consistency register', '#/register');
  IC.apps().forEach((a) => add('Application', a.company, `${a.role} · ${a.status}`, `#/apps/${a.id}`, (a.keywords || []).join(' ')));
  IC.data.interviews.forEach((p) => {
    const t = IC.TABS || [];
    t.forEach((tab) => add('Interview', `${p.company} · ${tab.label}`, `${p.stage}`, `#/i/${p.id}/${tab.id}`));
    if (p.gtm?.model) add('Go to', `${p.company} · Numbers model`, 'Editable go-to-market model', `#/i/${p.id}/gtm?ch=numbers`, 'simulator model numbers quota pipeline editable gtm');
    add('Mode', `Go live · ${p.company}`, 'Live interview screen', `#/live/${p.id}`, 'live call');
    add('Mode', `Study · ${p.company}`, 'Flashcards', `#/study/${p.id}`);
    add('Mode', `Debrief · ${p.company}`, '3-minute debrief after the call', `#/debrief/${p.id}`);
    IC.questions(p.id).forEach((q) => add('Question', q.question, `${q.topic} · ${p.company}`, `#/i/${p.id}/qa/${q.id}`, (q.keywords || []).join(' ')));
    (p.results || []).forEach((x) => add('Number', `${x.value} — ${x.label}`, x.source, `#/i/${p.id}/results`));
    (p.asks || []).forEach((x) => add('Ask', x.text, 'Question to ask', `#/i/${p.id}/asks`));
  });
  IC.data.stories.forEach((s) => add('Story', s.alias, `${s.industry} · ${s.outcome} · ${s.year}`, `#/stories?open=${s.id}`, (s.themes || []).join(' ')));
  add('Action', 'Toggle dark / light theme', '', 'act:theme');
  return items;
}
ACT.palette = () => {
  if ($('#palette')) return;
  const idx = paletteIndex();
  const sc = document.createElement('div'); sc.className = 'scrim'; sc.id = 'palette';
  sc.innerHTML = `<div class="palette" role="dialog" aria-modal="true" aria-label="Search everything">
    <div class="palette-input">${icon('search')}<input id="pq" placeholder="Jump to a company, question, number or story…" autocomplete="off" aria-controls="plist" role="combobox" aria-expanded="true"><kbd>esc</kbd></div>
    <div class="palette-list" id="plist" role="listbox"></div>
    <div class="palette-foot"><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span>Numbers, stories, answers: all searchable</span></div>
  </div>`;
  document.body.appendChild(sc);
  let sel = 0, list = [];
  const draw = () => {
    const q = $('#pq').value.trim().toLowerCase();
    const terms = q.split(/\s+/).filter(Boolean);
    list = (terms.length ? idx.filter((i) => terms.every((t) => i.hay.includes(t))) : idx.filter((i) => ['Go to', 'Mode'].includes(i.kind))).slice(0, 40);
    sel = Math.min(sel, Math.max(0, list.length - 1));
    let last = '';
    $('#plist').innerHTML = list.length ? list.map((i, n) => { const g = i.kind !== last ? `<div class="palette-group overline">${i.kind}</div>` : ''; last = i.kind; return `${g}<button class="palette-item" role="option" aria-selected="${n === sel}" data-n="${n}"><span class="pi-main"><span class="pi-title">${esc(i.title)}</span>${i.sub ? `<span class="pi-sub">${esc(i.sub)}</span>` : ''}</span>${icon('right', 'sm')}</button>`; }).join('') : `<div class="empty" style="margin:10px">${icon('search')}<b>Nothing matches “${esc(q)}”</b><span>Try a keyword: berlin, 120%, coaching, bank…</span></div>`;
    $('#plist [aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  };
  const open = (i) => { close(); if (!i) return; if (i.href.startsWith('act:')) ACT[i.href.slice(4)](); else IC.go(i.href); };
  const close = () => sc.remove();
  sc.addEventListener('click', (e) => { if (e.target === sc) close(); const b = e.target.closest('.palette-item'); if (b) open(list[+b.dataset.n]); });
  $('#pq').addEventListener('input', () => { sel = 0; draw(); });
  $('#pq').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, list.length - 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') open(list[sel]);
    else if (e.key === 'Escape') close();
  });
  draw(); $('#pq').focus();
};

/* ------------------------------------------------------------------ delegation */
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const f = ACT[el.dataset.act];
  if (f) { e.preventDefault(); f(el, e); }
});
document.addEventListener('change', (e) => { const el = e.target.closest('[data-change]'); if (el && IC.change[el.dataset.change]) IC.change[el.dataset.change](el, e); });
document.addEventListener('input', (e) => { const el = e.target.closest('[data-input]'); if (el && IC.change[el.dataset.input]) IC.change[el.dataset.input](el, e); });
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); ACT.palette(); return; }
  if (IC.keys && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const tag = (e.target.tagName || '').toLowerCase();
    const typing = ['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable;
    IC.keys(e, typing);
  }
});
window.addEventListener('scroll', () => { $('#topbar')?.classList.toggle('scrolled', scrollY > 4); }, { passive: true });
window.addEventListener('hashchange', () => { IC.keys = null; clearInterval(IC._timer); render(); });

/* Sidebar tooltips: when the rail shows icons only (window ≤ 1024 px), hovering an icon names it at once. */
(() => {
  let tip = null;
  const hide = () => { tip?.remove(); tip = null; };
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest('.rail [data-tip]');
    if (!el || window.innerWidth > 1024) return hide();
    if (tip && tip._for === el) return;
    hide();
    const r = el.getBoundingClientRect();
    tip = document.createElement('div'); tip.className = 'rail-tip'; tip.textContent = el.dataset.tip; tip._for = el;
    document.body.appendChild(tip);
    tip.style.left = r.right + 10 + 'px'; tip.style.top = r.top + r.height / 2 - tip.offsetHeight / 2 + 'px';
  });
  document.addEventListener('mouseout', (e) => { if (tip && !e.relatedTarget?.closest?.('.rail [data-tip]')) hide(); });
  ['scroll', 'hashchange', 'click'].forEach((ev) => window.addEventListener(ev, hide, true));
})();
