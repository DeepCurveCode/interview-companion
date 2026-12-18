/* Cover letter workspace (Claude Code, 28/11/2026, user request). Route #/cv/a/<id>/letter, in the sidebar after CV workspace.
   - What the letter must say: points made once per position after its first CV check (scripts/cover-letter, claude -p on their
     subscription): why them now, their problem, three proofs, their difference, the doubt to answer, the ask, tone, what to avoid,
     a ready "Why <company>?" answer. Copy them for Claude Desktop or Claude Code, or write the letter here.
   - Every letter PDF of the company in CV & Cover Letter/ is checked by itself against the points (+ code checks).
   - One page, always editable (simplified 28/11 evening, user request): suggestions on the left with «Use it», the letter on the right
     as it prints; green = added, red struck = removed; Undo / Redo, spacing, zoom and Save always in view. Unsaved changes are kept. */
'use strict';
(() => {
const { esc, icon } = IC;
const ACT = IC.act;
const S = IC.cv;
Object.assign(IC.ICONS, { letter: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>' });

const nm = (s) => String(s || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '');
const isLetter = (n) => /cover[\s_-]*letter/i.test(n);
const lettersFor = (rec) => { const c = nm(S.role(rec).company); return c ? (IC.data.cvFiles || []).filter((f) => /\.pdf$/i.test(f.name) && isLetter(f.name) && nm(f.name).includes(c)).sort((x, y) => (y.modified || '').localeCompare(x.modified || '')) : []; };
const post = async (url, body) => { const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({ error: 'Empty answer from the server.' })); if (!r.ok || d.error) throw new Error(d.error || 'HTTP ' + r.status); return d; };
const PILL = { covered: ['Covered', 'ok', '✓'], partial: ['Partly', 'part', '◐'], missing: ['Missing', 'miss', '✕'] };
const pill = (st) => { const k = PILL[st] || ['Not checked', 'unk', '?']; return `<span class="ck-pill ${k[1]}"><i aria-hidden="true">${k[2]}</i>${k[0]}</span>`; };
const timer = (id, start) => IC.after(() => { clearInterval(IC._timer); IC._timer = setInterval(() => { const el = document.getElementById(id); if (!el) return clearInterval(IC._timer); const s = Math.floor((Date.now() - start) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 1000); });
const wait = (id, start, msg) => { timer(id, start); return `<div class="wait-time"><span class="mono" id="${id}">0:00</span><span class="faint">${msg}</span></div>`; };
S.letterHref = () => { const r = S.cache.find((x) => x.status !== 'archived') || S.cache[0]; return r ? `#/cv/a/${r.id}/letter` : '#/cv'; };

/* the plan as keyed items (same keys as the server's check) */
function items(P) {
  if (!P) return [];
  return [...(P.whyNow || []).map((x, i) => ({ key: 'whyNow' + i, label: 'Why them, now', head: x.fact, body: x.link, sources: x.sources })),
    ...(P.problem ? [{ key: 'problem', label: 'Their problem', head: P.problem }] : []),
    ...(P.proofs || []).map((x, i) => ({ key: 'proof' + i, label: `Proof ${i + 1}`, head: x.need, body: x.proof, sources: x.sources })),
    ...(P.difference || []).map((x, i) => ({ key: 'difference' + i, label: 'Your difference', head: x.angle, body: x.why, sources: x.sources })),
    ...(P.risk ? [{ key: 'risk', label: 'The doubt to answer', head: P.risk.doubt, body: P.risk.answer }] : []),
    ...(P.ask ? [{ key: 'ask', label: 'The ask', head: P.ask }] : [])];
}
function pointsMarkdown(rec, L, forCode) {
  const ro = S.role(rec); const P = L.points.points; const asked = L.asked ?? L.points.required?.asked;
  const name = (L.points.cvFile || '').replace(/_CV_/, '_CoverLetter_').replace(/\.pdf$/i, '') || `${IC.profile().filePrefix || 'Your_Name'}_CoverLetter_<Company>_<Role>`;
  return [`# Cover letter · ${ro.title} · ${ro.company}`, `Position analysis ${rec.id} · CV sent with it: ${L.points.cvFile || '—'}${asked ? ' · the application asks for a cover letter' : ''}`, '',
    forCode
      ? `Write the cover letter for this position from the points below (the same points are in \`content/_analyses/${rec.id}.letter.json\`). Follow the CV rules file (profile.json → folders.cvRules) §12 and §2–§4. Two versions, direct and formal. Build them with the app's letter engine (\`scripts/cover-letter/letter.mjs\`, buildLetter) or a build script in the briefs folder, and save .docx + PDF in \`CV & Cover Letter/\` as \`${name}_Direct\` and \`${name}_Formal\`. Back up any existing version first. The app checks each PDF by itself: tell me what the check says.`
      : `Write the cover letter for this position from the points below, following §12.1 of your instructions (one page, three paragraphs: hook · value · call to action; two versions, direct and formal). Use the points in this order of importance; tell the stories behind the CV, do not repeat its lines. Every fact stays true to §3–§4. Save .docx + PDF in CV & Cover Letter/ as ${name}_Direct and ${name}_Formal. The Interview Companion checks each PDF by itself.`, '',
    ...items(P).map((i) => `## ${i.label}\n- ${i.head}${i.body ? `\n- ${i.body}` : ''}`),
    `## Tone\n- ${P.tone}`, `## Avoid\n${(P.avoid || []).map((a) => `- ${a}`).join('\n')}`, `## Ready answer to "Why ${ro.company}?"\n${P.whyUs}`].join('\n\n');
}
function fixesMarkdown(rec, file, ck, forCode) {
  const ro = S.role(rec);
  const gen = (ck.generic || []).map((g, i) => `${i + 1}. Replace: "${g.sentence}"\n   With: "${g.rewrite}"\n   Why: ${g.why}`);
  const fx = (ck.fixes || []).map((f, i) => `${i + 1}. ${f.issue}\n   Text: ${f.proposal}\n   Where: ${f.where}`);
  const miss = (ck.points || []).filter((p) => p.status !== 'covered').map((p) => `- ${p.label} (${p.status}): ${p.text}`);
  return [`# Cover letter fixes · ${ro.title} · ${ro.company}`, `Letter: ${file} (checked ${ck.checkedAt.slice(0, 10)}) · Position analysis ${rec.id}`, '',
    forCode ? `Apply these fixes to this letter: back up the .docx and .pdf first, keep one page, save with the same file name in \`CV & Cover Letter/\` (the app's letter engine \`scripts/cover-letter/letter.mjs\` can read, rebuild and save it). The app re-checks it by itself: tell me what changed.`
      : 'Apply these fixes to this letter, keep it to one page, rebuild the .docx and the PDF with the same file name. Use the texts as written; adapt only for length and tell me what you cut. Every fact stays true to §3–§4.', '',
    ck.summary ? `What a hiring manager would say: ${ck.summary}\n` : '',
    fx.length ? `## Fixes, most important first\n${fx.join('\n')}` : '', gen.length ? `## Sentences to replace\n${gen.join('\n')}` : '', miss.length ? `## Points the letter does not make well yet\n${miss.join('\n')}` : ''].filter(Boolean).join('\n\n');
}

/* which version to send: more points made, fewer fixes, one page, the tone the points ask for */
const variant = (name) => { const m = name.replace(/\.pdf$/i, '').match(/_(Direct|Formal)(?:_v(\d+))?$/i); return m ? `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()}${m[2] ? ' v' + m[2] : ''}` : name.replace(new RegExp('^' + (IC.profile().filePrefix || 'Your_Name') + '_'), '').replace(/\.pdf$/i, ''); };
function score(ck, P) {
  const pts = ck.points || []; const n = (st) => pts.filter((p) => p.status === st).length;
  const tone = /^\s*direct/i.test(P?.tone || '') ? 'direct' : /^\s*formal/i.test(P?.tone || '') ? 'formal' : null;
  const s = n('covered') * 2 + n('partial') - n('missing') * 2 - (ck.fixes || []).length * 0.5 - (ck.generic || []).length * 0.5 - (ck.pages !== 1 ? 6 : 0) - (ck.cliches || []).length - (ck.figures || []).length * 2 + (tone && new RegExp(tone, 'i').test(ck.file) ? 1.5 : 0);
  return { s, covered: n('covered'), partial: n('partial'), missing: n('missing'), total: pts.length, tone };
}

/* ---------- what changed, word by word, over the whole letter (so splitting or joining paragraphs is not a change) */
function wdiff(a, b) {
  const A = String(a || '').split(/\s+/).filter(Boolean), B = String(b || '').split(/\s+/).filter(Boolean);
  const n = A.length, m = B.length; const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = A[i] === B[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && A[i] === B[j]) { out.push(['=', B[j]]); i++; j++; }
    else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { out.push(['+', B[j]]); j++; }
    else { out.push(['-', A[i]]); i++; }
  }
  // readable blocks: up to 2 unchanged words caught between changes count as changed
  for (let k = 0; k < out.length; k++) {
    if (out[k][0] !== '=') continue; let e = k; while (e < out.length && out[e][0] === '=') e++;
    if (e - k <= 2 && k > 0 && e < out.length && out[k - 1][0] !== '=' && out[e][0] !== '=') { const W = out.slice(k, e).map((x) => x[1]); out.splice(k, e - k, ...W.map((w) => ['-', w]), ...W.map((w) => ['+', w])); k += 2 * W.length - 1; }
  }
  const sorted = []; let del = [], add = [];
  out.forEach((x) => { if (x[0] === '-') del.push(x); else if (x[0] === '+') add.push(x); else { sorted.push(...del, ...add, x); del = []; add = []; } }); sorted.push(...del, ...add);
  return sorted;
}

const del = (w) => `<span class="lt-del" contenteditable="false">${esc(w.join(' '))} </span>`;
/* html of every paragraph: green = added, red struck = removed; and how many places changed */
function marked(base, cur, show) {
  const D = wdiff(base.join(' '), cur.join(' ')); const len = cur.map((p) => (p.match(/\S+/g) || []).length);
  const out = cur.map(() => ''); let k = 0, used = 0, n = 0, prev = '='; let add = [], rem = [];
  const flush = () => { if (rem.length && show) out[k] += del(rem); if (add.length) out[k] += show ? `<mark class="lt-new">${esc(add.join(' '))}</mark> ` : esc(add.join(' ')) + ' '; add = []; rem = []; };
  const turn = () => { while (k < cur.length - 1 && used >= len[k]) { flush(); k++; used = 0; } };
  D.forEach(([op, w]) => {
    if (op !== '=' && prev === '=') n++; prev = op;
    if (op === '-') { rem.push(w); return; }
    turn(); if (op === '+') add.push(w); else { flush(); out[k] += esc(w) + ' '; } used++;
  }); flush();
  return { html: out.map((h) => h.trimEnd()), n };
}
const N = (t) => String(t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-'); // same length: indexes stay valid
const findIn = (par, target) => { if (!target) return -1; const i = par.indexOf(target); if (i >= 0) return i; return N(par).toLowerCase().indexOf(N(target).toLowerCase()); };
const clean = (t) => String(t || '').trim().replace(/^(add|insert|append|new sentence)\s*:\s*/i, '').replace(/^["“]|["”]$/g, '').trim();
/* what one fix does to the letter: { para, from, to, text, mode } or null when it must be done by hand */
/* the paragraph that the check called «Paragraph n» (their splits and joins move the numbers) */
const bag = (t) => new Set(N(t).toLowerCase().split(/\W+/).filter((w) => w.length > 3));
const curIndex = (ed, n) => { const o = ed && ed.base && ed.base.paragraphs[n]; if (!ed) return n; if (!o) return -1; const A = bag(o); let best = -1, top = 0; ed.parts.paragraphs.forEach((p, j) => { const B = bag(p); let k = 0; B.forEach((w) => { if (A.has(w)) k++; }); const d = 2 * k / (A.size + B.size || 1); if (d > top) { top = d; best = j; } }); return top >= 0.35 ? best : -1; }; // no paragraph like it any more: by hand
/* a whole sentence around [from, to) */
const sentence = (par, from, to) => { let a = from; while (a > 0 && !/[.!?]\s/.test(par.slice(a - 2, a))) a--; let b = to; const e = par.slice(b).search(/[.!?](\s|$)/); b = e >= 0 ? b + e + 1 : par.length; return [a, b]; };
function planOf(kind, item, parts, ed) {
  const P = parts.paragraphs;
  if (kind === 'gen') { const para = P.findIndex((p) => findIn(p, item.sentence) >= 0); if (para < 0) return null; const from = findIn(P[para], item.sentence); return { para, from, to: from + item.sentence.length, text: item.rewrite, mode: 'replace' }; }
  const w = item.where || ''; const n = w.match(/paragraph\s*(\d)/i); const para = n ? curIndex(ed, +n[1] - 1) : -1; if (para < 0 || !P[para]) return null;
  const text = clean(item.proposal); if (/^…|^\.\.\./.test(text) || /…$|\.\.\.$/.test(text) && !/[.?!]$/.test(text.replace(/…$|\.\.\.$/, ''))) return null; // a fragment: by hand
  if (/whole paragraph|entire paragraph/i.test(w)) return { para, from: 0, to: P[para].length, text, mode: 'whole' };
  const q = [...w.matchAll(/['"“‘]([^'"”’]{6,})['"”’]/g)].map((m) => m[1].replace(/\.\.\.|…/g, '').trim());
  if (/replac/i.test(w) && q.length) { const t = q[0]; let pi = findIn(P[para], t) >= 0 ? para : P.findIndex((x) => findIn(x, t) >= 0); if (pi >= 0) { const at = findIn(P[pi], t); const [from, to] = sentence(P[pi], at, at + t.length); return { para: pi, from, to, text, mode: 'replace' }; } }
  if (/add|after|extend|append|insert/i.test(w)) { const after = q.length && /after/i.test(w) ? findIn(P[para], q[0]) : -1; if (after >= 0) { const end = P[para].indexOf('.', after); const pos = end >= 0 ? end + 1 : P[para].length; return { para, from: pos, to: pos, text: ' ' + text, mode: 'insert' }; } return { para, from: P[para].length, to: P[para].length, text: ' ' + text, mode: 'insert' }; }
  return null;
}

/* ---------- the letter on the page */
const copyOf = (x) => JSON.parse(JSON.stringify(x));
const core = (p) => JSON.stringify([p.subject, p.greeting, p.paragraphs, p.close, p.spacing || 'compact']);
const dirty = (ed) => ed.isNew || core(ed.parts) !== core(ed.base);
const letterOf = (rec) => (rec.letter = rec.letter || { checks: {} });
const recOf = (el) => S.get(el.dataset.id);
const step = (ed) => { ed.hist.push(copyOf({ parts: ed.parts, used: ed.used })); if (ed.hist.length > 100) ed.hist.shift(); ed.redo = []; ed.typing = false; };
let _ds = null;
const store = (ed) => {
  const L = letterOf(S.get(ed.id)); const D = { ...(L.drafts || {}) };
  const value = dirty(ed) ? { parts: ed.parts, used: ed.used, isNew: !!ed.isNew, style: ed.style || null, by: ed.by } : null;
  if (value) D[ed.file] = { ...value, at: new Date().toISOString() }; else delete D[ed.file];
  L.drafts = D; return post('/api/letter-set', { analysisId: ed.id, draft: { file: ed.file, value } }).catch(() => IC.toast('Your changes are not kept: is the app running?'));
};
const persist = () => { const ed = S.ed; if (!ed || ed.busy === 'new') return; clearTimeout(_ds); _ds = setTimeout(() => { _ds = null; store(ed); }, 600); };
const flushDraft = () => { if (_ds && S.ed) { clearTimeout(_ds); _ds = null; store(S.ed); } };
async function openLetter(rec, file) {
  if (S.opening) return; S.opening = file;
  try {
    flushDraft(); const L = letterOf(rec); const D = L.drafts?.[file];
    let base = D && D.isNew ? null : await post('/api/letter-read', { analysisId: rec.id, file });
    if (base) base.spacing = L.spacing?.[file] || 'compact'; else base = copyOf(D.parts);
    S.ed = { id: rec.id, file, base, parts: copyOf(D ? D.parts : base), used: (D && D.used) || {}, hist: [], redo: [], isNew: !!(D && D.isNew), style: D?.style || (/formal/i.test(file) ? 'formal' : 'direct'), by: D ? D.by || 'you' : null, instr: '' };
  } catch (e) { S.openErr = { file, msg: e.message }; }
  S.opening = null; IC.rerender();
}
const wordsOf = (p) => (p.paragraphs.join(' ').match(/\S+/g) || []).length;

/* suggestions of the last check, against the text on the page now */
function suggestions(ck, ed) {
  const all = [...(ck.fixes || []).map((f, i) => ({ key: 'fix' + i, kind: 'fix', item: f, title: f.issue, text: clean(f.proposal), hint: f.where })), ...(ck.generic || []).map((g, i) => ({ key: 'gen' + i, kind: 'gen', item: g, title: g.why, text: g.rewrite, hint: 'Replaces: “' + g.sentence + '”' }))];
  return all.map((x) => {
    const u = ed.used[x.key]; if (u && ed.parts.paragraphs.some((p) => findIn(p, u.now) >= 0)) return { ...x, state: 'used' };
    if (ed.parts.paragraphs.some((p) => findIn(p, x.text) >= 0)) return { ...x, state: 'in' };
    if (IC.store.get('clNo', []).includes(ed.file + '|' + x.text)) return { ...x, state: 'off' };
    const plan = planOf(x.kind, x.item, ed.parts, ed); return { ...x, plan, state: plan ? 'can' : 'no' };
  });
}

/* ============================================================== the page */
S.letter = (rec, r) => {
  const ro = S.role(rec); const L = rec.letter || { checks: {} }; const P = L.points?.points;
  IC.title(`${ro.company} · Cover letter workspace`);
  const onDisk = lettersFor(rec); const files = [...onDisk, ...Object.entries(L.drafts || {}).filter(([n, D]) => D.isNew && !onDisk.some((f) => f.name === n)).map(([n]) => ({ name: n, isNew: true }))];
  const rated = onDisk.filter((f) => L.checks?.[f.name]).map((f) => ({ f, s: score(L.checks[f.name], P).s })).sort((x, y) => y.s - x.s);
  const best = rated.length > 1 && rated.length === onDisk.length ? rated[0].f.name : null;
  const file = (r.q.f && files.find((f) => f.name === r.q.f)) || files.find((f) => f.name === L.choice) || (rated[0] && rated[0].f) || files[0];
  let ed = S.ed && S.ed.id === rec.id && file && S.ed.file === file.name ? S.ed : null;
  const making = S.ed && S.ed.id === rec.id && S.ed.busy === 'new'; if (making) ed = null;
  const failed = file && S.openErr && S.openErr.file === file.name ? S.openErr.msg : null;
  if (file && !ed && !making && !failed) setTimeout(() => openLetter(rec, file.name), 0);
  const ck = file && L.checks?.[file.name]; const stale = ck && file.modified && ck.fileModified !== file.modified;
  const pane = r.q.pane || 'doc'; const zoom = IC.store.get('clZoom', 100); const show = IC.store.get('clMarks', true);
  const busyPts = S.lpBusy === rec.id; const busyCk = S.lcBusy && S.lcBusy.id === rec.id && S.lcBusy.file === file?.name;
  const asked = L.asked ?? L.points?.required?.asked ?? null; const byKey = Object.fromEntries((ck?.points || []).map((p) => [p.key, p]));
  const d = `data-id="${rec.id}"`; const df = file ? `${d} data-file="${esc(file.name)}"` : d;
  const askedRow = `<div class="cl-asked"><span class="overline">Does the application ask for one?</span>
    <div class="seg" role="group" aria-label="Does the application ask for a cover letter">${[[true, 'Yes'], [false, 'No'], [null, 'Not sure']].map(([v, l]) => `<button aria-pressed="${asked === v}" data-act="clAsked" ${d} data-v="${v}">${l}</button>`).join('')}</div>
    <span class="ck-meta">${L.points?.required?.asked ? `The job description mentions it: “${esc(L.points.required.quote)}”` : 'The job description does not mention one. Many forms still have a field for it: set it here.'}</span></div>`;

  const pointCard = (i) => { const c = byKey[i.key];
    return `<details class="cl-pt ${c ? 'st-' + c.status : ''}"><summary><span class="cl-lbl">${esc(i.label)}</span><span class="t">${esc(i.head)}</span>${c ? pill(c.status) : ''}</summary>
      <div class="ck-body">${i.body ? `<p class="cl-body">${esc(i.body)}</p>` : ''}${c && c.quote ? `<p class="ck-q"><span class="overline">In the letter</span>“${esc(c.quote)}”</p>` : c ? '<p class="ck-q miss">Not in this letter.</p>' : ''}
      ${i.sources && i.sources.length ? `<details class="fx-src"><summary>Sources · ${i.sources.length}</summary>${i.sources.map((s) => `<span>${esc(s.ref)} · “${esc(s.quote)}”${s.found ? '' : ' <span class="miss-tag">not found in the material</span>'}</span>`).join('')}</details>` : ''}</div></details>`; };
  const points = P ? `<section class="cl-sec"><div class="row between"><h3 class="blk-h">What the letter must say</h3><span class="ck-meta">${IC.fmtDate(L.points.at.slice(0, 10))} · ${Math.round(L.points.engine.durationMs / 1000)} s</span></div>
      <p class="ck-meta">What a hiring manager wants to read, for this position: why them now, what they need solved, proof you have done it, what only you bring, the doubt answered, a concrete next step.${ck ? ' The pills show whether the letter on the right makes each point.' : ''}</p>
      ${items(P).map(pointCard).join('')}
      <details class="cl-pt"><summary><span class="cl-lbl">Tone</span><span class="t">${esc(P.tone)}</span></summary></details>
      <details class="cl-pt"><summary><span class="cl-lbl">Avoid</span><span class="t">${esc((P.avoid || []).join(' · '))}</span></summary></details>
      <div class="cl-why"><div class="row between"><span class="overline">Ready answer · “Why ${esc(ro.company)}?”</span><button class="btn sm ghost" data-act="clCopy" data-what="why" ${d}>${icon('copy', 'sm')}Copy text</button></div><p>${esc(P.whyUs)}</p></div>
      <div class="fx-out"><div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn primary" data-act="clCopy" data-what="points" data-for="desktop" ${d}>${icon('copy', 'sm')}Copy for Claude Desktop</button><button class="btn" data-act="clCopy" data-what="points" data-for="code" ${d}>${icon('copy', 'sm')}Copy for Claude Code</button>${busyPts ? '' : `<button class="btn ghost" data-act="clPoints" ${d}>${icon('refresh', 'sm')}Prepare again</button>`}</div>
      <span class="ck-meta">Each button copies a ready message to write the letter from these points. Or use «New letter» on the right.</span>${busyPts ? wait('lpEl', S.lpStart, 'Preparing the points… about 30 seconds.') : ''}</div></section>`
    : `<section class="ck-sum cta"><b>What should this letter say?</b><span>From the job description, the company brief, your CV and your rules: why them now, their problem, three proofs, your difference, the doubt to answer, the ask. Made by itself after the first CV check.</span>${busyPts ? wait('lpEl', S.lpStart, 'Preparing the points… about 30 seconds.') : `<button class="btn primary" data-act="clPoints" ${d}>${icon('sparkle', 'sm')}Prepare the letter points</button><span class="ck-meta">About 30 seconds, on your Claude subscription.</span>`}</section>`;


  /* left 1: the versions */
  const versions = files.length < 2 ? '' : `<section class="lt-sec"><h3 class="blk-h">1 · Choose the letter</h3>${files.map((f) => { const c = L.checks?.[f.name]; const sc = c && score(c, P); const on = f === file; return `<div class="lt-ver ${on ? 'on' : ''}"><a href="#/cv/a/${rec.id}/letter?f=${encodeURIComponent(f.name)}" ${on ? 'aria-current="true"' : ''}><b>${esc(variant(f.name))}</b>${best === f.name ? '<span class="cl-rec">Recommended</span>' : ''}${f.isNew ? '<span class="cl-rec">New</span>' : ''}<span class="ck-meta">${sc ? `makes ${sc.covered} of ${sc.total} points · ${sc.partial} partly` : 'not checked yet'}${on ? ' · open on the right' : ''}</span></a>${L.choice === f.name ? `<span class="cl-chosen">${icon('star', 'sm')}You send this</span>` : f.isNew ? '' : `<button class="btn sm ghost" data-act="clChoose" ${d} data-file="${esc(f.name)}">${icon('star', 'sm')}Send this</button>`}</div>`; }).join('')}</section>`;

  /* left 2: suggestions */
  const SG = ck && ed ? suggestions(ck, ed) : []; const todo = SG.filter((x) => x.state === 'can'), done = SG.filter((x) => x.state === 'used' || x.state === 'in'), rest = SG.filter((x) => x.state === 'no'), off = SG.filter((x) => x.state === 'off');
  const card = (x) => { const old = x.plan && x.plan.mode !== 'insert' ? ed.parts.paragraphs[x.plan.para].slice(x.plan.from, x.plan.to) : '';
    return `<div class="lt-sg"><b>${esc(x.title)}</b>${old ? `<p class="lt-old">${esc(old)}</p>` : `<span class="ck-meta">Adds to paragraph ${x.plan.para + 1}</span>`}<p class="lt-now">${esc(x.text)}</p><div class="row" style="gap:8px"><button class="btn primary lt-use" data-act="clUse" data-key="${x.key}" ${df}>${icon('check', 'sm')}Use it</button><button class="btn lt-use" data-act="clNo" data-key="${x.key}" ${df}>No thanks</button></div></div>`; };
  const sugg = !file || file.isNew ? '' : busyCk ? `<section class="lt-sec"><h3 class="blk-h">Suggestions</h3>${wait('lcEl', S.lcBusy.start, 'Checking the letter… usually 15–25 seconds.')}</section>`
    : !ck ? `<section class="lt-sec"><h3 class="blk-h">Suggestions</h3><button class="btn primary" data-act="clCheck" ${df}>${icon('scan', 'sm')}Check the letter</button></section>`
    : `<section class="lt-sec"><h3 class="blk-h">${files.length > 1 ? '2 · ' : ''}Suggested changes <span class="n">${todo.length} to decide</span></h3>
      <p class="ck-meta">Crossed out = what is there now. Green = what it becomes. «Use it» puts it in the letter; nothing reaches the PDF until «Save».${stale ? ' The letter was saved after this check: a new one is coming by itself.' : ''}</p>
      ${todo.map(card).join('') || '<p class="ck-sub ok">Nothing left to decide.</p>'}
      ${done.length ? `<h4 class="ck-sub">In the letter now</h4>${done.map((x) => `<div class="lt-sg used"><span class="lt-tick">${icon('check', 'sm')}<span>${esc(x.text)}</span></span>${x.state === 'used' ? `<button class="btn sm" data-act="clUnuse" data-key="${x.key}" ${df}>${icon('undo', 'sm')}Take it out</button>` : ''}</div>`).join('')}` : ''}
      ${rest.length ? `<details class="ck-more"><summary class="ck-sub">No longer fit the text <span class="n">${rest.length}</span></summary><p class="ck-meta">The sentence they refer to has changed, or they have to be placed by hand.</p>${rest.map((x) => `<div class="lt-sg"><b>${esc(x.title)}</b><p>${esc(x.text)}</p><span class="ck-meta">${esc(x.hint)}</span><button class="btn sm ghost" data-act="clCopyTxt" data-key="${x.key}" ${df}>${icon('copy', 'sm')}Copy text</button></div>`).join('')}</details>` : ''}${off.length ? `<details class="ck-more"><summary class="ck-sub">You said no <span class="n">${off.length}</span></summary>${off.map((x) => `<div class="lt-sg"><p>${esc(x.text)}</p><button class="btn sm" data-act="clNo" data-key="${x.key}" ${df}>Show it again</button></div>`).join('')}</details>` : ''}</section>`;
  const facts = ck ? `<details class="lt-more"><summary>Check of the saved letter</summary>${ck.summary ? `<p class="ck-line">${esc(ck.summary)}</p>` : ''}<div class="cl-facts">${[[ck.pages === 1, `${ck.pages} page${ck.pages === 1 ? '' : 's'}`], [ck.words >= 250 && ck.words <= 400, `${ck.words} words`], [ck.company, ck.company ? 'Company named' : 'Company not named'], [ck.title, ck.title ? 'Role named' : 'Role not named'], [!ck.cliches.length, ck.cliches.length ? 'Clichés: ' + ck.cliches.map((c) => c.match).join(', ') : 'No clichés'], [!ck.lint.length, ck.lint.length ? 'Rule flags: ' + ck.lint.map((l) => l.match).join(', ') : 'No rule flags'], [!ck.figures.length, ck.figures.length ? 'Figures not in your facts: ' + ck.figures.map((f) => f.value).join(', ') : 'Figures match your facts']].map(([ok, t]) => `<span class="${ok ? 'ok' : 'miss'}">${ok ? '✓' : '!'} ${esc(t)}</span>`).join('')}</div>${ck.copied.length ? `<p class="ck-meta">Same words as the CV: ${ck.copied.map((c) => '“' + esc(c) + '”').join(' ')}</p>` : ''}
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn sm" data-act="clCheck" ${df}>${icon('refresh', 'sm')}Check again</button><button class="btn sm ghost" data-act="clCopy" data-what="fixes" data-for="desktop" ${df}>${icon('copy', 'sm')}Copy for Claude Desktop</button><button class="btn sm ghost" data-act="clCopy" data-what="fixes" data-for="code" ${df}>${icon('copy', 'sm')}Copy for Claude Code</button></div></details>` : '';
  const ask = ed ? `<details class="lt-more" ${ed.instr ? 'open' : ''}><summary>Ask Claude to rewrite it</summary><textarea class="textarea" rows="3" data-input="clInstr" aria-label="What should change" placeholder="For example: make the opening shorter">${esc(ed.instr || '')}</textarea><button class="btn" data-act="clRewrite" ${d} ${ed.busy ? 'disabled' : ''}>${icon('sparkle', 'sm')}Rewrite</button><span class="ck-meta">It changes the whole letter on the page. «Undo» brings back the text before.</span></details>` : '';

  /* right: one bar, one page */
  const M = ed ? marked(ed.base.paragraphs, ed.parts.paragraphs, show) : null;
  const bar = `<div class="lt-bar">
      <span class="lt-status" id="ltStatus">${ed ? statusHTML(ed, M.n) : ''}</span><span class="spacer"></span>
      ${ed ? `<button class="btn" data-act="clUndo" id="ltUndo" ${ed.hist.length ? '' : 'disabled'}>${icon('undo', 'sm')}Undo</button><button class="btn" data-act="clRedo" id="ltRedo" ${ed.redo.length ? '' : 'disabled'}>Redo</button><button class="btn primary" data-act="clSave" id="ltSave" ${d} ${ed.busy || !dirty(ed) ? 'disabled' : ''}>${icon('check', 'sm')}Save</button>` : ''}</div>
    <div class="lt-bar two">${ed ? `<span class="lt-lab">Space</span><span class="seg sm" role="group" aria-label="Space between paragraphs">${[['compact', 'Compact'], ['normal', 'Normal'], ['airy', 'Airy']].map(([v, l]) => `<button aria-pressed="${(ed.parts.spacing || 'compact') === v}" data-act="clSpace" data-v="${v}">${l}</button>`).join('')}</span>
      <button class="btn sm" aria-pressed="${show}" data-act="clMarks">${show ? 'Hide the colours' : 'Show the colours'}</button>
      <span class="cl-zoom"><button class="btn sm ghost icon-only" data-act="clZoom" data-d="-10" aria-label="Smaller">${icon('zout')}</button><span class="mono">${zoom}%</span><button class="btn sm ghost icon-only" data-act="clZoom" data-d="10" aria-label="Bigger">${icon('zin')}</button></span><span class="spacer"></span>
      ${dirty(ed) ? `<button class="btn sm ghost cl-discard" data-act="clDiscard" ${d}>${ed.isNew ? 'Delete this draft' : 'Back to the saved letter'}</button>` : ''}` : ''}<details class="lt-menu"><summary class="btn sm ghost">More</summary><div>${ed && !ed.isNew ? `<button class="btn sm ghost" data-act="clVersions" ${df}>Earlier versions</button><a class="btn sm ghost" href="/cv-files/${encodeURIComponent(file.name)}" target="_blank" rel="noopener">Open PDF</a>` : ''}<button class="btn sm ghost" data-act="clNew" data-style="direct" ${d}>New letter</button></div></details></div>`;
  const par = (h, k) => `<div class="lt-par" id="ltp${k}" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Paragraph ${k + 1}" spellcheck="false" data-input="clPar" data-k="${k}">${h}</div>`;
  const line = (k, cls, label) => `<div class="lt-line ${cls}" contenteditable="true" role="textbox" aria-label="${label}" spellcheck="false" data-input="clLine" data-k="${k}">${esc(ed.parts[k])}</div>`;
  const page = ed ? `<div class="lt-sheet" style="--z:${zoom / 100}"><div class="lt-page lt-${ed.parts.spacing || 'compact'} ${ed.busy ? 'lt-dim' : ''}"><div class="lt-head">${ed.parts.header.map((l, k) => k ? `<span>${esc(l)}</span>` : `<b>${esc(l)}</b>`).join('')}</div><div class="lt-date">${esc(ed.parts.date)}</div>${line('subject', 'lt-subj', 'Subject')}${line('greeting', 'lt-greet', 'Greeting')}${M.html.map(par).join('')}${line('close', 'lt-close', 'Closing')}<b class="lt-sign">${esc(ed.parts.name)}</b></div></div>` : '';
  const empty = `<div class="lt-empty">${icon('letter', 'lg')}<b>No cover letter for ${esc(ro.company)} yet</b><span>Copy the points on the left for Claude Desktop, or write one here.</span><div class="row" style="gap:8px;justify-content:center"><button class="btn primary" data-act="clNew" data-style="direct" ${d}>Write it here · direct</button><button class="btn" data-act="clNew" data-style="formal" ${d}>Formal</button></div></div>`;
  const note = ed && dirty(ed) && ed.by === 'Claude Code' ? `<p class="lt-note">You are reading <b>Claude Code’s proposal</b>, with any change you made since. Keep it: <b>Save</b>. Do not want it: <b>Back to the saved letter</b>.</p>` : '';
  const doc = `<section class="ws-doc">${bar}<div class="doc-scroll">${file && S.verFor === file.name ? versionsPanel(rec, file) : ''}${making ? wait('ledEl', S.ed.start, 'Writing a letter from the points… about 30 seconds.') : ed && ed.busy ? wait('ledEl', ed.start, ed.busy) : ''}${failed ? `<p class="lt-note">This letter cannot be edited here: ${esc(failed)} <a href="/cv-files/${encodeURIComponent(file.name)}" target="_blank" rel="noopener">Open the PDF</a></p>` : ''}${note}${page || (file || making ? (failed ? '' : '<p class="faint">Opening the letter…</p>') : empty)}</div></section>`;
  requestAnimationFrame(pageEnd);
  return IC.topbar(`<span class="area-crumb" style="--a:var(--area-cv)">CV creation</span><span>/</span><a href="#/cv/a/${rec.id}">${esc(ro.company)}</a><span>/</span><b>Cover letter workspace</b>`) + `<div class="ws-cv cl-ws pane-${pane} with-fix">
    <div class="ws-tabs-sm" role="tablist"><a role="tab" href="#/cv/a/${rec.id}/letter?${file ? 'f=' + encodeURIComponent(file.name) + '&' : ''}pane=an" aria-selected="${pane === 'an'}">Suggestions</a><a role="tab" href="#/cv/a/${rec.id}/letter?${file ? 'f=' + encodeURIComponent(file.name) + '&' : ''}pane=doc" aria-selected="${pane !== 'an'}">Letter</a></div>
    <aside class="ws-an"><div class="ws-an-head"><span class="overline">${esc(ro.company)}</span><b>${esc(ro.title)}</b><div class="row" style="gap:4px"><a class="btn sm ghost" href="#/cv/a/${rec.id}">Full analysis ${icon('right', 'sm')}</a><a class="btn sm ghost" href="#/cv/a/${rec.id}/cv">CV workspace ${icon('right', 'sm')}</a></div></div>
      <section class="lt-sec"><h3 class="blk-h">Claude Code writes it</h3><button class="btn primary" data-act="clAskCode" ${d}>${icon('letter', 'sm')}Prepare the cover letter</button><span class="ck-meta">Wakes up the Claude Code chat in VS Code. Usually 5 minutes.</span></section>${versions}${sugg}${ask}${facts}<details class="lt-more" ${file ? '' : 'open'}><summary>What the letter must say</summary>${points}</details><details class="lt-more"><summary>Does the application ask for a letter? ${asked === true ? 'Yes' : asked === false ? 'No' : 'Not sure'}</summary>${askedRow}</details></aside>${doc}</div>`;
};
function statusHTML(ed, n) {
  if (ed.busy) return '<b class="wait">Working…</b>';
  if (ed.isNew) return '<b class="un">New letter · not saved yet</b>';
  if (!dirty(ed)) return `<b class="ok">✓ Saved</b><span>this is the PDF</span>`;
  return `<b class="un">● Not saved</b><span>${n ? `${n} change${n === 1 ? '' : 's'} in the text` : 'layout changed'}</span>`;
}
/* where page 1 ends, on the page itself (an estimate: the exact count comes with Save) */
function pageEnd() {
  const p = document.querySelector('.lt-page'), sh = document.querySelector('.lt-sheet'); if (!p || !sh) return;
  const sc = sh.closest('.doc-scroll'); const cs = getComputedStyle(sc); const room = sc.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  sh.style.setProperty('--z', (Math.min(room / 794, 1.35) * IC.store.get('clZoom', 100) / 100).toFixed(4)); // 100% = the page fits the pane
  p.classList.add('lt-measure'); const over = p.scrollHeight > 1125; p.classList.remove('lt-measure'); p.classList.toggle('lt-over', over);
}
window.addEventListener('resize', pageEnd);
function paint() {
  const ed = S.ed; if (!ed) return; const M = marked(ed.base.paragraphs, ed.parts.paragraphs, true);
  const s = document.getElementById('ltStatus'); if (s) s.innerHTML = statusHTML(ed, M.n);
  const set = (id, off) => { const b = document.getElementById(id); if (b) b.disabled = off; }; set('ltUndo', !ed.hist.length); set('ltRedo', !ed.redo.length); set('ltSave', !dirty(ed)); pageEnd();
}
/* panes scroll by themselves: keep their place when the page is drawn again */
const draw = IC.rerender; IC.rerender = () => { const q = ['.ws-an', '.doc-scroll']; const at = q.map((x) => document.querySelector(x)?.scrollTop || 0); draw(); const back = () => q.forEach((x, k) => { const e = document.querySelector(x); if (e && at[k]) e.scrollTop = at[k]; }); back(); requestAnimationFrame(back); };

/* ============================================================== actions */
ACT.clAskCode = async (el) => { try { const r = await fetch('/api/leads/op', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op: 'request', kind: 'letter', analysisId: el.dataset.id }) }); if (!r.ok) throw new Error(r.status); el.disabled = true; el.textContent = 'Sent · Claude Code is writing it'; IC.toast('Sent to Claude Code'); } catch { IC.toast('Not sent: is the server on?'); } };
ACT.clAsked = async (el) => { const rec = recOf(el); const v = el.dataset.v === 'null' ? null : el.dataset.v === 'true'; letterOf(rec).asked = v; IC.rerender(); try { await post('/api/letter-set', { analysisId: rec.id, asked: v }); } catch (e) { IC.toast('Not saved: ' + e.message); } };
ACT.clChoose = async (el) => { const rec = recOf(el); letterOf(rec).choice = el.dataset.file; IC.rerender(); try { await post('/api/letter-set', { analysisId: rec.id, choice: el.dataset.file }); IC.toast('Marked as the letter you send'); } catch (e) { IC.toast('Not saved: ' + e.message); } };

ACT.clPoints = async (el) => {
  const rec = recOf(el); if (S.lpBusy) return; S.lpBusy = rec.id; S.lpStart = Date.now(); IC.rerender();
  try { const p = await post('/api/letter-points', { analysisId: rec.id }); letterOf(rec).points = p; IC.toast('Letter points ready'); } catch (e) { IC.toast('The points were not prepared: ' + e.message); }
  S.lpBusy = null; IC.rerender();
};
ACT.clCheck = async (el) => {
  const rec = recOf(el); if (S.lcBusy) return; S.lcBusy = { id: rec.id, file: el.dataset.file, start: Date.now() }; IC.rerender();
  try { const c = await post('/api/letter-check', { analysisId: rec.id, file: el.dataset.file }); const L = letterOf(rec); L.checks = { ...(L.checks || {}), [el.dataset.file]: c }; await S.reload(); IC.toast('Letter checked'); } catch (e) { IC.toast('The check did not run: ' + e.message); }
  S.lcBusy = null; IC.rerender();
};
ACT.clCopy = (el) => {
  const rec = recOf(el); const L = letterOf(rec); const w = el.dataset.what; const code = el.dataset.for === 'code';
  const ck = el.dataset.file && L.checks?.[el.dataset.file];
  if (w === 'why') return S.copyText(L.points.points.whyUs, 'Why ' + S.role(rec).company, 'Text copied');
  if (w === 'points') return S.copyText(pointsMarkdown(rec, L, code), 'Letter points', code ? 'Copied · paste it into Claude Code' : 'Copied · paste it into Claude Desktop');
  if (w === 'fix') return S.copyText(ck.fixes[+el.dataset.k].proposal.replace(/^Add:\s*/i, '').replace(/^"|"$/g, ''), 'Fix', 'Text copied');
  if (w === 'gen') return S.copyText(ck.generic[+el.dataset.k].rewrite, 'Rewrite', 'Text copied');
  if (w === 'fixes') return S.copyText(fixesMarkdown(rec, el.dataset.file, ck, code), 'Letter fixes', code ? 'Copied · paste it into Claude Code' : 'Copied · paste it into Claude Desktop');
};

/* text of a paragraph without the removed words shown in red */
const read = (el) => { const c = el.cloneNode(true); c.querySelectorAll('.lt-del').forEach((x) => x.remove()); return c.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim(); };
const beforeCaret = (el) => { const g = getSelection(); if (!g.rangeCount) return null; const R = g.getRangeAt(0); if (!el.contains(R.startContainer)) return null; const r = document.createRange(); r.selectNodeContents(el); r.setEnd(R.startContainer, R.startOffset); const f = r.cloneContents(); f.querySelectorAll('.lt-del').forEach((x) => x.remove()); return f.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').replace(/^ /, ''); };
let _tt; const typed = (ed) => { if (!ed.typing) { step(ed); ed.typing = true; } clearTimeout(_tt); _tt = setTimeout(() => { ed.typing = false; }, 1500); };
IC.change.clInstr = (el) => { if (S.ed) S.ed.instr = el.value; };
IC.change.clPar = (el) => { const ed = S.ed; if (!ed) return; typed(ed); ed.parts.paragraphs[+el.dataset.k] = read(el); el.classList.add('lt-touched'); if (ed.by && ed.by !== 'Claude Code') ed.by = 'you'; persist(); paint(); };
IC.change.clLine = (el) => { const ed = S.ed; if (!ed) return; typed(ed); ed.parts[el.dataset.k] = read(el); persist(); paint(); };
const focusAt = (k, end) => { const n = document.getElementById('ltp' + k); if (!n) return; n.focus(); const g = getSelection(); g.selectAllChildren(n); end ? g.collapseToEnd() : g.collapseToStart(); };
document.addEventListener('focusout', (e) => { const t = e.target; if (!S.ed || !t.classList || !t.classList.contains('lt-par')) return; S.ed.typing = false; if (!t.classList.contains('lt-touched')) return; setTimeout(() => { if (S.ed && !document.activeElement?.closest?.('.lt-page') && document.querySelector('.lt-page')) IC.rerender(); else { const M = marked(S.ed.base.paragraphs, S.ed.parts.paragraphs, IC.store.get('clMarks', true)); t.isConnected && (t.innerHTML = M.html[+t.dataset.k] || ''); t.classList.remove('lt-touched'); } }, 180); });
document.addEventListener('paste', (e) => { const t = e.target.closest && e.target.closest('.lt-par,.lt-line'); if (!t) return; e.preventDefault(); document.execCommand('insertText', false, (e.clipboardData.getData('text/plain') || '').replace(/\s*\n\s*/g, ' ')); });
document.addEventListener('keydown', (e) => {
  const t = e.target.closest && e.target.closest('.lt-par,.lt-line'); const ed = S.ed; if (!t || !ed || e.isComposing) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); return e.shiftKey ? ACT.clRedo() : ACT.clUndo(); }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); const b = document.getElementById('ltSave'); return b && !b.disabled && ACT.clSave(b); }
  if (!t.classList.contains('lt-par')) { if (e.key === 'Enter') e.preventDefault(); return; }
  const k = +t.dataset.k;
  if (e.key === 'Enter') { e.preventDefault(); const full = read(t); const b = beforeCaret(t); if (b === null) return; const a = full.slice(0, b.length).trim(), c = full.slice(b.length).trim(); if (!a || !c) return; step(ed); ed.parts.paragraphs.splice(k, 1, a, c); persist(); IC.rerender(); focusAt(k + 1); }
  if (e.key === 'Backspace' && k > 0 && getSelection().isCollapsed && beforeCaret(t) === '') { e.preventDefault(); step(ed); const a = ed.parts.paragraphs[k - 1]; ed.parts.paragraphs.splice(k - 1, 2, `${a} ${read(t)}`.trim()); persist(); IC.rerender(); focusAt(k - 1, true); }
});
const see = (text) => { const k = S.ed.parts.paragraphs.findIndex((p) => findIn(p, text) >= 0); const n = document.getElementById('ltp' + k); if (!n) return; n.classList.add('lt-flash'); const sc = n.closest('.doc-scroll'); if (sc) sc.scrollTo({ top: Math.max(0, n.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 90), behavior: 'smooth' }); setTimeout(() => n.classList.remove('lt-flash'), 2200); };
const suggOf = (el) => { const rec = recOf(el); return suggestions(letterOf(rec).checks[el.dataset.file], S.ed).find((x) => x.key === el.dataset.key); };
ACT.clUse = (el) => { const ed = S.ed; const x = suggOf(el); if (!ed || !x || !x.plan) return; const { para, from, to } = x.plan; const old = ed.parts.paragraphs[para]; step(ed); const now = x.text.trim();
  ed.parts.paragraphs[para] = (old.slice(0, from) + ' ' + now + ' ' + old.slice(to)).replace(/\s{2,}/g, ' ').trim(); ed.used[x.key] = { was: old.slice(from, to).trim(), now: now.replace(/\s{2,}/g, ' ') }; persist(); IC.rerender(); see(now); IC.toast('It is in the letter, in green · not saved yet'); };
