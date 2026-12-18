// Cover letters (Claude Code, 28/11/2026, user request): for every analysed position
//   1. letterPoints  — what the letter must say (why now, their problem, 3 proofs, their difference, the doubt to answer,
//                      the ask, tone, what to avoid, a ready "Why <company>?") from the JD, the company brief, the CV and user rules;
//   2. checkLetter   — a letter PDF in CV & Cover Letter/ against those points (AI) + code checks (one page, length,
//                      §2.4 rules, figures §3/§4, clichés, company and role named, sentences copied from the CV);
//   3. draftLetter / readLetter / buildLetter — write or correct a letter in the app and save .docx + PDF
//                      (the docx library, LibreOffice for the PDF).
// Engine: claude -p on their subscription (same lean call as the JD analyser).
//   node scripts/cover-letter/letter.mjs points <analysis id>
//   node scripts/cover-letter/letter.mjs check <analysis id> <letter pdf name>
import { readFileSync, readdirSync, existsSync, statSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { claudeJSON, modelOf, EFFORT } from '../jd-analyzer/analyze.mjs'
import { CV_DIR, RULES_FILE, sections, lintRules, figures, allowedByNote, count, norm, lineAt } from '../cv-check/check.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))
const APP = resolve(HERE, '..', '..')
import { BRIEFS_DIR as BRIEFS, COMPANY_REF as REF, NAME as ME, PREFIX, VERSIONS } from '../profile.mjs'
const load = (n) => readFileSync(join(HERE, n), 'utf8')
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 20e6, env: { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}` }, ...o })
export const nmz = (x) => String(x || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '')
export const isLetter = (name) => /cover[\s_-]*letter/i.test(name)
const roleOf = (rec) => ({ ...rec.result.analysis.role, ...(rec.edits?.role || {}) })
const engineOf = (r, t0) => ({ via: 'claude -p (subscription)', model: modelOf(r), effort: EFFORT, durationMs: Date.now() - t0, inputTokens: (r.usage?.input_tokens || 0) + (r.usage?.cache_creation_input_tokens || 0) + (r.usage?.cache_read_input_tokens || 0), outputTokens: r.usage?.output_tokens || 0 })

/* ---------- the files of a position */
const pdfs = () => existsSync(CV_DIR) ? readdirSync(CV_DIR).filter((n) => /\.pdf$/i.test(n) && !n.startsWith('.')).map((n) => ({ name: n, modified: statSync(join(CV_DIR, n)).mtime.toISOString() })) : []
const ofCompany = (rec) => { const c = nmz(roleOf(rec).company); return c ? pdfs().filter((f) => nmz(f.name).includes(c)).sort((a, b) => b.modified.localeCompare(a.modified)) : [] }
export const lettersFor = (rec) => ofCompany(rec).filter((f) => isLetter(f.name))
export const cvFor = (rec) => ofCompany(rec).find((f) => /_CV_/i.test(f.name) && !isLetter(f.name)) || null
export function companyBrief(rec) {
  if (!existsSync(BRIEFS)) return null
  const ro = roleOf(rec); const c = nmz(ro.company); const words = String(ro.title || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3)
  const L = readdirSync(BRIEFS).filter((n) => /_brief\.md$/.test(n) && nmz(n).startsWith(c) && !/portfolio/i.test(n))
    .map((n) => ({ n, s: words.filter((w) => nmz(n).includes(w)).length })).sort((a, b) => b.s - a.s)
  return L.length ? L[0].n : null
}
const pdfText = (file) => sh('pdftotext', [join(CV_DIR, file), '-']).replace(/\f/g, '\n')
const ASKED = /(cover letter|covering letter|motivation(al)? letter|letter of motivation|anschreiben|lettera di presentazione|carta de presentaci[oó]n)/i
// LinkedIn's own buttons («Create cover letter»…) are often copied with the JD: they do not mean the letter is asked
export function required(jd) { jd = String(jd || '').replace(/create cover letter|tailor my resume|help me stand out/gi, ' '); const m = jd.match(ASKED); if (!m) return { asked: false, quote: null }; const i = m.index; return { asked: true, quote: String(jd).slice(Math.max(0, i - 80), i + 80).replace(/\s+/g, ' ').trim() } }
function rulesText() {
  if (!existsSync(RULES_FILE)) return { all: '', S: {} }
  const S = sections(readFileSync(RULES_FILE, 'utf8'))
  return { all: ['2', '3', '4', '12'].map((k) => S[k] || '').join('\n'), S }
}
function position(rec) {
  const A = rec.result.analysis; const ro = roleOf(rec); const kinds = rec.edits?.kinds || {}; const pf = rec.edits?.preflight || {}
  return [`Company: ${ro.company} · Role: ${ro.title} · Level: ${ro.level} · Location: ${ro.location || 'not stated'} · ${ro.workMode}`,
    `What they are really hiring for (inference): ${A.hiringIntent.map((h) => h.text).join(' · ')}`, '', 'Must-have requirements:',
    ...A.requirements.map((r, k) => ({ ...r, kind: kinds['req' + k] || r.kind })).filter((r) => r.kind === 'must').map((r) => `- ${r.text}`), '', 'Blockers (with their answer):',
    ...A.blockers.map((b, i) => `- ${b.text}${pf['blk' + i] === 'ok' ? ' — the user meets it' : ''}`)].join('\n')
}

/* ---------- 1. what the letter must say */
export async function letterPoints({ rec }) {
  const t0 = Date.now()
  const cv = cvFor(rec); const bf = companyBrief(rec); const R = rulesText()
  const companyRef = existsSync(REF) ? readFileSync(REF, 'utf8') : ''
  const brief = bf ? readFileSync(join(BRIEFS, bf), 'utf8').slice(0, 40000) : ''
  const cvText = cv ? pdfText(cv.name) : ''
  const jd = rec.jdText || ''
  const input = `<position>\n${position(rec)}\n</position>\n\n<jd>\n${jd}\n</jd>\n\n<company_brief>\n${brief}\n</company_brief>\n\n<cv>\n${cvText}\n</cv>\n\n<rules>\n${R.all}\n</rules>\n\n<company_reference>\n${companyRef}\n</company_reference>`
  const r = await claudeJSON(input, { prompt: load('points-prompt.md'), schema: load('points-schema.json') })
  const P = r.structured_output
  const material = norm([jd, brief, cvText, R.all, companyRef].join('\n').replace(/[*_`]/g, ''))
  const mark = (L) => (L || []).map((s) => ({ ...s, found: material.includes(norm(String(s.quote).replace(/[*_`]/g, '')).replace(/^"|"$/g, '').slice(0, 120)) }))
  const points = { ...P, whyNow: P.whyNow.map((x) => ({ ...x, sources: mark(x.sources) })), proofs: P.proofs.map((x) => ({ ...x, sources: mark(x.sources) })), difference: P.difference.map((x) => ({ ...x, sources: mark(x.sources) })) }
  return { version: 1, at: new Date().toISOString(), required: required(jd), cvFile: cv && cv.name, briefFile: bf, engine: engineOf(r, t0), points }
}
/* the plan as keyed items, for the check and for the copy text */
export function pointItems(points) {
  const P = points || {}
  return [...(P.whyNow || []).map((x, i) => ({ key: 'whyNow' + i, label: 'Why them, now', text: `${x.fact} → ${x.link}` })),
    ...(P.problem ? [{ key: 'problem', label: 'Their problem', text: P.problem }] : []),
    ...(P.proofs || []).map((x, i) => ({ key: 'proof' + i, label: `Proof ${i + 1}`, text: `${x.need}: ${x.proof}` })),
    ...(P.difference || []).map((x, i) => ({ key: 'difference' + i, label: 'Their difference', text: `${x.angle}: ${x.why}` })),
    ...(P.risk ? [{ key: 'risk', label: 'Doubt to answer', text: `${P.risk.doubt} → ${P.risk.answer}` }] : []),
    ...(P.ask ? [{ key: 'ask', label: 'The ask', text: P.ask }] : [])]
}

/* ---------- 2. the check */
const CLICHES = [/I am writing to (apply|express)/i, /\bI am (very )?excited\b/i, /\bpassionate\b/i, /proven track record/i, /\bteam player\b/i, /\bresults[- ]driven\b/i, /\bhard[- ]working\b/i, /\bdynamic\b/i, /\bthank you for (your )?(time and )?consideration\b/i, /\bI believe I (would be|am) a (great|perfect|strong) fit\b/i]
const shingles = (t, n = 8) => { const w = norm(t).replace(/[^a-z0-9%€$ ]/g, ' ').split(/\s+/).filter(Boolean); const S = new Set(); for (let i = 0; i + n <= w.length; i++) S.add(w.slice(i, i + n).join(' ')); return S }
function bodyOf(text) {
  const L = text.split('\n'); const g = L.findIndex((l) => /^\s*dear\b/i.test(l)); const e = L.findIndex((l, i) => i > g && /^(best|kind|warm)?\s*regards,?\s*$|^sincerely,?\s*$|^yours/i.test(l.trim()))
  return g >= 0 ? L.slice(g + 1, e > g ? e : undefined).join('\n').trim() : text
}
export async function checkLetter({ rec, file, points }) {
  const t0 = Date.now(); const pdf = join(CV_DIR, file)
  if (file.includes('/') || !existsSync(pdf)) throw new Error('Letter not found in CV & Cover Letter/')
  const text = pdfText(file); const body = bodyOf(text)
  const pages = +((sh('pdfinfo', [pdf]).match(/Pages:\s+(\d+)/) || [])[1] || 0)
  const ro = roleOf(rec); const R = rulesText()
  const cv = cvFor(rec); const cvText = cv ? pdfText(cv.name) : ''
  // code checks
  const lint = existsSync(RULES_FILE) ? lintRules(R.S['2'] || '').flatMap((L) => [...text.matchAll(L.re)].map((m) => ({ pattern: L.pattern, note: L.note, action: L.action, match: m[0], at: m.index, line: lineAt(text, m.index) }))).filter((x) => allowedByNote(x, text, rec.jdText || '')).map(({ at, ...x }) => x) : []
  const figs = existsSync(RULES_FILE) ? figures('\n\n\n\n\n' + body, (R.S['2'] || '') + (R.S['3'] || '') + (R.S['4'] || '')) : [] // figures() skips 5 header lines: the body has none
  const figs2 = figs.filter((f) => !new RegExp(`(^|[^\\d])${f.value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|-)(days?|minutes?|weeks?)\\b|30-60-90`, 'i').test(f.line)) // a plan's days, a call's minutes
  const cliches = CLICHES.flatMap((re) => { const m = body.match(re); return m ? [{ match: m[0], line: lineAt(body, m.index) }] : [] })
  const cvS = shingles(cvText); const copied = body.split(/(?<=[.!?])\s+/).filter((s) => { const S = shingles(s); return S.size && [...S].some((x) => cvS.has(x)) }).map((s) => s.replace(/\s+/g, ' ').trim())
  const words = (body.match(/\S+/g) || []).length
  const company = count(text, ro.company.replace(/\s*\(.*\)/, '')) > 0
  const title = norm(text).includes(norm(ro.title).replace(/\s*-\s*/g, ' ').split(' ').slice(0, 3).join(' ')) || norm(text.replace(/-/g, ' ')).includes(norm(ro.title.replace(/-/g, ' ')).split(' ').slice(0, 3).join(' '))
  // AI review against the plan
  let ai = null, engine = null
  const items = pointItems(points?.points)
  if (items.length) {
    const input = `<position>\n${position(rec)}\n</position>\n\n<points>\n${items.map((i) => `${i.key} [${i.label}] ${i.text}`).join('\n')}\n</points>\n\n<letter>\n${text}\n</letter>\n\n<cv>\n${cvText}\n</cv>\n\n<rules>\n${R.all}\n</rules>`
    const r = await claudeJSON(input, { prompt: load('check-prompt.md'), schema: load('check-schema.json') })
    ai = r.structured_output; engine = engineOf(r, t0)
    const byKey = Object.fromEntries(ai.points.map((p) => [p.key, p]))
    ai.points = items.map((i) => { const p = byKey[i.key] || { status: 'missing', quote: null }; return { key: i.key, label: i.label, text: i.text, status: p.status, quote: p.quote, found: !!p.quote && norm(text).includes(norm(p.quote)) } })
  }
  return { version: 1, analysisId: rec.id, file, fileModified: statSync(pdf).mtime.toISOString(), checkedAt: new Date().toISOString(), engine,
    pages, words, company, title, lint, figures: figs2, cliches, copied, cvFile: cv && cv.name, summary: ai?.summary || null, points: ai?.points || [], generic: ai?.generic || [], fixes: ai?.fixes || [] }
}

/* ---------- 3. read, draft, build */
function docxParas(file) {
  const xml = sh('unzip', ['-p', file, 'word/document.xml'])
  const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
  return xml.split(/<\/w:p>/).map((p) => dec([...p.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>/g)].map((m) => (m[1] === undefined ? '\t' : m[1])).join('')).trim())
}
/* a letter as parts: header lines (name first), date, subject, greeting, paragraphs, close, name — from its .docx twin, else from the PDF */
export function readLetter(file) {
  const docx = join(CV_DIR, file.replace(/\.pdf$/i, '.docx'))
  const L = existsSync(docx) ? docxParas(docx).filter(Boolean) : pdfText(file).split(/\n\s*\n/).map((x) => x.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
  const g = L.findIndex((l) => /^dear\b/i.test(l)); if (g < 0) throw new Error('Cannot find the greeting ("Dear …") in this letter.')
  const e = L.findIndex((l, i) => i > g && /^(best|kind|warm)?\s*regards,?$|^sincerely,?$|^yours\b/i.test(l))
  const before = L.slice(0, g); const dateIdx = before.findIndex((l) => /^\d{1,2} \w+ \d{4}$|^\w+ \d{1,2}, \d{4}$/.test(l))
  return { header: dateIdx > 0 ? before.slice(0, dateIdx) : before.slice(0, Math.max(1, before.length - 1)), date: dateIdx >= 0 ? before[dateIdx] : '', subject: dateIdx >= 0 ? before.slice(dateIdx + 1).join(' ') : before[before.length - 1] || '',
    greeting: L[g], paragraphs: L.slice(g + 1, e > g ? e : undefined), close: e > g ? L[e] : 'Best regards,', name: e > g ? L[e + 1] || ME : ME }
}
/* header lines for a new letter: the CV's own header (name, place, contacts, links), without its headline */
function headerFromCV(rec) {
  const cv = cvFor(rec); const docx = cv && join(CV_DIR, cv.name.replace(/\.pdf$/i, '.docx'))
  if (docx && existsSync(docx)) { const P = docxParas(docx).filter(Boolean); const end = P.findIndex((l) => /^PROFESSIONAL SUMMARY|^SUMMARY|^PROFILE/i.test(l)); const H = P.slice(0, end > 0 ? end : 5); return [H[0], ...H.slice(2)] }
  const L = lettersFor(rec)[0]; if (L) return readLetter(L.name).header
  throw new Error('No CV or letter to take the header from.')
}
export async function draftLetter({ rec, points, style = 'direct', current = null, instructions = '' }) {
  const t0 = Date.now(); const ro = roleOf(rec); const R = rulesText(); const cv = cvFor(rec)
  const items = pointItems(points?.points); const P = points?.points || {}
  const plan = [...items.map((i) => `${i.label}: ${i.text}`), `Tone: ${P.tone || ''}`, `Avoid: ${(P.avoid || []).join(' · ')}`].join('\n')
  const cur = current ? [current.greeting, ...current.paragraphs, current.close].join('\n\n') : ''
  const input = `<position>\nCompany: ${ro.company} · Role: ${ro.title} · Location: ${ro.location || ''}\n</position>\n\n<points>\n${plan}\n</points>\n\n<cv>\n${cv ? pdfText(cv.name) : ''}\n</cv>\n\n<rules>\n${R.all}\n</rules>\n\n<style>${style}</style>\n\n<current>\n${cur}\n</current>\n\n<instructions>\n${instructions || ''}\n</instructions>`
  const r = await claudeJSON(input, { prompt: load('draft-prompt.md'), schema: load('draft-schema.json') })
  const D = r.structured_output
  return { header: current?.header || headerFromCV(rec), date: today(), subject: current?.subject || D.subject, greeting: D.greeting, paragraphs: D.paragraphs, close: D.close, name: ME, engine: engineOf(r, t0) }
}
const today = () => new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
const camel = (s) => String(s || '').replace(/\([^)]*\)/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')
/* the file name of a new letter: the CV's name with CoverLetter in place of CV, plus the style */
export function letterName(rec, style) {
  const cv = cvFor(rec); const base = cv ? cv.name.replace(/\.pdf$/i, '').replace(/_CV_/, '_CoverLetter_') : `${PREFIX}_CoverLetter_${camel(roleOf(rec).company)}_${camel(roleOf(rec).title)}`
  const first = `${base}_${style === 'formal' ? 'Formal' : 'Direct'}`
  let name = first, k = 2
  while (existsSync(join(CV_DIR, name + '.pdf'))) name = `${first}_v${k++}` // a new letter never replaces one already there
  return name + '.pdf'
}
/* copies the letter as it is now to _versions/<date>_<time>_<name>/: a folder of its own every time (two saves in the same minute once overwrote each other) */
export function keepVersion(base) {
  const n = new Date(); const two = (x) => String(x).padStart(2, '0')
  const stamp = `${n.getFullYear()}${two(n.getMonth() + 1)}${two(n.getDate())}_${two(n.getHours())}${two(n.getMinutes())}${two(n.getSeconds())}`
  let dir = join(CV_DIR, VERSIONS, `${stamp}_${base}`), k = 2
  while (existsSync(dir)) dir = join(CV_DIR, VERSIONS, `${stamp}-${k++}_${base}`)
  mkdirSync(dir, { recursive: true })
  for (const x of ['.pdf', '.docx']) if (existsSync(join(CV_DIR, base + x))) copyFileSync(join(CV_DIR, base + x), join(dir, base + x))
  return dir.split('/').pop()
}
/* .docx + PDF in CV & Cover Letter/ (the previous version is copied to _versions/ first). Layout as Claude Desktop's letters. */
export function buildLetter({ parts, file }) {
  if (!/^[^/]+\.pdf$/i.test(file) || !isLetter(file)) throw new Error(`A cover letter is named ${PREFIX}_CoverLetter_<Company>_<Role>.pdf`)
  const req = createRequire(import.meta.url)
  const { Document, Packer, Paragraph, TextRun, AlignmentType } = req('docx')
  const NAVY = '1F3864', GRAY = '555555', FONT = 'Arial', BODY = 21
  const t = (text, o = {}) => new TextRun({ text, font: FONT, size: BODY, ...o })
  const center = (children, after = 20) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after }, children })
  const SP = { compact: [160, 276], normal: [260, 288], airy: [380, 300] }[parts.spacing] || [160, 276] // their choice: space between paragraphs
  const p = (text, after = SP[0]) => new Paragraph({ spacing: { after, line: SP[1] }, children: [t(text)] })
  const H = parts.header || []
  const children = [
    center([t(H[0] || ME.toUpperCase(), { bold: true, size: 36, color: NAVY })], 40),
    ...H.slice(1).map((l, i, a) => center([t(l, { color: GRAY, size: 20 })], i === a.length - 1 ? 360 : 20)),
    new Paragraph({ spacing: { after: 40 }, children: [t(parts.date || today(), { color: GRAY })] }),
    new Paragraph({ spacing: { after: 280 }, children: [t(parts.subject || '', { bold: true, color: NAVY })] }),
    p(parts.greeting, 200), ...parts.paragraphs.filter((x) => String(x).trim()).map((b) => p(String(b).trim())), p(parts.close || 'Best regards,', 360),
    new Paragraph({ children: [t(parts.name || ME, { bold: true, color: NAVY })] }),
  ]
  const doc = new Document({ creator: ME, title: `${ME} — Cover Letter`, styles: { default: { document: { run: { font: FONT, size: BODY } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 900, bottom: 900, left: 1080, right: 1080 } } }, children }] })
  const base = file.replace(/\.pdf$/i, '')
  // previous version → CV & Cover Letter/_versions/<date>_<name>/
  const prev = ['.pdf', '.docx'].map((x) => join(CV_DIR, base + x)).filter(existsSync)
  if (prev.length) keepVersion(base)
  return Packer.toBuffer(doc).then((buf) => {
    const tmp = join(APP, '.letter-build'); mkdirSync(tmp, { recursive: true })
    writeFileSync(join(tmp, base + '.docx'), buf)
    sh('soffice', ['--headless', '--convert-to', 'pdf', '--outdir', tmp, join(tmp, base + '.docx')], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })
    copyFileSync(join(tmp, base + '.docx'), join(CV_DIR, base + '.docx'))
    copyFileSync(join(tmp, base + '.pdf'), join(CV_DIR, base + '.pdf'))
    const pages = +((sh('pdfinfo', [join(CV_DIR, base + '.pdf')]).match(/Pages:\s+(\d+)/) || [])[1] || 0)
    return { file: base + '.pdf', pages, backup: prev.length > 0 }
  })
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const [cmd, id, file] = process.argv.slice(2)
  const dir = join(APP, 'content', '_analyses')
  const rec = JSON.parse(readFileSync(join(dir, `${id}.json`), 'utf8')); rec.jdText = existsSync(join(dir, `${id}.jd.md`)) ? readFileSync(join(dir, `${id}.jd.md`), 'utf8') : ''
  const lf = join(dir, `${id}.letter.json`); const L = existsSync(lf) ? JSON.parse(readFileSync(lf, 'utf8')) : {}
  const run = cmd === 'points' ? letterPoints({ rec }) : cmd === 'check' ? checkLetter({ rec, file, points: L.points }) : cmd === 'read' ? Promise.resolve(readLetter(file)) : Promise.reject(new Error('usage: letter.mjs points|check|read <analysis id> [file]'))
  run.then((res) => console.log(JSON.stringify(res, null, 2))).catch((e) => { console.error('error:', e.message); process.exit(2) })
}
