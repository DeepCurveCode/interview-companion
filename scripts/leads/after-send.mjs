// After the user says the user sent an application (Claude Code, 01/12/2026, user request): everything is completed by code, no AI, no waking.
// Called by jobsearch-api.js when an application goes To send → Applied («Yes, I sent it», «I sent it», or the status on its page), and back.
//   application   date, history + event if missing (status set by hand), next step (afterSend.nextStep, written with the CV; a default otherwise)
//   brief         status line; salary and other answers given in the form
//   to-do file    one line under «Applications sent» (only if profile.folders.todo is set); content/_state/leads.json: sent.logged
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BRIEFS_DIR, TODO_FILE, profile } from '../profile.mjs'

const put = (f, t) => { writeFileSync(f + '.tmp', t); renameSync(f + '.tmp', f) }
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const workDays = (n) => { const d = new Date(); while (n) { d.setDate(d.getDate() + 1); if (d.getDay() % 6) n--; } return localDay(d) }
const T = profile.todo || {} // optional wording of the to-do lines (profile.json → todo: { heading, sentWord })
const HEAD = T.heading || '## Applications sent (written by the app)'
const SENT = T.sentWord || 'sent'

/* changes the application record itself (before it is written) */
export function onApplied(current, next) {
  const today = localDay()
  if (!(next.events || []).some((e) => e.type === 'applied')) { // status set by hand on the application page
    const note = 'Sent (status set to Applied by you)'
    next.events = [...(next.events || []), { rec: new Date().toISOString(), type: 'applied', date: today, dateSource: 'told', auto: true, note }]
    next.history = [...(next.history || []), { date: today, event: note }]
    next.date = today
  }
  next.beforeSend = { nextStep: current.nextStep || '' }
  next.nextStep = (next.afterSend && next.afterSend.nextStep) || `Connect on LinkedIn with the hiring manager and the recruiter. No answer by ${workDays(7)}: follow up.`
  return next
}
export function onTakenBack(current, next) {
  const auto = (current.events || []).filter((e) => e.auto).map((e) => e.note)
  next.events = (next.events || []).filter((e) => !e.auto)
  if (auto.length) next.history = (next.history || []).filter((h) => !auto.includes(h.event))
  if (current.beforeSend) next.nextStep = current.beforeSend.nextStep
  delete next.beforeSend
  return next
}
/* the other files; never throws: what it could not do is returned */
export function files(root, app, rec, sent) {
  const out = []
  const what = rec && rec.files && rec.files.length ? rec.files.join(' + ') : ''
  const day = app.date || localDay()
  try {
    const dir = BRIEFS_DIR, keys = (app.fileMatch || []).map((k) => k.toLowerCase())
    const name = readdirSync(dir).find((n) => n.endsWith('_brief.md') && keys.some((k) => n.toLowerCase().startsWith(k)))
    if (name) {
      let t = readFileSync(join(dir, name), 'utf8')
      const st = sent ? `Status: Applied ${day}${what ? ', ' + what : ''}` : 'Status: To send'
      const lines = t.split('\n'); const i = lines.slice(0, 15).findIndex((l) => /Status[^:*]*:/.test(l))
      if (i >= 0) { lines[i] = /\*\*Status[^*]*\*\*/.test(lines[i]) ? lines[i].replace(/\*\*Status[^*]*\*\*\s*(?:(?:Applied|To send)[^.·(]*\.\s*)?/, `**Status:** ${st.slice(8)}. `) : lines[i].replace(/Status[^:*]*:[^(·]*(?=\(|·|$)/, st + ' '); t = lines.join('\n').replace(/[ \t]+\n/g, '\n') }
      const ans = sent && rec && rec.answers ? `- Given in the form (${day}): ${String(rec.answers).replace(/\s*\n\s*/g, ' · ')}` : ''
      if (ans && !t.includes(ans)) { const j = t.search(/^## .*(Application-form|Application form)/m); t = j >= 0 ? t.slice(0, t.indexOf('\n', j) + 1) + ans + '\n' + t.slice(t.indexOf('\n', j) + 1) : t.trimEnd() + '\n\n## Application-form answers\n' + ans + '\n' }
      put(join(dir, name), t); out.push('brief')
    }
  } catch (e) { out.push('brief not updated: ' + e.message) }
  try {
    const f = TODO_FILE
    if (f && existsSync(f)) {
      let t = readFileSync(f, 'utf8'); const key = `\`${app.id}\``
      let lines = t.split('\n').filter((l) => !(l.startsWith('- ') && l.includes(`${key} ${SENT}`)))
      if (sent) { let k = lines.indexOf(HEAD); if (k < 0) { lines = [...lines.join('\n').trimEnd().split('\n'), '', HEAD, '']; k = lines.length - 2 } lines.splice(k + 2, 0, `- ${day} · ${app.company}, ${app.role}: ${key} ${SENT}${what ? ` (${what})` : ''}.`) }
      put(f, lines.join('\n').trimEnd() + '\n'); out.push('to-do')
    }
  } catch (e) { out.push('to-do not updated: ' + e.message) }
  return out
}
