/* Job-search dashboard: SVG pieces. Inline SVG only, no chart library.
   Each function returns an SVG/HTML string; hover and click work through data-app="<id>". */
'use strict';
(() => {
const D = window.DASH;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
D.esc = esc;
const M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
D.fmt = (d) => (d ? `${d.getDate()} ${M3[d.getMonth()]}` : 'date not known');

/* ---------- The folded time scale.
   Wave 1 (before the pause) and wave 2 (after it) get room; the pause (profile.journey.pause) is folded into a fixed chapter.
   The fold is drawn (zig-zag edges + label) so the scale break is never hidden. */
D.scale = (W, opt = {}) => {
  const segs = opt.segs || [
    { from: D.day('2026-03-01'), to: D.day('2026-06-01'), w: 0.46 },
    { from: D.day('2026-06-01'), to: D.day('2026-11-01'), w: 0.17, fold: true },
    { from: D.day('2026-11-01'), to: D.day('2026-12-01'), w: 0.37 },
  ];
  let acc = 0; segs.forEach((s) => { s.x0 = acc * W; acc += s.w; s.x1 = acc * W; });
  const x = (d) => {
    if (!d) return null;
    const s = segs.find((g) => d >= g.from && d < g.to) || (d < segs[0].from ? segs[0] : segs[segs.length - 1]);
    const t = Math.max(0, Math.min(1, (d - s.from) / (s.to - s.from)));
    return s.x0 + t * (s.x1 - s.x0);
  };
  return { x, segs, W, fold: segs.find((s) => s.fold) };
};

function monthTicks(sc, y, h) {
  const out = [];
  for (let m = 2; m <= 11; m++) {
    const d = new Date(2026, m, 1, 12); const X = sc.x(d);
    const inFold = d > sc.fold.from && d < sc.fold.to;
    if (inFold) continue;
    out.push(`<line x1="${X}" x2="${X}" y1="${y}" y2="${y + h}" stroke="var(--line)" stroke-width="1"/>`);
    if (m < 11 || true) { const nx = sc.x(new Date(2026, m + 1, 1, 12)); if (!(new Date(2026, m, 15) > sc.fold.from && new Date(2026, m, 15) < sc.fold.to) && m <= 10) out.push(`<text x="${(X + Math.min(nx, sc.W)) / 2}" y="${y + h + 16}" text-anchor="middle" class="tick">${M3[m]}</text>`); }
  }
  return out.join('');
}
function foldBand(sc, y, h, labels = true) {
  const f = sc.fold; const zz = (X, dir) => { let p = `M${X},${y}`; for (let k = 0; k <= h; k += 10) p += ` L${X + (k / 10) % 2 * 5 * dir},${y + k}`; return p; };
  return `<g class="fold" aria-label="${D.PAUSE.label}">
    <rect x="${f.x0}" y="${y}" width="${f.x1 - f.x0}" height="${h}" fill="url(#foldfill)"/>
    <path d="${zz(f.x0, 1)}" fill="none" stroke="var(--line-strong)" stroke-width="1"/><path d="${zz(f.x1, -1)}" fill="none" stroke="var(--line-strong)" stroke-width="1"/>
    ${labels ? `<text x="${(f.x0 + f.x1) / 2}" y="${y + 18}" text-anchor="middle" class="fold-t">${D.PAUSE.label}</text><text x="${(f.x0 + f.x1) / 2}" y="${y + 34}" text-anchor="middle" class="fold-s">${D.PAUSE.sub || ''}</text>` : ''}
  </g>`;
}
const DEFS = `<defs>
  <pattern id="foldfill" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="var(--accent-soft)"/><line x1="0" y1="0" x2="0" y2="8" stroke="var(--accent)" stroke-opacity=".12" stroke-width="3"/></pattern>
  <linearGradient id="fadeR" x1="0" x2="1"><stop offset="0" stop-color="var(--verify)" stop-opacity="1"/><stop offset="1" stop-color="var(--verify)" stop-opacity=".08"/></linearGradient>
  <linearGradient id="fadeS" x1="0" x2="1"><stop offset="0" stop-color="var(--ink-3)" stop-opacity=".9"/><stop offset="1" stop-color="var(--ink-3)" stop-opacity="0"/></linearGradient>
</defs>`;

/* ---------- Outcome bar (always on top) */
D.outcomeBar = (S) => {
  const parts = [
    { k: 'open', n: S.open, label: 'open', c: 'var(--live)', ink: 'var(--live-ink)' },
    { k: 'interview', n: S.intClosed, label: 'reached an interview', short: 'interview', c: '#C9932B', ink: '#1D1B18' },
    { k: 'rejected', n: S.rejNoInt, label: 'rejected', c: 'var(--verify)', ink: 'var(--bg)' },
    { k: 'silent', n: S.silNoInt, label: 'silence', c: 'var(--sunken)', ink: 'var(--ink-2)', dashed: true },
  ];
  const tot = parts.reduce((s, p) => s + p.n, 0);
  return `<div class="obar" role="img" aria-label="${parts.map((p) => `${p.n} ${p.label}`).join(', ')}">${parts.map((p) => `<a class="obar-part ${p.dashed ? 'dashed' : ''}" href="#/apps?out=${p.k}" style="flex:${p.n} 1 0;background:${p.c};color:${p.ink}"><b class="mono">${p.n}</b><span class="full">${p.label}</span><span class="short">${p.short || p.label}</span></a>`).join('')}</div>`;
};

/* ---------- Concept A: THE RIVER */
D.river = (M, W = 1120, opt = {}) => {
  const sc = D.scale(W);
  const today = D.TODAY();
  const rows = M.filter((m) => m.sent && m.outcome !== 'draft').sort((a, b) => (a.sent - b.sent || a.company.localeCompare(b.company)) * (opt.newestFirst ? -1 : 1));
  // Row spacing (RH) and mark size (K) are separate: more room between lines, same line thickness (27/11/2026).
  const RH = opt.rowH || 22, K = 15, top = 64, H = top + rows.length * RH + 40;
  const weeks = D.weeks(D.day('2026-03-02'), today);
  const perWeek = weeks.map((w) => ({ w, n: rows.filter((m) => D.weekStart(m.sent).getTime() === w.getTime()).length }));
  const maxW = Math.max(...perWeek.map((p) => p.n));
  const shelf = sc.fold.x0 - 4; // where wave-1 outcomes with unknown dates are parked
  const tx = sc.x(today);
  const g = [];
  // rhythm strip
  perWeek.forEach((p) => { if (!p.n) return; const x0 = sc.x(p.w), x1 = sc.x(new Date(p.w.getTime() + 6 * 864e5)); const h = (p.n / maxW) * 38; g.push(`<rect x="${x0 + 1}" y="${44 - h}" width="${Math.max(3, x1 - x0 - 2)}" height="${h}" rx="2" fill="var(--ink-2)" opacity=".75"><title>Week of ${D.fmt(p.w)}: ${p.n} sent</title></rect>`); });
  g.push(`<text x="0" y="12" class="lab">Sent per week</text>`);
  // rows
  rows.forEach((m, i) => {
    const y = top + i * RH + RH / 2; const x0 = sc.x(m.sent);
    const col = m.outcome === 'open' ? 'var(--live)' : m.outcome === 'rejected' ? 'var(--verify)' : 'var(--ink-3)';
    let s = '';
    if (m.outcome === 'open') {
      s += `<line x1="${x0}" x2="${tx - 6}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="${K * 0.42}" stroke-linecap="round"/><path d="M${tx - K * 0.64},${y - K * 0.3} L${tx},${y} L${tx - K * 0.64},${y + K * 0.3}" fill="${col}"/>`;
      if (m.quietBand === 'follow' || m.quietBand === 'likely') s += `<circle cx="${tx + K * 0.75}" cy="${y}" r="${K * 0.28}" fill="none" stroke="var(--hypo)" stroke-width="2"><title>No news for ${m.quiet} days</title></circle>`;
    } else if (m.end) {
      const x1 = sc.x(m.end);
      s += `<line x1="${x0}" x2="${x1}" y1="${y}" y2="${y}" stroke="${col}" stroke-width="${K * 0.42}" stroke-linecap="round"/>${cross(x1, y, K * 0.55, col, false)}`;
    } else {
      // date not known: fade towards the shelf; rejected gets a hollow ✕ on the shelf, silence just fades out
      const x1 = Math.max(x0 + 24, shelf);
      const th = K * 0.36;
      if (m.outcome === 'rejected') s += `<rect x="${x0}" y="${y - th / 2}" width="${x1 - x0}" height="${th}" rx="${th / 2}" fill="url(#fadeR)"/>`;
      else { const len = x1 - x0; const step = 6; for (let k = 0; k <= len; k += step) { const t = k / len; s += `<circle cx="${x0 + k}" cy="${y}" r="${t < 0.15 ? th / 2 + 0.3 : th / 2 - 0.2}" fill="var(--ink-3)" opacity="${(0.95 - t * 0.9).toFixed(2)}"/>`; } }
      if (m.outcome === 'rejected') s += cross(x1, y, K * 0.5, col, true);
      if (m.sent > sc.fold.from && m.sent < sc.fold.to) { /* August: inside the fold */ }
    }
    // interview rounds: filled diamond if dated, hollow if the date is not known (placed just before the end)
    const dated = m.marks.filter((k) => k.kind === 'round');
    dated.forEach((k) => { s += diamond(sc.x(k.date), y, K * 0.75, true); });
    const undated = Math.max(0, m.rounds - dated.length);
    const endX = m.end ? sc.x(m.end) : m.outcome === 'open' ? tx : Math.max(x0 + 24, shelf);
    for (let r = 0; r < undated; r++) { const dx = m.sent > sc.fold.from && m.sent < sc.fold.to ? x0 + K * 1.3 + r * K * 0.95 : endX - K * 1.3 - (undated - 1 - r) * K * 0.95; s += diamond(dx, y, K * 0.75, false); }
    m.marks.filter((k) => k.kind === 'test').forEach((k) => { s += `<rect x="${sc.x(k.date) - K * 0.3}" y="${y - K * 0.3}" width="${K * 0.6}" height="${K * 0.6}" fill="var(--inference)"><title>Test · ${D.fmt(k.date)}</title></rect>`; });
    const label = m.rounds > 0 ? `<text x="${(m.outcome === 'open' ? tx : endX) + K}" y="${y + 3.5}" class="rl">${esc(m.company)}</text>` : '';
    g.push(`<g class="row" data-app="${m.id}" tabindex="0"><rect x="${x0 - 4}" y="${y - RH / 2}" width="${Math.max(30, (m.outcome === 'open' ? tx : endX) - x0 + 10)}" height="${RH}" fill="transparent"/>${s}${label}</g>`);
  });
  // today
  g.push(`<line x1="${tx}" x2="${tx}" y1="${top - 6}" y2="${H - 30}" stroke="var(--ink)" stroke-width="1" stroke-dasharray="2 3"/><text x="${tx}" y="${top - 10}" text-anchor="middle" class="lab">today</text>`);
  // shelf label
  g.push(`<text x="${shelf - 6}" y="${top + 4}" text-anchor="end" class="lab">date not known →</text>`);
  return `<svg class="chart" viewBox="-8 0 ${W + 120} ${H + 10}" width="100%" role="img" aria-label="River: each application is a line from the day the CV was sent to its outcome">${DEFS}
    ${foldBand(sc, 52, H - 74)}${monthTicks(sc, top - 4, H - top - 26)}${g.join('')}</svg>`;
};
function cross(x, y, r, col, hollow) { return hollow ? `<g stroke="${col}" stroke-width="1.6" opacity=".85"><circle cx="${x}" cy="${y}" r="${r + 1.5}" fill="var(--surface)" stroke-dasharray="1.5 1.5"/><path d="M${x - r * 0.6},${y - r * 0.6} L${x + r * 0.6},${y + r * 0.6} M${x + r * 0.6},${y - r * 0.6} L${x - r * 0.6},${y + r * 0.6}"/></g>` : `<path d="M${x - r},${y - r} L${x + r},${y + r} M${x + r},${y - r} L${x - r},${y + r}" stroke="${col}" stroke-width="2.2" stroke-linecap="round"/>`; }
function diamond(x, y, r, filled) { return `<path d="M${x},${y - r} L${x + r},${y} L${x},${y + r} L${x - r},${y} Z" fill="${filled ? '#C9932B' : 'var(--surface)'}" stroke="#A87412" stroke-width="1.4"/>`; }
D.diamond = diamond; D.cross = cross;

/* ---------- Concept B: PEBBLES (one pebble per application, stacked in the week it was sent) */
D.pebbles = (M, W = 1120) => {
  const sc = D.scale(W, { segs: [
    { from: D.day('2026-03-02'), to: D.day('2026-06-01'), w: 0.5 },
    { from: D.day('2026-06-01'), to: D.day('2026-11-02'), w: 0.16, fold: true },
    { from: D.day('2026-11-02'), to: D.day('2026-12-07'), w: 0.34 },
  ] });
  const today = D.TODAY();
  const items = M.filter((m) => m.sent && m.outcome !== 'draft');
  const weeks = D.weeks(D.day('2026-03-02'), today);
  const R = 8.5, gap = 2.5, base = 260;
  const order = { open: 0, rejected: 1, silent: 2 };
  const g = [];
  weeks.forEach((w) => {
    const list = items.filter((m) => D.weekStart(m.sent).getTime() === w.getTime()).sort((a, b) => (b.rounds - a.rounds) || order[a.outcome] - order[b.outcome]);
    if (!list.length) return;
    const inFold = w > sc.fold.from && w < sc.fold.to;
    const cx = inFold ? (sc.fold.x0 + sc.fold.x1) / 2 : sc.x(new Date(w.getTime() + 3 * 864e5));
    list.forEach((m, k) => { const cy = base - R - k * (2 * R + gap); g.push(`<g class="peb" data-app="${m.id}" tabindex="0">${pebble(cx, cy, R, m)}</g>`); });
    g.push(`<text x="${cx}" y="${base - list.length * (2 * R + gap) - 6}" text-anchor="middle" class="cnt mono">${list.length}</text>`);
  });
  const tx = sc.x(today);
  return `<svg class="chart" viewBox="-10 0 ${W + 20} ${base + 40}" width="100%" role="img" aria-label="Pebbles: one per application, stacked in the week it was sent">${DEFS}
    ${foldBand(sc, 20, base - 20)}
    <line x1="0" x2="${W}" y1="${base + 1}" y2="${base + 1}" stroke="var(--line-strong)"/>${monthTicks(sc, base + 2, 2)}
    <line x1="${tx}" x2="${tx}" y1="30" y2="${base}" stroke="var(--ink)" stroke-dasharray="2 3"/><text x="${tx}" y="24" text-anchor="middle" class="lab">today</text>
    ${g.join('')}</svg>`;
};
function pebble(cx, cy, r, m) {
  let s;
  if (m.outcome === 'open') s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--live)"/>${m.quietBand !== 'normal' ? `<circle cx="${cx}" cy="${cy}" r="${r - 3.5}" fill="var(--surface)" opacity=".85"/>` : ''}`;
  else if (m.outcome === 'rejected') s = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="var(--verify)"/><path d="M${cx - 3},${cy - 3} L${cx + 3},${cy + 3} M${cx + 3},${cy - 3} L${cx - 3},${cy + 3}" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>`;
  else s = `<circle cx="${cx}" cy="${cy}" r="${r - 0.8}" fill="var(--surface)" stroke="var(--ink-3)" stroke-width="1.4" stroke-dasharray="2 2"/>`;
  if (m.rounds > 0) s = `<circle cx="${cx}" cy="${cy}" r="${r + 2.6}" fill="none" stroke="#C9932B" stroke-width="${m.rounds >= 2 ? 3 : 1.8}"/>` + s;
  return s;
}
D.pebble = pebble;

/* ---------- Concept C: METRO (where each process stopped) */
D.metro = (M, W = 1120) => {
  const items = M.filter((m) => m.outcome !== 'draft');
  const st = D.STAGES; const n = st.length; const X = (i) => 40 + (i * (W - 80)) / (n - 1); const yLine = 150;
  const reach = st.map((_, i) => items.filter((m) => m.stage >= i).length);
  const g = [];
  // line segments, thickness by how many travel it
  for (let i = 0; i < n - 1; i++) { const t = Math.max(2, (reach[i + 1] / reach[0]) * 26); g.push(`<line x1="${X(i)}" x2="${X(i + 1)}" y1="${yLine}" y2="${yLine}" stroke="${reach[i + 1] ? 'var(--ink)' : 'var(--line-strong)'}" stroke-width="${t}" stroke-linecap="round" ${reach[i + 1] ? '' : 'stroke-dasharray="4 6"'}/>`); }
  st.forEach((s, i) => {
    const x = X(i);
    const here = items.filter((m) => m.stage === i);
    const open = here.filter((m) => m.outcome === 'open');
    const stopped = here.filter((m) => m.outcome !== 'open');
    g.push(`<circle cx="${x}" cy="${yLine}" r="13" fill="var(--surface)" stroke="var(--ink)" stroke-width="4"/>`);
    g.push(`<text x="${x}" y="${yLine - 30}" text-anchor="middle" class="st">${esc(s)}</text><text x="${x}" y="${yLine - 52}" text-anchor="middle" class="stn mono">${reach[i]}</text>`);
    if (i > 0) g.push(`<text x="${x}" y="${yLine - 80}" text-anchor="middle" class="lab">${reach[i - 1] ? Math.round((reach[i] / reach[i - 1]) * 100) : 0}% of ${reach[i - 1]}</text>`);
    // open: waiting on the platform (above the line, right of station)
    open.forEach((m, k) => { const cx = x + 34 + (k % 6) * 13, cy = yLine - 14 - Math.floor(k / 6) * 13; g.push(`<g data-app="${m.id}" tabindex="0" class="peb"><circle cx="${cx}" cy="${cy}" r="5" fill="var(--live)"/></g>`); });
    // stopped: dropped below the station, rejected (✕) then silence (hollow)
    stopped.sort((a, b) => (a.outcome === 'rejected' ? 0 : 1) - (b.outcome === 'rejected' ? 0 : 1)).forEach((m, k) => {
      const cx = x - 30 + (k % 6) * 12, cy = yLine + 36 + Math.floor(k / 6) * 12;
      g.push(`<g data-app="${m.id}" tabindex="0" class="peb">${m.outcome === 'rejected' ? `<circle cx="${cx}" cy="${cy}" r="5" fill="var(--verify)"/>` : `<circle cx="${cx}" cy="${cy}" r="4.3" fill="var(--surface)" stroke="var(--ink-3)" stroke-width="1.3" stroke-dasharray="1.6 1.6"/>`}</g>`);
    });
    if (stopped.length) g.push(`<text x="${x - 36}" y="${yLine + 36 + Math.ceil(stopped.length / 6) * 12 + 14}" class="lab">${stopped.length} stopped here</text>`);
  });
  return `<svg class="chart" viewBox="0 0 ${W} 270" width="100%" role="img" aria-label="Metro: where each process stopped">${g.join('')}</svg>`;
};
})();
