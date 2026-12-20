// Interview recordings (20/12/2026): audio saved piece by piece, then written down on this computer with whisper.cpp.
// Everything stays in content/_recordings/<interview>/<id>/ : audio.<ext> (as recorded), play.m4a, meta.json, transcript.json, analysis.json.
// States: recording → transcribing → ready | failed. When the transcript is ready, the analysis is «requested» and the watcher rings.
import { appendFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execFile } from 'node:child_process'
import { pipeline } from 'node:stream/promises'

const bin = (name, env) => [process.env[env], `/opt/homebrew/bin/${name}`, `/usr/local/bin/${name}`, `/usr/bin/${name}`].find((p) => p && existsSync(p)) || null
const FFMPEG = () => bin('ffmpeg', 'FFMPEG_BIN')
const WHISPER = () => bin('whisper-cli', 'WHISPER_BIN')
const modelDir = process.env.WHISPER_MODELS || join(homedir(), '.cache', 'whisper')
const MODEL = () => {
  if (process.env.WHISPER_MODEL && existsSync(process.env.WHISPER_MODEL)) return process.env.WHISPER_MODEL
  if (!existsSync(modelDir)) return null
  const L = readdirSync(modelDir).filter((n) => /^ggml-.*\.bin$/.test(n) && !/silero/.test(n))
  const rank = (n) => ['large-v3-turbo', 'large', 'medium', 'small', 'base', 'tiny'].findIndex((k) => n.includes(k))
  return L.length ? join(modelDir, L.sort((a, b) => (rank(a) + 99) % 99 - (rank(b) + 99) % 99)[0]) : null
}
const VAD = () => { const n = existsSync(modelDir) && readdirSync(modelDir).find((x) => /silero.*\.bin$/.test(x)); return n ? join(modelDir, n) : null }
export const whisper = () => ({ server: bin('whisper-server', 'WHISPER_SERVER_BIN'), model: MODEL() }) // used by the coach
const run = (cmd, args) => new Promise((ok, fail) => execFile(cmd, args, { maxBuffer: 64e6, timeout: 3 * 3600e3 }, (e, out, err) => (e ? fail(new Error(String(err || e.message).trim().split('\n').slice(-3).join(' '))) : ok(out))))

const SAFE = /^[a-z0-9][a-z0-9-]{0,80}$/i
const EXT = (mime = '') => (/mp4|m4a|aac/.test(mime) ? 'mp4' : /ogg/.test(mime) ? 'ogg' : /wav/.test(mime) ? 'wav' : /mpeg|mp3/.test(mime) ? 'mp3' : 'webm')
const jobs = new Set()

