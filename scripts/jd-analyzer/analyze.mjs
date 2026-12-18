// Job-description analyser (Claude Code, 28/11/2026).
// Segments a pasted JD into role card, responsibilities, must/nice requirements, skills, keywords, blockers and
// inferred hiring intent, with every item tied to a verbatim quote of the JD.
// Engine: headless Claude Code on the user’s Claude subscription (`claude -p --json-schema`): no API key, no extra cost.
// Everything that can be computed is computed here, not by the model: quote positions (found or not) and keyword counts.
//   node scripts/jd-analyzer/analyze.mjs <jd.md|txt> [out.json]      (or JD on stdin with "-")
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const SCHEMA = readFileSync(join(HERE, 'schema.json'), 'utf8')
const PROMPT = readFileSync(join(HERE, 'prompt.md'), 'utf8')
export const MODEL = process.env.JD_MODEL || 'claude-opus-5-5'
export const EFFORT = process.env.JD_EFFORT || 'low'

// Lean headless call: no tools, no MCP servers, no settings/plugins/skills, no saved session, empty working dir.
// Without these flags every call loaded ~330K tokens of connector tools (measured 28/11/2026).
// Exported (28/11/2026) so the CV check (scripts/cv-check) runs the same lean call with its own prompt and schema.
export function claudeJSON(stdin, { prompt, schema }) {
  const args = ['-p', '--output-format', 'json', '--model', MODEL, '--effort', EFFORT, '--tools', '', '--no-session-persistence',
    '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', '', '--disable-slash-commands',
    '--system-prompt', prompt, '--json-schema', JSON.stringify(typeof schema === 'string' ? JSON.parse(schema) : schema)]
  return new Promise((resolve, reject) => {
    const p = spawn(process.env.CLAUDE_BIN || 'claude', args, { cwd: mkdtempSync(join(tmpdir(), 'jd-')), env: process.env })
    let out = '', err = ''
    p.stdout.on('data', (d) => (out += d)); p.stderr.on('data', (d) => (err += d))
    p.on('error', reject)
    p.on('close', (code) => {
      try { const r = JSON.parse(out); if (r.is_error || !r.structured_output) return reject(new Error(r.result || r.subtype || 'no structured output')); resolve(r) }
      catch { reject(new Error(`claude exited ${code}: ${(err || out).slice(0, 400)}`)) }
    })
    p.stdin.end(stdin)
  })
}
const claude = (input) => claudeJSON(`<jd>\n${input}\n</jd>`, { prompt: PROMPT, schema: SCHEMA })
export const modelOf = (r) => Object.entries(r.modelUsage || {}).sort((x, y) => (y[1].outputTokens || 0) - (x[1].outputTokens || 0)).map(([k]) => k)[0] || MODEL

// Find a quote in the JD: exact first, then ignoring case, whitespace, markdown marks and quote/dash styles.
const norm = (s) => s.replace(/[*_`#>]/g, '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase()
function locate(jd, quote) {
  if (!quote) return null
  const i = jd.indexOf(quote)
  if (i >= 0) return { at: i, len: quote.length, match: 'exact' }
  // fuzzy: map the normalised JD back to original offsets
  const map = []; let flat = ''; let prevSpace = false
  for (let k = 0; k < jd.length; k++) {
    let c = jd[k]
    if (/[*_`#>]/.test(c)) continue
    c = c.replace(/[‘’]/, "'").replace(/[“”]/, '"').replace(/[–—]/, '-')
    if (/\s/.test(c)) { if (prevSpace) continue; c = ' '; prevSpace = true } else prevSpace = false
    flat += c.toLowerCase(); map.push(k)
  }
  const q = norm(quote)
  const j = flat.indexOf(q)
  if (j < 0) return null
  return { at: map[j], len: map[j + q.length - 1] - map[j] + 1, match: 'normalised' }
}

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function count(jd, term) {
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${esc(term).replace(/\s+/g, '\\s+')}(?=$|[^\\p{L}\\p{N}])`, 'giu')
  return (jd.match(re) || []).length
}

export async function analyze(jd, { source = null } = {}) {
  const t0 = Date.now()
  const r = await claude(jd)
  const A = r.structured_output
  const missing = []
  const tag = (o, field = 'quote') => { const loc = locate(jd, o[field]); if (loc) o.loc = loc; else missing.push(o[field]); return o }
  A.responsibilities.forEach((o) => tag(o))
  A.requirements.forEach((o) => tag(o))
  ;['hard', 'soft', 'tools'].forEach((k) => A.skills[k].forEach((o) => tag(o)))
  A.blockers.forEach((o) => tag(o))
  A.company.signals.forEach((o) => tag(o))
  A.hiringIntent.forEach((h) => { h.basisLoc = h.basis.map((b) => { const l = locate(jd, b); if (!l) missing.push(b); return l }) })
  A.keywords.forEach((k) => { k.count = [k.term, ...k.variants.filter((v) => v.toLowerCase() !== k.term.toLowerCase())].reduce((n, t) => n + count(jd, t), 0) })
  A.keywords.sort((x, y) => y.count - x.count)
  const quotes = A.responsibilities.length + A.requirements.length + A.blockers.length + A.company.signals.length + ['hard', 'soft', 'tools'].reduce((n, k) => n + A.skills[k].length, 0) + A.hiringIntent.reduce((n, h) => n + h.basis.length, 0)
  return {
    version: 1,
    source,
    analyzedAt: new Date().toISOString(),
    engine: { via: 'claude -p (subscription)', model: Object.entries(r.modelUsage || {}).sort((x, y) => (y[1].outputTokens || 0) - (x[1].outputTokens || 0)).map(([k]) => k)[0] || MODEL, effort: EFFORT, durationMs: Date.now() - t0, inputTokens: (r.usage?.input_tokens || 0) + (r.usage?.cache_creation_input_tokens || 0) + (r.usage?.cache_read_input_tokens || 0), outputTokens: r.usage?.output_tokens || 0 },
    jdChars: jd.length,
    checks: { quotes, quotesFound: quotes - missing.length, quotesMissing: missing },
    analysis: A,
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [src, out] = process.argv.slice(2)
  if (!src) { console.error('usage: analyze.mjs <jd file | -> [out.json]'); process.exit(1) }
  const jd = src === '-' ? readFileSync(0, 'utf8') : readFileSync(src, 'utf8')
  analyze(jd, { source: src === '-' ? 'stdin' : src.split('/').pop() }).then((res) => {
    const s = JSON.stringify(res, null, 2) + '\n'
    if (out) writeFileSync(out, s); else process.stdout.write(s)
    console.error(`done in ${(res.engine.durationMs / 1000).toFixed(1)}s · ${res.engine.model} · quotes ${res.checks.quotesFound}/${res.checks.quotes} found`)
  }).catch((e) => { console.error('error:', e.message); process.exit(2) })
}
