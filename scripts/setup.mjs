// First setup: profile.json from the example, the data folders, and the templates copied into place.
// Never overwrites a file that exists. Usage: npm run setup
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { APP_ROOT } from './profile.mjs'

export async function setup({ quiet = false } = {}) {
  const say = (...a) => { if (!quiet) console.log(...a) }
  const pf = join(APP_ROOT, 'profile.json')
  if (!existsSync(pf)) { copyFileSync(join(APP_ROOT, 'profile.example.json'), pf); say('created  profile.json (edit it: name, folders, eligibility, outreach)') }
  // read the folders again: profile.json may have just been created
  const P = await import('./profile.mjs?' + Date.now())
  const T = join(APP_ROOT, 'templates')
  for (const d of [P.CV_DIR, P.BRIEFS_DIR, P.LINKS_DIR, join(P.LEADS_DIR, 'inbox'), join(P.LEADS_DIR, 'runs'), dirname(P.RULES_FILE)]) mkdirSync(d, { recursive: true })
  const put = (from, to) => { if (!existsSync(to)) { mkdirSync(dirname(to), { recursive: true }); copyFileSync(from, to); say('created ', to.replace(APP_ROOT + '/', '')) } }
  put(join(T, 'CV rules', 'CV_System_Instructions.md'), P.RULES_FILE)
  put(join(T, 'Company reference.md'), P.COMPANY_REF)
  put(join(T, 'Leads', 'Instructions for Codex.md'), join(P.LEADS_DIR, 'Instructions for Codex.md'))
  put(join(T, 'Leads', 'lead.schema.json'), join(P.LEADS_DIR, 'lead.schema.json'))
  const C = join(APP_ROOT, 'content'); for (const d of ['_applications', '_analyses', '_state', '_shared']) mkdirSync(join(C, d), { recursive: true })
  const st = join(C, '_shared', 'customer-stories.json'); if (!existsSync(st)) writeFileSync(st, '[]\n')
  say('Folders ready. Next: npm run dev, then open http://127.0.0.1:' + (process.env.PORT || 5180))
  return JSON.parse(readFileSync(pf, 'utf8'))
}

if (import.meta.url === `file://${process.argv[1]}`) await setup()
