/* Highlights on the CV page (Claude Code, 28/11/2026, user request): in the CV workspace the CV is shown as page images
   with the passages that cover each requirement coloured on top (green covered, amber partly; blockers in blue). Open or hover a
   requirement on the left: its passage lights up and the page scrolls to it. Click a coloured passage: its requirement opens.
   Data: /api/pdf-layout (word boxes, pdftotext -bbox-layout) and /api/pdf-page (PNG, pdftoppm), cached per file version.
   The passages are the CV quotes of the adherence check, found again in the words of the page. */
'use strict';
(() => {
const S = IC.cv;
const layouts = new Map();
const getLayout = (file, mod) => { const k = file + '|' + mod; if (!layouts.has(k)) layouts.set(k, fetch('/api/pdf-layout?file=' + encodeURIComponent(file), { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return layouts.get(k); };
const tok = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[‘’`]/g, "'").replace(/[–—]/g, '-').replace(/[^a-z0-9%€$+'-]+/g, ' ').replace(/(^|\s)['-]+|['-]+(?=\s|$)/g, ' ').trim();

/* find a quote in the words of the CV: the longest run that matches it in order (punctuation-only words are skipped) */
function locate(words, quote) {
  const q = tok(quote).split(' ').filter(Boolean); if (q.length < 2) return [];
  let best = { n: 0, idx: [] };
  for (let j = 0; j < words.length; j++) {
    if (words[j].n !== q[0]) continue;
    const idx = [j]; let k = 1, w = j + 1, miss = 0;
    while (k < q.length && w < words.length && miss <= 2) {
      if (!words[w].n) { w++; continue; }
      if (words[w].n === q[k]) { idx.push(w); k++; w++; miss = 0; }
      else if (words[w].n.includes(q[k]) || q[k].includes(words[w].n)) { idx.push(w); k++; w++; } // hyphenation and joined words
      else { miss++; w++; k++; } // tolerate a word that differs
    }
    if (idx.length > best.n) best = { n: idx.length, idx };
    if (best.n === q.length) break;
  }
  return best.n >= Math.min(4, q.length) && best.n >= q.length * 0.6 ? best.idx : [];
}
/* matched words → one box per line */
function boxes(words, idx) {
  const out = [];
  idx.map((i) => words[i]).forEach((x) => {
    const last = out[out.length - 1];
    if (last && last.p === x.p && Math.abs(last.y0 - x.b[1]) < 2) { last.x0 = Math.min(last.x0, x.b[0]); last.x1 = Math.max(last.x1, x.b[2]); last.y1 = Math.max(last.y1, x.b[3]); }
    else out.push({ p: x.p, x0: x.b[0], y0: x.b[1], x1: x.b[2], y1: x.b[3] });
  });
  return out;
}

async function fill(el) {
  el.dataset.ready = '1';
  const rec = S.get(el.dataset.id); const file = el.dataset.file; const ck = rec && rec.cvChecks && rec.cvChecks[file];
  const L = await getLayout(file, el.dataset.mod);
  if (!L || !L.pages.length) { el.innerHTML = '<p class="faint" style="padding:20px">The page could not be drawn: use «PDF» above.</p>'; return; }
  const words = L.pages.flatMap((pg, p) => pg.words.map((b) => ({ p, b, n: tok(b[4]) })));
  const marks = [];
  if (ck) {
    ck.coverage.filter((c) => c.cvQuote && c.status !== 'missing').forEach((c) => boxes(words, locate(words, c.cvQuote)).forEach((b) => marks.push({ ...b, key: c.key, cls: 'hl-' + c.status, title: c.text })));
    ck.blockers.filter((b) => b.cvQuote && b.status === 'addressed').forEach((x) => boxes(words, locate(words, x.cvQuote)).forEach((b) => marks.push({ ...b, key: 'blk' + x.index, cls: 'hl-blk', title: x.text })));
  }
  const esc = IC.esc; const v = encodeURIComponent(el.dataset.mod || '');
  el.innerHTML = L.pages.map((pg, p) => `<div class="hl-page" style="aspect-ratio:${pg.w} / ${pg.h}"><img alt="CV page ${p + 1}" src="/api/pdf-page?file=${encodeURIComponent(file)}&p=${p + 1}&v=${v}" draggable="false">${marks.filter((m) => m.p === p).map((m) => `<span class="hl ${m.cls}" data-hl="${esc(m.key)}" title="${esc(m.title)}" style="left:${((m.x0 - 1.5) / pg.w * 100).toFixed(2)}%;top:${((m.y0 - 1) / pg.h * 100).toFixed(2)}%;width:${((m.x1 - m.x0 + 3) / pg.w * 100).toFixed(2)}%;height:${((m.y1 - m.y0 + 2) / pg.h * 100).toFixed(2)}%"></span>`).join('')}</div>`).join('');
  const found = new Set(marks.map((m) => m.key));
  document.querySelectorAll('.ws-an [data-hl]').forEach((row) => row.classList.toggle('hl-none', !found.has(row.dataset.hl)));
  const open = document.querySelector('.ws-an details[data-hl][open]'); if (open) light(open.dataset.hl, true);
}
/* scroll only the pane that holds el, never the window (the sidebar stays put) */
const center = (el, sel) => { const sc = el.closest(sel); if (!sc) return; const t = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - sc.clientHeight / 2 + el.offsetHeight / 2; sc.scrollTo({ top: Math.max(0, t), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
function light(key, scroll) {
  document.querySelectorAll('.hl-doc .hl.on').forEach((x) => x.classList.remove('on'));
  if (!key) return;
  const H = [...document.querySelectorAll(`.hl-doc .hl[data-hl="${CSS.escape(key)}"]`)]; H.forEach((x) => x.classList.add('on'));
  if (scroll && H[0]) center(H[0], '.doc-scroll');
}
new MutationObserver(() => document.querySelectorAll('.hl-doc:not([data-ready])').forEach(fill)).observe(document.body, { childList: true, subtree: true });
document.addEventListener('toggle', (e) => { const d = e.target; if (!(d instanceof HTMLDetailsElement) || !d.dataset.hl || !d.closest('.ws-an')) return; if (d.open) light(d.dataset.hl, true); else if (!document.querySelector('.ws-an details[data-hl][open]')) light(null); }, true);
document.addEventListener('mouseover', (e) => { const s = e.target.closest && e.target.closest('.ws-an [data-hl] > summary'); if (s) light(s.parentElement.dataset.hl, false); });
document.addEventListener('mouseout', (e) => { const s = e.target.closest && e.target.closest('.ws-an [data-hl] > summary'); if (s && !s.contains(e.relatedTarget)) { const o = document.querySelector('.ws-an details[data-hl][open]'); light(o ? o.dataset.hl : null, false); } });
document.addEventListener('click', (e) => {
  const h = e.target.closest && e.target.closest('.hl-doc .hl'); if (!h) return;
  const row = document.querySelector(`.ws-an details[data-hl="${CSS.escape(h.dataset.hl)}"]`);
  if (row) { row.open = true; center(row, '.ws-an'); }
});
})();
