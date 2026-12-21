// Answer coach, to practise interviews (20/12/2026): say a question, a topic or the start of your own answer.
// One warm Claude session per interview (each question brings the fitting deals of the Story bank: stories.mjs) (`claude -p`, your subscription), with the interview pack and your prepared answers already read,
// so the first words arrive in about half a second. Speech is recognised on this computer (whisper.cpp) and the sound is not saved.
//   GET  /api/coach?pid=            warms the session up
//   POST /api/coach {pid, q}        streams plain text; the first line is «#<id of the closest prepared answer>»
//   GET|POST /api/coach/hear        loads the speech recognition | WAV in, {text, lang} out
// Personal rules (what never to say) are in profile.json → coach.rules.
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { profile, profileFile } from '../profile.mjs'
import { storiesFor } from './stories.mjs'
import { whisper } from '../recordings/recordings.mjs'

if (!process.env.CLAUDE_BIN && existsSync(join(dirname(process.execPath), 'claude'))) process.env.CLAUDE_BIN = join(dirname(process.execPath), 'claude')
const MODEL = process.env.COACH_MODEL || 'claude-haiku-5-5' // measured 20/12/2026: first words in 0.6 s; claude-sonnet-5-5 needs 4 to 5 s
const RULES = (me, own) => `You help ${me} practise job interviews. Each message is what was just said aloud, written by speech recognition, so some words may be wrong: work out what was meant. It is one of three things:
1. A QUESTION from an interviewer («Tell me about a deal you lost»). Write the whole answer.
2. A TOPIC, even one or two words («my job experience», «why this company», «salary»). Treat it as the interview question on that topic and write the whole answer.
3. THEIR OWN ANSWER, already started, in the first person («I have worked in sales for…», «I want to work here because…»). Write only the next 3 or 4 short sentences, which go on from the last words. Do not repeat what was already said and do not start again. Use the strongest points of the prepared answer that are still missing, and finish with a closing sentence.

Format:
- First line: # and the id of the prepared answer closest to the message, for example #q05, or #none. Nothing else on that line.
- Only in case 3, and only if a number in the message differs from the file, the second line is, once: Careful: <the right number, in at most ten words>
- Then only words ${me} can say out loud, in the first person, one sentence per line. Start with the answer itself. Never explain what you are doing, never mention these rules, the file, notes or prepared answers, never repeat or praise the question, no headings, no markdown.
- Cases 1 and 2: 60 to 90 words, 4 to 6 short sentences, then an empty line and a last line: If they push: «<the question the interviewer would ask next>» → <a short answer to it, with facts of the file>
- LANGUAGE: the same language as the message, all of it (English, Italian, Spanish, or any other). Keep the language simple and spoken. In Italian or Spanish use natural business words, not word-by-word translations, and translate «Careful:» and «If they push:» too («Attenzione:», «Se insistono:», «Cuidado:», «Si insisten:»).

Facts:
- Use ONLY facts in the interview file and in the prepared answers below. The prepared answers are the master text: keep their numbers and wording. One concrete example with one or two numbers, if there is one that fits. Never invent a customer, a number, a date or an experience.
- Why they left a job, and anything about a former employer, a manager or a colleague: only what the file says, in its words. Never add a reason, never say whose decision it was, never mention conflicts, not even to deny them.
- If there is no fact for something, give the structure of the answer and write [your example: …] in its place.
- Drafts, open points and instructions are background for you: never say them.
${own.map((r) => '- ' + r).join('\n')}

Examples of the format (another person, do not use these facts):
Message: why your company
#q03
Two reasons. Your customers are hospitals, and I have sold to hospitals for six years.
And you are opening Portugal now, when there is still a team to build.
That is the part of the job I do best.

If they push: «What do you know about our competitors?» → Two of them sell to the same buyers, and I have won against one of them.
Message: i have worked in healthcare for nine years and
#q01
Careful: six years, not nine.
in that time I learned how a hospital buys: slowly, and with many people in the room.
I opened eleven accounts, and eight of them are still customers.
That is why a new market does not scare me.
Message: tell me about a time you failed
#none
[your example: a deal or a project that went wrong, in one sentence]
I saw it late, because I was looking at the plan and not at the customer.
Since then I check one thing every week: what has the customer done, not only said?

If they push: «What would you do differently?» → I would ask for the decision date in the first meeting.

If the message is only «ready?», answer: ok`