ACT.clUnuse = (el) => { const ed = S.ed; const u = ed && ed.used[el.dataset.key]; if (!u) return; const k = ed.parts.paragraphs.findIndex((p) => findIn(p, u.now) >= 0); if (k < 0) return; step(ed); const p = ed.parts.paragraphs[k]; const i = findIn(p, u.now); ed.parts.paragraphs[k] = (p.slice(0, i) + u.was + p.slice(i + u.now.length)).replace(/\s{2,}/g, ' ').trim(); delete ed.used[el.dataset.key]; persist(); IC.rerender(); if (u.was) see(u.was); IC.toast('Taken out · the sentence before is back'); };
ACT.clNo = (el) => { const x = suggOf(el); if (!x) return; const id = S.ed.file + '|' + x.text; const A = IC.store.get('clNo', []); IC.store.set('clNo', A.includes(id) ? A.filter((y) => y !== id) : [...A, id]); IC.rerender(); };
ACT.clCopyTxt = (el) => { const x = suggOf(el); if (x) S.copyText(x.text, 'Suggestion', 'Text copied'); };
const travel = (a, b) => { const ed = S.ed; if (!ed || !ed[a].length) return; ed[b].push(copyOf({ parts: ed.parts, used: ed.used })); const h = ed[a].pop(); ed.parts = h.parts; ed.used = h.used; ed.typing = false; persist(); IC.rerender(); };
ACT.clUndo = () => travel('hist', 'redo'); ACT.clRedo = () => travel('redo', 'hist');
ACT.clSpace = (el) => { const ed = S.ed; if (!ed || (ed.parts.spacing || 'compact') === el.dataset.v) return; step(ed); ed.parts.spacing = el.dataset.v; persist(); IC.rerender(); };
ACT.clMarks = () => { IC.store.set('clMarks', !IC.store.get('clMarks', true)); IC.rerender(); };
ACT.clZoom = (el) => { IC.store.set('clZoom', Math.max(60, Math.min(200, IC.store.get('clZoom', 100) + +el.dataset.d))); IC.rerender(); };
ACT.clDiscard = async (el) => { const ed = S.ed; if (!ed) return; if (ed.isNew) { ed.parts = copyOf(ed.base); clearTimeout(_ds); _ds = null; const L = letterOf(S.get(ed.id)); if (L.drafts) delete L.drafts[ed.file]; S.ed = null; await post('/api/letter-set', { analysisId: ed.id, draft: { file: ed.file, value: null } }).catch(() => {}); return IC.go(`#/cv/a/${ed.id}/letter`); } step(ed); ed.parts = copyOf(ed.base); ed.used = {}; persist(); IC.rerender(); IC.toast('This is the saved letter · «Undo» brings your changes back'); };
ACT.clRewrite = async (el) => { const rec = recOf(el); const ed = S.ed; if (!ed || ed.busy) return; step(ed); ed.busy = 'Rewriting… about 30 seconds.'; ed.start = Date.now(); IC.rerender();
  try { const p = await post('/api/letter-draft', { analysisId: rec.id, style: ed.style, current: ed.parts, instructions: ed.instr || '' }); ed.parts = { ...ed.parts, greeting: p.greeting, paragraphs: p.paragraphs, close: p.close }; IC.toast('Rewritten, in green · «Undo» brings back the text before'); } catch (e) { ed.hist.pop(); IC.toast('Not rewritten: ' + e.message); }
  ed.busy = null; if (S.ed === ed) persist(); else store(ed); IC.rerender(); };
