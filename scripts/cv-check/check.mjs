// CV adherence check (Claude Code, 28/11/2026): one CV PDF against the Position analysis it was written for.
// - AI (claude -p on the user’s subscription, same lean call as the JD analyser): each must/nice requirement
//   covered / partial / missing, with the CV passage that covers it; each blocker addressed or not.
// - Code, no AI: pages, keyword counts (JD vs CV), the lint rules of CV_System_Instructions.md §2.4,
//   and every figure in the CV that does not appear in §3 (fixed facts) or §4 (current company) of that file.
//   node scripts/cv-check/check.mjs <analysis id> <cv pdf name>      (prints the result)
import { readFileSync, existsSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { claudeJSON, modelOf, MODEL, EFFORT } from '../jd-analyzer/analyze.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = resolve(HERE, '..', '..')
const SCHEMA = readFileSync(join(HERE, 'schema.json'), 'utf8')
const PROMPT = readFileSync(join(HERE, 'prompt.md'), 'utf8')
import { CV_DIR, RULES_FILE, APP_ROOT } from '../profile.mjs'
export { CV_DIR, RULES_FILE }

const sh = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}` } })
export const norm = (s) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/* The instructions file, by "## N." section; code blocks are skipped when looking for headings (the brief template has its own). */
export function sections(md) {
  const out = {}; let cur = null; let code = false
  md.split('\n').forEach((l) => {
    if (/^```/.test(l)) code = !code
    const h = !code && l.match(/^## (\d+)\.\s/)
    if (h) { cur = h[1]; out[cur] = '' }
    if (cur) out[cur] += l + '\n'
  })
  return out
}
export function lintRules(sec2) {
  const m = sec2.match(/### 2\.4[\s\S]*?```\n([\s\S]*?)```/)
  if (!m) return []
  return m[1].split('\n').filter((l) => l.includes('→')).map((l) => {
    const [left, action] = l.split('→').map((s) => s.trim())
    const pat = left.replace(/\s{2,}\(.*\)\s*$/, '').trim()
    const note = (left.match(/\s{2,}\((.*)\)\s*$/) || [])[1] || ''
    let re
    try {
      if (/^\[[^\]]* [^\]]*\]$/.test(pat)) re = new RegExp(esc(pat), 'g') // "[TO CONFIRM]" is literal text
      else re = new RegExp(pat, /[A-Z]/.test(pat.replace(/\\[a-zA-Z]/g, '')) ? 'g' : 'gi')
    } catch { return null }
    return { pattern: pat, note, action, re }
  }).filter(Boolean)
}
// figures: percentages, money, and numbers of 10 or more that are not years; header lines (contacts) are skipped
const FIG = /(?<![\p{L}\d.,/])[~≈]?[€$£]?\d{1,3}(?:[,.]\d{3})*(?:\.\d+)?(?:\s?(?:%|[KkMm]\b|\+))?/gu
const core = (t) => t.replace(/[~≈€$£+%\s]/g, '').replace(/[KkMm]$/, '').replace(/,(?=\d{3})/g, '')
export function figures(text, allowedText) {
  const allowed = new Set([...allowedText.matchAll(FIG)].map((m) => core(m[0])))
  const out = []
  text.split('\n').slice(5).forEach((line) => {
    for (const m of line.matchAll(FIG)) {
      const t = m[0].trim(); const c = core(t); const n = parseFloat(c)
      const strong = /[%€$£KkMm+]/.test(t)
      if (!strong && (n < 10 || (n >= 1990 && n <= 2035))) continue
      if (!allowed.has(c)) out.push({ value: t, line: line.trim() })
    }
  })
  return out
}
export const lineAt = (t, i) => t.slice(t.lastIndexOf('\n', i - 1) + 1, (t.indexOf('\n', i) + 1 || t.length + 1) - 1).trim()
// CV section of a position: the last all-capitals heading line before it (PROFESSIONAL SUMMARY, EDUCATION & CERTIFICATIONS…)
const sectionAt = (t, i) => (t.slice(0, i).split('\n').reverse().find((l) => /^[A-Z][A-Z &]{4,}$/.test(l.trim())) || '').trim()
// The notes of the §2.4 rules, applied: "(outside Education)", "(near "Acme")", "keep only if the JD targets that segment"
export function allowedByNote(x, text, jd) {
  const out = x.note.match(/outside (\w+)/i); if (out && new RegExp(out[1], 'i').test(sectionAt(text, x.at))) return false
  const near = x.note.match(/near "([^"]+)"/i); if (near) { const L = text.split('\n'); const n = text.slice(0, x.at).split('\n').length - 1; if (!L.slice(Math.max(0, n - 1), n + 2).join(' ').includes(near[1])) return false }
  if (/only if the JD/i.test(x.action) && jd && new RegExp(esc(x.match), 'i').test(jd)) return false
  return true
}
export function count(text, term) {
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc(term).replace(/\s+/g, '\\s+')}(?=$|[^\\p{L}\\p{N}])`, 'giu')
  return (text.match(re) || []).length
}
function find(text, quote) {
  if (!quote) return false
  return norm(text).includes(norm(quote))
}

export async function checkCV({ rec, file }) {
  const t0 = Date.now()
  const pdf = join(CV_DIR, file)
  if (file.includes('/') || !existsSync(pdf)) throw new Error('CV file not found in CV & Cover Letter/')
  const text = sh('pdftotext', [pdf, '-']).replace(/\f/g, '\n')
  const pages = +((sh('pdfinfo', [pdf]).match(/Pages:\s+(\d+)/) || [])[1] || 0)
  const A = rec.result.analysis
  const role = { ...A.role, ...(rec.edits?.role || {}) }
  const kinds = rec.edits?.kinds || {}
  const reqs = A.requirements.map((r, k) => ({ key: 'req' + k, kind: kinds['req' + k] || r.kind, text: r.text, quote: r.quote, category: r.category }))
  reqs.sort((x, y) => (x.kind === y.kind ? 0 : x.kind === 'must' ? -1 : 1))
  const position = [`Role: ${role.title} · ${role.company} · level ${role.level} · ${role.location || 'location not stated'} · ${role.workMode}`, '', 'Requirements:',
    ...reqs.map((r) => `${r.key} [${r.kind}, ${r.category}] ${r.text} — JD: "${r.quote}"`), '', 'Blockers:',
    ...A.blockers.map((b, i) => `${i} [${b.kind}] ${b.text} — JD: "${b.quote}"`)].join('\n')
  const r = await claudeJSON(`<position>\n${position}\n</position>\n\n<cv>\n${text}\n</cv>`, { prompt: PROMPT, schema: SCHEMA })
  const C = r.structured_output
  const byKey = Object.fromEntries(C.requirements.map((x) => [x.key, x]))
  const coverage = reqs.map((q) => { const x = byKey[q.key] || { status: 'unchecked', cvQuote: null, note: 'The engine returned no answer for this one: check again.' }; return { key: q.key, kind: q.kind, text: q.text, status: x.status, cvQuote: x.cvQuote, found: find(text, x.cvQuote), note: x.note } })
  const blockers = A.blockers.map((b, i) => { const x = C.blockers.find((y) => y.index === i) || { status: 'unchecked', cvQuote: null, note: 'The engine returned no answer for this one: check again.' }; return { index: i, kind: b.kind, text: b.text, status: x.status, cvQuote: x.cvQuote, found: find(text, x.cvQuote), note: x.note } })
  const kw = A.keywords.map((k) => ({ term: k.term, group: k.group, jd: k.count, cv: [k.term, ...(k.variants || []).filter((v) => v.toLowerCase() !== k.term.toLowerCase())].reduce((n, t) => n + count(text, t), 0) }))
  let lint = [], figs = [], rulesVersion = null
  if (existsSync(RULES_FILE)) {
    const md = readFileSync(RULES_FILE, 'utf8'); const S = sections(md)
    rulesVersion = (md.match(/\*\*Version:\*\*\s*([^\n*]+)/) || [])[1]?.trim() || null
    lint = lintRules(S['2'] || '').flatMap((L) => [...text.matchAll(L.re)].map((m) => ({ pattern: L.pattern, note: L.note, action: L.action, match: m[0], at: m.index, line: lineAt(text, m.index) })))
      .filter((x) => allowedByNote(x, text, rec.jdText || '')).map(({ at, ...x }) => x)
    figs = figures(text, (S['2'] || '') + (S['3'] || '') + (S['4'] || ''))
  }
  const st = statSync(pdf)
  return {
    version: 1, analysisId: rec.id, file, fileModified: st.mtime.toISOString(), checkedAt: new Date().toISOString(),
    engine: { via: 'claude -p (subscription)', model: modelOf(r), effort: EFFORT, durationMs: Date.now() - t0, inputTokens: (r.usage?.input_tokens || 0) + (r.usage?.cache_creation_input_tokens || 0) + (r.usage?.cache_read_input_tokens || 0), outputTokens: r.usage?.output_tokens || 0 },
    rulesFile: RULES_FILE.replace(APP_ROOT + '/', ''), rulesVersion,
    pages, words: (text.match(/\S+/g) || []).length,
    summary: C.summary, coverage, blockers, keywords: kw, lint, figures: figs,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [id, file] = process.argv.slice(2)
  if (!id || !file) { console.error('usage: check.mjs <analysis id> <cv pdf name>'); process.exit(1) }
  const dir = join(APP, 'content', '_analyses')
  const rec = JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')); rec.jdText = readFileSync(join(dir, `${id}.jd.md`), 'utf8')
  checkCV({ rec, file }).then((res) => { console.log(JSON.stringify(res, null, 2)); console.error(`done in ${(res.engine.durationMs / 1000).toFixed(1)}s · ${res.engine.model}`) }).catch((e) => { console.error('error:', e.message); process.exit(2) })
}
