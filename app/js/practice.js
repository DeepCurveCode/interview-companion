/* Practice: Story bank + Story matcher · Aptitude coach · "What I said" consistency register */
'use strict';
(() => {
const { esc, icon, store } = IC;
const V = IC.views, ACT = IC.act;

/* ============================================================== STORY MATCHER
   Pure data: themes, outcome, role, tier and size already on every story. No model. */
const LEX = {
  'negotiation-pricing': ['negotiat', 'price', 'pricing', 'discount', 'terms', 'contract', 'commercial', 'margin'],
  'difficult-customer': ['difficult', 'conflict', 'angry', 'unhappy', 'objection', 'pushback', 'tough', 'challenging'],
  'team-leadership': ['team', 'lead', 'coach', 'manage', 'motivat', 'people', 'develop', 'hire'],
  'regulated-industry': ['regulat', 'bank', 'compliance', 'audit', 'financ', 'insurance', 'risk', 'security'],
  'strategic-deal': ['biggest', 'largest', 'strategic', 'complex', 'big', 'enterprise', 'proud', 'important'],
  'complex-licensing': ['licens', 'audit', 'compliance', 'contract'],
  cloud: ['cloud', 'migrat', 'saas', 'consumption', 'subscription', 'oci', 'ai'],
  'partner-channel': ['partner', 'channel', 'reseller', 'alliance', 'ecosystem'],
};
const OUT = { lost: ['lost', 'lose', 'losing', 'fail', 'failure', 'didn', 'missed', 'mistake'], won: ['won', 'win', 'success', 'proud', 'closed', 'best'], stalled: ['stalled', 'stuck', 'slipped', 'delay'] };
IC.matchStories = (text) => {
  const w = IC.words(text);
  const has = (stems) => stems.filter((s) => w.some((x) => x.startsWith(s)));
  const themes = Object.entries(LEX).map(([t, stems]) => ({ t, hits: has(stems) })).filter((x) => x.hits.length);
  const outcomes = Object.entries(OUT).filter(([, s]) => has(s).length).map(([o]) => o);
  const wantOwn = w.includes('you') && (w.includes('personally') || w.includes('yourself'));
  const scored = IC.data.stories.map((s) => {
    const why = []; let sc = 0;
    themes.forEach(({ t }) => { if ((s.themes || []).includes(t)) { sc += 3; why.push(t); } });
    if (outcomes.length) { if (outcomes.includes(s.outcome)) { sc += 5; why.push(s.outcome); } else if (outcomes.includes('lost')) { if (s.outcome === 'stalled') { sc += 3; why.push('stalled'); } else if (['open', 'unknown'].includes(s.outcome)) { sc += 1; why.push('not won'); } else if (s.outcome === 'won') sc -= 3; } }
    if (wantOwn && s.role === 'own') { sc += 2; why.push('your own deal'); }
    if (s.tier === 'main') sc += 1;
    sc += Math.min(2, Math.log10((s.sizeK || 1) + 1) / 1.5);
    return { s, sc, why };
  }).sort((a, b) => b.sc - a.sc);
  return { top: scored.slice(0, 3), themes: themes.map((x) => x.t), outcomes, any: themes.length || outcomes.length };
};
const myText = (id) => String(store.get('storyNotes', {})[id] || '').trim();
const myParas = (t) => t.split(/\n\s*\n/).map((x) => `<p>${esc(x.trim()).replace(/\n/g, '<br>')}</p>`).join('');
const speakTime = (t) => { const w = IC.words(t).length; const sec = Math.round((w / 140) * 60); return `${w} words · about ${sec >= 60 ? Math.floor(sec / 60) + ' min ' + (sec % 60 ? (sec % 60) + ' s' : '') : sec + ' s'} out loud`; };
const realOn = () => store.get('storyRealNames', true) !== false;
const shortP = (t) => String(t || '').split(/[;(]/)[0].trim().slice(0, 40);
const realName = (s, cls = '') => { if (!realOn()) return ''; const p = shortP(s.partner); return `<span class="real-name ${cls}" style="display:block;font-size:var(--fs-12);color:var(--accent);font-weight:500;margin-top:2px">🔒 ${esc(s.customer || '')}${p ? ' · partner ' + esc(p) : ''}</span>`; };
ACT.toggleRealNames = () => { store.set('storyRealNames', !realOn()); IC.rerender(); };
// 08/12/2026: a round already held and logged ('done') goes to the end of the chooser, so the Story bank opens on the next interview, not on the last one used.
IC.storyPacks = () => { const all = IC.data.interviews || []; const isDone = (x) => IC.interviewState(x).kind === 'done'; const open = all.filter((x) => IC.interviewState(x).kind !== 'closed').sort((a, b) => (isDone(a) - isDone(b)) || String(a.date || '9').localeCompare(String(b.date || '9'))); return open.length ? open : all; };
const PRESETS = ['Tell me about a deal you lost', 'Your most complex negotiation', 'A difficult customer and how you handled it', 'A deal in a regulated industry', 'A deal you won with partners', 'Tell me about a cloud migration you sold'];

// 20/12/2026: a click on a filter keeps the filter column where it was and shows the list from its first story, instead of jumping to the top of the page.
let filterKeep = null;
document.addEventListener('click', (e) => { if (e.target.closest?.('.filters a')) filterKeep = { y: window.scrollY, side: document.querySelector('.filters')?.scrollTop || 0 }; }, true);

V.stories = (r) => {
  IC.title('Story bank');
  if (filterKeep) { const k = filterKeep; filterKeep = null; IC.after(() => { const box = document.querySelector('.stories-layout'), side = document.querySelector('.filters'); if (!box) return; side.scrollTop = k.side; window.scrollTo(0, Math.min(k.y, box.getBoundingClientRect().top + window.scrollY - 72)); }); }
  const S = IC.data.stories;
  const packs = IC.storyPacks();
  if (r.q.for && IC.pack(r.q.for)) store.set('storyFor', r.q.for);
  const remembered = store.get('storyFor', '');
  const pid = (r.q.for && IC.pack(r.q.for) ? r.q.for : '') || (IC.pack(remembered) && !['done', 'closed'].includes(IC.interviewState(IC.pack(remembered)).kind) ? remembered : '') || packs[0]?.id || IC.data.interviews[0].id; const p = IC.pack(pid);
  const allShort = store.get('shortlist', {});
  const short = store.get('shortlist', {})[pid] || [];
  const q = r.q.q || '';
  const f = { ind: r.q.ind || '', out: r.q.out || '', role: r.q.role || '', theme: r.q.theme || '', star: r.q.star || '', mine: r.q.mine || '' };
  const m = q ? IC.matchStories(q) : null;
  const uniq = (k) => [...new Set(S.flatMap((s) => [].concat(s[k] || [])))].filter(Boolean).sort();
  const link = (k, v) => { const o = { ...r.q, [k]: f[k] === v ? '' : v }; delete o.open; return '#/stories?' + new URLSearchParams(Object.entries(o).filter(([, x]) => x)).toString(); };
  const chipset = (k, vals, label) => `<div><div class="overline" style="margin-bottom:8px">${label}</div><div class="chips">${vals.map((v) => `<a class="chip" href="${link(k, v)}" aria-pressed="${f[k] === v}">${esc(v)} <span class="n">${S.filter((s) => [].concat(s[k === 'ind' ? 'industry' : k === 'out' ? 'outcome' : k === 'theme' ? 'themes' : 'role']).includes(v)).length}</span></a>`).join('')}</div></div>`;
  const list = S.filter((s) => (!f.ind || s.industry === f.ind) && (!f.out || s.outcome === f.out) && (!f.role || s.role === f.role) && (!f.theme || (s.themes || []).includes(f.theme)) && (!f.star || short.includes(s.id)) && (!f.mine || myText(s.id))).sort((a, b) => (b.sizeK || 0) - (a.sizeK || 0));
  const open = r.q.open && S.find((s) => s.id === r.q.open);
  const qopts = IC.questions(pid).map((x) => x.question);

  const forLink = (id) => { const o = { ...r.q, for: id }; delete o.open; return '#/stories?' + new URLSearchParams(Object.entries(o).filter(([, x]) => x)).toString(); };
  const chooser = `<section class="card" style="margin-bottom:var(--s-5);padding:14px 16px" aria-label="Which interview"><div class="row" style="gap:12px;flex-wrap:wrap;align-items:center"><span class="overline">Shortlist for</span><div class="chips">${packs.map((x) => `<a class="chip" href="${forLink(x.id)}" aria-pressed="${x.id === pid}">${icon('star', 'sm')}${esc(x.company)} <span class="n">${(allShort[x.id] || []).length}</span></a>`).join('')}</div>
    <button class="btn sm ghost" data-act="toggleRealNames" style="margin-left:auto" title="Real customer and partner names, only for you: hide them before sharing your screen">🔒 Real names · ${realOn() ? 'shown' : 'hidden'}</button>
    <a class="btn sm ${f.mine ? 'primary' : ''}" href="${link('mine', '1')}">${icon('pen', 'sm')}${f.mine ? 'Back to the list' : 'Read my versions · ' + S.filter((x) => myText(x.id)).length}</a>
    <a class="btn sm ${f.star ? '' : 'ghost'}" href="${link('star', '1')}">${f.star ? 'Show all stories' : 'See the ' + esc(p.company) + ' shortlist'}</a></div></section>`;
  const matcher = `<section class="matcher" aria-label="Story matcher"><div class="row between"><h2>Which 3 stories fit this question?</h2><span style="font-size:var(--fs-13);opacity:.75">Matches themes, outcome and role. Shortlisting for <b>${esc(p.company)}</b></span></div>
    <div class="input-wrap" style="margin-top:var(--s-4)">${icon('search')}<input class="input" id="smq" value="${esc(q)}" placeholder="Paste or type the interviewer's question…" data-input="storyQ" aria-label="Interview question"></div>
    <div class="chips scroll" style="margin-top:var(--s-3)">${[...PRESETS, ...qopts].map((t) => `<a class="chip" href="#/stories?q=${encodeURIComponent(t)}${r.q.for ? '&for=' + r.q.for : ''}">${esc(t.length > 48 ? t.slice(0, 46) + '…' : t)}</a>`).join('')}</div>
    ${m ? (m.any ? `<p style="margin-top:var(--s-4);font-size:var(--fs-13);opacity:.8">Read as: ${[...m.themes, ...m.outcomes].map((x) => `<b>${esc(x)}</b>`).join(' · ')}${m.outcomes.includes('lost') && !S.some((s) => s.outcome === 'lost') ? ' — no lost deal in the bank yet: closest matches below' : ''}</p>
      <div class="match-cards">${m.top.map((x, n) => storyCard(x, n, pid, short, m)).join('')}</div>` : `<p style="margin-top:var(--s-4);opacity:.8">No theme recognised. Try words like <i>lost, negotiation, difficult customer, partners, bank, team</i>.</p>`) : ''}
  </section>`;

  const rows = list.length ? list.map((s) => `<div class="story-row" style="display:grid"><a href="#/stories?open=${s.id}" style="text-decoration:none;color:var(--ink);min-width:0" data-act="openStory" data-id="${s.id}"><div class="al">${esc(s.alias)}${myText(s.id) ? ' <span class="truth fact" style="font-size:var(--fs-12);margin-left:6px">✎ my version</span>' : ''}${realName(s)}</div><div class="sub">${esc(s.industry)} · ${esc(s.year)} · ${esc({ own: 'own deal', team: 'team deal', support: 'support' }[s.role] || s.role)}${(s.themes || []).length ? ' · ' + s.themes.slice(0, 3).join(', ') : ''}</div></a>
    <span class="mono hide-sm" style="text-align:right">${esc(s.size || '')}</span><span>${IC.truth(s.outcome)}</span>
    <button class="star" data-act="star" data-id="${s.id}" data-pid="${pid}" aria-pressed="${short.includes(s.id)}" aria-label="Shortlist for ${esc(p.company)}">${icon('star')}</button></div>`).join('') : `<div class="empty" style="margin:12px">${icon('library')}<b>No stories match these filters</b><a class="btn sm" href="#/stories">Clear filters</a></div>`;

  return IC.topbar('<b>Story bank</b>', `<button class="btn sm" data-act="exportShort" data-pid="${pid}" ${short.length ? '' : 'disabled'}>${icon('file', 'sm')}Export shortlist</button>`) + `<div class="page wide">
    <div class="page-head"><div><h1 class="page-title">Story bank</h1><p class="page-sub">${IC.data.storiesTotal} past negotiations. Say the alias out loud; the 🔒 line (real customer and partner) is only your reminder: hide it before sharing your screen.</p></div></div>
    ${chooser}${f.mine ? '' : picksView(p, short)}${matcher}
    <div class="stories-layout"><aside class="filters" aria-label="Filters">
      <div class="seg"><a class="btn sm ${f.star ? '' : 'ghost'}" href="${link('star', '1')}" style="border:0">${icon('star', 'sm')}${esc(p.company)} shortlist · ${short.length}</a></div>
      ${chipset('ind', uniq('industry'), 'Industry')}${chipset('out', uniq('outcome'), 'Outcome')}${chipset('role', uniq('role'), 'Your role')}${chipset('theme', uniq('themes'), 'Theme')}
    </aside>
    <div><div class="row between" style="margin-bottom:10px"><span class="faint" style="font-size:var(--fs-13)">${list.length} stor${list.length === 1 ? 'y' : 'ies'} · largest first</span></div>${f.mine ? readView(list, pid, short) : `<div class="list">${rows}</div>`}</div></div>
  </div>${open ? storySheet(open, pid, short) : ''}`;
};

function picksView(p, short) {
  const picks = (p.storyPicks || []).map((x) => ({ ...x, s: IC.data.stories.find((y) => y.id === x.id) })).filter((x) => x.s);
  if (!picks.length) return '';
  return `<details open class="card" style="margin-bottom:var(--s-5);padding:16px 18px"><summary style="cursor:pointer"><span class="card-title display" style="font-size:var(--fs-20)">Suggested for ${esc(p.company)}</span> <span class="faint" style="font-size:var(--fs-13)">· ${picks.length} stories chosen from the job description${picks.some((x) => x.fromMine) ? ` · ${picks.filter((x) => x.fromMine).length} already in your words` : ''} · star the ones you want</span></summary>
    <div class="grid g3" style="margin-top:var(--s-4)">${picks.map(({ s, use, why }) => { const on = short.includes(s.id); const mine = myText(s.id); return `<article class="card sunk pick-card" data-act="openStory" data-id="${s.id}" ${mine ? '' : 'data-edit="1"'} role="button" tabindex="0" title="Open the story" style="padding:14px;display:flex;flex-direction:column;gap:8px;cursor:pointer">
      <div class="row between" style="align-items:flex-start;gap:8px"><span class="overline" style="color:var(--accent)">${esc(use)}</span><button class="star" style="margin:-6px" data-act="star" data-id="${s.id}" data-pid="${p.id}" aria-pressed="${on}" aria-label="Shortlist for ${esc(p.company)}">${icon('star')}</button></div>
      <b style="font-size:var(--fs-15)">${esc(s.alias)}${realName(s)}</b>
      <span class="faint" style="font-size:var(--fs-12)">${esc(s.size || '')} · ${esc(s.year)} · ${esc({ own: 'own deal', team: 'team deal', support: 'support' }[s.role] || s.role)} · ${esc(s.outcome)}</span>
      <p style="font-size:var(--fs-13)">${esc(why)}</p>
      <div class="row" style="margin-top:auto;gap:6px">${mine ? `<span class="truth fact" style="font-size:var(--fs-12)">✎ my version</span>` : ''}<button class="btn sm" data-act="openStory" data-id="${s.id}" ${mine ? '' : 'data-edit="1"'}>${icon('pen', 'sm')}${mine ? 'Read / edit' : 'Write it in my words'}</button></div></article>`; }).join('')}</div></details>`;
}

function readView(list, pid, short) {
  if (!list.length) return `<div class="empty" style="margin:12px">${icon('pen')}<b>No story in your words yet${short.length ? '' : ''}</b><span>Open a story and write it under «My version».</span></div>`;
  return `<div class="stack s5">${list.map((s) => { const t = myText(s.id); return `<article class="card" style="padding:var(--s-5) var(--s-6)">
    <div class="row between" style="align-items:flex-start;gap:12px"><div style="min-width:0"><div class="overline">${esc(s.size || '')} · ${esc(s.year)} · ${esc({ own: 'own deal', team: 'team deal', support: 'support' }[s.role] || s.role)} · ${esc(s.outcome)}</div><h2 style="font:500 var(--fs-24)/1.25 var(--font-display);margin-top:4px">${esc(s.alias)}</h2>${realName(s)}</div>
      <div class="row" style="gap:6px;flex-shrink:0">${IC.storyPacks().filter((x) => (store.get('shortlist', {})[x.id] || []).includes(s.id)).map((x) => `<span class="chip" aria-pressed="true">${icon('star', 'sm')}${esc(x.company)}</span>`).join('')}</div></div>
    <div class="answer-body" style="font-size:var(--fs-17);line-height:1.65;margin-top:var(--s-4)">${myParas(t)}</div>
    <div class="row between" style="margin-top:var(--s-4)"><span class="faint" style="font-size:var(--fs-13)">${speakTime(t)}</span><button class="btn sm" data-act="openStory" data-id="${s.id}" data-edit="1">${icon('pen', 'sm')}Edit</button></div></article>`; }).join('')}</div>`;
}

function storyCard(x, n, pid, short, m) {
  const s = x.s;
  return `<article class="mcard"><div class="row between"><span class="rank">#${n + 1}</span><button class="star" style="margin:-8px" data-act="star" data-id="${s.id}" data-pid="${pid}" aria-pressed="${short.includes(s.id)}" aria-label="Shortlist">${icon('star')}</button></div>
    <div><div class="overline" style="margin-bottom:4px">Say</div><p class="say">“${esc(s.alias)}”</p>${realName(s)}</div>
    <div class="quote"><span class="v">${esc(s.size || '—')}</span><span class="muted" style="font-size:var(--fs-13)">${esc(s.year)} · ${esc(s.role)} deal</span></div>
    <div class="row">${IC.truth(s.outcome)}<span class="faint" style="font-size:var(--fs-12)">${esc(s.industry)}</span></div>
    <div class="why">${(s.themes || []).map((t) => `<span class="${x.why.includes(t) ? 'hit' : ''}">${esc(t)}</span>`).join('')}</div>
    <button class="btn sm" data-act="openStory" data-id="${s.id}">Open story</button></article>`;
}

function storySheet(s, pid, short) {
  const notes = store.get('storyNotes', {})[s.id] || '';
  const editing = IC._editStory === s.id || !notes.trim();
  const mine = `<section class="card sunk" style="padding:16px"><div class="row between"><div class="overline" style="color:var(--accent)">My version · in my words</div>${notes.trim() ? `<button class="btn sm" data-act="${editing ? 'storyDone' : 'storyEdit'}" data-id="${s.id}">${icon(editing ? 'check' : 'pen', 'sm')}${editing ? 'Done' : 'Edit'}</button>` : ''}</div>
    ${editing ? `<textarea class="textarea" id="myver" data-input="storyNote" data-id="${s.id}" rows="16" style="margin-top:10px;font-size:var(--fs-17);line-height:1.6;min-height:320px" placeholder="Tell it as you would say it out loud: what the customer needed, what you did, what happened, what you learned…">${esc(notes)}</textarea><p class="faint" style="font-size:var(--fs-12);margin-top:6px">Saved as you type (content/_state/storyNotes.json).</p>`
      : `<div class="answer-body" style="font-size:var(--fs-17);line-height:1.65;margin-top:10px">${myParas(notes.trim())}</div><p class="faint" style="font-size:var(--fs-13);margin-top:8px">${speakTime(notes)}</p>`}</section>`;
  const sec = (t, arr) => (arr || []).length ? `<div><div class="overline" style="margin-bottom:8px">${t} · ${arr.length}</div><ul class="bullets">${arr.map((x) => `<li class="placeholder-text">${esc(x)}</li>`).join('')}</ul></div>` : '';
  return `<div class="scrim" data-act="closeStory" style="padding:0"></div><aside class="sheet" role="dialog" aria-modal="true" aria-label="Story">
    <div class="sheet-head"><div style="flex:1;min-width:0"><div class="overline">Say it as</div><h2 style="font:500 var(--fs-24)/1.2 var(--font-display);margin-top:4px">${esc(s.alias)}</h2>${realName(s)}</div><button class="btn ghost icon-only" data-act="closeStory" aria-label="Close">${icon('x')}</button></div>
    <div class="sheet-body">
      ${mine}
      <div class="overline" style="margin-top:var(--s-3)">From the archive</div>
      <div class="facts" style="margin:0;grid-template-columns:repeat(3,minmax(0,1fr))"><div><div class="fact-k">Size</div><div class="fact-v mono">${esc(s.size || '—')}</div></div><div><div class="fact-k">Outcome</div><div class="fact-v">${IC.truth(s.outcome)}</div></div><div><div class="fact-k">When</div><div class="fact-v mono">${esc(s.period || s.year)}</div></div>
        <div><div class="fact-k">Role</div><div class="fact-v">${esc(s.role)}</div></div><div><div class="fact-k">Industry</div><div class="fact-v">${esc(s.industry)}</div></div><div><div class="fact-k">Tier</div><div class="fact-v">${esc(s.tier)}</div></div></div>
      <div><div class="overline" style="margin-bottom:6px">Solution</div><p>${esc(s.solution)}</p><div class="kw" style="margin-top:8px">${(s.products || []).map((x) => `<span>${esc(x)}</span>`).join('')}</div></div>
      <div class="why">${(s.themes || []).map((t) => `<span>${esc(t)}</span>`).join('')}</div>
      <p class="placeholder-text">${esc(s.summary)}</p>
      ${sec('Turning points', s.turningPoints)}${sec('Difficulties', s.difficulties)}${sec('How you handled it', s.handled)}${sec('Questions to fill your version', s.prompts)}
      ${(s.flags || []).length ? `<div class="card sunk is-unverified" style="padding:12px"><div class="overline" style="color:var(--hypo);margin-bottom:6px">Data to check · ${s.flags.length}</div><p class="faint" style="font-size:var(--fs-13)">Sources disagree on value or role. Quote the declared figure only.</p></div>` : ''}
      <div><div class="overline" style="margin-bottom:8px">Shortlist for</div><div class="row" style="gap:8px;flex-wrap:wrap">${IC.storyPacks().map((x) => { const on = (store.get('shortlist', {})[x.id] || []).includes(s.id); return `<button class="btn sm ${on ? 'primary' : ''}" data-act="star" data-id="${s.id}" data-pid="${x.id}" aria-pressed="${on}">${icon('star', 'sm')}${esc(x.company)}${on ? ' ✓' : ''}</button>`; }).join('')}</div></div>
    </div></aside>`;
}
ACT.openStory = (el) => { IC._editStory = el.dataset.edit ? el.dataset.id : null; const r = IC.route; const o = { ...r.q, open: el.dataset.id }; history.replaceState(null, '', '#/stories?' + new URLSearchParams(o)); IC.rerender(); };
ACT.storyEdit = (el) => { IC._editStory = el.dataset.id; IC.rerender(); setTimeout(() => { const t = document.getElementById('myver'); if (t) t.focus(); }, 30); };
ACT.storyDone = () => { IC._editStory = null; IC.rerender(); };
ACT.closeStory = () => { IC._editStory = null; const r = IC.route; const o = { ...r.q }; delete o.open; history.replaceState(null, '', '#/stories?' + new URLSearchParams(o)); IC.rerender(); };
ACT.star = (el) => { const all = store.get('shortlist', {}); const l = new Set(all[el.dataset.pid] || []); const had = l.has(el.dataset.id); had ? l.delete(el.dataset.id) : l.add(el.dataset.id); all[el.dataset.pid] = [...l]; store.set('shortlist', all); IC.rerender(); IC.toast((had ? 'Removed from the ' : 'Added to the ') + (IC.pack(el.dataset.pid)?.company || '') + ' shortlist'); };
IC.change.storyQ = (el) => { clearTimeout(IC._sq); IC._sq = setTimeout(() => { const o = { ...IC.route.q, q: el.value }; history.replaceState(null, '', '#/stories?' + new URLSearchParams(o)); IC.route = IC.parseRoute(); IC.rerender(); const n = document.getElementById('smq'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
IC.change.storyNote = (el) => { const n = store.get('storyNotes', {}); n[el.dataset.id] = el.value; store.set('storyNotes', n); };
ACT.exportShort = (el) => {
  const pid = el.dataset.pid; const ids = store.get('shortlist', {})[pid] || [];
  const md = `# Stories shortlisted for ${IC.pack(pid).company}\n\n` + ids.map((id) => { const s = IC.data.stories.find((x) => x.id === id); const note = (store.get('storyNotes', {})[id] || '').trim(); return `## ${s.alias}\n- ${s.size} · ${s.outcome} · ${s.year} · ${s.role}\n- Themes: ${(s.themes || []).join(', ')}\n${note ? '\n### My version\n\n' + note + '\n' : ''}`; }).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' })); a.download = `stories-${pid}.md`; a.click();
};

/* ============================================================== APTITUDE (generators ported from gia-trainer.html) */
const rnd = (n) => Math.floor(Math.random() * n);
const pick = (a) => a[rnd(a.length)];
const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const NAMES = ['Tom', 'Anna', 'Fred', 'Mary', 'Bill', 'Jane', 'Pete', 'Sue', 'Jack', 'Kate', 'Sam', 'Lucy', 'Bob', 'Emma', 'Dave', 'Liz'];
const ADJ = [['taller', 'shorter', 'tall'], ['heavier', 'lighter', 'heavy'], ['stronger', 'weaker', 'strong'], ['faster', 'slower', 'fast'], ['older', 'younger', 'old'], ['happier', 'sadder', 'happy'], ['brighter', 'duller', 'bright'], ['richer', 'poorer', 'rich']];
function genReasoning() { const [a, b] = shuffle(NAMES).slice(0, 2); const [more, less, base] = pick(ADJ); const f = rnd(4); let st, top; if (f === 0) { st = `${a} is ${more} than ${b}.`; top = a; } else if (f === 1) { st = `${a} is ${less} than ${b}.`; top = b; } else if (f === 2) { st = `${a} is not as ${base} as ${b}.`; top = b; } else { st = `${b} is not as ${base} as ${a}.`; top = a; } const askMore = rnd(2) === 0; const ans = askMore ? top : top === a ? b : a; return { first: `<div class="stim">${st}</div><p class="faint">Press <kbd>Space</kbd> when you have it</p>`, html: `<div class="stim">Who is ${askMore ? more : less}?</div>`, options: shuffle([a, b]).map((n, i) => ({ label: n, value: n, key: String(i + 1) })), answer: ans, text: `${st} Who is ${askMore ? more : less}?` }; }
const LOOK = { b: 'dpqh', d: 'bqpa', p: 'qbdg', q: 'pgdb', n: 'mhur', m: 'nwrh', h: 'nbkr', i: 'ljt', l: 'itj', j: 'ilg', u: 'vnw', v: 'uwy', w: 'vmu', c: 'eoa', e: 'coa', o: 'ceq', a: 'eod', g: 'qyj', y: 'gvj', r: 'nmt', t: 'fli', f: 'tlk', k: 'hxf', x: 'kzy', s: 'zec', z: 'sxn' };
function genPerceptual() { const letters = shuffle(Object.keys(LOOK)).slice(0, 4); let c = 0; const pairs = letters.map((l) => { const same = rnd(2) === 0; if (same) c++; const low = same ? l : pick(LOOK[l].split('')); return `<div class="pair"><div class="cell">${l.toUpperCase()}</div><div class="cell">${low}</div></div>`; }); return { html: `<p class="muted">How many pairs show the same letter?</p><div class="pairs">${pairs.join('')}</div>`, options: [0, 1, 2, 3, 4].map((n) => ({ label: n, value: n, key: String(n) })), answer: c, text: pairs.join(' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }; }
function genNumber() { let a, b, c; do { b = 4 + rnd(24); a = b - (1 + rnd(9)); c = b + (1 + rnd(9)); } while (a < 1 || c - b === b - a); const ans = c - b > b - a ? c : a; return { html: '<p class="muted">Which number is furthest from the middle one?</p>', options: shuffle([a, b, c]).map((n, i) => ({ label: n, value: n, key: String(i + 1) })), answer: ans, text: `${a}, ${b}, ${c}` }; }
const WORDS = [['big', 'large'], ['small', 'tiny'], ['hot', 'cold'], ['happy', 'glad'], ['begin', 'start'], ['finish', 'end'], ['buy', 'sell'], ['fast', 'quick'], ['up', 'down'], ['wet', 'dry'], ['shout', 'yell'], ['sofa', 'couch'], ['road', 'street'], ['doctor', 'nurse'], ['apple', 'pear'], ['dog', 'cat'], ['river', 'stream'], ['rich', 'wealthy'], ['hard', 'soft'], ['open', 'shut'], ['laugh', 'cry'], ['knife', 'fork'], ['shirt', 'blouse'], ['car', 'lorry'], ['brave', 'bold'], ['ill', 'sick'], ['silent', 'quiet'], ['win', 'lose'], ['push', 'pull'], ['early', 'late'], ['smart', 'clever'], ['angry', 'cross'], ['gift', 'present'], ['odd', 'strange'], ['halt', 'stop'], ['north', 'south'], ['king', 'queen'], ['pen', 'pencil'], ['sea', 'ocean'], ['night', 'day'], ['rug', 'carpet'], ['mend', 'repair'], ['thin', 'slim'], ['true', 'false'], ['sugar', 'honey'], ['walk', 'stroll'], ['ask', 'answer'], ['piano', 'violin'], ['lamp', 'torch'], ['wood', 'timber'], ['hate', 'love'], ['guess', 'estimate'], ['boat', 'ship'], ['smile', 'grin'], ['empty', 'full'], ['often', 'seldom'], ['chair', 'stool'], ['hill', 'mountain'], ['tidy', 'neat'], ['error', 'mistake']];
function genWord() { const [p, q] = shuffle(WORDS).slice(0, 2); const odd = pick(q); return { html: '<p class="muted">Which word is the odd one out?</p>', options: shuffle([p[0], p[1], odd]).map((w, i) => ({ label: w, value: w, key: String(i + 1) })), answer: odd, text: `${p[0]} / ${p[1]} / ${odd}`, explain: `“${p[0]}” and “${p[1]}” go together.` }; }
function genSpatial() {
  const L = pick(['R', 'F', 'G', 'P', 'J']); let c = 0; const v = []; const sol = [];
  const cell = (rot, flip) => `<div class="cell"><span style="transform:rotate(${rot}deg) scaleX(${flip ? -1 : 1})">${L}</span></div>`;
  const pairs = [1, 2].map((n) => {
    const same = rnd(2) === 0; if (same) c++;
    const r1 = rnd(4) * 90, r2 = rnd(4) * 90;
    v.push(`pair ${n}: ${same ? 'same (rotated)' : 'mirrored'}`);
    // Solution: the second letter turned back to the first letter's angle. If it now matches, the pair is the same.
    sol.push(`<div class="pair row sol ${same ? 'same' : 'mirror'}"><small>Pair ${n}</small>${cell(r1, false)}${cell(r1, !same)}<b>${same ? 'Same: only rotated' : 'Mirrored: no turn makes it match'}</b></div>`);
    return `<div class="pair row"><small>Pair ${n}</small>${cell(r1, false)}${cell(r2, !same)}</div>`;
  });
  return {
    html: `<p class="muted">In how many pairs are the letters the same? Rotated counts as the same; mirrored does not.</p><div class="pairs" style="flex-direction:column;align-items:center">${pairs.join('')}</div>`,
    options: [0, 1, 2].map((n) => ({ label: n, value: n, key: String(n) })), answer: c, text: `Letter ${L}`, explain: v.join(' · ') + '.',
    solution: `<div class="apt-solution"><p class="faint">The second letter turned to the same angle as the first:</p><div class="pairs" style="flex-direction:column;align-items:center">${sol.join('')}</div></div>`,
  };
}
IC.APT_TESTS = [
  { id: 'reasoning', name: 'Reasoning', secs: 300, gen: genReasoning, about: 'A sentence compares two people. Press Space: it disappears and the question arrives. Pick the right name.' },
  { id: 'perceptual', name: 'Perceptual Speed', secs: 240, gen: genPerceptual, about: 'Four pairs: a capital above, a lower-case letter below. Count the pairs that are the same letter (0–4).' },
  { id: 'number', name: 'Number Speed & Accuracy', secs: 120, gen: genNumber, about: 'Three numbers. Find the highest and lowest, then pick the one furthest from the middle number.' },
  { id: 'word', name: 'Word Meaning', secs: 180, gen: genWord, about: 'Three words. Two are related (same meaning, opposites or same family). Pick the odd one out.' },
  { id: 'spatial', name: 'Spatial Visualisation', secs: 120, gen: genSpatial, about: 'Two pairs of letters. Same if only rotated; different if mirrored. Count the same pairs (0–2).' },
];
const bestOf = (id) => { const h = store.get('apt', []).filter((x) => x.test === id && x.mode === 'test'); return h.length ? Math.max(...h.map((x) => x.score)) : null; };
IC.aptWeakest = () => { const s = IC.APT_TESTS.map((t) => ({ ...t, best: bestOf(t.id) })).filter((t) => t.best !== null); return s.length ? s.sort((a, b) => a.best - b.best)[0] : null; };

const A = (IC.apt = { run: null });
V.aptitude = (r) => {
  IC.title('Aptitude practice');
  if (r.q.run && !A.run) startRun(r.q.run, r.q.mode || 'test');
  if (A.run) return runner();
  const hist = store.get('apt', []);
  const weak = IC.aptWeakest();
  const untried = IC.APT_TESTS.filter((t) => bestOf(t.id) === null);
  const suggest = untried[0] || weak;
  const spark = (id) => { const h = hist.filter((x) => x.test === id && x.mode === 'test').slice(-10); if (h.length < 2) return `<svg class="spark" viewBox="0 0 100 36" aria-hidden="true"><line x1="0" y1="30" x2="100" y2="30" stroke="var(--line)" stroke-dasharray="3 3"/></svg>`; const pts = h.map((x, i) => `${(i / (h.length - 1)) * 100},${34 - (x.score / 100) * 32}`).join(' '); return `<svg class="spark" viewBox="0 0 100 36" preserveAspectRatio="none" role="img" aria-label="Last ${h.length} scores"><polyline points="${pts}" fill="none" stroke="var(--accent)" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`; };
  return IC.topbar('<b>Aptitude practice</b>') + `<div class="page">
    <div class="page-head"><div><h1 class="page-title">Aptitude practice</h1><p class="page-sub">Five timed formats of the Thomas GIA. Your scores over time, your weakest format first. Practice mode corrects as you go; “retry my mistakes” never changes a score.</p></div></div>
    ${suggest ? `<section class="hero" style="margin-bottom:var(--s-5);grid-template-columns:1fr auto;align-items:center"><div><span class="overline">Practise this one next</span><div class="hero-company" style="font-size:var(--fs-30)">${esc(suggest.name)}</div><p class="muted">${untried.includes(suggest) ? `Not tried yet · ${Math.round(suggest.secs / 60)} minutes` : `Your weakest format · best ${suggest.best}%`}</p></div><div class="row"><a class="btn" href="#/aptitude?run=${suggest.id}&mode=practice">Practice</a><a class="btn primary lg" href="#/aptitude?run=${suggest.id}">Timed test</a></div></section>` : ''}
    <div class="apt-cards">${IC.APT_TESTS.map((t) => { const b = bestOf(t.id); const n = hist.filter((x) => x.test === t.id && x.mode === 'test').length; return `<article class="apt-card ${weak && weak.id === t.id && !untried.length ? 'weak' : ''}"><div class="row between"><b>${esc(t.name)}</b><span class="num faint">${Math.round(t.secs / 60)} min</span></div><div class="row" style="align-items:baseline"><span class="best">${b === null ? '—' : b + '%'}</span><span class="faint" style="font-size:var(--fs-13)">${b === null ? 'no score yet' : `best of ${n}`}</span></div>${spark(t.id)}<p class="muted" style="font-size:var(--fs-13)">${esc(t.about)}</p><div class="row" style="margin-top:auto"><a class="btn sm" href="#/aptitude?run=${t.id}&mode=practice">Practice</a><a class="btn sm primary" href="#/aptitude?run=${t.id}">Test</a></div></article>`; }).join('')}</div>
    <div class="section-title"><h2>History</h2><span class="hint">Saved in content/_state/apt.json</span></div>
    ${hist.length ? `<div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Format</th><th>Mode</th><th style="text-align:right">Correct</th><th style="text-align:right">Score</th></tr></thead><tbody>${hist.slice().reverse().slice(0, 12).map((h) => `<tr><td class="mono">${IC.fmtDate(h.date)}</td><td>${esc(IC.APT_TESTS.find((t) => t.id === h.test)?.name)}</td><td>${h.mode}</td><td class="num mono">${h.correct}/${h.attempted}</td><td class="num mono">${h.score}%</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('target')}<b>No tests yet</b><span>Your first timed test sets the baseline. Scores are saved in the app files.</span></div>`}
  </div>`;
};
function startRun(id, mode, items) {
  const t = IC.APT_TESTS.find((x) => x.id === id); if (!t) return;
  A.run = { t, mode, items: items || [], i: 0, answers: [], start: Date.now(), phase: 'first', fb: null };
  if (!items) nextItem(); else A.run.cur = items[0];
}
function nextItem() { const R = A.run; if (R.mode === 'review') { R.cur = R.items[R.i]; } else { R.cur = R.t.gen(); R.items.push(R.cur); } R.phase = R.cur?.first ? 'first' : 'ask'; R.fb = null; }
function runner() {
  const R = A.run; const left = R.mode === 'test' ? Math.max(0, R.t.secs - Math.floor((Date.now() - R.start) / 1000)) : null;
  if (R.done) return results();
  clearInterval(IC._timer);
  if (R.mode === 'test') IC._timer = setInterval(() => { const l = Math.max(0, R.t.secs - Math.floor((Date.now() - R.start) / 1000)); const el = document.getElementById('aptT'); if (el) { el.textContent = `${Math.floor(l / 60)}:${String(l % 60).padStart(2, '0')}`; el.style.color = l < 15 ? 'var(--verify)' : ''; document.getElementById('aptBar').style.width = (l / R.t.secs) * 100 + '%'; } if (l <= 0) { finish(); } }, 500);
  IC.keys = (e) => {
    if (e.key === 'Escape') { finish(); return; }
    if (R.phase === 'first' && e.key === ' ') { e.preventDefault(); R.phase = 'ask'; IC.rerender(); return; }
    if (R.phase !== 'ask') return;
    const o = R.cur.options.find((x) => x.key === e.key); if (o) answer(o.value);
  };
  const c = R.cur;
  return IC.topbar(`<a href="#/aptitude" data-act="aptQuit">${icon('back', 'sm')}Aptitude</a><span>/</span><b>${esc(R.t.name)}</b>`) + `<div class="page" style="max-width:860px">
    <div class="row between" style="margin-bottom:10px"><span class="truth ${R.mode === 'test' ? 'fact' : R.mode === 'review' ? 'inference' : 'hypothesis'}">${{ test: 'Timed test', practice: 'Practice · corrected as you go', review: 'Retry my mistakes · score unchanged' }[R.mode]}</span>
      <span class="row">${R.mode === 'test' ? `<span class="mono" id="aptT" style="font-size:var(--fs-24);font-weight:600">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</span>` : `<span class="num faint">${R.i + 1}${R.mode === 'review' ? '/' + R.items.length : ''}</span>`}<button class="btn sm" data-act="aptFinish">${R.mode === 'test' ? 'Stop' : 'Finish'}</button></span></div>
    ${R.mode === 'test' ? `<div class="apt-progress"><i id="aptBar" style="width:${(left / R.t.secs) * 100}%"></i></div>` : ''}
    <div class="card apt-stage" style="margin-top:var(--s-4)">
      ${R.phase === 'first' ? `${c.first}<button class="btn primary lg" data-act="aptShowQ">I've read it <kbd style="background:transparent;color:inherit">Space</kbd></button>` : `${c.html}<div class="opts">${c.options.map((o) => { const cls = R.fb ? (o.value === c.answer ? 'right' : o.value === R.fb.v ? 'wrong' : '') : ''; return `<button class="${cls}" data-act="aptAns" data-v="${esc(o.value)}" ${R.fb ? 'disabled' : ''}>${esc(o.label)}<kbd>${o.key}</kbd></button>`; }).join('')}</div>
        ${R.fb ? `<div class="stack s2" style="align-items:center"><span class="truth ${R.fb.ok ? 'fact' : 'to-verify'}">${R.fb.ok ? 'Correct' : 'Not quite'}</span>${c.explain && !R.fb.ok ? `<p class="muted">${esc(c.explain)}</p>` : ''}${c.solution ? c.solution : ''}<button class="btn primary" data-act="aptNext">Next</button></div>` : ''}`}
    </div>
    <p class="faint" style="font-size:var(--fs-13);margin-top:12px;text-align:center">${esc(R.t.about)} Keys: ${c.options.map((o) => `<kbd>${o.key}</kbd>`).join(' ')} · <kbd>Esc</kbd> stop</p>
  </div>`;
}
function answer(v) {
  const R = A.run; const c = R.cur; const ok = String(v) === String(c.answer);
  R.answers.push({ item: c, v, ok });
  if (R.mode === 'test') { R.i++; nextItem(); IC.rerender(); return; }
  R.fb = { ok, v: isNaN(+v) ? v : +v }; IC.rerender();
}
function finish() {
  clearInterval(IC._timer); const R = A.run; if (!R || R.done) return;
  R.done = true;
  const att = R.answers.length, cor = R.answers.filter((a) => a.ok).length;
  R.score = att ? Math.round((cor / att) * 100) : 0;
  if (R.mode !== 'review' && att) store.set('apt', [...store.get('apt', []), { test: R.t.id, mode: R.mode, date: IC.today().toISOString().slice(0, 10), correct: cor, attempted: att, score: R.score }]);
  IC.rerender();
}
function results() {
  const R = A.run; IC.keys = (e) => { if (e.key === 'Escape') ACT.aptQuit(); };
  const wrong = R.answers.filter((a) => !a.ok);
  return IC.topbar(`<a href="#/aptitude" data-act="aptQuit">${icon('back', 'sm')}Aptitude</a><span>/</span><b>${esc(R.t.name)} · result</b>`) + `<div class="page" style="max-width:860px">
    <section class="hero" style="grid-template-columns:auto 1fr;align-items:center">${IC.ring({ score: R.score, color: R.score >= 80 ? 'var(--fact)' : R.score >= 60 ? 'var(--hypo)' : 'var(--verify)', level: '' })}
      <div><span class="overline">${R.mode === 'review' ? 'Review · not saved' : R.mode === 'test' ? 'Timed test · saved' : 'Practice · saved'}</span><div class="hero-company" style="font-size:var(--fs-30)">${R.answers.filter((a) => a.ok).length} of ${R.answers.length} correct</div><p class="muted">${R.mode === 'test' ? `in ${Math.round(R.t.secs / 60)} minutes` : ''}</p></div></section>
    <div class="row" style="margin:var(--s-5) 0"><a class="btn primary" href="#/aptitude?run=${R.t.id}" data-act="aptAgain" data-mode="test">Test again</a>${wrong.length ? `<button class="btn" data-act="aptRetry">${icon('undo', 'sm')}Retry my ${wrong.length} mistake${wrong.length === 1 ? '' : 's'}</button>` : ''}<button class="btn ghost" data-act="aptQuit">Back to Aptitude</button></div>
    ${wrong.length ? `<div class="section-title"><h2>Mistakes</h2></div><div class="table-wrap"><table class="t"><thead><tr><th>Item</th><th>You said</th><th>Answer</th></tr></thead><tbody>${wrong.map((a) => `<tr><td>${esc(a.item.text)}${a.item.explain ? `<p class="faint" style="font-size:var(--fs-12)">${esc(a.item.explain)}</p>` : ''}</td><td class="mono" style="color:var(--verify)">${esc(a.v)}</td><td class="mono" style="color:var(--fact)">${esc(a.item.answer)}</td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">${icon('trophy')}<b>No mistakes</b></div>`}
  </div>`;
}
ACT.aptShowQ = () => { A.run.phase = 'ask'; IC.rerender(); };
ACT.aptAns = (el) => answer(el.dataset.v);
ACT.aptNext = () => { A.run.i++; if (A.run.mode === 'review' && A.run.i >= A.run.items.length) { finish(); return; } nextItem(); IC.rerender(); };
ACT.aptFinish = () => finish();
ACT.aptQuit = () => { clearInterval(IC._timer); A.run = null; IC.go('#/aptitude'); };
ACT.aptAgain = (el) => { A.run = null; startRun(IC.route.q.run || el.getAttribute('href').match(/run=(\w+)/)[1], 'test'); IC.go(el.getAttribute('href')); IC.rerender(); };
ACT.aptRetry = () => { const R = A.run; const items = R.answers.filter((a) => !a.ok).map((a) => a.item); A.run = null; startRun(R.t.id, 'review', items); IC.rerender(); };

/* ============================================================== WHAT I SAID (consistency register)
   Built only from what the files already record: history events with "stated/declared",
   results and stories whose source says "Declared to X (Qn)", GTM proofs citing declarations. */
const TOPIC = [
  ['Compensation', /\b(ote|salary|split|€\s?\d+\s?k|pay)\b/i],
  ['Team & results', /(quota|%|attrition|promot|team|seller|manag)/i],
  ['Method & territory', /(territor|partner|route|account|playbook|coach|framework|method)/i],
];
IC.register = () => {
  const out = [];
  const add = (to, what, src, extra = {}) => { const topic = (TOPIC.find(([, re]) => re.test(what)) || ['Other'])[0]; out.push({ to, what, src, topic, ...extra }); };
  IC.apps().forEach((a) => (a.history || []).forEach((h) => { if (/\b(stated|declared)\b/i.test(h.event)) add(a.company.replace(/\s*\(.*\)/, ''), h.event.replace(/^.*?(?=[A-Z][a-z]+ stated|OTE)/, ''), `Application history · ${IC.fmtDate(h.date)}`, { date: h.date }); }));
  IC.data.interviews.forEach((p) => {
    (p.results || []).forEach((x) => { const m = (x.source || '').match(/declared to ([A-Z][\w-]+)\s*\(?(Q\d+)?/i); if (m) add(m[1], `${x.value} — ${x.label}. ${x.detail}`, `${m[2] || ''} · ${x.source}`, { notYet: /not used with/i.test(x.source) ? p.company : '' }); });
    (p.stories || []).forEach((s) => { const m = (s.source || '').match(/declared to ([A-Z][\w-]+)\s*\(?(Q\d+)?/i); if (m) add(m[1], `${s.title} (${s.period}): ${s.summary}`, `${m[2] || ''} · story`); });
    (p.gtm?.blocks || []).forEach((b) => { const m = (b.proof || '').match(/declared to ([A-Z][\w-]+),?\s*(Q\d+)?/i); if (m) add(m[1], b.proof.replace(/\s*\((?:declared|CV)[^)]*\)\.?$/i, '').replace(/\s*\([^)]*declared[^)]*\)\.?/i, '.'), `${m[2] || ''} · ${b.title}`); });
  });
  return out;
};
const hl = (s) => esc(s).replace(/(€\s?\d[\d.,]*\s?K?|\d+\/\d+\s?split)/gi, (m) => IC.money(m.replace(/&amp;/g, '&'))).replace(/(\d+(?:[.,]\d+)?%|\$?\d+K\$?)/g, '<b class="mono">$1</b>');
IC.registerFor = (company) => IC.register().filter((e) => e.to.toLowerCase() !== company.toLowerCase() && (e.topic === 'Compensation' || e.topic === 'Team & results')).map((e) => ({ ...e, html: hl(e.what.length > 140 ? e.what.slice(0, 138) + '…' : e.what) }));

V.register = (r) => {
  IC.title('What I said');
  const all = IC.register();
  const to = r.q.to || '';
  const companies = [...new Set(all.map((e) => e.to))];
  const list = all.filter((e) => !to || e.to === to);
  const topics = ['Compensation', 'Team & results', 'Method & territory', 'Other'].filter((t) => list.some((e) => e.topic === t));
  return IC.topbar('<b>What I said</b>') + `<div class="page">
    <div class="page-head"><div><h1 class="page-title">What I said, to whom</h1><p class="page-sub">Every figure and claim you have already declared to a company, so you repeat it the same way. Built from your files: nothing is guessed.</p></div></div>
    <div class="reg-banner" style="margin-bottom:var(--s-5)">${icon('eye')}<span>Money figures are blurred until you hover or focus them, so this page is safe on a shared screen. Turn it off in Settings.</span></div>
    <div class="chips" style="margin-bottom:var(--s-5)"><a class="chip" href="#/register" aria-pressed="${!to}">Everyone <span class="n">${all.length}</span></a>${companies.map((c) => `<a class="chip" href="#/register?to=${encodeURIComponent(c)}" aria-pressed="${to === c}">${esc(c)} <span class="n">${all.filter((e) => e.to === c).length}</span></a>`).join('')}</div>
    <section class="card">${topics.map((t) => `<div class="reg-topic"><div><h2 class="card-title display">${t}</h2><p class="faint" style="font-size:var(--fs-13)">${list.filter((e) => e.topic === t).length} statement${list.filter((e) => e.topic === t).length === 1 ? '' : 's'}</p></div><div class="stack s2">${list.filter((e) => e.topic === t).map((e) => `<div class="reg-entry"><div><span class="to">To ${esc(e.to)}</span><p class="what">${hl(e.what)}</p><p class="src" style="margin-top:4px">${icon('file')}<span>${esc(e.src.replace(/^ · /, ''))}</span></p></div><div>${e.notYet ? `<span class="truth assumption" title="Declared elsewhere, not yet used with ${esc(e.notYet)}">not yet to ${esc(e.notYet)}</span>` : IC.truth('fact')}</div></div>`).join('')}</div></div>`).join('') || `<div class="empty">${icon('ledger')}<b>Nothing declared yet</b></div>`}</section>
    <p class="faint" style="font-size:var(--fs-12);margin-top:var(--s-4)">Proposed data change: a <span class="mono">declared[]</span> list per application (see README) would make this register explicit instead of parsed from text.</p>
  </div>`;
};
})();