ACT.clNew = async (el) => { const rec = recOf(el); flushDraft(); const style = el.dataset.style || 'direct'; S.ed = { id: rec.id, file: '…', busy: 'new', start: Date.now() }; IC.rerender();
  try { const p = await post('/api/letter-draft', { analysisId: rec.id, style }); const parts = { header: p.header, date: p.date, subject: p.subject, greeting: p.greeting, paragraphs: p.paragraphs, close: p.close, name: p.name, spacing: 'normal' }; S.ed = { id: rec.id, file: p.file, base: copyOf(parts), parts, used: {}, hist: [], redo: [], isNew: true, style, by: 'you', instr: '' }; await store(S.ed); IC.go(`#/cv/a/${rec.id}/letter?f=${encodeURIComponent(p.file)}`); } catch (e) { S.ed = null; IC.toast('No draft: ' + e.message); IC.rerender(); } };
ACT.clSave = async (el) => { const rec = recOf(el); const ed = S.ed; if (!ed || ed.busy) return; clearTimeout(_ds); _ds = null; ed.busy = 'Saving the PDF and the Word file…'; ed.start = Date.now(); IC.rerender();
  try { const out = await post('/api/letter-save', { analysisId: rec.id, file: ed.file, style: ed.style, parts: ed.parts }); ed.base = copyOf(ed.parts); ed.isNew = false; ed.by = null; const L = letterOf(rec); L.spacing = { ...(L.spacing || {}), [ed.file]: ed.parts.spacing || 'compact' }; ed.busy = null; await store(ed); try { const r = await fetch('/api/cv-files', { cache: 'no-store' }); if (r.ok) IC.data.cvFiles = await r.json(); } catch {} await S.reload(); S.versions = null; S.verFor = null;
    IC.toast(out.pages === 1 ? 'Saved · one page · «Undo» still works' : `Saved, but it is ${out.pages} pages: choose less space or cut a sentence`); } catch (e) { ed.busy = null; persist(); IC.toast('Not saved: ' + e.message); }
  IC.rerender(); };
