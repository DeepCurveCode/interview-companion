// «Find evidence» (Claude Code, 28/11/2026, user request): for every gap of a CV check (requirement partly
// covered or missing, blocker not addressed, missing keyword), look in their own material for facts that show it, and
// propose CV wording that shows it through actions ("show, don't tell"), with sources and where it goes.
// Material: CV_System_Instructions §0–4, the current-company reference, the most relevant lines of their past CVs, a few
// customer stories (clients described generically). Engine: claude -p on their subscription.
//   node scripts/cv-check/evidence.mjs <analysis id> <cv pdf name>
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { claudeJSON, modelOf, EFFORT } from '../jd-analyzer/analyze.mjs'
import { CV_DIR, RULES_FILE } from './check.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = resolve(HERE, '..', '..')
const PROMPT = readFileSync(join(HERE, 'evidence-prompt.md'), 'utf8')
const SCHEMA = readFileSync(join(HERE, 'evidence-schema.json'), 'utf8')
import { COMPANY_REF as REF, PREFIX } from '../profile.mjs'
const STORIES = join(APP, 'content', '_shared', 'customer-stories.json')
const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}` } })
const norm = (s) => String(s || '').replace(/[*_`]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()

// Words that show a trait through behaviour, so retrieval finds actions and not adjectives.
const SHOWS = {
  organi: ['cadence', 'rhythm', 'weekly', 'quarterly', 'plan', 'process', 'framework', 'rules', 'structured', 'operating', 'reviews'],
  detail: ['hygiene', 'accurate', 'accuracy', 'review', 'reviewed', 'every', 'checked', 'audit', 'quality', 'inspection', 'numbered'],
  multitask: ['while', 'dual', 'both', 'parallel', 'alongside', 'segments', 'multiple', 'owned', 'also'],
  priorit: ['while', 'dual', 'alongside', 'owned', 'plan', 'cadence'],
  communicat: ['presented', 'speaker', 'explain', 'plain', 'training', 'webinar', 'wrote', 'events', 'lecturer'],
  energ: ['launched', 'built', 'founding', 'scaled', 'zero'],
  customer: ['customer', 'adoption', 'expanded', 'roi', 'success'],
  coach: ['coached', 'coaching', 'framework', 'ramped', 'hired'],
}
const STOP = new Set('with that this have from your they them their will what about into over under more than most must able also very well team year years experience strong proven ability skills'.split(' '))
const tokens = (s) => {
  const w = norm(s).split(/[^a-z0-9]+/).filter((x) => x.length > 3 && !STOP.has(x))
  const extra = Object.entries(SHOWS).filter(([k]) => w.some((x) => x.startsWith(k))).flatMap(([, v]) => v)
  return [...new Set([...w, ...extra])]
}
const score = (text, T) => { const t = norm(text); return T.reduce((n, w) => n + (t.includes(w) ? 1 : 0), 0) }

