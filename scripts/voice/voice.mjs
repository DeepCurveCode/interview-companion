// Natural voice for «Listen»: keeps scripts/voice/voice.py running while it is needed. Not installed → the app uses the voices of the system.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const home = process.env.VOICE_HOME || join(homedir(), '.cache', 'interview-companion-voice')
const python = join(home, 'venv', 'bin', 'python')
const VOICES = [
  ['af_heart', 'Heart', 'f', 'en-us'], ['af_bella', 'Bella', 'f', 'en-us'], ['bf_emma', 'Emma', 'f', 'en-gb'],
  ['am_michael', 'Michael', 'm', 'en-us'], ['am_fenrir', 'Fenrir', 'm', 'en-us'], ['bm_george', 'George', 'm', 'en-gb'],
  ['if_sara', 'Sara', 'f', 'it'], ['im_nicola', 'Nicola', 'm', 'it'], ['ef_dora', 'Dora', 'f', 'es'], ['em_alex', 'Alex', 'm', 'es'],
].map(([id, name, gender, lang]) => ({ id, name, gender, lang }))
const ready = () => existsSync(python) && existsSync(join(home, 'kokoro-v1.0.onnx')) && existsSync(join(home, 'voices-v1.0.bin'))

const wav = (pcm, rate) => { const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40); return Buffer.concat([h, pcm]) }

export default function voice({ root, send, readBody }) {
  let proc = null, n = 0; const wait = new Map()
  const wake = () => {
    if (proc) return proc
    const p = spawn(python, [join(root, 'scripts', 'voice', 'voice.py'), home], { stdio: ['pipe', 'pipe', 'ignore'] }); proc = p
    const end = () => { if (proc === p) proc = null; wait.forEach((w, id) => { if (w.p === p) { wait.delete(id); w.fail(new Error('The voice stopped')) } }) }
    p.on('exit', end); p.on('error', end); p.stdin.on('error', () => {})
    createInterface({ input: p.stdout }).on('line', (l) => { let m; try { m = JSON.parse(l) } catch { return } const w = wait.get(m.id); if (!w) return; wait.delete(m.id); m.error ? w.fail(new Error(m.error)) : w.ok(wav(Buffer.from(m.pcm, 'base64'), m.rate)) })
    return p
  }
  process.on('exit', () => proc?.kill())
  return async (req, res, full) => {
    try {
      if (req.method === 'GET') { const on = ready(); if (on && /[?&]warm/.test(full)) wake(); return send(res, 200, { ready: on, voices: on ? VOICES : [] }) }
      const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return send(res, 403, { error: 'Not allowed' })
      const b = await readBody(req), v = VOICES.find((x) => x.id === b.voice), text = String(b.text || '').slice(0, 2000).trim()
      if (!ready() || !v || !text) return send(res, 400, { error: 'No voice' })
      const audio = await new Promise((ok, fail) => { const p = wake(), id = ++n; const t = setTimeout(() => { wait.delete(id); fail(new Error('Too slow')) }, 60000); wait.set(id, { p, ok: (x) => { clearTimeout(t); ok(x) }, fail: (x) => { clearTimeout(t); fail(x) } }); p.stdin.write(JSON.stringify({ id, text, voice: v.id, lang: v.lang }) + '\n') })
      res.setHeader('Content-Type', 'audio/wav'); res.setHeader('Cache-Control', 'no-store'); return res.end(audio)
    } catch (e) { return send(res, 500, { error: e.message }) }
  }
}