/* earlier saved versions */
const fmtAt = (at) => { const x = new Date(at); return isNaN(x) ? at : x.toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
function versionsPanel(rec, file) { const V = S.versions; const base = file.name.replace(/\.pdf$/i, '');
  return `<section class="cl-vers"><b>Earlier versions of ${esc(variant(file.name))}</b>${!V ? '<p class="faint">Loading…</p>' : !V.length ? '<p class="faint">None yet. Every Save keeps the one before here.</p>' : V.map((v) => `<div class="cl-ver"><span>Replaced on ${esc(fmtAt(v.at))}</span><a class="btn sm ghost" href="/cv-files/${encodeURIComponent((IC.profile().folders || {}).letterVersions || '_versions')}/${encodeURIComponent(v.dir)}/${encodeURIComponent(base)}.pdf" target="_blank" rel="noopener">Look at it</a><button class="btn sm" data-act="clRestore" data-id="${rec.id}" data-file="${esc(file.name)}" data-dir="${esc(v.dir)}">Go back to this one</button></div>`).join('')}</section>`; }
ACT.clVersions = async (el) => { const rec = recOf(el); if (S.verFor === el.dataset.file) { S.verFor = null; return IC.rerender(); } S.verFor = el.dataset.file; S.versions = null; IC.rerender(); try { S.versions = await post('/api/letter-versions', { analysisId: rec.id, file: el.dataset.file }); } catch (e) { S.versions = []; IC.toast(e.message); } IC.rerender(); };
ACT.clRestore = async (el) => { const rec = recOf(el); try { await post('/api/letter-restore', { analysisId: rec.id, file: el.dataset.file, dir: el.dataset.dir }); clearTimeout(_ds); _ds = null; const L = letterOf(rec); if (L.drafts) delete L.drafts[el.dataset.file]; await post('/api/letter-set', { analysisId: rec.id, draft: { file: el.dataset.file, value: null } }); S.ed = null; S.verFor = null; S.versions = null; try { const r = await fetch('/api/cv-files', { cache: 'no-store' }); if (r.ok) IC.data.cvFiles = await r.json(); } catch {} await S.reload(); IC.rerender(); IC.toast('That version is back · the one you had is kept in «Earlier versions»'); } catch (e) { IC.toast('Not restored: ' + e.message); } };
window.addEventListener('pagehide', () => { if (_ds && S.ed) { clearTimeout(_ds); const ed = S.ed; navigator.sendBeacon('/api/letter-set', new Blob([JSON.stringify({ analysisId: ed.id, draft: { file: ed.file, value: dirty(ed) ? { parts: ed.parts, used: ed.used, isNew: !!ed.isNew, style: ed.style || null, by: ed.by } : null } })], { type: 'application/json' })); } });
})();
