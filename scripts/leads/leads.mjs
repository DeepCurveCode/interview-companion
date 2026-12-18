// Lead pipeline, server side. Reads the leads folder (profile.folders.leads: inbox + runs, never writes there);
// the user’s decisions, rules, daily target and sent records are content/_state/leads.json; progress is read from the real files.
// Writes outside the state file: <leads>/FEEDBACK.md (what the lead finder reads), <leads>/already-applied.json and already-found.json.
import { closeSync, constants, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync, writeSync } from 'node:fs'
import { LEADS_DIR } from '../profile.mjs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'

const ID = /^[a-z0-9-]+$/
const json = (f, d) => { try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : d } catch { return d } }
const put = (f, o) => { const t = f + '.tmp'; writeFileSync(t, typeof o === 'string' ? o : JSON.stringify(o, null, 2) + '\n'); renameSync(t, f) }
const nmz = (x) => String(x || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '')
/* Their click rings a bell (a named pipe) that wakes the Claude Code chat: nobody has to check. No chat open = no bell, the request waits in the state. */
const BELL = join(homedir(), 'Library', 'Caches', 'interview-companion', 'wake.fifo')
export const ring = () => { try { const fd = openSync(BELL, constants.O_WRONLY | constants.O_NONBLOCK); try { writeSync(fd, 'click\n') } finally { closeSync(fd) } } catch { /* nobody is waiting */ } }
const isLetter = (n) => /cover[\s_-]*letter/i.test(n)