function pastCvLines(exclude, T, max = 35) {
  const seen = new Set(); const out = []
  readdirSync(CV_DIR).filter((n) => /_CV_.*\.pdf$/i.test(n) && n !== exclude).forEach((n) => {
    let t = ''; try { t = sh('pdftotext', [join(CV_DIR, n), '-']) } catch { return }
    const company = n.replace(new RegExp('^' + PREFIX + '_CV_'), '').replace(/\.pdf$/i, '').split('_')[0]
    t.replace(/\n(?!•)/g, ' ').split('•').slice(1).map((b) => b.replace(/\s+/g, ' ').trim()).filter((b) => b.length > 40).forEach((b) => {
      const k = norm(b).slice(0, 90); if (seen.has(k)) return; seen.add(k)
      out.push({ s: score(b, T), line: `[past CV ${company}] ${b.slice(0, 320)}` })
    })
  })
  return out.filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, max).map((x) => x.line)
}
function stories(T, max = 6) {
  if (!existsSync(STORIES)) return []
  const raw = JSON.parse(readFileSync(STORIES, 'utf8')); const L = Array.isArray(raw) ? raw : raw.stories || raw.deals || []
  return L.map((s) => {
    const text = [s.summary, s.handled, (s.themes || []).join(' '), s.solution].filter(Boolean).join(' ')
    return { s: score(text, T), x: s }
  }).filter((y) => y.s > 1).sort((a, b) => b.s - a.s).slice(0, max).map(({ x }) => {
    // clients described generically: the customer's name (and its first word) is replaced by its alias
    let sum = String(x.summary || '').slice(0, 360)
    const names = [x.customer, String(x.customer || '').split(/\s+/)[0]].filter((n) => n && n.length > 3)
    names.forEach((n) => { sum = sum.split(n).join('the client') })
    return `[story ${x.year || ''} ${x.industry || ''}] ${x.alias || 'a client'} · ${x.size || ''} · ${x.outcome || ''} · their role: ${x.role || ''} — ${sum}`
  })
}
function rulesText() {
  if (!existsSync(RULES_FILE)) return ''
  const md = readFileSync(RULES_FILE, 'utf8'); let keep = false; let code = false; const out = []
  md.split('\n').forEach((l) => { if (/^```/.test(l)) code = !code; const h = !code && l.match(/^## (\d+)\.\s/); if (h) keep = +h[1] <= 4; if (keep) out.push(l) })
  return out.join('\n')
}

export async function findEvidence({ rec, file, check }) {
  const t0 = Date.now()
  const gaps = [
    ...check.coverage.filter((c) => c.status !== 'covered').map((c) => ({ key: c.key, kind: `${c.kind} requirement · ${c.status}`, text: c.text, note: c.note })),
    ...check.blockers.filter((b) => b.status === 'not-addressed').map((b) => ({ key: 'blk:' + b.index, kind: 'blocker · not addressed', text: b.text, note: b.note })),
    ...check.keywords.filter((k) => !k.cv).sort((a, b) => b.jd - a.jd).slice(0, 8).map((k) => ({ key: 'kw:' + k.term, kind: `missing keyword (${k.jd}× in the JD)`, text: k.term, note: '' })),
  ]
  if (!gaps.length) return { version: 1, at: new Date().toISOString(), items: [], engine: null }
  const role = { ...rec.result.analysis.role, ...(rec.edits?.role || {}) }
  const T = tokens(gaps.map((g) => `${g.text} ${g.note}`).join(' '))
  const cv = sh('pdftotext', [join(CV_DIR, file), '-'])
  const companyRef = existsSync(REF) ? readFileSync(REF, 'utf8') : ''
  const past = pastCvLines(file, T); const st = stories(T); const rules = rulesText()
  const position = [`Role: ${role.title} · ${role.company} · level ${role.level} · ${role.location || ''}`, `What they are really hiring for (inference): ${rec.result.analysis.hiringIntent.map((h) => h.text).join(' · ')}`, '', 'Gaps:',
    ...gaps.map((g) => `${g.key} [${g.kind}] ${g.text}${g.note ? ` — check note: ${g.note}` : ''}`)].join('\n')
  const input = `<position>\n${position}\n</position>\n\n<cv>\n${cv}\n</cv>\n\n<rules>\n${rules}\n</rules>\n\n<company_reference>\n${companyRef}\n</company_reference>\n\n<past_cv_lines>\n${past.join('\n')}\n</past_cv_lines>\n\n<stories>\n${st.join('\n')}\n</stories>`
  const r = await claudeJSON(input, { prompt: PROMPT, schema: SCHEMA })
  const material = norm([rules, companyRef, past.join('\n'), st.join('\n'), cv].join('\n'))
  const items = gaps.map((g) => {
    const x = r.structured_output.items.find((i) => i.key === g.key)
    if (!x) return { key: g.key, gap: g.text, kind: g.kind, verdict: 'unanswered', how: '', options: [], question: null }
    return { ...x, gap: g.text, kind: g.kind, options: x.options.map((o) => ({ ...o, sources: o.sources.map((s) => ({ ...s, found: material.includes(norm(s.quote).replace(/^"|"$/g, '').slice(0, 120)) })) })) }
  })
  return {
    version: 1, at: new Date().toISOString(), file,
    engine: { via: 'claude -p (subscription)', model: modelOf(r), effort: EFFORT, durationMs: Date.now() - t0, inputTokens: (r.usage?.input_tokens || 0) + (r.usage?.cache_creation_input_tokens || 0) + (r.usage?.cache_read_input_tokens || 0), outputTokens: r.usage?.output_tokens || 0 },
    material: { pastCvLines: past.length, stories: st.length },
    items,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [id, file] = process.argv.slice(2)
  const dir = join(APP, 'content', '_analyses')
  const rec = JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8'))
  const check = JSON.parse(readFileSync(join(dir, `${id}.cv-check.json`), 'utf8')).checks[file]
  findEvidence({ rec, file, check }).then((res) => { console.log(JSON.stringify(res, null, 2)); console.error(`done in ${(res.engine?.durationMs / 1000).toFixed(1)}s`) }).catch((e) => { console.error('error:', e.message); process.exit(2) })
}
