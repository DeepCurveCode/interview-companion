// Dev-server API for the Job search pages. It runs only with `npm run dev`:
//   GET  /api/applications             every content/_applications/<id>.json, with <id>.jd.md as `jd`
//   GET  /api/cv-files                 the files in the CV folder (profile.json → folders.cvs)
//   GET  /cv-files/<name>              opens or downloads one of those files
//   POST /api/applications/<id>        merges a JSON patch into content/_applications/<id>.json
//   POST /api/interviews               creates an interview pack from content/_template
//   GET  /api/companion                everything the redesigned app needs (applications, packs, questions, stories, state)
//   POST /api/state/<key>              writes content/_state/<key>.json (study, ticks, shortlist, storyNotes, debriefs, apt, sims, goal, eligibility)
//   POST /api/jd/analyze               {text} → Position analysis (scripts/jd-analyzer, claude -p on their subscription)  (28/11/2026)
//   GET  /api/analyses                 every content/_analyses/<id>.json, newest first, with <id>.jd.md as `jdText`
//   POST /api/analyses/<id>            writes one analysed position (record → .json, jdText → .jd.md)
//   POST /api/applications/from-analysis   creates (or updates) the application of an analysed position: To send / archived
//   /api/recordings…                   record an interview, transcript on this computer, analysis (scripts/recordings, 20/12/2026)
// Applications live in files, not in the browser, so Claude Code and the page read the same data.
import * as PROFILE from './scripts/profile.mjs'
import { cpSync, createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, watch, writeFileSync } from 'node:fs'
import { dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { execFileSync } from 'node:child_process'

// The analyser spawns `claude`: under launchd the nvm bin folder (next to node) holds it.
if (!process.env.CLAUDE_BIN && existsSync(join(dirname(process.execPath), 'claude'))) process.env.CLAUDE_BIN = join(dirname(process.execPath), 'claude')

const TYPES = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
}

const readBody = (req) =>
  new Promise((ok, fail) => {
    let data = ''
    req.on('data', (c) => (data += c))
    req.on('end', () => {
      try {
        ok(data ? JSON.parse(data) : {})
      } catch (e) {
        fail(e)
      }
    })
  })

const send = (res, code, body) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}