export function leadsApi({ root, appDir, cvDir, anDir, contentDir, letters }) {
  const dir = LEADS_DIR, inbox = join(dir, 'inbox'), runsDir = join(dir, 'runs')
  const stateDir = join(contentDir, '_state'), stateFile = join(stateDir, 'leads.json')
  const S0 = { decisions: {}, undo: [], rules: [], settings: { daily: 1, weekendsOff: true }, sent: {} }
  const state = () => {
    if (existsSync(stateFile)) return { ...S0, ...JSON.parse(readFileSync(stateFile, 'utf8')) } // a damaged file stops here: it is never overwritten with an empty one
    return { ...S0 }
  }
  const app = (id) => (ID.test(id || '') ? json(join(appDir, `${id}.json`), null) : null)

  const formOf = (id) => (ID.test(id || '') ? json(join(inbox, `${id}.json`), {}).form : null) // the form as read by Claude Code: no letter field = not asked
  const progress = (s) => {
    const out = {}
    const files = existsSync(cvDir) ? readdirSync(cvDir).filter((n) => /\.pdf$/i.test(n) && !n.startsWith('.')).map((name) => ({ name, modified: statSync(join(cvDir, name)).mtime.toISOString() })) : []
    Object.values(s.decisions).forEach((d) => {
      if (!d.appId) return
      const a = app(d.appId); if (!a) return
      const aid = d.analysisId || a.analysisId
      const keys = (a.fileMatch || []).map((k) => k.toLowerCase())
      const co = nmz(a.company)
      // their application's own files; without fileMatch, the company's files saved after the user said Yes (older CVs for the same company never count)
      const mine = files.filter((f) => (keys.length ? keys.some((k) => f.name.toLowerCase().includes(k)) : co && nmz(f.name).includes(co) && f.modified >= (d.at || ''))).sort((x, y) => y.modified.localeCompare(x.modified))
      const cv = mine.find((f) => !isLetter(f.name))
      const checks = (aid && json(join(anDir, `${aid}.cv-check.json`), {}).checks) || {}
      const ck = cv && checks[cv.name]
      const fresh = !!(ck && ck.fileModified === cv.modified)
      // "to fix" = what only a change can solve: a must missing, a condition not addressed, a wording rule broken
      const toFix = fresh ? (ck.coverage || []).filter((c) => c.kind === 'must' && c.status === 'missing').length + (ck.blockers || []).filter((b) => b.status === 'not-addressed').length + (ck.lint || []).length : 0
      const lf = (aid && letters && letters.readLetterFile(aid)) || {}
      const L = mine.filter((f) => isLetter(f.name))
      const let0 = (lf.choice && L.find((f) => f.name === lf.choice)) || L[0]
      out[d.appId] = {
        cv: cv ? { file: true, name: cv.name, modified: cv.modified, docx: existsSync(join(cvDir, cv.name.replace(/\.pdf$/i, '.docx'))), pages: fresh ? ck.pages : null, covered: fresh ? (ck.coverage || []).filter((c) => c.kind === 'must' && c.status === 'covered').length : null, musts: fresh ? (ck.coverage || []).filter((c) => c.kind === 'must').length : null, checked: fresh, toFix } : { file: false },
        letter: { asked: lf.asked ?? (formOf(d.id) && formOf(d.id).letter === 'no' ? false : null), ready: !!let0, name: let0 ? let0.name : null, req: (s.requests || []).find((q) => q.kind === 'letter' && q.analysisId === aid && q.state !== 'done') || null },
        sent: s.sent[d.appId] || null,
      }
    })
    return out
  }

  const read = () => {
    const leads = [], errors = []
    if (existsSync(inbox)) readdirSync(inbox).filter((n) => n.endsWith('.json') && !n.startsWith('.')).sort().forEach((n) => {
      try {
        const l = JSON.parse(readFileSync(join(inbox, n), 'utf8'))
        if (!ID.test(l.id || '') || l.id + '.json' !== n) throw new Error('the id does not match the file name')
        ;['company', 'title', 'url'].forEach((k) => { if (typeof l[k] !== 'string' || !l[k]) throw new Error(`"${k}" is missing`) })
        if (!/^https?:\/\//i.test(l.url)) throw new Error('the link is not a web address')
        const jd = join(inbox, `${l.id}.jd.md`)
        if (!existsSync(jd)) throw new Error('the text of the ad is missing: Claude Code has to download it')
        leads.push({ ...l, why: Array.isArray(l.why) ? l.why : [], watch: Array.isArray(l.watch) ? l.watch : [], checkedAt: String(l.checkedAt || l.foundAt || ''), foundAt: String(l.foundAt || ''), jd: readFileSync(jd, 'utf8') })
      } catch (e) { errors.push({ file: n, error: String(e.message || e).slice(0, 160) }) }
    })
    const runs = existsSync(runsDir) ? readdirSync(runsDir).filter((n) => n.endsWith('.json')).map((n) => { try { return JSON.parse(readFileSync(join(runsDir, n), 'utf8')) } catch { errors.push({ file: 'runs/' + n, error: 'Not valid JSON' }); return null } }).filter((r) => r && r.startedAt) : []
    const s = state()
    { // duplicates (07/12/2026, user request): same link or same company + role as an earlier lead → not shown twice
      const key = (l) => [String(l.url).split(/[?#]/)[0].replace(/\/+$/, '').toLowerCase(), nmz(l.company) + '|' + nmz(l.title)]
      const seen = new Map(), keep = []
      leads.slice().sort((a, b) => String(a.foundAt).localeCompare(String(b.foundAt)) || a.id.localeCompare(b.id)).forEach((l) => {
        const first = key(l).map((k) => seen.get(k)).find(Boolean)
        if (first && !s.decisions[l.id]) { errors.push({ file: l.id + '.json', error: `duplicate of ${first}: not shown` }); return }
        key(l).forEach((k) => { if (!seen.has(k)) seen.set(k, l.id) }); keep.push(l.id)
      })
      for (let i = leads.length - 1; i >= 0; i--) if (!keep.includes(leads[i].id)) leads.splice(i, 1)
    }
    try { // every job already found, for Codex (07/12/2026): link, company, role, the user’s decision, plus the roles Codex skipped in earlier runs
      const ST = { picked: 'yes', passed: 'no', later: 'later' }
      const found = leads.map((l) => ({ id: l.id, company: l.company, title: l.title, url: l.url, foundAt: l.foundAt || null, decision: ST[(s.decisions[l.id] || {}).state] || 'not decided yet' }))
      const skipped = runs.flatMap((r) => (r.skipped || []).filter((x) => x && x.company).map((x) => ({ company: x.company, title: x.title || '', reason: x.reason || '', run: r.id || '' })))
      const f = join(dir, 'already-found.json'); const cur = json(f, {})
      const body = { found: found.sort((a, b) => a.company.localeCompare(b.company)), skippedBefore: skipped }
      if (existsSync(dir) && JSON.stringify({ found: cur.found, skippedBefore: cur.skippedBefore }) !== JSON.stringify(body)) put(f, { asOf: new Date().toISOString().slice(0, 10), note: 'Every job already found (inbox) with the user’s decision, and the roles skipped in earlier runs. Never bring any of them back: same link, or same company and role, even with a different id.', ...body })
    } catch { /* not needed to show the page */ }
    try { // the short list Codex uses to leave out duplicates: company, role, status, date only
      const list = readdirSync(appDir).filter((n) => n.endsWith('.json')).map((n) => json(join(appDir, n), null)).filter(Boolean).map((a) => ({ company: a.company, role: a.role, status: a.status, date: a.date })).sort((a, b) => String(a.company).localeCompare(String(b.company)))
      const f = join(dir, 'already-applied.json'); const cur = json(f, {})
      if (existsSync(dir) && JSON.stringify(cur.applications) !== JSON.stringify(list)) put(f, { asOf: new Date().toISOString().slice(0, 10), applications: list })
    } catch { /* not needed to show the page */ }
    return { leads, errors, runs, state: s, progress: progress(s) }
  }

  const op = (b) => {
    const s = state(); let undone = null
    const needId = () => { if (!ID.test(b.id || '')) throw new Error('lead id') }
    const needApp = () => { if (!app(b.appId)) throw new Error('application not found') }
    if (b.op === 'decide') { needId(); s.undo = [...s.undo, { id: b.id, prev: s.decisions[b.id] || null }].slice(-100); s.decisions = { ...s.decisions, [b.id]: { ...b.d, id: b.id } } }
    else if (b.op === 'patch') { needId(); s.decisions = { ...s.decisions, [b.id]: { ...(s.decisions[b.id] || {}), ...b.d, id: b.id } } }
    else if (b.op === 'cvRequest') { needId(); const d = s.decisions[b.id]; if (!d || d.state !== 'picked') throw new Error('say Yes to this job first'); s.decisions = { ...s.decisions, [b.id]: { ...d, cvReq: { at: new Date().toISOString(), state: 'requested' } } } } // Claude Code watches these (01/12/2026)
    else if (b.op === 'request') { if (!['notes', 'letter'].includes(b.kind) || !ID.test(b.analysisId || '') || !existsSync(join(anDir, `${b.analysisId}.json`))) throw new Error('unknown request'); if (!(s.requests || []).some((q) => q.kind === b.kind && q.analysisId === b.analysisId && q.state === 'working' && b.kind === 'letter')) s.requests = [...(s.requests || []).filter((q) => !(q.analysisId === b.analysisId && q.kind === b.kind && q.state === 'requested')), { kind: b.kind, analysisId: b.analysisId, at: new Date().toISOString(), state: 'requested' }].slice(-50) }
    else if (b.op === 'requestState') { if (!['working', 'done'].includes(b.state)) throw new Error('state'); s.requests = (s.requests || []).map((q) => (q.analysisId === b.analysisId && (!b.kind || q.kind === b.kind) && q.state !== 'done' ? { ...q, state: b.state } : q)) } // Claude Code
    else if (b.op === 'undo') { let k = -1; for (let i = s.undo.length - 1; i >= 0; i--) if (!b.id || s.undo[i].id === b.id) { k = i; break } if (k >= 0) { undone = s.undo[k]; s.undo = s.undo.filter((_, i) => i !== k); const D = { ...s.decisions }; if (undone.prev) D[undone.id] = undone.prev; else delete D[undone.id]; s.decisions = D } }
    else if (b.op === 'letter') { needApp(); const aid = app(b.appId).analysisId; if (!aid) throw new Error('no analysis for this job'); letters.writeLetterFile(aid, () => ({ asked: !!b.asked })) }
    else if (b.op === 'sent') { needApp(); s.sent = { ...s.sent, [b.appId]: { date: String(b.rec.date), channel: b.rec.channel || null, files: b.rec.files || [], at: new Date().toISOString(), answers: String(b.rec.answers || '').slice(0, 2000) } } }
    else if (b.op === 'sentLogged') { if (s.sent[b.appId]) s.sent = { ...s.sent, [b.appId]: { ...s.sent[b.appId], logged: true } } } // Claude Code: brief, to-do and records updated after «Yes, I sent it»
    else if (b.op === 'unsend') { const x = { ...s.sent }; delete x[b.appId]; s.sent = x }
    else if (b.op === 'ready') { // Claude Code: what the user asked for is done → pop-up in the app + macOS notification
      needApp(); const a = app(b.appId); const what = (Array.isArray(b.what) ? b.what : []).filter((w) => ['cv', 'letter'].includes(w))
      s.ready = [...(s.ready || []).filter((r) => r.appId !== b.appId), { appId: b.appId, what, at: new Date().toISOString() }].slice(-20)
      const msg = `${a.company}: ${what.map((w) => (w === 'cv' ? 'CV' : 'cover letter')).join(' and ') || 'your request'} ready to send`
      // a real window, in front of everything, that stays until the user clicks (user request of 01/12): a notification disappears
      execFile('/usr/bin/osascript', ['-e', 'on run argv', '-e', 'beep', '-e', 'tell me to activate', '-e', 'set r to button returned of (display dialog (item 1 of argv) with title "Interview Companion" buttons {"Later", "Open the plan"} default button "Open the plan" with icon note)', '-e', 'if r is "Open the plan" then open location "http://127.0.0.1:' + (process.env.PORT || 5180) + '/#/leads/plan"', '-e', 'end run', 'READY TO SEND\n\n' + msg], () => {})
    }
    else if (b.op === 'readySeen') s.ready = (s.ready || []).filter((r) => r.appId !== b.appId)
    else if (b.op === 'rules') { if (!Array.isArray(b.rules)) throw new Error('rules'); s.rules = b.rules.slice(0, 100) }
    else if (b.op === 'settings') s.settings = { daily: Math.max(1, Math.min(10, +b.settings.daily || 1)), weekendsOff: !!b.settings.weekendsOff }
    else if (b.op === 'feedback') { if (existsSync(dir)) put(join(dir, 'FEEDBACK.md'), String(b.text || '').slice(0, 60000) + '\n') }
    else throw new Error('unknown operation')
    if (!['feedback', 'letter'].includes(b.op)) { mkdirSync(stateDir, { recursive: true }); put(stateFile, s) }
    if (['cvRequest', 'request'].includes(b.op) || (b.op === 'patch' && b.d && b.d.analysis === 'done')) ring()
    return { ok: true, undone, state: s, progress: progress(s) }
  }

  const finder = (file) => {
    if (typeof file !== 'string' || file.includes('/') || file.includes('..') || !existsSync(join(cvDir, file))) return false
    execFile('/usr/bin/open', ['-R', join(cvDir, file)], () => {}); return true
  }
  const ready = () => {
    const s = state(), P = progress(s)
    return (s.ready || []).map((r) => {
      const a = app(r.appId), p = P[r.appId] || {}, d = Object.values(s.decisions).find((x) => x.appId === r.appId)
      if (!a || p.sent) return null
      const l = d ? json(join(inbox, `${d.id}.json`), {}) : {}
      return { appId: r.appId, leadId: d ? d.id : null, company: a.company, role: a.role, what: r.what, cv: p.cv && p.cv.file ? p.cv.name : null, letter: p.letter && p.letter.ready ? p.letter.name : null, url: (l.form && l.form.url) || l.url || a.link || null, at: r.at }
    }).filter(Boolean)
  }
  const fromLead = (appId) => Object.values(state().decisions).some((d) => d.appId === appId)
  return { read, op, finder, ready, fromLead }
}
