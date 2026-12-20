/* Read aloud (20/12/2026): listen to questions, answers, stories and go-to-market cards.
   Best: natural voices made on this computer (scripts/voice, Kokoro). Otherwise the voices of the device (Web Speech API),
   and only the local ones:
   online voices would send the text to a third party. Never available in Live mode. */
'use strict';
(() => {
  const synth = window.speechSynthesis;
  if (!synth || !window.SpeechSynthesisUtterance) return;
  const { store, icon } = IC, ACT = IC.act, esc = IC.esc;
  Object.assign(IC.ICONS, {
    volume: '<path d="M4 9.5v5h3.5L13 19V5L7.5 9.5H4Z"/><path d="M16.5 9a4.2 4.2 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11"/>',
    play: '<path d="M8 5v14l11-7L8 5Z"/>', pause: '<path d="M8 5v14M16 5v14"/>', stop: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>',
  });

  /* ---------------- voices */
  const NOVELTY = /^(Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy)\b/;
  const FLAT = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
  // The browser does not say if a voice is a man or a woman: known names on macOS, iOS and Windows. Unknown names show in both lists.
  const MAN = /\b(Daniel|Rishi|Aaron|Arthur|Gordon|Tom|Alex|Oliver|Nathan|Evan|Lee|Nathaniel|Eddy|Reed|Rocko|Grandpa|Jorge|Juan|Diego|Carlos|Luca|Cosimo|Paolo|David|Mark|George|James|Ravi|Guy|Ryan|Pablo|Raul|Álvaro)\b/i;
  const WOMAN = /\b(Samantha|Karen|Moira|Tessa|Ava|Zoe|Serena|Kate|Allison|Susan|Victoria|Fiona|Nicky|Martha|Catherine|Stephanie|Joelle|Noelle|Isha|Veena|Sangeeta|Flo|Grandma|Sandy|Shelley|Alice|Federica|Emma|Paola|M[oó]nica|Marisol|Paulina|Ang[eé]lica|Soledad|Zira|Hazel|Heera|Helena|Laura|Sabina|Elsa|Aria|Jenny|Sonia)\b/i;
  const gender = () => (store.get('voiceGender', 'f') === 'm' ? 'm' : 'f');
  const fits = (v) => (gender() === 'm' ? !WOMAN.test(v.name) : !MAN.test(v.name));
  const score = (v) => (/premium/i.test(v.name) ? 8 : 0) + (/enhanced|siri/i.test(v.name) ? 6 : 0) + (FLAT.test(v.name) ? -4 : 0) + (/^(Samantha|Daniel|Mónica|Monica|Alice|Ava|Zoe|Serena|Kate)\b/.test(v.name) ? 2 : 0) + (/US|GB|ES|IT/.test(v.lang) ? 1 : 0);
  const N = { voices: [], clips: new Map(), au: new Audio() }; // natural voices
  const askNatural = () => fetch('/api/voice').then((r) => r.json()).then((d) => { N.voices = (d.voices || []).map((v) => ({ ...v, voiceURI: 'natural:' + v.id, natural: true })); if (R.on) bar(); }).catch(() => {});
  askNatural();
  const voicesFor = (lang) => [...N.voices.filter((v) => v.lang.startsWith(lang) && v.gender === gender()), ...systemFor(lang)];
  const systemFor = (lang) => synth.getVoices().filter((v) => v.localService && v.lang.slice(0, 2).toLowerCase() === lang && !NOVELTY.test(v.name) && fits(v)).sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name)).filter((v, n, L) => !FLAT.test(v.name) || !L.some((x) => !FLAT.test(x.name))); // the flat voices only when there is nothing better
  const voiceFor = (lang) => { const L = voicesFor(lang); const want = store.get('voicePick', {})[`${lang}-${gender()}`]; return L.find((v) => v.voiceURI === want) || L[0] || null; };

  /* ---------------- text → something a voice can say */
  const WORDS = { en: /\b(the|and|with|of|to|you|is|for|that|was)\b/gi, es: /\b(el|los|las|con|para|que|una|del|por|es)\b/gi, it: /\b(il|gli|che|con|per|una|della|sono|di|è)\b/gi };
  const langOf = (t) => { const n = Object.entries(WORDS).map(([k, r]) => [k, (t.match(r) || []).length]); n.sort((a, b) => b[1] - a[1]); return n[0][1] >= 3 && n[0][1] > 1.5 * n.find((x) => x[0] === 'en')[1] ? n[0][0] : 'en'; };
  const CUR = { '€': 'euros', '$': 'dollars', '£': 'pounds' }, MAG = { k: ' thousand', m: ' million', bn: ' billion', b: ' billion' };
  const say = (t) => t.replace(/\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/\s+/g, ' ')
    .replace(/([€$£])\s?(\d[\d.,]*)\s?[–-]\s?(\d[\d.,]*)\s?(bn|[kmb])?\b/gi, (_, c, a, b, m) => `${a} to ${b}${MAG[(m || '').toLowerCase()] || ''} ${CUR[c]}`)
    .replace(/([€$£])\s?(\d(?:[\d.,]*\d)?)\s?(bn|[kmb])?\b/gi, (_, c, n, m) => `${n}${MAG[(m || '').toLowerCase()] || ''} ${CUR[c]}`)
    .replace(/(\d)\s?[–]\s?(\d)/g, '$1 to $2').replace(/±\s?/g, 'plus or minus ').replace(/~\s?/g, 'about ').replace(/(^|[\s(])\+(\d)/g, '$1plus $2').replace(/(\d)\+/g, '$1 plus')
    .replace(/\s*(→|·|•|\||—)\s*/g, ', ').replace(/\s\/\s/g, ', ').replace(/[«»“”"*_`#]/g, '').replace(/\s+([,.;:!?])/g, '$1').replace(/([.!?]),/g, '$1').trim();
  const sentences = (t) => (t.match(/[^.!?…]+(?:[.!?…]+(?=\s|$)|[.!?…](?=\S)[^.!?…]*)*[.!?…]*/g) || [t]).map((x) => x.trim()).filter((x) => /[\p{L}\d]/u.test(x));

  /* ---------------- player: one sentence at a time (Chrome cuts long texts; pause = stop and restart the sentence) */
  const R = { q: [], i: 0, on: false, paused: false, title: '', run: 0, hash: '' };
  const mark = (el) => { document.querySelectorAll('.ra-now').forEach((x) => x.classList.remove('ra-now')); if (el && el.isConnected) { el.classList.add('ra-now'); const b = el.getBoundingClientRect(); if (b.top < 60 || b.bottom > innerHeight - 110) el.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } };
  function next() {
    const run = R.run; const it = R.q[R.i];
    if (!it) return stop();
    const v = voiceFor(it.lang);
    if (v?.natural) return natural(it, v, run);
    const u = new SpeechSynthesisUtterance(it.text);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = it.lang;
    u.rate = store.get('voiceRate', 1);
    const go = (ok) => { clearTimeout(R.guard); if (run !== R.run || !R.on || R.paused) return; if (!ok) { stop(); IC.toast('The voice could not start. Try another one in the player.'); return; } R.i++; setTimeout(() => { if (run === R.run && R.on && !R.paused) next(); }, it.last ? 320 : 60); };
    u.onend = () => go(true); u.onerror = (e) => { if (!['canceled', 'interrupted'].includes(e.error)) go(false); };
    R.u = u; // keep a reference: Chrome can lose onend when the object is collected
    mark(it.el); bar(); synth.speak(u);
    // Chrome sometimes goes silent in the middle and never says so: after a generous time, say the sentence again (twice at most), then go on.
    clearTimeout(R.guard);
    R.guard = setTimeout(() => { if (run !== R.run || !R.on || R.paused) return; R.run++; synth.cancel(); if (R.again === R.i) { R.tries++; } else { R.again = R.i; R.tries = 1; } if (R.tries > 2) R.i++; setTimeout(next, 250); }, 6000 + (it.text.length * 110) / u.rate);
  }
  const clip = (it, v) => { // the sound of one sentence, prepared while the one before is playing
    const key = v.id + '|' + it.text; if (N.clips.has(key)) return N.clips.get(key);
    const p = fetch('/api/voice', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ voice: v.id, text: it.text }) }).then((r) => { if (!r.ok) throw new Error('voice'); return r.blob(); }).then((b) => URL.createObjectURL(b));
    p.catch(() => N.clips.delete(key)); N.clips.set(key, p);
    if (N.clips.size > 40) { const [k, old] = N.clips.entries().next().value; N.clips.delete(k); old.then((x) => URL.revokeObjectURL(x)).catch(() => {}); }
    return p;
  };
  async function natural(it, v, run) {
    mark(it.el); bar(); R.voice = v; const ok = () => run === R.run && R.on && !R.paused;
    try {
      const src = await clip(it, v); if (!ok()) return;
      const a = N.au; a.src = src; a.playbackRate = store.get('voiceRate', 1); a.preservesPitch = true;
      a.onended = () => { if (!ok()) return; R.i++; setTimeout(() => { if (ok()) next(); }, it.last ? 260 : 40); };
      [1, 2].forEach((n) => { const x = R.q[R.i + n], w = x && voiceFor(x.lang); if (w?.natural) clip(x, w).catch(() => {}); });
      await a.play();
    } catch (e) { if (e.name === 'AbortError' || !ok()) return; N.voices = []; IC.toast('The natural voice did not answer: I go on with the voice of the system.'); next(); }
  }
  function start(title, list, at) { // at = { item, head, rest }: begin from a word inside one of the items
    const q = []; let from = 0;
    const add = (el, raw, lang) => { const S = sentences(say(raw)); S.forEach((text, n) => q.push({ el, text, lang, last: n === S.length - 1 })); };
    list.forEach((x) => { const lang = langOf(x.text); if (at?.item === x) { add(x.el, at.head, lang); from = q.length; add(x.el, at.rest, lang); } else add(x.el, x.text, lang); });
    if (!q.length) { IC.toast('Nothing to read here'); return; }
    if (!at && !R.hinted && !store.get('raWord', false)) { R.hinted = true; IC.toast('Click any word to start from there'); }
    R.run++; hush(); if (N.voices.length) fetch('/api/voice?warm').catch(() => {}); else askNatural(); Object.assign(R, { q, src: list, i: Math.min(from, q.length - 1), on: true, paused: false, title, hash: location.hash }); bar(); setTimeout(next, 40);
  }
  const hush = () => { clearTimeout(R.guard); N.au.pause(); synth.cancel(); };
  function stop() { R.run++; R.on = false; R.paused = false; document.body.classList.remove('ra-on'); hush(); mark(null); document.getElementById('raBar')?.remove(); }
  function restart() { R.run++; hush(); if (R.on && !R.paused) setTimeout(next, 60); else bar(); }
  IC.readAloud = { start, stop, state: R, say, sentences, langOf, items: (el) => items(el), pageRoot: () => pageRoot() };

  function bar() {
    document.body.classList.add('ra-on');
    let b = document.getElementById('raBar');
    if (!b) { b = document.createElement('div'); b.id = 'raBar'; b.className = 'ra-bar'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Read aloud'); document.body.appendChild(b); }
    const lang = R.q[R.i]?.lang || 'en', rate = store.get('voiceRate', 1), V = voicesFor(lang), cur = voiceFor(lang);
    const key = [R.paused, gender(), lang, rate, cur?.voiceURI, V.length, R.title].join('|');
    if (b.dataset.key !== key) {
      b.dataset.key = key;
      b.innerHTML = `<button class="btn sm icon-only primary" data-act="raPause" aria-label="${R.paused ? 'Continue' : 'Pause'}">${icon(R.paused ? 'play' : 'pause', 'sm')}</button>
        <button class="btn sm icon-only" data-act="raBack" aria-label="Back one sentence" title="Back one sentence">${icon('undo', 'sm')}</button>
        <span class="ra-title" title="Click any word on the page to start from there"><b>${esc(R.title)}</b><span class="num faint" id="raN"></span></span>
        <label class="ra-opt"><select class="input" data-change="raRate" aria-label="Speed">${[0.75, 0.85, 1, 1.15, 1.3].map((x) => `<option value="${x}" ${x === rate ? 'selected' : ''}>${x}×</option>`).join('')}</select></label>
        <span class="seg ra-gender" role="group" aria-label="Voice: woman or man">${[['f', 'Woman'], ['m', 'Man']].map(([k, l]) => `<button data-act="raGender" data-v="${k}" aria-pressed="${gender() === k}">${l}</button>`).join('')}</span>
        ${V.length > 1 ? `<label class="ra-opt ra-voice"><select class="input" data-change="raVoice" data-lang="${lang}" aria-label="Voice">${V.map((v) => `<option value="${esc(v.voiceURI)}" ${v === cur ? 'selected' : ''}>${esc(v.name.replace(/\s*\((?!premium|enhanced).*$/i, ''))} · ${v.natural ? `natural, ${v.lang === 'en-gb' ? 'UK' : v.lang === 'en-us' ? 'US' : v.lang}` : esc(v.lang)}</option>`).join('')}</select></label>` : ''}
        <button class="btn sm icon-only" data-act="raStop" aria-label="Stop">${icon('x', 'sm')}</button>`;
    }
    const n = document.getElementById('raN'); if (n) n.textContent = ` ${Math.min(R.i + 1, R.q.length)}/${R.q.length}`;
  }
  ACT.raPause = () => { R.paused = !R.paused; R.run++; hush(); bar(); if (!R.paused) setTimeout(next, 60); };
  ACT.raBack = () => { R.i = Math.max(0, R.i - 1); restart(); };
  ACT.raStop = stop;
  ACT.raGender = (el) => { store.set('voiceGender', el.dataset.v); restart(); bar(); };
  IC.change.raRate = (el) => { store.set('voiceRate', Number(el.value)); restart(); };
  IC.change.raVoice = (el) => { const s = store.get('voicePick', {}); s[`${el.dataset.lang}-${gender()}`] = el.value; store.set('voicePick', s); restart(); };

  /* ---------------- what is on the page → a list of { el, text }, in reading order */
  const SKIP = 'button, input, select, textarea, kbd, svg, script, style, nav, .src, .topbar, .rail, .bottom-nav, .ra-tools, .ra-bar, .qa-list, .ws-head, .truth, .progress-dots, .study-status, .ra-quiet, [aria-hidden="true"]';
  const clean = (el) => { const c = el.cloneNode(true); c.querySelectorAll(SKIP + (store.get('blur', true) ? ', .priv' : '')).forEach((x) => x.remove()); return c.textContent.replace(/\s+/g, ' ').trim(); }; // blurred money figures are never spoken
  const inline = (el) => /^(inline|contents|none)/.test(getComputedStyle(el).display);
  const shown = (el) => (el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null);
  function items(root, out = []) {
    if (root?.tagName === 'TEXTAREA') { if (shown(root)) root.value.split(/\n\s*\n/).forEach((t) => t.trim().length > 30 && out.push({ el: root, text: t.trim() })); return out; } // your own version of a story
    if (!root || root.matches(SKIP) || !shown(root)) return out;
    if (root.tagName === 'TR') { // a table row: «cell. Column: cell.»
      if (root.closest('thead')) return out;
      const heads = [...(root.closest('table')?.querySelectorAll('thead th') || [])].map((h) => h.textContent.trim());
      const text = [...root.children].map((c, n) => { const t = clean(c).replace(/[.;]$/, ''); return t && (n && heads[n] ? `${heads[n]}: ${t}` : t); }).filter(Boolean).join('. ');
      if (text) out.push({ el: root, text }); return out;
    }
    const kids = [...root.children].filter((c) => c.tagName === 'TEXTAREA' || !c.matches(SKIP));
    if (kids.every((c) => inline(c) && [...c.querySelectorAll('*')].every((d) => d.matches(SKIP) || d.closest('svg') || inline(d)))) { const text = clean(root); if (text) out.push({ el: root, text }); return out; }
    root.childNodes.forEach((n) => { if (n.nodeType === 3) { const t = n.textContent.trim(); if (/[\p{L}\d]{2}/u.test(t)) out.push({ el: root, text: t, node: n }); } else if (n.nodeType === 1) items(n, out); });
    return out;
  }
  const title = (c) => (c.querySelector('.card-title, h1, h2, h3, summary b, b')?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const part = (c, sel) => [...c.querySelectorAll(sel)].map((el) => ({ el, text: clean(el) })).filter((x) => x.text);
  const pageRoot = () => document.querySelector('.sheet .sheet-body') || document.querySelector('.qa.has-detail .qa-detail') || document.querySelector('.study-shell .flash') || document.getElementById('main') || document.getElementById('app');
  const WHAT = {
    question: (c) => ['Question', part(c, '.answer-q, .flash-q')],
    short: (c) => ['Short version', part(c, '.short-list li')],
    full: (c) => { const d = c.querySelector('.answer-body'); const x = d?.closest('details'); if (x) x.open = true; return ['Full answer', part(d || c, 'p')]; },
    card: (c) => { if (c.tagName === 'DETAILS') c.open = true; return [title(c) || 'Card', items(c)]; },
  };

  /* ---------------- while it is on: click a word and the voice starts from there */
  const caret = (x, y) => { if (document.caretPositionFromPoint) { const p = document.caretPositionFromPoint(x, y); return p && [p.offsetNode, p.offset]; } const r = document.caretRangeFromPoint?.(x, y); return r && [r.startContainer, r.startOffset]; };
  const within = (a, na, b, nb) => { const r = document.createRange(); r.setStart(a, na); r.setEnd(b, nb); const d = document.createElement('div'); d.append(r.cloneContents()); return clean(d); };
  function wordAt(e) {
    if (e.target.closest('a, button, input, select, textarea, summary, label, [data-act], [contenteditable], .priv') || String(getSelection() || '').trim()) return null;
    const c = caret(e.clientX, e.clientY), node = c?.[0]; if (!node || node.nodeType !== 3 || node.parentElement.closest(SKIP)) return null;
    const t = node.data, stop = (n) => !/[^\s(«“"]/.test(t[n] || ' '); let a = Math.min(c[1], t.length - 1), z; while (a > 0 && !stop(a - 1)) a--; z = a; while (z < t.length && !stop(z)) z++; if (z === a) return null;
    const r = document.createRange(); r.setStart(node, a); r.setEnd(node, z); if (![...r.getClientRects()].some((b) => e.clientX >= b.left - 6 && e.clientX <= b.right + 6 && e.clientY >= b.top - 6 && e.clientY <= b.bottom + 6)) return null; // a click beside the text does nothing
    return { node, a };
  }
  function fromWord({ node, a }) {
    const of = (L) => L.filter((x) => x.el?.isConnected && (x.node ? x.node === node : x.el.contains(node))).pop();
    let list = R.src || [], item = of(list), name = R.title; if (!item) { list = items(pageRoot()); item = of(list); name = document.title.replace(/ · Interview Companion$/, ''); } if (!item) return false; // another card: from there to the end of the page
    let head, rest;
    if (item.el.tagName === 'TR') { const C = [...item.el.children], n = C.findIndex((x) => x.contains(node)); head = C.slice(0, n).map(clean).concat(within(C[n], 0, node, a)).filter(Boolean).join('. '); rest = [within(node, a, C[n], C[n].childNodes.length), ...C.slice(n + 1).map(clean)].filter(Boolean).join('. '); }
    else if (item.node) { head = node.data.slice(0, a); rest = node.data.slice(a); }
    else { head = within(item.el, 0, node, a); rest = within(node, a, item.el, item.el.childNodes.length); }
    if (!/[\p{L}\d]/u.test(rest)) return false; start(name, list, { item, head, rest }); return true;
  }
  addEventListener('click', (e) => { if (!R.on || e.button || e.detail > 1 || !(e.target instanceof Element) || e.target.closest('.ra-bar')) return; const w = wordAt(e); if (w && fromWord(w)) store.set('raWord', true); });

  /* ---------------- buttons: added after each render. Every page: «Listen» in the top bar (or the selected text).
     Every card with a title: a small speaker. Answers and flashcards: question, short version, full answer. */
  const mini = () => `<button class="btn sm ghost icon-only ra-mini" data-act="raPlay" data-what="card" aria-label="Read this card aloud" title="Read this card aloud">${icon('volume', 'sm')}</button>`;
  ACT.raPlay = (el, e) => { e?.preventDefault?.(); const c = el.closest('[data-ra]'); if (!c) return; const [t, L] = WHAT[el.dataset.what](c); start(t, L); };
  /* Q&A: a speaker on every question of the list (opens it, then question and answer) and on every part of the answer */
  const small = (act, label) => `<button class="btn sm ghost icon-only ra-mini ra-here" data-act="${act}" aria-label="${label}" title="${label}">${icon('volume', 'sm')}</button>`;
  ACT.raQuestion = (el, e) => {
    e?.preventDefault?.(); const href = el.closest('.q-item').getAttribute('href'); stop(); if (location.hash !== href) location.hash = href;
    const go = (n) => { const c = document.querySelector('.qa.has-detail .qa-detail > article.card'); if (location.hash !== href) return; if (!c || !document.querySelector('.q-item[aria-current]')?.matches(`[href="${CSS.escape(href)}"], [href="${href}"]`)) return n < 40 ? setTimeout(go, 50, n + 1) : undefined; const full = WHAT.full(c)[1]; start('Question and answer', [...WHAT.question(c)[1], ...(full.length ? full : WHAT.short(c)[1])]); };
    setTimeout(go, 60, 0);
  };
  ACT.raPart = (el, e) => {
    e?.preventDefault?.(); const li = el.closest('li'); if (li) return start('Follow-up', [{ el: li, text: clean(li) }]);
    const h = el.closest('.overline'); const d = h.closest('details'); if (d && h.tagName === 'SUMMARY') d.open = true; start(clean(h), items(h.nextElementSibling));
  };
  function answerParts(c) {
    c.querySelectorAll('.overline').forEach((h) => { const n = h.nextElementSibling; if (h.querySelector('.ra-here') || !n?.matches('ul, .answer-body') || !n.textContent.trim()) return; h.insertAdjacentHTML('beforeend', small('raPart', 'Listen to this part')); if (/^follow/i.test(h.textContent.trim())) n.querySelectorAll(':scope > li').forEach((li) => li.insertAdjacentHTML('beforeend', small('raPart', 'Listen to this follow-up'))); });
  }
  let picked = '';
  addEventListener('pointerdown', (e) => { if (e.target.closest?.('[data-act="raPage"]')) picked = String(getSelection() || '').trim(); }, true);
  ACT.raPage = () => { const sel = picked; picked = ''; if (R.on) return stop(); if (sel) return start('Selected text', sel.split(/\n+/).map((text) => ({ el: null, text }))); start(document.title.replace(/ · Interview Companion$/, ''), items(pageRoot())); };
  function tools(c, where) {
    if (c.dataset.ra) return; c.dataset.ra = '1';
    const parts = [['question', 'Question'], ...(c.querySelector('.short-list li') ? [['short', 'Short']] : []), ...(c.querySelector('.answer-body p')?.textContent.trim() ? [['full', 'Full answer']] : [])];
    where.insertAdjacentHTML('afterend', `<div class="ra-tools" role="group" aria-label="Read aloud">${parts.map(([w, l]) => `<button class="btn sm" data-act="raPlay" data-what="${w}">${icon('volume', 'sm')}${l}</button>`).join('')}</div>`);
  }
  function decorate() {
    const name = (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0]) || 'today';
    if (R.on && (name === 'live' || location.hash !== R.hash)) stop();
    if (['live', 'remote'].includes(name)) return;
    document.querySelectorAll('.qa-detail > article.card, .flash').forEach((c) => { const h = c.querySelector('.answer-q, .flash-q'); if (h) tools(c, h); });
    document.querySelectorAll('.qa-detail > article.card').forEach(answerParts);
    document.querySelectorAll('.qa-list .q-item').forEach((a) => { if (!a.querySelector('.ra-here')) a.insertAdjacentHTML('beforeend', small('raQuestion', 'Listen to the question and the answer')); });
    document.querySelectorAll('#main section.card:not([data-ra-skip]), #main article.card, #main details.card').forEach((c) => {
      if (c.dataset.ra || c.matches('.empty')) return;
      const d = c.tagName === 'DETAILS'; const h = d ? c.querySelector(':scope > summary') : c.querySelector(':scope > .card-head, :scope > .card-title, :scope > h2, :scope > h3, :scope > .row');
      if (!h) return; c.dataset.ra = '1';
      if (d) h.insertAdjacentHTML('afterend', `<div class="ra-tools"><button class="btn sm" data-act="raPlay" data-what="card">${icon('volume', 'sm')}Listen</button></div>`);
      else if (h.matches('.card-head')) h.insertAdjacentHTML('beforeend', mini());
      else { c.classList.add('ra-host'); c.insertAdjacentHTML('beforeend', mini().replace('ra-mini', 'ra-mini ra-corner')); }
    });
    const sh = document.querySelector('.sheet .sheet-head');
    if (sh && !sh.querySelector('[data-act="raPage"]')) sh.lastElementChild.insertAdjacentHTML('beforebegin', `<button class="btn ghost sm icon-only" data-act="raPage" aria-label="Read aloud" title="Read aloud">${icon('volume', 'sm')}</button>`);
    const bar0 = document.querySelector('.topbar') || document.querySelector('.live-top');
    if (bar0 && !bar0.querySelector('[data-act="raPage"]')) { const last = bar0.querySelector(':scope > [data-act="palette"]:last-child'); const h = `<button class="btn ghost sm" data-act="raPage" title="Read this page aloud. Select some text first to hear only that" aria-label="Read this page aloud">${icon('volume', 'sm')}<span class="hide-sm">Listen</span></button>`; if (last) last.insertAdjacentHTML('beforebegin', h); else bar0.insertAdjacentHTML('beforeend', h); }
  }
  new MutationObserver(decorate).observe(document.getElementById('app'), { childList: true });
  synth.addEventListener?.('voiceschanged', () => { if (R.on) bar(); });
  addEventListener('hashchange', () => { if (R.on && location.hash !== R.hash) stop(); });
  addEventListener('pagehide', () => synth.cancel());
  // Study: R reads what is on the card (the question, or the answer once revealed)
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== 'r' || !location.hash.startsWith('#/study') || e.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (R.on) return stop();
    const L = document.querySelectorAll('.flash .ra-tools button'); L[L.length - 1]?.click();
  });
})();
