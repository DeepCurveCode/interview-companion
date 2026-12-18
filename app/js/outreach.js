/* Outreach kit (Claude Code, 24/11/2026): the "Outreach" tab of an application.
   - How I applied (channel), saved as `channel` in content/_applications/<id>.json (the dashboard reads it).
   - Contacts log: who, as what, how, status. Saved as `contacts[]`; each new contact also goes into `history`.
   - Ready messages filled with the company and role: copy, adjust the name, send.
     `pitch` (first person, 1–2 sentences) goes in the InMail; `positioning` (third person) is what a referrer pastes.
   - The short playbook: find the hiring manager, save InMail credits, make sure a referral really went in.
*/
'use strict';
(() => {
  const { esc, icon } = IC;
  const ACT = IC.act;

  const CHANNELS = [
    ['', 'Not recorded'],
    ['portal', 'Company careers page / portal'],
    ['linkedin-easy-apply', 'LinkedIn Easy Apply'],
    ['referral', 'Referral'],
    ['recruiter-inbound', 'A recruiter contacted me'],
    ['direct-to-hiring-manager', 'Directly to the hiring manager'],
  ];
  const ROLES = ['Hiring manager', 'Recruiter', 'Referrer', 'Other'];
  const HOW = ['Connection note', 'InMail', 'Email', 'Referral request', 'Call'];
  const STATUS = ['Sent', 'Accepted', 'Replied', 'Referral confirmed', 'No reply'];
  const today = () => IC.today().toISOString().slice(0, 10);

  /* The messages. [Name] is the only thing left to change by hand. */
  function templates(a) {
    const role = a.role || 'the role';
    // Short role for the 300-character notes: cut at the first comma, bracket or " - ".
    const short = role.split(/,| \(| - /)[0].trim();
    const co = a.company || 'your company';
    const P = IC.profile(); const O = P.outreach || {};
    const me = P.firstName || (P.name || '').split(' ')[0] || '[Your name]';
    const hook = O.hook || '[One sentence about you: years, field, a proof]';
    const former = (O.formerEmployers || []).join(' or ') || 'your former companies';
    const pitch = a.pitch || `${hook}`; // first person, for messages the user signs
    const lines = a.positioning || `${hook}`; // third person, for the referrer to paste
    return [
      {
        id: 'hm-note', title: 'Connection note · hiring manager', limit: 300,
        hint: 'A connection request does not use InMail credits. Premium notes are up to 300 characters.',
        text: `Hi [Name], I've just applied for the ${short} role at ${co}. ${hook} I'd value a short chat. ${me}`,
      },
      {
        id: 'rec-note', title: 'Connection note · recruiter', limit: 300,
        hint: 'For the recruiter who owns the role (often in "Meet the hiring team" on the LinkedIn post).',
        text: `Hi [Name], I've applied for the ${short} role at ${co}. ${hook} Happy to have a quick call. ${me}`,
      },
      {
        id: 'inmail', title: 'InMail · hiring manager (tier A only)', limit: 0,
        hint: 'Free if their profile is Open Profile. A credit used for an InMail that gets a reply within 90 days comes back.',
        text: `Subject: ${role} at ${co}\n\nHi [Name],\n\nI've just applied for the ${role} role on your team, and I wanted to reach you directly.\n\n${pitch}\n\nI'd welcome 15 minutes to understand what you need most in this role in the next six months.\n\nBest regards,\n${P.name || me}`,
      },
      {
        id: 'ref-en', title: 'Referral request · English', limit: 0,
        hint: 'Ask before you apply: some systems count only the first source. The confirmation email from their system is your proof.',
        text: `Hi [Name], I hope you're well!\n\nI saw that ${co} is hiring a ${role}, and I'd love to apply. Would you be open to referring me through your internal referral tool? It's usually a few minutes, and many companies pay a referral bonus.\n\nI've attached my CV and the link to the role. Here are three lines you can paste:\n\n"${lines}"\n\nWhen it's in, the system usually sends me an email: could you let me know once you've submitted it? Thank you very much!\n\n${me}`,
      },
      {
        id: 'ref-it', title: 'Referral request · Italian (for former colleagues)', limit: 0,
        hint: `Former colleagues now at the company: search LinkedIn for current employees with ${former} in their past experience.`,
        text: `Ciao [Name], come stai?\n\nHo visto che ${co} cerca un/una ${role} e vorrei candidarmi. Ti andrebbe di segnalarmi con lo strumento interno di referral? Di solito bastano pochi minuti, e molte aziende prevedono un bonus per chi segnala.\n\nTi allego il CV e il link alla posizione. Ecco tre righe in inglese che puoi incollare:\n\n"${lines}"\n\nQuando l'hai inserito, il sistema di solito mi manda una mail: mi fai sapere quando è fatto? Grazie mille!\n\n${me}`,
      },
      {
        id: 'follow', title: 'Follow-up after 7–10 days of silence', limit: 0,
        hint: 'One follow-up only, to the same person, in the same thread.',
        text: `Hi [Name], a short follow-up on my application for the ${role} role at ${co}. I'm still very interested, and happy to share anything that helps your decision. ${me}`,
      },
    ];
  }

  IC.outreachTab = (a) => {
    const contacts = a.contacts || [];
    const T = templates(a);
    const opt = (list, cur) => list.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`; }).join('');
    return `<div class="stack s6 outreach">
      <div class="row" style="gap:12px;align-items:end;flex-wrap:wrap">
        <label class="field" style="min-width:260px"><span class="overline">How I applied</span>
          <select class="select" data-change="appChannel" data-id="${a.id}">${opt(CHANNELS, a.channel || '')}</select></label>
        <span class="faint" style="font-size:var(--fs-13);max-width:46ch">Recorded for every application, so the dashboard can show which channel brings interviews.</span>
        ${(() => { const m = window.DASH ? DASH.model([a])[0] : null; if (!m || m.quiet === null) return ''; const c = m.quietBand === 'likely' ? 'var(--verify)' : m.quietBand === 'follow' ? 'var(--hypo)' : 'var(--ink-2)'; return `<div style="display:flex;flex-direction:column;gap:6px;min-width:150px"><span class="overline">Last news</span><span style="font-size:var(--fs-15);font-weight:600;color:${c}">${m.quiet} days ago${m.quietBand === 'normal' ? '' : ' · follow up'}</span></div>`; })()}
      </div>

      <section>
        <div class="overline" style="margin-bottom:8px">Contacts · ${contacts.length}</div>
        ${contacts.length ? `<div class="contacts">${contacts.map((c, i) => `<div class="contact-row">
          <span class="num faint">${IC.fmtDate(c.date, false)}</span>
          <span><b>${esc(c.who || '—')}</b><span class="faint"> · ${esc(c.as || '')} · ${esc(c.how || '')}</span>${c.note ? `<span class="faint" style="display:block;font-size:var(--fs-13)">${esc(c.note)}</span>` : ''}</span>
          <select class="select sm" data-change="contactStatus" data-id="${a.id}" data-i="${i}" aria-label="Status">${opt(STATUS, c.status)}</select>
          <button class="btn ghost sm icon-only" data-act="contactDel" data-id="${a.id}" data-i="${i}" aria-label="Remove">${icon('x', 'sm')}</button>
        </div>`).join('')}</div>` : `<p class="faint" style="font-size:var(--fs-14)">No contact yet. Add the hiring manager, the recruiter or a referrer when you write to them.</p>`}
        <form class="contact-add" data-id="${a.id}" onsubmit="event.preventDefault();IC.act.contactAdd(this)">
          <input class="input" name="who" placeholder="Name" required autocomplete="off">
          <select class="select" name="as" aria-label="Who they are">${opt(ROLES, 'Hiring manager')}</select>
          <select class="select" name="how" aria-label="How">${opt(HOW, 'Connection note')}</select>
          <input class="input" name="note" placeholder="Note (optional)" autocomplete="off">
          <button class="btn">${icon('plus', 'sm')}Add</button>
        </form>
      </section>

      <section class="stack s4">
        <div class="overline">Ready messages · change [Name], then copy</div>
        ${T.map((t) => `<div class="tmpl">
          <div class="row between" style="gap:8px"><b style="font-size:var(--fs-14)">${esc(t.title)}</b>
            <span class="row" style="gap:8px">${t.limit ? `<span class="num faint tmpl-count" data-limit="${t.limit}">${t.text.length} / ${t.limit}</span>` : ''}<button class="btn sm" data-act="tmplCopy">${icon('file', 'sm')}Copy</button></span></div>
          <textarea class="input tmpl-text" rows="${t.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 95)), 1)}" data-input="tmplCount" spellcheck="false">${esc(t.text)}</textarea>
          <span class="faint" style="font-size:var(--fs-13)">${esc(t.hint)}</span>
        </div>`).join('')}
        <p class="faint" style="font-size:var(--fs-13)">Edits here are not saved: the messages are rebuilt from the application each time.</p>
      </section>

      ${a.outreach ? `<section><div class="overline" style="margin-bottom:8px">Message on file</div><div class="card sunk" style="white-space:pre-wrap">${esc(a.outreach)}</div></section>` : ''}

      <details class="card sunk playbook"><summary><b>Playbook</b> · find the hiring manager, save InMail, confirm a referral</summary>
        <ol class="bullets" style="margin-top:10px">
          <li><b>Find the hiring manager.</b> On the LinkedIn post, look for "Meet the hiring team". Otherwise read who the role reports to, then search the company's People tab by that title and region (Southern Europe, Italy, EMEA). If you can't find the manager, the recruiter for EMEA sales roles is fine.</li>
          <li><b>Connect before you message.</b> A connection request with a note costs nothing. Keep InMail for tier-A roles. Open Profile members can get an InMail for free, and a credit comes back when the person replies within 90 days.</li>
          <li><b>Email for the roles that matter most.</b> Company addresses are usually name.surname@company.com. For a sales role, prospecting the hiring manager is proof of the job itself.</li>
          <li><b>Referral first, application second.</b> Ask a current employee to use the internal referral tool, send them the link, the CV and the three lines. The automatic email from their system ("X referred you") is the proof it went in. No email, no referral.</li>
          <li><b>Log every contact here.</b> The dashboard will show which channel brings interviews.</li>
        </ol>
      </details>
    </div>`;
  };

  IC.change.appChannel = (el) => { IC.setApp(el.dataset.id, { channel: el.value }); IC.toast('Channel saved'); };
  IC.change.contactStatus = (el) => {
    const a = IC.apps().find((x) => x.id === el.dataset.id); if (!a) return;
    const contacts = (a.contacts || []).map((c, i) => (i === +el.dataset.i ? { ...c, status: el.value } : c));
    const c = contacts[+el.dataset.i];
    IC.setApp(a.id, { contacts, addHistory: [{ date: today(), event: `Outreach: ${c.who} (${c.as.toLowerCase()}): ${el.value.toLowerCase()}` }], addEvents: [{ type: 'follow-up', date: today(), as: c.as, how: c.how, status: el.value, note: `${c.who}: ${el.value.toLowerCase()}` }] });
    IC.rerender();
  };
  IC.change.tmplCount = (el) => { const n = el.closest('.tmpl').querySelector('.tmpl-count'); if (n) { n.textContent = `${el.value.length} / ${n.dataset.limit}`; n.classList.toggle('over', el.value.length > +n.dataset.limit); } };
  ACT.contactAdd = (form) => {
    const a = IC.apps().find((x) => x.id === form.dataset.id); if (!a) return;
    const f = new FormData(form);
    const c = { date: today(), who: String(f.get('who')).trim(), as: f.get('as'), how: f.get('how'), status: 'Sent', note: String(f.get('note') || '').trim() };
    if (!c.who) return;
    IC.setApp(a.id, { contacts: [...(a.contacts || []), c], addHistory: [{ date: c.date, event: `Outreach: ${c.how.toLowerCase()} to ${c.who} (${c.as.toLowerCase()})` }], addEvents: [{ type: 'follow-up', date: c.date, as: c.as, how: c.how, status: 'Sent', note: `${c.how} to ${c.who}` }] });
    IC.rerender(); IC.toast('Contact added');
  };
  ACT.contactDel = (el) => {
    const a = IC.apps().find((x) => x.id === el.dataset.id); if (!a) return;
    IC.setApp(a.id, { contacts: (a.contacts || []).filter((_, i) => i !== +el.dataset.i) });
    IC.rerender();
  };
  ACT.tmplCopy = async (el) => {
    const t = el.closest('.tmpl').querySelector('textarea').value;
    try { await navigator.clipboard.writeText(t); IC.toast(t.includes('[Name]') ? 'Copied: remember to change [Name]' : 'Copied'); }
    catch { const ta = el.closest('.tmpl').querySelector('textarea'); ta.select(); document.execCommand('copy'); IC.toast('Copied'); }
  };
})();