export default function recordings({ root, send, readBody, ring }) {
  const base = join(root, 'content', '_recordings')
  const dirOf = (pid, id) => { if (!SAFE.test(pid || '') || !SAFE.test(id || '')) throw new Error('Unknown recording'); return join(base, pid, id) }
  const readJson = (f) => { try { return JSON.parse(readFileSync(f, 'utf8')) } catch { return null } }
  const getMeta = (pid, id) => { const m = readJson(join(dirOf(pid, id), 'meta.json')); if (!m) throw new Error('Unknown recording'); return m }
  const putMeta = (m) => { writeFileSync(join(dirOf(m.pid, m.id), 'meta.json'), JSON.stringify(m, null, 2) + '\n'); return m }
  const audioOf = (m) => join(dirOf(m.pid, m.id), m.audio)
  const newId = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}` }

  const create = ({ pid, stage, kind, mode, consent, mime, name }) => {
    if (!SAFE.test(pid || '') || !existsSync(join(root, 'content', pid, 'interview.json'))) throw new Error('Unknown interview')
    const m = { id: newId(), pid, stage: String(stage || '').slice(0, 200), kind: kind === 'practice' ? 'practice' : 'interview', mode: mode === 'both' ? 'both' : mode === 'file' ? 'file' : 'me', consent: !!consent, startedAt: new Date().toISOString(), state: 'recording', chunks: 0, audio: `audio.${EXT(mime)}` }
    if (m.kind === 'interview' && m.mode !== 'me' && !m.consent) throw new Error('Recording the other people needs their agreement')
    if (name) m.fileName = String(name).slice(0, 200)
    while (existsSync(dirOf(m.pid, m.id))) m.id += 'b'
    mkdirSync(dirOf(m.pid, m.id), { recursive: true })
    return putMeta(m)
  }

  // ---- transcript
  const silences = (wav, end) => new Promise((ok) => execFile(FFMPEG(), ['-hide_banner', '-i', wav, '-af', 'silencedetect=noise=-38dB:d=0.6', '-f', 'null', '-'], { maxBuffer: 64e6 }, (e, out, err) => {
    const L = []; for (const m of String(err).matchAll(/silence_(start|end): (-?[\d.]+)/g)) m[1] === 'start' ? L.push({ t: Math.max(0, +m[2]), e: end }) : L.length && (L[L.length - 1].e = +m[2]); ok(L)
  }))
  const sayIt = async (wav, speaker) => {
    const out = wav.replace(/\.wav$/, ''), vad = VAD()
    await run(WHISPER(), ['-m', MODEL(), '-f', wav, '-l', 'auto', '-oj', '-of', out, '-np', '-t', '6', ...(vad ? ['--vad', '-vm', vad] : [])])
    const j = readJson(out + '.json') || {}
    const lines = (j.transcription || []).map((s) => ({ t: s.offsets.from / 1000, e: s.offsets.to / 1000, who: speaker, text: s.text.trim() })).filter((s) => s.text && !/^[[(].*[\])]$/.test(s.text))
    return { lang: j.result?.language || '', lines }
  }
  const words = (t) => t.toLowerCase().match(/[\p{L}\d']+/gu) || []
  const same = (a, b) => { const A = new Set(words(a)), B = new Set(words(b)); if (A.size < 3) return false; let n = 0; A.forEach((w) => B.has(w) && n++); return n / A.size > 0.7 }
  const transcribe = async (pid, id) => {
    const key = `${pid}/${id}`; if (jobs.has(key)) return
    jobs.add(key)
    const dir = dirOf(pid, id), tmp = []
    try {
      const m = putMeta({ ...getMeta(pid, id), state: 'transcribing', error: undefined })
      if (!FFMPEG()) throw new Error('ffmpeg is not installed (brew install ffmpeg). The audio is safe.')
      const src = audioOf(m)
      if (!existsSync(src) || statSync(src).size < 1000) throw new Error('The recording is empty')
      await run(FFMPEG(), ['-y', '-v', 'error', '-i', src, '-vn', '-ac', '1', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', join(dir, 'play.m4a')])
      if (!WHISPER() || !MODEL()) throw new Error('whisper.cpp or its model is not installed (see the README). The audio is safe and you can listen to it.')
      const tracks = m.mode === 'both' ? [['me', 'pan=mono|c0=c0'], ['them', 'pan=mono|c0=c1']] : [[m.mode === 'me' ? 'me' : '', null]]
      let lines = [], lang = '', seconds = 0, quiet = []
      for (const [who, pan] of tracks) {
        const wav = join(dir, `tmp-${who || 'all'}.wav`); tmp.push(wav, wav.replace(/\.wav$/, '.json'))
        await run(FFMPEG(), ['-y', '-v', 'error', '-i', src, '-vn', ...(pan ? ['-af', pan] : ['-ac', '1']), '-ar', '16000', '-c:a', 'pcm_s16le', wav])
        seconds = Math.max(seconds, (statSync(wav).size - 44) / 32000)
        if (who !== 'them') quiet = await silences(wav, seconds)
        const r = await sayIt(wav, who); lines.push(...r.lines); lang = lang || r.lang
      }
      // Without headphones the microphone also hears the others: drop those repeated lines.
      const them = lines.filter((l) => l.who === 'them')
      lines = lines.filter((l) => l.who !== 'me' || !them.some((x) => x.t < l.e + 1 && x.e > l.t - 1 && same(l.text, x.text))).sort((a, b) => a.t - b.t)
      const mine = lines.filter((l) => l.who !== 'them'), count = mine.reduce((n, l) => n + words(l.text).length, 0)
      // Talking time = sound inside my lines (whisper stretches a line over the pause that follows). An answer ends when I stop for more than 4 seconds, or when somebody else speaks.
      const talkIn = []
      mine.forEach((l) => { let x = l.t; quiet.filter((q) => q.e > l.t && q.t < l.e).forEach((q) => { if (q.t > x) talkIn.push([x, q.t]); x = Math.max(x, q.e) }); if (x < l.e) talkIn.push([x, l.e]) })
      const talk = talkIn.reduce((n, [x, y]) => n + y - x, 0)
      let best = 0, bestAt = 0, from = 0, last = null
      talkIn.forEach(([x, y]) => { if (last === null || x - last > 4 || them.some((h) => h.t >= last - 0.5 && h.t < x)) from = x; if (y - from > best) { best = y - from; bestAt = from } last = y })
      const stats = { seconds: Math.round(seconds), talk: Math.round(talk), words: count, wpm: talk > 20 ? Math.round(count / (talk / 60)) : null, longest: Math.round(best), longestAt: Math.round(bestAt) }
      writeFileSync(join(dir, 'transcript.json'), JSON.stringify({ lang, lines }, null, 1) + '\n')
      const hasText = lines.length > 0
      putMeta({ ...getMeta(pid, id), state: 'ready', stats, lang, analysis: hasText ? { state: 'requested', at: new Date().toISOString() } : { state: 'none' } })
      if (hasText) ring()
    } catch (e) {
      console.log(`[recordings] ${key}: ${e.message}`)
      if (existsSync(join(dir, 'meta.json'))) putMeta({ ...getMeta(pid, id), state: 'failed', error: e.message.slice(0, 300) })
    } finally {
      tmp.forEach((f) => rmSync(f, { force: true })); jobs.delete(key)
    }
  }

  const list = (only) => {
    if (!existsSync(base)) return []
    return readdirSync(base).filter((p) => SAFE.test(p) && (!only || p === only)).flatMap((pid) => readdirSync(join(base, pid)).map((id) => {
      const dir = join(base, pid, id), m = readJson(join(dir, 'meta.json')); if (!m) return null
      if (m.state === 'recording' && Date.now() - (existsSync(audioOf(m)) ? statSync(audioOf(m)).mtimeMs : Date.parse(m.startedAt)) > 45e3) m.state = 'interrupted'
      if (m.state === 'transcribing' && !jobs.has(`${pid}/${id}`)) m.state = 'stuck'
      m.hasAudio = existsSync(join(dir, 'play.m4a')); m.result = readJson(join(dir, 'analysis.json'))
      return m
    })).filter(Boolean).sort((a, b) => b.id.localeCompare(a.id))
  }

  const play = (req, res, file) => {
    const size = statSync(file).size, r = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '')
    let a = 0, b = size - 1
    if (r) { if (r[1]) { a = +r[1]; if (r[2]) b = Math.min(+r[2], b) } else if (r[2]) a = Math.max(0, size - +r[2]) ; if (a > b) { res.statusCode = 416; res.setHeader('Content-Range', `bytes */${size}`); return res.end() } res.statusCode = 206; res.setHeader('Content-Range', `bytes ${a}-${b}/${size}`) }
    res.setHeader('Content-Type', 'audio/mp4'); res.setHeader('Accept-Ranges', 'bytes'); res.setHeader('Content-Length', b - a + 1); res.setHeader('Cache-Control', 'no-store')
    createReadStream(file, { start: a, end: b }).pipe(res)
  }

  return async (req, res, full) => {
    const u = new URL(full, 'http://x'), path = u.pathname.replace('/api/recordings', ''), q = Object.fromEntries(u.searchParams)
    try {
      // only the app's own pages: no other website may start, read or delete a recording
      const o = req.headers.origin; if ((o && new URL(o).host !== req.headers.host) || /cross-site/.test(req.headers['sec-fetch-site'] || '')) return send(res, 403, { error: 'Not allowed' })
      if (req.method === 'GET' && !path) return send(res, 200, { recordings: list(q.pid), tools: { ffmpeg: !!FFMPEG(), whisper: !!(WHISPER() && MODEL()) } })
      if (req.method === 'GET' && path === '/transcript') return send(res, 200, readJson(join(dirOf(q.pid, q.id), 'transcript.json')) || { lines: [] })
      if (req.method === 'GET' && path === '/audio') { const f = join(dirOf(q.pid, q.id), 'play.m4a'); return existsSync(f) ? play(req, res, f) : send(res, 404, { error: 'No audio' }) }
      if (req.method !== 'POST') return send(res, 405, { error: 'Method' })
      if (path === '/start') return send(res, 200, create(await readBody(req)))
      if (path === '/chunk') {
        const m = getMeta(q.pid, q.id), n = +q.n
        const parts = []; for await (const c of req) parts.push(c)
        const cur = getMeta(m.pid, m.id)
        if (cur.state !== 'recording') return send(res, 410, { error: 'This recording is closed' })
        if (n < cur.chunks) return send(res, 200, { next: cur.chunks })
        if (n > cur.chunks) return send(res, 409, { next: cur.chunks })
        appendFileSync(audioOf(cur), Buffer.concat(parts)); putMeta({ ...cur, chunks: n + 1 })
        return send(res, 200, { next: n + 1 })
      }
      if (path === '/upload') {
        const m = create({ pid: q.pid, stage: q.stage, kind: q.kind, mode: 'file', consent: true, mime: req.headers['content-type'], name: q.name })
        try { await pipeline(req, createWriteStream(audioOf(m))) } catch (e) { rmSync(dirOf(m.pid, m.id), { recursive: true, force: true }); throw e }
        transcribe(m.pid, m.id); return send(res, 200, m)
      }
      const b = await readBody(req), m = getMeta(b.pid, b.id), dir = dirOf(b.pid, b.id), key = `${b.pid}/${b.id}`
      if (path === '/finish') { if (m.state === 'recording') transcribe(m.pid, m.id); return send(res, 200, { ok: true }) }
      if (path === '/op') {
        if (['delete', 'deleteAudio', 'retry'].includes(b.op) && jobs.has(key)) return send(res, 409, { error: 'Wait: it is being written down' })
        if (b.op === 'delete') rmSync(dir, { recursive: true, force: true })
        else if (b.op === 'deleteAudio') { if (m.state !== 'ready') throw new Error('The transcript is not ready yet'); rmSync(audioOf(m), { force: true }); rmSync(join(dir, 'play.m4a'), { force: true }) }
        else if (b.op === 'retry') transcribe(m.pid, m.id)
        else if (b.op === 'analysis') { const st = ['requested', 'working', 'done'].includes(b.state) ? b.state : 'requested'; putMeta({ ...m, analysis: { ...m.analysis, state: st, at: new Date().toISOString() } }); if (st === 'requested') ring() }
        else throw new Error('Unknown operation')
        return send(res, 200, { ok: true })
      }
      return send(res, 404, { error: 'Not found' })
    } catch (e) { return send(res, 400, { error: e.message }) }
  }
}