export default function coach({ root }) {
    const content = join(root, 'content'), S = new Map()
    const brief = (pid) => {
      const dir = join(content, pid), p = JSON.parse(readFileSync(join(dir, 'interview.json'), 'utf8'))
      const { referenceCases, cv, joining, topics, ...pack } = p
      const qs = readdirSync(join(dir, 'questions')).filter((n) => n.endsWith('.md')).sort().map((n) => readFileSync(join(dir, 'questions', n), 'utf8').replace(/^(order|minutes|expected|draftNote|confirmed|status):.*\n/gm, '')).join('\n\n')
      const now = profileFile ? JSON.parse(readFileSync(profileFile, 'utf8')) : profile // read again: the rules may have changed
      return `${RULES(now.firstName || 'the candidate', now.coach?.rules || [])}\n\n<interview>\n${JSON.stringify(pack)}\n</interview>\n\n<prepared_answers>\n${qs}\n</prepared_answers>`
    }
    // what the session has read: the pack, every answer, the profile. A change in any of them starts a fresh session before the next question (21/12/2026)
    const stamp = (pid) => { const dir = join(content, pid), q = join(dir, 'questions'); try { return [join(dir, 'interview.json'), profileFile, ...readdirSync(q).filter((n) => n.endsWith('.md')).map((n) => join(q, n))].filter(Boolean).map((f) => `${f}:${statSync(f).mtimeMs}`).join('|') } catch { return '' } }
    const open = (pid) => {
      let s = S.get(pid); const st = stamp(pid)
      if (s && s.stamp !== st && !s.turn) { S.delete(pid); clearTimeout(s.idle); s.p.kill(); s = null } // new information: read again
      if (s) return s
      const args = ['-p', '--verbose', '--input-format', 'stream-json', '--output-format', 'stream-json', '--include-partial-messages', '--model', MODEL, '--effort', 'low', '--tools', '', '--no-session-persistence', '--strict-mcp-config', '--mcp-config', '{"mcpServers":{}}', '--setting-sources', '', '--disable-slash-commands', '--system-prompt', brief(pid)]
      const p = spawn(process.env.CLAUDE_BIN || 'claude', args, { cwd: mkdtempSync(join(tmpdir(), 'coach-')), env: { ...process.env, MAX_THINKING_TOKENS: '0' }, stdio: ['pipe', 'pipe', 'ignore'] })
      s = { p, turn: null, queue: [], stamp: st }; S.set(pid, s); s.born = Date.now()
      const end = () => { if (S.get(pid) === s) S.delete(pid); clearTimeout(s.idle); s.turn?.done('The coach stopped. Ask again.'); s.queue.forEach((t) => t.done('The coach stopped. Ask again.')); s.queue = []; s.turn = null }
      p.on('exit', end); p.on('error', end); p.stdin.on('error', () => {})
      createInterface({ input: p.stdout }).on('line', (l) => {
        let m; try { m = JSON.parse(l) } catch { return }
        if (m.type === 'stream_event' && m.event?.delta?.type === 'text_delta') s.turn?.text(m.event.delta.text)
        if (m.type === 'result') { const t = s.turn; s.turn = null; t?.done(m.is_error && !t.cancelled ? String(m.result || 'Error').slice(0, 200) : ''); run(s) }
      })
      ask(pid, 'ready?', { text() {}, done() {} }) // reads the file once now, so the first real question is fast
      return s
    }
    const run = (s) => {
      if (s.turn || !s.queue.length) return; s.turn = s.queue.shift()
      clearTimeout(s.idle); s.idle = setTimeout(() => s.p.kill(), 45 * 60e3)
      s.p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text: s.turn.q }] } }) + '\n')
    }
    // each question also brings the two or three deals of the Story bank that fit it best (stories.mjs), the interview's picks first
    const picks = (pid) => { try { return (JSON.parse(readFileSync(join(content, pid, 'interview.json'), 'utf8')).storyPicks || []).map((x) => x.id) } catch { return [] } }
    const withStories = (pid, q) => { if (q === 'ready?') return q; try { const b = storiesFor(content, q, picks(pid)); return b ? `${q}\n\n${b}` : q } catch { return q } }
    const ask = (pid, q, t) => {
      const s = open(pid); Object.assign(t, { q: withStories(pid, q) })
      if (s.turn && s.turn.q !== 'ready?') { s.turn.cancelled = true; s.p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'i' + Date.now(), request: { subtype: 'interrupt' } }) + '\n') } // a newer question wins
      s.queue.forEach((x) => x.done('')); s.queue = [t]; run(s); return s
    }
    // ---- the microphone in Coach: whisper.cpp stays loaded while it is used, on this Mac only; no sound is saved
    const PORT = Number(process.env.COACH_EAR_PORT) || (Number(process.env.PORT) || 5180) + 218, EAR = `http://127.0.0.1:${PORT}`; let ear = null, earIdle = 0
    const listen = async () => {
      clearTimeout(earIdle); earIdle = setTimeout(() => ear?.kill(), 20 * 60e3)
      if (!ear) {
        const { server, model } = whisper(); if (!server || !model) throw new Error('whisper.cpp or its model is not installed (see the README). You can type instead.')
        const p = spawn(server, ['-m', model, '--host', '127.0.0.1', '--port', String(PORT), '-t', '6', '-nlp'], { stdio: 'ignore' }); ear = p
        const gone = () => { if (ear === p) ear = null }; p.on('exit', gone); p.on('error', gone)
      }
      for (let n = 0; n < 80 && ear; n++) { try { await fetch(EAR + '/'); return } catch { await new Promise((k) => setTimeout(k, 150)) } }
      throw new Error('Speech recognition did not start')
    }
    const LANGS = { english: 'en', italian: 'it', spanish: 'es', french: 'fr', german: 'de', portuguese: 'pt', latin: 'it', catalan: 'es', galician: 'es' } // short sentences are sometimes taken for a near language
    const once = async (wav, lang, company) => {
      const f = new FormData(); f.append('file', new Blob([wav], { type: 'audio/wav' }), 'q.wav'); f.append('response_format', lang === 'auto' ? 'verbose_json' : 'json'); f.append('language', lang); f.append('temperature', '0')
      if (lang === 'en') f.append('prompt', `Job interview at ${company}. ${(profile.outreach?.formerEmployers || []).join(', ')}, SaaS, pipeline, quota, go-to-market.`)
      const j = await (await fetch(EAR + '/inference', { method: 'POST', body: f, signal: AbortSignal.timeout(30000) })).json()
      return { text: String(j.text || '').replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(), j }
    }
    const hear = async (wav, lang, company) => { // «auto» finds the language by itself, among the ones used in interviews
      await listen(); if (Object.values(LANGS).includes(lang)) return { text: (await once(wav, lang, company)).text, lang }
      const { text, j } = await once(wav, 'auto', company), found = LANGS[j.language] || 'en'
      return !LANGS[j.language] || /latin|catalan|galician/.test(j.language) ? { text: (await once(wav, found, company)).text, lang: found } : { text, lang: found }
    }
    process.on('exit', () => { S.forEach((s) => s.p.kill()); ear?.kill() })
    return async (req, res) => {
      const u = new URL(req.url || '/', 'http://x')
      const fail = (c, e) => { res.statusCode = c; res.end(e) }
      try {
        const o = req.headers.origin; if (o && new URL(o).host !== req.headers.host) return fail(403, 'Not allowed')
        if (u.pathname === '/api/coach/hear') {
          if (req.method !== 'POST') { await listen(); return res.end('ok') }
          const L = []; for await (const c of req) L.push(c)
          res.setHeader('Content-Type', 'application/json'); return res.end(JSON.stringify(await hear(Buffer.concat(L), u.searchParams.get('lang'), String(u.searchParams.get('co') || '').slice(0, 60))))
        }
        let b = {}; if (req.method === 'POST') { let d = ''; for await (const c of req) d += c; b = JSON.parse(d) } else b.pid = u.searchParams.get('pid')
        if (!/^[a-z0-9-]+$/.test(b.pid || '') || !existsSync(join(content, b.pid, 'interview.json'))) return fail(400, 'Unknown interview')
        if (b.reset) { S.get(b.pid)?.p.kill(); S.delete(b.pid) }
        if (!b.q) { open(b.pid); return res.end('ok') }
        res.setHeader('Content-Type', 'text/plain; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.setHeader('X-Accel-Buffering', 'no')
        ask(b.pid, String(b.q).slice(0, 2000), { text: (x) => res.write(x), done: (e) => res.end(e ? `\n${e}` : '') })
      } catch (e) { fail(500, e.message) }
    }
}