const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export default function jobSearchApi() {
  return {
    name: 'job-search-api',
    configureServer(server) {
      const root = server.config.root
      const P = PROFILE
      const cvDir = P.CV_DIR
      const appDir = join(root, 'content', '_applications')
      const contentDir = join(root, 'content')
      const stateDir = join(contentDir, '_state')

      // ---- Automatic CV check (28/11/2026, user request): when a CV PDF appears or changes in CV & Cover Letter/, it is checked
      // against the Position analysis of the same company (name in the file, spaces/case/punctuation ignored). Only the PDF:
      // the .docx twin and cover letters are ignored. Once per version of the file (its modified time); results as for the button.
      const anDirAuto = join(contentDir, '_analyses')
      const nmz = (x) => String(x || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]/g, '')
      const waitFor = new Map(), running = new Set()
      const autoCheck = async (name) => {
        if (/cover[\s_-]*letter/i.test(name)) return autoLetter(name)
        if (!/\.pdf$/i.test(name) || !/_CV_/i.test(name) || name.includes('/')) return
        const pdf = join(cvDir, name)
        if (!existsSync(pdf) || !existsSync(anDirAuto)) return
        const mtime = statSync(pdf).mtime.toISOString()
        const f = nmz(name)
        const recs = readdirSync(anDirAuto).filter((n) => n.endsWith('.json') && !/\.(cv-check|letter)\.json$/.test(n))
          .map((n) => { try { return JSON.parse(readFileSync(join(anDirAuto, n), 'utf8')) } catch { return null } })
          .filter((r) => r && r.status !== 'archived' && r.result && r.result.analysis)
          .map((r) => { const ro = { ...r.result.analysis.role, ...((r.edits && r.edits.role) || {}) }; const words = String(ro.title || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3); return { r, co: nmz(ro.company), score: words.filter((w) => f.includes(w)).length } })
          .filter((x) => x.co && f.includes(x.co))
          .sort((a, b) => b.score - a.score || String(b.r.savedAt).localeCompare(String(a.r.savedAt)))
        if (!recs.length) return
        const rec = recs[0].r
        const ck = join(anDirAuto, `${rec.id}.cv-check.json`)
        const read = () => { try { return existsSync(ck) ? JSON.parse(readFileSync(ck, 'utf8')) : { checks: {} } } catch { return { checks: {} } } }
        if (read().checks?.[name]?.fileModified === mtime) return // this version is already checked
        const key = `${rec.id}|${name}`
        if (running.has(key)) return
        running.add(key)
        try {
          const jdf = join(anDirAuto, `${rec.id}.jd.md`)
          rec.jdText = existsSync(jdf) ? readFileSync(jdf, 'utf8') : ''
          const { checkCV } = await import(pathToFileURL(join(root, 'scripts', 'cv-check', 'check.mjs')).href)
          const result = { ...(await checkCV({ rec, file: name })), auto: true }
          const all = read()
          all.checks = { ...(all.checks || {}), [name]: result }
          writeFileSync(ck, JSON.stringify(all, null, 2) + '\n')
          console.log(`[cv-check] automatic: ${name} → ${rec.id} (${Math.round(result.engine.durationMs / 1000)} s)`)
          ensurePoints(rec).catch(() => {}) // the points of the cover letter, once per position
        } catch (e) {
          console.log(`[cv-check] automatic check failed for ${name}: ${e.message}`)
        } finally {
          running.delete(key)
        }
      }
      // ---- Cover letters (28/11/2026, user request): content/_analyses/<id>.letter.json = { points, checks{<pdf>}, choice, asked }.
      // The points (what the letter must say) are made once per position, after its first CV check; every new or changed letter PDF
      // of that company is checked against them. Same matching as for CVs.
      const readLetterFile = (id) => { const f = join(anDirAuto, `${id}.letter.json`); try { return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : { checks: {} } } catch { return { checks: {} } } }
      const writeLetterFile = (id, patch) => { const cur = readLetterFile(id); const next = { ...cur, ...patch(cur) }; writeFileSync(join(anDirAuto, `${id}.letter.json`), JSON.stringify(next, null, 2) + '\n'); return next }
      const recFor = (name) => {
        if (!existsSync(anDirAuto)) return null
        const f = nmz(name)
        const L = readdirSync(anDirAuto).filter((n) => n.endsWith('.json') && !/\.(cv-check|letter)\.json$/.test(n))
          .map((n) => { try { return JSON.parse(readFileSync(join(anDirAuto, n), 'utf8')) } catch { return null } })
          .filter((r) => r && r.status !== 'archived' && r.result && r.result.analysis)
          .map((r) => { const ro = { ...r.result.analysis.role, ...((r.edits && r.edits.role) || {}) }; const words = String(ro.title || '').toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3); return { r, co: nmz(ro.company), score: words.filter((w) => f.includes(w)).length } })
          .filter((x) => x.co && f.includes(x.co)).sort((a, b) => b.score - a.score || String(b.r.savedAt).localeCompare(String(a.r.savedAt)))
        if (!L.length) return null
        const rec = L[0].r; const jdf = join(anDirAuto, `${rec.id}.jd.md`); rec.jdText = existsSync(jdf) ? readFileSync(jdf, 'utf8') : ''
        return rec
      }
      const letterMod = () => import(pathToFileURL(join(root, 'scripts', 'cover-letter', 'letter.mjs')).href)
      const pointsRunning = new Map()
      const ensurePoints = (rec, force = false) => {
        if (!force && readLetterFile(rec.id).points) return Promise.resolve(readLetterFile(rec.id).points)
        if (pointsRunning.has(rec.id)) return pointsRunning.get(rec.id)
        const job = (async () => {
          const { letterPoints } = await letterMod()
          const pts = await letterPoints({ rec })
          writeLetterFile(rec.id, () => ({ points: pts }))
          console.log(`[letter] points: ${rec.id} (${Math.round(pts.engine.durationMs / 1000)} s)`)
          return pts
        })().finally(() => pointsRunning.delete(rec.id))
        pointsRunning.set(rec.id, job)
        return job
      }
      const autoLetter = async (name) => {
        if (!/\.pdf$/i.test(name) || name.includes('/')) return
        const pdf = join(cvDir, name); if (!existsSync(pdf)) return
        const rec = recFor(name); if (!rec) return
        const mtime = statSync(pdf).mtime.toISOString()
        if (readLetterFile(rec.id).checks?.[name]?.fileModified === mtime) return
        const key = `L|${rec.id}|${name}`; if (running.has(key)) return
        running.add(key)
        try {
          const points = await ensurePoints(rec)
          const { checkLetter } = await letterMod()
          const result = { ...(await checkLetter({ rec, file: name, points })), auto: true }
          writeLetterFile(rec.id, (cur) => ({ checks: { ...(cur.checks || {}), [name]: result } }))
          console.log(`[letter] automatic check: ${name} → ${rec.id} (${Math.round((result.engine?.durationMs || 0) / 1000)} s)`)
        } catch (e) {
          console.log(`[letter] automatic check failed for ${name}: ${e.message}`)
        } finally { running.delete(key) }
      }
      server.__letters = { readLetterFile, writeLetterFile, ensurePoints, letterMod }
      try {
        // wait 5 s after the last change, so Claude Desktop has finished writing the file
        watch(cvDir, (ev, n) => { if (!n) return; const name = String(n); clearTimeout(waitFor.get(name)); waitFor.set(name, setTimeout(() => { waitFor.delete(name); autoCheck(name).catch(() => {}) }, 5000)) })
      } catch (e) {
        console.log(`[cv-check] cannot watch the CV folder: ${e.message}`)
      }

      let recApi = null, voiceApi = null, coachApi = null
      server.middlewares.use(async (req, res, next) => {
        const url = decodeURIComponent((req.url || '').split('?')[0])
        try {
          // Answer coach, to practise (20/12/2026): scripts/coach/coach.mjs
          if (url === '/api/coach' || url === '/api/coach/hear') {
            coachApi = coachApi || (await import(pathToFileURL(join(root, 'scripts', 'coach', 'coach.mjs')).href)).default({ root })
            return await coachApi(req, res)
          }
          // Natural voice for «Listen» (20/12/2026): scripts/voice/voice.mjs
          if (url === '/api/voice') {
            voiceApi = voiceApi || (await import(pathToFileURL(join(root, 'scripts', 'voice', 'voice.mjs')).href)).default({ root, send, readBody })
            return await voiceApi(req, res, req.url)
          }
          // Interview recordings (20/12/2026): scripts/recordings/recordings.mjs
          if (url === '/api/recordings' || url.startsWith('/api/recordings/')) {
            if (!recApi) { const [{ default: recordings }, { ring }] = await Promise.all(['recordings/recordings.mjs', 'leads/leads.mjs'].map((f) => import(pathToFileURL(join(root, 'scripts', f)).href))); recApi = recordings({ root, send, readBody, ring }) }
            return await recApi(req, res, req.url)
          }
          if (req.method === 'GET' && url === '/api/applications') {
            const list = readdirSync(appDir)
              .filter((n) => n.endsWith('.json'))
              .map((n) => {
                const app = JSON.parse(readFileSync(join(appDir, n), 'utf8'))
                const jd = join(appDir, n.replace(/\.json$/, '.jd.md'))
                return { ...app, jd: existsSync(jd) ? readFileSync(jd, 'utf8') : '' }
              })
            return send(res, 200, list)
          }

          if (req.method === 'GET' && url === '/api/cv-files') {
            const files = readdirSync(cvDir)
              .filter((n) => !n.startsWith('~$') && !n.startsWith('.'))
              .map((name) => {
                const st = statSync(join(cvDir, name))
                return { name, size: st.size, modified: st.mtime.toISOString() }
              })
              .filter((f) => f.size > 0)
            return send(res, 200, files)
          }

          // Highlights on the CV page (28/11/2026, user request): word boxes of a PDF (pdftotext -bbox-layout) and each page as PNG
          // (pdftoppm), cached in .cv-render/ per file version. The page draws the passages that cover each requirement on top.
          if (req.method === 'GET' && (url === '/api/pdf-layout' || url === '/api/pdf-page')) {
            const q = new URLSearchParams((req.url || '').split('?')[1] || '')
            const name = q.get('file') || ''
            if (!/\.pdf$/i.test(name) || name.includes('/') || name.includes('..') || !existsSync(join(cvDir, name))) return send(res, 404, { error: 'not found' })
            const pdf = join(cvDir, name); const mt = statSync(pdf).mtimeMs.toFixed(0)
            const cache = join(root, '.cv-render'); mkdirSync(cache, { recursive: true })
            const key = join(cache, name.replace(/\.pdf$/i, '') + '-' + mt)
            const env = { ...process.env, PATH: `/opt/homebrew/bin:/usr/local/bin:${process.env.PATH || ''}` }
            if (url === '/api/pdf-layout') {
              if (!existsSync(key + '.json')) {
                const x = execFileSync('pdftotext', ['-bbox-layout', pdf, '-'], { encoding: 'utf8', env, maxBuffer: 30e6 })
                const dec = (t) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&amp;/g, '&')
                const pages = x.split('<page ').slice(1).map((pg) => {
                  const w = +(pg.match(/width="([\d.]+)"/) || [])[1]; const h = +(pg.match(/height="([\d.]+)"/) || [])[1]
                  const words = [...pg.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)].map((m) => [+(+m[1]).toFixed(1), +(+m[2]).toFixed(1), +(+m[3]).toFixed(1), +(+m[4]).toFixed(1), dec(m[5])])
                  return { w, h, words }
                })
                writeFileSync(key + '.json', JSON.stringify({ file: name, pages }))
              }
              res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store')
              return res.end(readFileSync(key + '.json'))
            }
            const p = Math.max(1, Math.min(20, parseInt(q.get('p') || '1', 10) || 1))
            const png = `${key}-p${p}`
            if (!existsSync(png + '.png')) execFileSync('pdftoppm', ['-r', '130', '-f', String(p), '-l', String(p), '-png', '-singlefile', pdf, png], { env })
            res.setHeader('Content-Type', 'image/png'); res.setHeader('Cache-Control', 'private, max-age=86400')
            return res.end(readFileSync(png + '.png'))
          }
          if (req.method === 'GET' && url.startsWith('/cv-files/')) {
            const name = url.slice('/cv-files/'.length)
            const file = join(cvDir, name)
            const okName = !name.includes('..') && (!name.includes('/') || /^_versioni\/[^/]+\/[^/]+$/.test(name)) // a saved version can be opened too (28/11)
            if (!okName || !existsSync(file)) return send(res, 404, { error: 'not found' })
            res.setHeader('Content-Type', TYPES[extname(name).toLowerCase()] || 'application/octet-stream')
            if (extname(name).toLowerCase() === '.docx') res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(name.split('/').pop())}"`)
            return createReadStream(file).pipe(res)
          }

          // Everything the redesigned app (index.html + app/js) needs, in one call.
          if (req.method === 'GET' && url === '/api/companion') {
            const applications = readdirSync(appDir)
              .filter((n) => n.endsWith('.json'))
              .map((n) => {
                const app = JSON.parse(readFileSync(join(appDir, n), 'utf8'))
                const jd = join(appDir, n.replace(/\.json$/, '.jd.md'))
                return { ...app, jd: existsSync(jd) ? readFileSync(jd, 'utf8') : '' }
              })
            const packs = readdirSync(contentDir).filter(
              (n) => !n.startsWith('_') && !n.startsWith('.') && existsSync(join(contentDir, n, 'interview.json')),
            )
            const interviews = packs
              .map((n) => ({ id: n, ...JSON.parse(readFileSync(join(contentDir, n, 'interview.json'), 'utf8')) }))
              .sort((a, b) => (b.order || 0) - (a.order || 0))
            const questions = Object.fromEntries(
              packs.map((n) => {
                const qd = join(contentDir, n, 'questions')
                const files = existsSync(qd) ? readdirSync(qd).filter((f) => f.endsWith('.md')).sort() : []
                return [n, files.map((f) => readFileSync(join(qd, f), 'utf8'))]
              }),
            )
            const raw = JSON.parse(readFileSync(join(contentDir, '_shared', 'customer-stories.json'), 'utf8'))
            const stories = Array.isArray(raw) ? raw : raw.stories || raw.deals || []
            const state = {}
            if (existsSync(stateDir))
              readdirSync(stateDir)
                .filter((n) => n.endsWith('.json'))
                .forEach((n) => {
                  try {
                    state[n.slice(0, -5)] = JSON.parse(readFileSync(join(stateDir, n), 'utf8'))
                  } catch {
                    /* a broken state file is ignored, the browser copy stays */
                  }
                })
            const cvFiles = readdirSync(cvDir)
              .filter((n) => !n.startsWith('~$') && !n.startsWith('.'))
              .map((name) => {
                const st = statSync(join(cvDir, name))
                return { name, size: st.size, modified: st.mtime.toISOString() }
              })
              .filter((f) => f.size > 0)
            return send(res, 200, { applications, interviews, questions, stories, state, cvFiles, profile: P.profile })
          }

          const sk = url.match(/^\/api\/state\/(study|ticks|shortlist|storyNotes|debriefs|apt|sims|goal|eligibility)$/)
          if (req.method === 'POST' && sk) {
            const body = await readBody(req)
            mkdirSync(stateDir, { recursive: true })
            writeFileSync(join(stateDir, `${sk[1]}.json`), JSON.stringify(body, null, 2) + '\n')
            return send(res, 200, { ok: true })
          }

          // ---- CV creation · Position analysis (Claude Design handoff of 28/11/2026, wired by Claude Code) ----
          // The engine: headless Claude Code on the user’s Claude subscription (no API key). ~20–25 s per job description.
          if (req.method === 'POST' && url === '/api/jd/analyze') {
            const { text } = await readBody(req)
            if (typeof text !== 'string' || (text.match(/\S+/g) || []).length < 30) return send(res, 400, { error: 'The text is too short to be a job description.' })
            if (text.length > 60000) return send(res, 413, { error: 'The text is too long (over 60,000 characters). Paste only the job description.' })
            const { analyze } = await import(pathToFileURL(join(root, 'scripts', 'jd-analyzer', 'analyze.mjs')).href)
            try {
              // the text is passed as it arrived: every quote offset (loc.at / loc.len) refers to exactly this string
              return send(res, 200, await analyze(text, { source: 'pasted in the app' }))
            } catch (e) {
              return send(res, 502, { error: `The engine did not answer: ${String(e.message || e).slice(0, 300)}` })
            }
          }

          // Analysed positions: content/_analyses/<id>.json (status, edits, appId, the engine result) + <id>.jd.md (the text the offsets refer to)
          const anDir = join(contentDir, '_analyses')
          if (req.method === 'GET' && url === '/api/analyses') {
            const list = existsSync(anDir)
              ? readdirSync(anDir)
                  .filter((n) => n.endsWith('.json') && !/\.(cv-check|letter)\.json$/.test(n))
                  .map((n) => {
                    const rec = JSON.parse(readFileSync(join(anDir, n), 'utf8'))
                    const jd = join(anDir, n.replace(/\.json$/, '.jd.md'))
                    const ck = join(anDir, n.replace(/\.json$/, '.cv-check.json'))
                    let cvChecks = {}
                    try { if (existsSync(ck)) cvChecks = JSON.parse(readFileSync(ck, 'utf8')).checks || {} } catch { /* a broken check file is ignored */ }
                    const lf = join(anDir, n.replace(/\.json$/, '.letter.json'))
                    let letter = null
                    try { if (existsSync(lf)) letter = JSON.parse(readFileSync(lf, 'utf8')) } catch { /* a broken letter file is ignored */ }
                    return { ...rec, jdText: existsSync(jd) ? readFileSync(jd, 'utf8') : rec.jdText || '', cvChecks, letter }
                  })
                  .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
              : []
            return send(res, 200, list)
          }
          const an = url.match(/^\/api\/analyses\/([a-z0-9-]+)$/)
          if (req.method === 'POST' && an) {
            const { jdText, cvChecks, letter, ...rec } = await readBody(req) // cvChecks and letter live in their own files (below)
            if (!rec.result || !rec.result.analysis) return send(res, 400, { error: 'not an analysed position' })
            mkdirSync(anDir, { recursive: true })
            if (typeof jdText === 'string' && jdText) writeFileSync(join(anDir, `${an[1]}.jd.md`), jdText)
            const next = { ...rec, id: an[1] }
            writeFileSync(join(anDir, `${an[1]}.json`), JSON.stringify(next, null, 2) + '\n')
            return send(res, 200, { ...next, jdText })
          }

          // CV adherence check (28/11/2026): one CV PDF of CV & Cover Letter/ against its Position analysis
          // (scripts/cv-check, claude -p on their subscription + code checks). Saved in content/_analyses/<id>.cv-check.json, one entry per file.
          if (req.method === 'POST' && url === '/api/cv-check') {
            const { analysisId, file } = await readBody(req)
            if (!/^[a-z0-9-]+$/.test(analysisId || '') || !existsSync(join(anDir, `${analysisId}.json`))) return send(res, 404, { error: 'Position analysis not found' })
            if (typeof file !== 'string' || !/\.pdf$/i.test(file) || file.includes('/') || file.includes('..')) return send(res, 400, { error: 'Choose a PDF from CV & Cover Letter/' })
            const rec = JSON.parse(readFileSync(join(anDir, `${analysisId}.json`), 'utf8'))
            const jdf = join(anDir, `${analysisId}.jd.md`)
            rec.jdText = existsSync(jdf) ? readFileSync(jdf, 'utf8') : ''
            const { checkCV } = await import(pathToFileURL(join(root, 'scripts', 'cv-check', 'check.mjs')).href)
            let result
            try { result = await checkCV({ rec, file }) } catch (e) { return send(res, 502, { error: `The check did not run: ${String(e.message || e).slice(0, 300)}` }) }
            const ck = join(anDir, `${analysisId}.cv-check.json`)
            let all = { checks: {} }
            try { if (existsSync(ck)) all = JSON.parse(readFileSync(ck, 'utf8')) } catch { /* rewritten below */ }
            all.checks = { ...(all.checks || {}), [file]: result }
            writeFileSync(ck, JSON.stringify(all, null, 2) + '\n')
            return send(res, 200, result)
          }

          // «Find evidence» (28/11/2026): for the gaps of the last check of a CV, facts from their own material that show them.
          if (req.method === 'POST' && url === '/api/cv-evidence') {
            const { analysisId, file } = await readBody(req)
            if (!/^[a-z0-9-]+$/.test(analysisId || '') || !existsSync(join(anDir, `${analysisId}.json`))) return send(res, 404, { error: 'Position analysis not found' })
            const ck = join(anDir, `${analysisId}.cv-check.json`)
            let all = { checks: {} }
            try { if (existsSync(ck)) all = JSON.parse(readFileSync(ck, 'utf8')) } catch { /* handled below */ }
            const check = all.checks && all.checks[file]
            if (!check) return send(res, 400, { error: 'Check this CV first.' })
            const rec = JSON.parse(readFileSync(join(anDir, `${analysisId}.json`), 'utf8'))
            const { findEvidence } = await import(pathToFileURL(join(root, 'scripts', 'cv-check', 'evidence.mjs')).href)
            let evidence
            try { evidence = await findEvidence({ rec, file, check }) } catch (e) { return send(res, 502, { error: `The search did not run: ${String(e.message || e).slice(0, 300)}` }) }
            evidence.forCheck = check.checkedAt
            try { all = JSON.parse(readFileSync(ck, 'utf8')) } catch { /* keep what we read */ }
            if (all.checks[file]) all.checks[file].evidence = evidence
            writeFileSync(ck, JSON.stringify(all, null, 2) + '\n')
            return send(res, 200, evidence)
          }

          // «To fix» (28/11/2026): their choices for the gaps of a CV (option chosen, final text the user may rewrite, left out).
          // Saved with the check; Claude Code applies them when the user asks («apply the fixes for <company>»), or the user copies them to Claude Desktop.
          if (req.method === 'POST' && url === '/api/cv-fixes') {
            const { analysisId, file, fixes } = await readBody(req)
            if (!/^[a-z0-9-]+$/.test(analysisId || '')) return send(res, 404, { error: 'Position analysis not found' })
            const ck = join(anDir, `${analysisId}.cv-check.json`)
            if (!existsSync(ck)) return send(res, 400, { error: 'Check this CV first.' })
            const all = JSON.parse(readFileSync(ck, 'utf8'))
            if (!all.checks || !all.checks[file]) return send(res, 400, { error: 'Check this CV first.' })
            all.checks[file].fixes = { ...(fixes || {}), savedAt: new Date().toISOString() }
            writeFileSync(ck, JSON.stringify(all, null, 2) + '\n')
            return send(res, 200, { ok: true })
          }

          // Cover letters (28/11/2026): points, check, their choices, read / draft / save (scripts/cover-letter/letter.mjs).
          if (req.method === 'POST' && url.startsWith('/api/letter-')) {
            const body = await readBody(req)
            const { analysisId } = body
            if (!/^[a-z0-9-]+$/.test(analysisId || '') || !existsSync(join(anDir, `${analysisId}.json`))) return send(res, 404, { error: 'Position analysis not found' })
            const rec = JSON.parse(readFileSync(join(anDir, `${analysisId}.json`), 'utf8'))
            const jdf = join(anDir, `${analysisId}.jd.md`); rec.jdText = existsSync(jdf) ? readFileSync(jdf, 'utf8') : ''
            const L = server.__letters; const M = await L.letterMod()
            const okFile = (f) => typeof f === 'string' && /\.pdf$/i.test(f) && !f.includes('/') && !f.includes('..') && /cover[\s_-]*letter/i.test(f)
            try {
              if (url === '/api/letter-points') return send(res, 200, await L.ensurePoints(rec, true))
              if (url === '/api/letter-check') {
                if (!okFile(body.file)) return send(res, 400, { error: 'Choose a cover letter PDF from CV & Cover Letter/' })
                const points = await L.ensurePoints(rec)
                const result = await M.checkLetter({ rec, file: body.file, points })
                L.writeLetterFile(analysisId, (cur) => ({ checks: { ...(cur.checks || {}), [body.file]: result } }))
                return send(res, 200, result)
              }
              if (url === '/api/letter-set') { // { choice } the letter the user sends · { asked } the form asks for one · { fixes: {file, map} } their picks
                const next = L.writeLetterFile(analysisId, (cur) => {
                  const p = {}
                  if ('choice' in body) p.choice = body.choice && okFile(body.choice) ? body.choice : null
                  if ('asked' in body) p.asked = body.asked === null ? null : !!body.asked
                  if (body.draft && okFile(body.draft.file)) { const D = { ...(cur.drafts || {}) }; if (body.draft.value) D[body.draft.file] = { ...body.draft.value, at: new Date().toISOString() }; else delete D[body.draft.file]; p.drafts = D } // unsaved edits of the editor, kept between visits
                  if (body.fixes && cur.checks && cur.checks[body.fixes.file]) p.checks = { ...cur.checks, [body.fixes.file]: { ...cur.checks[body.fixes.file], picks: { ...(body.fixes.map || {}), savedAt: new Date().toISOString() } } }
                  return p
                })
                return send(res, 200, { ok: true, choice: next.choice ?? null, asked: next.asked ?? null })
              }
              // saved versions of a letter: <CV folder>/<profile.folders.letterVersions>/<date>_<time>_<name>/ (made by every save and restore)
              if (url === '/api/letter-versions' || url === '/api/letter-restore') {
                if (!okFile(body.file)) return send(res, 400, { error: 'Not a cover letter' })
                const base = body.file.replace(/\.pdf$/i, ''); const vdir = join(cvDir, P.VERSIONS)
                const list = existsSync(vdir) ? readdirSync(vdir).filter((d) => d.endsWith('_' + base) && existsSync(join(vdir, d, base + '.pdf'))).sort().reverse()
                  .map((d) => { const m = d.match(/^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(?:\d{2}(?:-\d+)?)?_/); return { dir: d, at: m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}` : d.slice(0, 8), hasDocx: existsSync(join(vdir, d, base + '.docx')) } }) : []
                if (url === '/api/letter-versions') return send(res, 200, list)
                const v = list.find((x) => x.dir === body.dir); if (!v) return send(res, 404, { error: 'version not found' })
                const kept = M.keepVersion(base) // the current one first, in a folder of its own
                ;['.pdf', '.docx'].forEach((x) => { if (existsSync(join(vdir, v.dir, base + x))) cpSync(join(vdir, v.dir, base + x), join(cvDir, base + x)) })
                return send(res, 200, { ok: true, restored: v.dir, keptCurrentIn: kept })
              }
              if (url === '/api/letter-read') { if (!okFile(body.file)) return send(res, 400, { error: 'Not a cover letter' }); return send(res, 200, M.readLetter(body.file)) }
              if (url === '/api/letter-draft') {
                const points = await L.ensurePoints(rec)
                const current = body.file && okFile(body.file) ? M.readLetter(body.file) : body.current || null
                const parts = await M.draftLetter({ rec, points, style: body.style === 'formal' ? 'formal' : 'direct', current, instructions: String(body.instructions || '').slice(0, 2000) })
                return send(res, 200, { ...parts, file: body.file && okFile(body.file) ? body.file : M.letterName(rec, body.style) })
              }
              if (url === '/api/letter-save') {
                const parts = body.parts || {}
                if (!Array.isArray(parts.paragraphs) || !parts.paragraphs.join('').trim() || !parts.greeting) return send(res, 400, { error: 'The letter is empty.' })
                const file = okFile(body.file) ? body.file : M.letterName(rec, body.style)
                const out = await M.buildLetter({ parts, file })
                L.writeLetterFile(analysisId, (cur) => ({ spacing: { ...(cur.spacing || {}), [out.file]: parts.spacing || 'compact' } })) // the letter the user sends is marked only by them
                return send(res, 200, out) // the watcher checks the new PDF by itself
              }
            } catch (e) { return send(res, 502, { error: String(e.message || e).slice(0, 300) }) }
            return send(res, 404, { error: 'unknown letter action' })
          }

          // CV link (02/12/2026): one CV PDF published on your own website (profile.cvLink), for forms that ask for a link (scripts/cv-link/publish.mjs)
          if (url === '/api/cv-link') {
            const { cvLinks } = await import(pathToFileURL(join(root, 'scripts', 'cv-link', 'publish.mjs')).href)
            const api = cvLinks({ contentDir, cvDir })
            if (req.method === 'GET') return send(res, 200, api.list())
            if (req.method === 'POST') {
              const b = await readBody(req)
              try { return send(res, 200, { link: b.op === 'remove' ? await api.remove(b) : await api.publish(b), all: api.list() }) } catch (e) { return send(res, 400, { error: String(e.message || e).slice(0, 300) }) }
            }
          }

          // Lead pipeline (01/12/2026): Leads (Codex)/inbox + runs are read only; the user’s decisions live in content/_state/leads.json.
          if (url === '/api/leads' || url.startsWith('/api/leads/')) {
            const L = await import(pathToFileURL(join(root, 'scripts', 'leads', 'leads.mjs')).href)
            const api = L.leadsApi({ root, appDir, cvDir, anDir, contentDir, letters: server.__letters })
            if (req.method === 'GET' && url === '/api/leads') return send(res, 200, api.read())
            if (req.method === 'GET' && url === '/api/leads/ready') return send(res, 200, api.ready())
            if (req.method === 'POST' && url === '/api/leads/op') { try { return send(res, 200, api.op(await readBody(req))) } catch (e) { return send(res, 400, { error: String(e.message || e).slice(0, 200) }) } }
            if (req.method === 'POST' && url === '/api/leads/finder') { const { file } = await readBody(req); return api.finder(file) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'not found' }) }
            return send(res, 404, { error: 'unknown lead action' })
          }

          // To send / Archive: the application of an analysed position. Never a duplicate: the same position updates its file.
          // Only "To send" (draft) and "archived" are set here, and an application already sent is never moved back.
          if (req.method === 'POST' && url === '/api/applications/from-analysis') {
            const { analysisId = null, appId = null, status = 'draft', role = {}, jdText = '' } = await readBody(req)
            if (!['draft', 'archived'].includes(status)) return send(res, 400, { error: 'status must be draft or archived' })
            if (!role.company || !role.title) return send(res, 400, { error: 'company and role missing' })
            const today = new Date().toISOString().slice(0, 10)
            let id = appId && /^[a-z0-9-]+$/.test(appId) && existsSync(join(appDir, `${appId}.json`)) ? appId : null
            if (!id && analysisId)
              id = (readdirSync(appDir).filter((n) => n.endsWith('.json')).find((n) => JSON.parse(readFileSync(join(appDir, n), 'utf8')).analysisId === analysisId) || '').replace(/\.json$/, '') || null
            if (id) {
              const file = join(appDir, `${id}.json`)
              const cur = JSON.parse(readFileSync(file, 'utf8'))
              let changed = false
              if (['draft', 'archived'].includes(cur.status) && cur.status !== status) {
                cur.history = [...(cur.history || []), { date: today, event: status === 'archived' ? 'Archived in Position analysis: not applying (kept in CV creation, out of Applications and Journey)' : 'Back to To send from Position analysis' }]
                cur.status = status
                changed = true
              }
              if (analysisId && !cur.analysisId) { cur.analysisId = analysisId; changed = true }
              const next = changed ? { ...cur, updated: today } : cur
              if (changed) writeFileSync(file, JSON.stringify(next, null, 2) + '\n') // a file with nothing new is left untouched
              const jd = join(appDir, `${id}.jd.md`)
              return send(res, 200, { ...next, jd: existsSync(jd) ? readFileSync(jd, 'utf8') : '' })
            }
            const base = slug(`${role.company} ${role.title}`).slice(0, 60).replace(/-$/, '') || 'position'
            id = base
            for (let k = 2; existsSync(join(appDir, `${id}.json`)); k++) id = `${base}-${k}`
            const app = {
              id, company: role.company, role: role.title, roleFrom: 'JD (Position analysis)', status, statusToConfirm: false, date: today,
              tier: '', match: null, location: role.location || '', nextStep: '', fileMatch: [], interviewId: '', recruiter: { name: '', linkedin: '' },
              contacts: [], roleFamily: '', keywords: [], analysisId,
              history: [{ date: today, event: status === 'archived' ? 'Position analysed in the app and archived: not applying' : 'Position analysed in the app (CV creation → Position analysis); status To send' }],
              events: [], updated: today,
            }
            writeFileSync(join(appDir, `${id}.json`), JSON.stringify(app, null, 2) + '\n')
            if (jdText) writeFileSync(join(appDir, `${id}.jd.md`), jdText)
            return send(res, 200, { ...app, jd: jdText })
          }

          const m = url.match(/^\/api\/applications\/([a-z0-9-]+)$/)
          if (req.method === 'POST' && m) {
            const file = join(appDir, `${m[1]}.json`)
            const patch = await readBody(req)
            const current = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { id: m[1] }
            let next = { ...current, ...patch, id: m[1], updated: new Date().toISOString().slice(0, 10) }
            // To send → Applied (and back): the app completes the rest by itself (01/12/2026, user request): scripts/leads/after-send.mjs
            const gone = current.status === 'draft' && patch.status === 'applied', back = current.status === 'applied' && patch.status === 'draft'
            let AS = null
            if (gone || back) { AS = await import(pathToFileURL(join(root, 'scripts', 'leads', 'after-send.mjs')).href); next = gone ? AS.onApplied(current, next) : AS.onTakenBack(current, next) }
            writeFileSync(file, JSON.stringify(next, null, 2) + '\n')
            if (AS) try {
              const L = await import(pathToFileURL(join(root, 'scripts', 'leads', 'leads.mjs')).href)
              const api = L.leadsApi({ root, appDir, cvDir, anDir, contentDir, letters: server.__letters })
              if (gone && !api.read().state.sent[m[1]] && api.fromLead(m[1])) api.op({ op: 'sent', appId: m[1], rec: { date: AS.localDay(), channel: null, files: [], answers: '' } })
              if (back && api.read().state.sent[m[1]]) api.op({ op: 'unsend', appId: m[1] })
              const did = AS.files(root, next, api.read().state.sent[m[1]], gone)
              if (gone && !did.some((x) => x.includes('not updated'))) api.op({ op: 'sentLogged', appId: m[1] })
            } catch (e) { console.error('after-send', e) }
            return send(res, 200, next)
          }

          if (req.method === 'POST' && url === '/api/interviews') {
            const { company, role, stage = 'Round 1', applicationId } = await readBody(req)
            if (!company) return send(res, 400, { error: 'company missing' })
            const id = slug(company)
            const target = join(contentDir, id)
            if (!existsSync(target)) {
              cpSync(join(contentDir, '_template'), target, { recursive: true })
              const meta = join(target, 'interview.json')
              const data = JSON.parse(readFileSync(meta, 'utf8'))
              const today = new Date().toISOString().slice(0, 10)
              Object.assign(data, { id, company, role: role || data.role, stage, date: today, updated: today, order: Date.now() })
              if (data.position) data.position.title = role || data.position.title
              writeFileSync(meta, JSON.stringify(data, null, 2) + '\n')
            }
            if (applicationId) {
              const file = join(appDir, `${applicationId}.json`)
              if (existsSync(file)) {
                const app = JSON.parse(readFileSync(file, 'utf8'))
                writeFileSync(file, JSON.stringify({ ...app, interviewId: id }, null, 2) + '\n')
              }
            }
            return send(res, 200, { id })
          }
        } catch (e) {
          return send(res, 500, { error: String(e.message || e) })
        }
        next()
      })
    },
  }
}
