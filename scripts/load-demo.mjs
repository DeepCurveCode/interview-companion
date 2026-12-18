// Fills content/ and data/ with the invented demo person (Robin Hale), so the app opens with something to look at.
// Usage: npm run demo            (refuses if content/ already has your own data)
//        npm run demo -- --force (replaces content/ data; content/_template is kept)
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { APP_ROOT, CV_DIR, LEADS_DIR } from './profile.mjs'
import { setup } from './setup.mjs'

await setup({ quiet: true }) // profile.json, data folders and templates (never overwritten)
const S = JSON.parse(readFileSync(join(APP_ROOT, 'demo', 'seed.json'), 'utf8'))
const C = join(APP_ROOT, 'content')
const full = (p) => readdirSync(p, { recursive: true, withFileTypes: true }).some((e) => e.isFile() && e.name !== '.DS_Store' && !(e.name === 'customer-stories.json' && readFileSync(join(e.parentPath, e.name), 'utf8').trim() === '[]'))
const mine = existsSync(C) ? readdirSync(C).filter((n) => n !== '_template' && !n.startsWith('.') && full(join(C, n))) : []
if (mine.length && !process.argv.includes('--force')) { console.error(`content/ already has data (${mine.join(', ')}). Run with --force to replace it with the demo.`); process.exit(1) }
for (const n of mine) rmSync(join(C, n), { recursive: true, force: true })
const w = (p, x) => { mkdirSync(join(p, '..'), { recursive: true }); writeFileSync(p, typeof x === 'string' ? x : JSON.stringify(x, null, 2) + '\n') }

for (const a of S.apps) { const { jd, ...rec } = a; w(join(C, '_applications', `${a.id}.json`), rec); if (jd) w(join(C, '_applications', `${a.id}.jd.md`), jd) }
for (const p of S.interviews) { const { id, ...rec } = p; w(join(C, id, 'interview.json'), rec); mkdirSync(join(C, id, 'versions'), { recursive: true }); mkdirSync(join(C, id, 'cv'), { recursive: true })
  for (const q of S.questions[id] || []) { const qid = (q.match(/^id:\s*"?([^"\n]+)"?/m) || [])[1]; w(join(C, id, 'questions', `${qid}.md`), q) } }
w(join(C, '_shared', 'customer-stories.json'), S.stories)
for (const [k, v] of Object.entries(S.state)) w(join(C, '_state', `${k}.json`), v)
w(join(C, '_state', 'leads.json'), S.leadState)
for (const a of S.analyses) { const { jdText, cvChecks, letter, ...rec } = a; w(join(C, '_analyses', `${a.id}.json`), rec); if (jdText) w(join(C, '_analyses', `${a.id}.jd.md`), jdText)
  if (cvChecks) w(join(C, '_analyses', `${a.id}.cv-check.json`), cvChecks.checks ? cvChecks : { checks: cvChecks }); if (letter) w(join(C, '_analyses', `${a.id}.letter.json`), letter) }
for (const l of S.leads) { const { jd, ...rec } = l; w(join(LEADS_DIR, 'inbox', `${l.id}.json`), rec); if (jd) w(join(LEADS_DIR, 'inbox', `${l.id}.jd.md`), jd) }
for (const r of S.runs) w(join(LEADS_DIR, 'runs', `${r.id}.json`), r)
mkdirSync(CV_DIR, { recursive: true })
for (const f of readdirSync(join(APP_ROOT, 'demo', 'cv'))) copyFileSync(join(APP_ROOT, 'demo', 'cv', f), join(CV_DIR, f))
// each CV gets the time its sample check was made, so the app sees it as already checked (no AI call on the demo files)
for (const a of S.analyses) for (const [name, ck] of Object.entries((a.cvChecks && (a.cvChecks.checks || a.cvChecks)) || {})) {
  const p = join(CV_DIR, name); if (existsSync(p) && ck.fileModified) { const d = new Date(ck.fileModified); utimesSync(p, d, d) } }
console.log(`Demo loaded: ${S.apps.length} applications, ${S.interviews.length} interview pack, ${S.stories.length} stories, ${S.leads.length} leads, ${readdirSync(join(APP_ROOT, 'demo', 'cv')).length} CVs.`)
