/* «Ready to send» pop-up (Claude Code, 01/12/2026, user request).
   When Claude Code finishes something the user asked for (CV, cover letter), the app shows it on any page, with the files and Apply.
   GET /api/leads/ready → [{appId, leadId, company, role, what, cv, letter, url, at}] · op readySeen {appId} when the user closes it.
   Finished while the tab is hidden: the server also shows a macOS notification. */
'use strict';
(() => {
  const { esc, icon } = IC;
  const op = (b) => fetch('/api/leads/op', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  const closed = new Set();
  const file = (label, name) => (name ? `<div class="rd-f"><span class="rd-ok" aria-hidden="true">✓</span><div><b>${label}</b><span class="mono">${esc(name)}</span></div><a class="btn ld-btn" href="/cv-files/${encodeURIComponent(name)}" target="_blank" rel="noopener">Open</a><a class="btn ld-btn" href="/cv-files/${encodeURIComponent(name)}" download="${esc(name)}">Download</a></div>` : '');
  function show(r) {
    const from = document.activeElement;
    const el = document.createElement('div'); el.className = 'scrim ld-scrim'; el.id = 'rd-pop';
    el.innerHTML = `<div class="ld-dlg rd-dlg" role="dialog" aria-modal="true" aria-labelledby="rd-h"><p class="rd-k">Ready to send</p><h2 id="rd-h">${esc(r.company)}</h2><p>${esc(r.role)}</p>
      ${file('CV', r.cv)}${file('Cover letter', r.letter)}
      <div class="ld-bar-end">${r.url ? `<a class="btn ld-btn rd-apply" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer" ${r.leadId ? `data-apply="${esc(r.leadId)}"` : ''}>${icon('ext')}Apply</a>` : ''}${r.cv ? '<button class="btn ld-btn" data-rd="finder">Show in Finder</button>' : ''}<button class="btn ld-btn" data-rd="close">Close</button></div></div>`;
    document.body.appendChild(el);
    const close = () => { el.remove(); closed.add(r.appId + r.at); op({ op: 'readySeen', appId: r.appId }).catch(() => {}); from && from.focus && from.focus(); setTimeout(check, 400); };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-rd]'); if (b && b.dataset.rd === 'finder') fetch('/api/leads/finder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ file: r.cv }) }); else if (b || e.target.closest('.rd-apply')) setTimeout(close, 50); });
    el.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
    el.querySelector('.ld-btn').focus();
  }
  async function check() {
    if (document.visibilityState !== 'visible' || document.querySelector('.scrim')) return;
    if (['input', 'textarea', 'select'].includes((document.activeElement?.tagName || '').toLowerCase()) || document.activeElement?.isContentEditable) return; // never while the user writes
    let L; try { L = await (await fetch('/api/leads/ready', { cache: 'no-store' })).json(); } catch { return; }
    const r = (Array.isArray(L) ? L : []).find((x) => !closed.has(x.appId + x.at)); if (r && !document.querySelector('.scrim')) show(r);
  }
  setInterval(check, 15000); window.addEventListener('focus', check); document.addEventListener('visibilitychange', check); setTimeout(check, 1500);
})();
