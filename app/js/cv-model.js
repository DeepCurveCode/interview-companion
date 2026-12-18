/* Position analysis: the model. Flattens an analysis into traceable items and cuts the JD into highlighted segments.
   Offsets are the engine's loc.at / loc.len: UTF-16 indices into the .jd.md text, i.e. plain JS string indices. */
'use strict';
(() => {
const CV = (window.CV = window.CV || {});
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
CV.esc = esc;

/* Highlighter categories: one colour each, priority decides the colour where quotes overlap (lower wins). */
CV.CATS = {
  blocker: { label: 'Blockers', short: 'Blocker', pri: 0 },
  must: { label: 'Must have', short: 'Must', pri: 1 },
  nice: { label: 'Nice to have', short: 'Nice', pri: 2 },
  resp: { label: 'What you’ll do', short: 'Do', pri: 3 },
  skill: { label: 'Skills & tools', short: 'Skill', pri: 4 },
  intent: { label: 'Really hiring for', short: 'Intent', pri: 5 },
  company: { label: 'About the company', short: 'Company', pri: 6 },
};

/* Flatten. Every item: {id, cat, text, quote, loc|null, ...extra}. Missing quotes keep loc null. */
CV.items = (res) => {
  const a = res.analysis; const out = []; let n = 0;
  const miss = new Set((res.checks && res.checks.quotesMissing) || []);
  const push = (cat, x, extra = {}) => { const loc = x.loc && !miss.has(x.quote) ? x.loc : null; out.push({ id: 'i' + n++, cat, text: x.text || x.name, quote: x.quote, loc, ...extra }); };
  a.requirements.forEach((x, k) => push(x.kind === 'must' ? 'must' : 'nice', x, { kind: x.kind, category: x.category, key: 'req' + k }));
  a.responsibilities.forEach((x) => push('resp', x));
  ['hard', 'soft', 'tools'].forEach((g) => a.skills[g].forEach((x) => push('skill', x, { group: g })));
  a.blockers.forEach((x) => push('blocker', x, { kind: x.kind }));
  a.company.signals.forEach((x) => push('company', x));
  a.hiringIntent.forEach((h, k) => h.basis.forEach((b, j) => { const L = (h.basisLoc || [])[j]; out.push({ id: 'i' + n++, cat: 'intent', text: h.text, quote: b, loc: L && !miss.has(b) ? L : null, intent: k }); }));
  return out;
};

/* Keyword occurrences, found by code in the text (term + variants, case-insensitive, whole words). */
CV.keywordHits = (text, kws) => {
  const hits = [];
  kws.forEach((k, ki) => {
    [k.term, ...(k.variants || [])].forEach((t) => {
      const re = new RegExp('(^|[^\\p{L}\\p{N}])(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=$|[^\\p{L}\\p{N}])', 'giu');
      let m; while ((m = re.exec(text))) { const at = m.index + m[1].length; hits.push({ at, len: m[2].length, k: ki }); }
    });
  });
  hits.sort((a, b) => a.at - b.at || b.len - a.len);
  const out = []; let end = -1; hits.forEach((h) => { if (h.at >= end) { out.push(h); end = h.at + h.len; } });
  return out;
};

/* Cut the JD into segments; each segment knows which items cover it. Returns HTML (white-space: pre-wrap). */
CV.segmentHTML = (text, items, opt = {}) => {
  const on = opt.cats ? new Set(opt.cats) : null;
  const spans = items.filter((i) => i.loc && (!on || on.has(i.cat)));
  const kw = opt.keywords ? CV.keywordHits(text, opt.keywords) : [];
  const cuts = new Set([0, text.length]);
  spans.forEach((s) => { cuts.add(s.loc.at); cuts.add(Math.min(text.length, s.loc.at + s.loc.len)); });
  kw.forEach((h) => { cuts.add(h.at); cuts.add(h.at + h.len); });
  const pts = [...cuts].sort((a, b) => a - b);
  let html = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1]; const t = text.slice(a, b);
    const cov = spans.filter((s) => s.loc.at <= a && s.loc.at + s.loc.len >= b);
    const k = kw.find((h) => h.at <= a && h.at + h.len >= b);
    let inner = esc(t);
    if (k) inner = `<b class="kw" data-kw="${k.k}">${inner}</b>`;
    if (cov.length) {
      const top = cov.slice().sort((x, y) => CV.CATS[x.cat].pri - CV.CATS[y.cat].pri)[0];
      html += `<mark class="hl hl-${top.cat}" data-ids="${cov.map((c) => c.id).join(' ')}">${inner}</mark>`;
    } else html += inner;
  }
  return html;
};

/* Light formatting of the raw .jd.md without moving offsets: line classes only. */
CV.jdHTML = (text, items, opt) => {
  // Mark lines: '# ' title and '*...*' meta line are styled with wrappers that do not change characters.
  return `<div class="jd-text">${CV.segmentHTML(text, items, opt)}</div>`;
};

CV.LEVELS = [['individual-contributor', 'Individual contributor'], ['first-line-manager', 'First-line manager'], ['senior-manager', 'Senior manager'], ['director', 'Director'], ['executive', 'Executive']];
CV.levelIndex = (lv) => CV.LEVELS.findIndex(([k]) => k === lv);
})();
