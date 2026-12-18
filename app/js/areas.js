/* Four areas (Claude Design, 28/11/2026): Job search · CV creation · My profile · Interviews.
   Replaces the sidebar (IC.rail), the phone bar (IC.bottomNav) and adds one home per area for the phone (#/area/<id>).
   core.js calls IC.rail / IC.bottomNav when they exist. */
'use strict';
(() => {
const { esc, icon, store } = IC;
const V = IC.views;

Object.assign(IC.ICONS, {
  scan: '<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 9h8M8 12h8M8 15h5"/>',
  page: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 11h7M9 14h7M9 17h4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4"/>',
  send: '<path d="m4 12 16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5 20 4"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  zin: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6M11 8v6"/>',
  zout: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M8 11h6"/>',
  xray: '<rect x="3" y="4" width="8" height="16" rx="1.5"/><path d="M14 6h7M14 10h7M14 14h5M14 18h6"/>',
  brief: '<path d="M4 5h16M4 10h10M4 15h16M4 20h8"/>',
  pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4Z"/>',
});

/* Area of every route. */
const AREA_OF = { today: 'job', leads: 'job', apps: 'job', cv: 'cv', stories: 'profile', register: 'profile', i: 'int', study: 'int', aptitude: 'int', live: 'int', debrief: 'int', practice: 'int' };
IC.areaOf = (r) => (r.name === 'area' ? r.parts[1] : AREA_OF[r.name] || 'job');

IC.AREAS = [
  { id: 'job', label: 'Job search', short: 'Jobs', icon: 'briefcase', color: 'var(--area-job)', home: '#/today',
    pages: () => [{ id: 'today', label: 'Today', icon: 'home', href: '#/today' }, { id: 'leads', label: 'Leads', icon: 'inbox', href: '#/leads', count: IC.leadsUI ? IC.leadsUI.newCount() : 0 } /* lead pipeline, 01/12/2026 */, { id: 'apps', label: 'Applications', icon: 'briefcase', href: '#/apps', count: IC.apps().filter((a) => !['rejected', 'closed', 'archived'].includes(a.status)).length }] },
  { id: 'cv', label: 'CV creation', short: 'CV', icon: 'scan', color: 'var(--area-cv)', home: '#/cv',
    pages: () => [{ id: 'cv', label: 'Position analysis', icon: 'scan', href: '#/cv', count: IC.cv ? IC.cv.list().filter((x) => x.status !== 'archived').length : 0 }, ...(IC.cv && IC.cv.list().length ? [{ id: 'cvws', label: 'CV workspace', icon: 'page', href: IC.cv.workspaceHref() } /* 'shell' tag removed 28/11: the adherence check is live */, { id: 'clws', label: 'Cover letter workspace', icon: 'letter', href: IC.cv.letterHref ? IC.cv.letterHref() : '#/cv' } /* 28/11, user request: right after CV workspace */] : [])] },
  { id: 'profile', label: 'My profile', short: 'Profile', icon: 'user', color: 'var(--area-profile)', home: '#/area/profile',
    pages: () => [{ id: 'stories', label: 'Story bank', icon: 'library', href: '#/stories', count: IC.data.storiesTotal }, { id: 'register', label: 'What I said', icon: 'ledger', href: '#/register' }] },
  { id: 'int', label: 'Interviews', short: 'Interviews', icon: 'message', color: 'var(--area-int)', home: '#/area/int',
    pages: () => [{ id: 'study', label: 'Study', icon: 'cards', href: '#/study' }, { id: 'aptitude', label: 'Aptitude', icon: 'target', href: '#/aptitude' }] },
];

/* Interviews: open packs first; a booked one (upcoming / today) lights the area up everywhere. */
IC.interviewsInfo = () => {
  const packs = IC.data.interviews || [];
  // 07/12/2026: open packs by date, the nearest first (folders came alphabetically, so a later pack showed above an earlier one)
  // 08/12/2026: a round already held and logged (kind 'done') leaves the sidebar until the next round is booked; the pack stays reachable from its application (history).
  const open = packs.filter((p) => !['closed', 'done'].includes(IC.interviewState(p).kind)).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const booked = open.filter((p) => ['upcoming', 'today'].includes(IC.interviewState(p).kind)).sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  const last = open.length ? null : packs[0];
  return { open, booked, next: booked[0], last };
};
const subOf = (p) => { const st = IC.interviewState(p); return st.kind === 'upcoming' ? `${p.stage} · ${IC.rel(p.date)}` : st.kind === 'today' ? `${p.stage} · today` : st.kind === 'debrief' ? `${p.stage} · debrief due` : st.kind === 'closed' ? `Closed · ${st.app.status === 'rejected' ? 'not selected' : 'closed'}` : p.stage; };
const shortRel = (p) => { const st = IC.interviewState(p); return st.kind === 'today' ? 'today' : st.n + 'd'; };

IC.rail = (r) => {
  const area = IC.areaOf(r); const cur = r.name === 'apps' ? 'apps' : r.name;
  const II = IC.interviewsInfo();
  const link = (a, n) => `<a class="nav-link ${n.soon ? 'soon' : ''}" href="${n.href}" style="--a:${a.color}" ${(n.id === 'cvws' ? r.name === 'cv' && r.parts[3] === 'cv' : n.id === 'clws' ? r.name === 'cv' && r.parts[3] === 'letter' : cur === n.id && !(r.name === 'cv' && ['cv', 'letter'].includes(r.parts[3]))) ? 'aria-current="page"' : ''} data-tip="${n.label}${n.soon ? ' · shell' : ''}" aria-label="${n.label}">${icon(n.icon)}<span class="lbl">${n.label}</span>${n.count ? `<span class="count">${n.count}</span>` : n.soon ? '<span class="count soon-tag">shell</span>' : ''}</a>`;
  const pack = (p, lit) => { const sub = subOf(p); const tip = `Interview · ${p.company} · ${sub}`; return `<a class="nav-link ws-item ${lit ? 'lit' : ''}" href="#/i/${p.id}" style="--a:var(--area-int)" ${r.name === 'i' && r.parts[1] === p.id ? 'aria-current="page"' : ''} data-tip="${esc(tip)}" aria-label="${esc(tip)}">${icon('message')}<span class="lbl"><span>${esc(p.company)}</span><span class="nav-sub">${esc(sub)}</span></span>${lit ? `<span class="lit-badge" aria-hidden="true">${shortRel(p)}</span>` : ''}</a>`; };
  const group = (a, inner, extra = '') => `<div class="nav-group area ${area === a.id ? 'here' : ''}" style="--a:${a.color}"><span class="overline area-head"><i class="area-dot"></i>${a.label}${extra}</span>${inner}</div>`;
  const groups = IC.AREAS.map((a) => {
    if (a.id !== 'int') { const pages = a.pages(); if (!pages.length) return ''; return group(a, pages.map((n) => link(a, n)).join('')); }
    const lit = II.next ? `<span class="booked" title="Interview booked: ${esc(II.next.company)}">● booked · ${IC.interviewState(II.next).kind === 'today' ? 'today' : 'in ' + IC.interviewState(II.next).n + 'd'}</span>` : '';
    return group(a, II.open.map((p) => pack(p, II.booked.includes(p))).join('') + a.pages().map((n) => link(a, n)).join('') + (II.last ? `<span class="overline nav-sub-head">Last interview</span>${pack(II.last, false)}` : ''), lit);
  }).join('');
  const th = document.documentElement.dataset.theme === 'dark';
  return `<nav class="rail areas" aria-label="Main">
    <a class="brand" href="#/today" data-tip="Today" aria-label="Interview Companion, Today"><span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 512 512"><rect width="512" height="512" rx="114" fill="#A9482A"/><path d="M120 132 H392 A40 40 0 0 1 432 172 V318 A40 40 0 0 1 392 358 H236 L162 414 V358 H120 A40 40 0 0 1 80 318 V172 A40 40 0 0 1 120 132 Z" fill="#F6F3EE"/><rect x="132" y="190" width="220" height="30" rx="15" fill="#1D1B18"/><rect x="132" y="244" width="168" height="30" rx="15" fill="#1D1B18"/><rect x="132" y="298" width="104" height="30" rx="15" fill="#A9482A"/></svg></span><span class="brand-text"><span class="brand-name">Companion</span><br><span class="brand-sub">Job search · Interviews</span></span></a>
    <button class="search-btn" data-act="palette" aria-label="Search everything" data-tip="Search (⌘K)">${icon('search')}<span class="lbl">Search</span><kbd>⌘K</kbd></button>
    ${groups}
    <div class="rail-foot">
      ${['127.0.0.1', 'localhost'].includes(location.hostname) ? `<button class="nav-link" data-act="phonePanel" data-tip="Open on your phone" aria-label="Open on your phone">${icon('phone')}<span class="lbl">Phone</span></button>` : ''}
      <button class="nav-link" data-act="theme" data-tip="${th ? 'Light theme' : 'Dark theme'}" aria-label="Switch theme">${icon(th ? 'sun' : 'moon')}<span class="lbl">${th ? 'Light theme' : 'Dark theme'}</span></button>
      <button class="nav-link" data-act="settings" data-tip="Settings" aria-label="Settings">${icon('settings')}<span class="lbl">Settings</span></button>
    </div>
  </nav>`;
};

IC.bottomNav = (r) => {
  const area = IC.areaOf(r); const II = IC.interviewsInfo();
  const tab = (a) => `<a href="${a.home}" style="--a:${a.color}" class="${a.id === 'int' && II.next ? 'lit' : ''}" ${area === a.id ? 'aria-current="page"' : ''}>${icon(a.icon)}<span>${a.short}</span>${a.id === 'int' && II.next ? `<i class="tab-badge">${shortRel(II.next)}</i>` : ''}</a>`;
  return `<nav class="bottom-nav areas" aria-label="Main">${IC.AREAS.map(tab).join('')}<button data-act="palette">${icon('search')}<span>Search</span></button></nav>`;
};

/* Area homes (the phone's tabs land here for My profile and Interviews; Jobs → Today, CV → Position analysis). */
V.area = (r) => {
  const a = IC.AREAS.find((x) => x.id === r.parts[1]) || IC.AREAS[0];
  IC.title(a.label);
  const II = IC.interviewsInfo();
  const tile = (n, sub = '') => `<a class="area-tile" href="${n.href}" style="--a:${a.color}">${icon(n.icon, 'lg')}<b>${esc(n.label)}</b><span>${sub || (n.count ? n.count + '' : '')}</span></a>`;
  let tiles = a.pages().map((n) => tile(n)).join('');
  if (a.id === 'int') tiles = II.open.map((p) => `<a class="area-tile ${II.booked.includes(p) ? 'lit' : ''}" href="#/i/${p.id}" style="--a:${a.color}">${icon('message', 'lg')}<b>${esc(p.company)}</b><span>${esc(subOf(p))}</span></a>`).join('') + tiles + (II.last ? `<a class="area-tile" href="#/i/${II.last.id}" style="--a:${a.color}">${icon('message', 'lg')}<b>${esc(II.last.company)}</b><span>Last interview · ${esc(subOf(II.last))}</span></a>` : '');
  return IC.topbar(`<b>${a.label}</b>`) + `<div class="page"><h1 class="page-title" style="margin-bottom:var(--s-5)">${a.label}</h1><div class="area-tiles">${tiles}</div></div>`;
};
})();
