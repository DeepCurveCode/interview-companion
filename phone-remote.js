// Phone remote for Live interview mode (dev server only).
// The phone, on the same Wi-Fi, taps a topic; the laptop's Live screen shows that answer.
//
// Safety: the dev server listens on the network (vite.config.js: server.host), but every request that
// does not come from this Mac is refused unless
//   1. phone access is switched ON from the laptop (Live → Phone), which lasts until the server restarts, and
//   2. the phone has entered the PIN once (kept in a cookie for 30 days).
// The PIN is in .remote-pin next to this file; delete the file to get a new one.
//
// Since 13/12/2026 the same gate also opens the whole app on the phone (user request: at home, away from the desk):
// without a pid the phone lands on the app itself. After 10 wrong PINs phone access switches itself off.
//
//   GET  /remote?pin=…&pid=…        phone entry point (QR code): checks the PIN, sets the cookie, opens #/remote/<pid>, or the app if there is no pid
//   GET  /api/remote/info           laptop only: on/off, PIN, addresses to open on the phone, phones connected
//   POST /api/remote/enable {on}    laptop only: switch phone access on or off
//   GET  /api/remote/events?role=   server-sent events: every message posted below reaches the other devices
//   POST /api/remote/send {…}       a command (phone → laptop) or the current state (laptop → phone)
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { hostname, networkInterfaces } from 'node:os'
import { join } from 'node:path'
import { randomInt } from 'node:crypto'
import { gzipSync } from 'node:zlib'

const isLocal = (ip = '') => ip === '::1' || ip === '127.0.0.1' || ip === '::ffff:127.0.0.1'
const cookieOf = (req, name) => {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'))
  return m ? decodeURIComponent(m[1]) : ''
}
const json = (res, code, body) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(body))
}
const page = (res, code, title, body) => {
  res.statusCode = code
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title><style>
:root{color-scheme:light dark;--bg:#F6F3EE;--ink:#1d1b18;--line:#d8d1c6;--accent:#A9482A}
@media (prefers-color-scheme:dark){:root{--bg:#151412;--ink:#eee8df;--line:#3a3631;--accent:#e0805f}}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 -apple-system,system-ui,sans-serif;padding:16px}
main{max-width:340px;width:100%;text-align:center}h1{font:500 26px/1.2 Georgia,serif;margin:0 0 8px}p{margin:0 0 18px;opacity:.8}
input{width:100%;box-sizing:border-box;font:600 28px/1 ui-monospace,monospace;letter-spacing:.3em;text-align:center;padding:14px;border:1px solid var(--line);border-radius:12px;background:transparent;color:inherit}
button{margin-top:12px;width:100%;padding:14px;border:0;border-radius:12px;background:var(--accent);color:#fff;font:600 17px/1 system-ui}
</style></head><body><main>${body}</main></body></html>`)
}

// 13/12/2026: the phone gets the pages and the data compressed (about 3 MB of text at each opening), and the log shows how long each took.
const TEXT = /^\/$|^\/api\/(companion|leads)$|\.(js|css)$/
function forPhone(req, res, path) {
  const t0 = Date.now()
  res.on('close', () => { if (path !== '/api/remote/events') console.log(`[phone] ${new Date().toTimeString().slice(0, 8)} ${req.method} ${path} ${res.statusCode} ${Date.now() - t0}ms${res.writableFinished ? '' : ' INTERRUPTED'}`) })
  if (req.method !== 'GET' || !TEXT.test(path) || !/\bgzip\b/.test(req.headers['accept-encoding'] || '')) return
  const { write, end, writeHead } = res
  const chunks = []
  const add = (c, enc) => { if (c && typeof c !== 'function') chunks.push(Buffer.from(c, typeof enc === 'string' ? enc : undefined)) }
  res.writeHead = (code, ...rest) => {
    res.statusCode = code
    for (const [k, v] of Object.entries(rest.find((x) => x && typeof x === 'object') || {})) res.setHeader(k, v)
    return res
  }
  res.write = (c, enc) => { add(c, enc); return true }
  res.end = (c, enc) => {
    add(c, enc)
    Object.assign(res, { write, end, writeHead })
    let body = Buffer.concat(chunks)
    if (res.statusCode === 200 && body.length > 1000 && !res.getHeader('Content-Encoding')) {
      body = gzipSync(body)
      res.setHeader('Content-Encoding', 'gzip')
      res.setHeader('Vary', 'Accept-Encoding')
    }
    if (res.statusCode === 200) res.setHeader('Content-Length', body.length)
    return body.length ? res.end(body) : res.end()
  }
}

export default function phoneRemote() {
  return {
    name: 'phone-remote',
    configureServer(server) {
      const pinFile = join(server.config.root, '.remote-pin')
      if (!existsSync(pinFile)) writeFileSync(pinFile, String(randomInt(100000, 1000000)) + '\n')
      const pin = readFileSync(pinFile, 'utf8').trim()
      const state = { enabled: false, wrong: 0, clients: new Set() }
      // On the network only if vite.config.js says so; the Mac app keeps the server on 127.0.0.1.
      const host = server.config.server.host
      const lan = host === true || (typeof host === 'string' && !['127.0.0.1', 'localhost', '::1'].includes(host))

      const broadcast = (msg, except) => {
        const data = `data: ${JSON.stringify(msg)}\n\n`
        for (const c of state.clients) if (c !== except) c.res.write(data)
      }
      const addresses = (port) =>
        Object.entries(networkInterfaces())
          .sort(([a], [b]) => (a === 'en0' ? -1 : b === 'en0' ? 1 : 0)) // en0 is the Wi-Fi on a Mac: the phone's network
          .flatMap(([, list]) => list)
          .filter((a) => a && a.family === 'IPv4' && !a.internal)
          .map((a) => `http://${a.address}:${port}`)
      // The Mac's Bonjour name stays the same when the Wi-Fi address changes, so an icon on the phone's Home Screen keeps working.
      const named = (port) => (/\.local$/i.test(hostname()) ? `http://${hostname().toLowerCase()}:${port}` : '')

      // Vite's own live-reload socket does not pass through the middlewares below: same gate for it.
      server.httpServer?.prependListener('upgrade', (req, socket) => {
        if (!isLocal(req.socket.remoteAddress) && !(state.enabled && cookieOf(req, 'ic_pin') === pin)) socket.destroy()
      })

      server.middlewares.use(async (req, res, next) => {
        const [path, qs = ''] = (req.url || '').split('?')
        const q = new URLSearchParams(qs)
        const local = isLocal(req.socket.remoteAddress)

        // ---- the gate: nothing leaves this Mac without the switch and the PIN
        if (!local) {
          if (!state.enabled)
            return page(res, 403, 'Phone access is off', '<h1>Phone access is off</h1><p>On the Mac, open Interview Companion, press <b>Phone</b> in the side bar and switch it on.</p>')
          if (path === '/remote') {
            if (q.get('pin') === pin) {
              state.wrong = 0
              res.statusCode = 302
              res.setHeader('Set-Cookie', `ic_pin=${pin}; Path=/; Max-Age=${60 * 60 * 24 * 30}; HttpOnly; SameSite=Lax`)
              res.setHeader('Location', q.get('pid') ? `/#/remote/${encodeURIComponent(q.get('pid'))}` : '/#/today')
              return res.end()
            }
            if (q.has('pin') && ++state.wrong >= 10) {
              state.enabled = false
              state.wrong = 0
              broadcast({ type: 'off' })
              return page(res, 403, 'Phone access is off', '<h1>Phone access is off</h1><p>Too many wrong PINs. Switch it on again from the Mac.</p>')
            }
            const wrong = q.has('pin') ? '<p style="color:var(--accent)">Wrong PIN, try again.</p>' : ''
            return page(res, 401, 'Interview Companion', `<h1>Interview Companion</h1><p>Type the PIN shown on the Mac (Phone, in the side bar).</p>${wrong}<form action="/remote" method="get"><input type="hidden" name="pid" value="${(q.get('pid') || '').replace(/[^a-z0-9-]/gi, '')}"><input name="pin" inputmode="numeric" autocomplete="one-time-code" maxlength="6" autofocus><button>Open</button></form>`)
          }
          if (cookieOf(req, 'ic_pin') !== pin) {
            res.statusCode = 302
            res.setHeader('Location', '/remote')
            return res.end()
          }
          forPhone(req, res, path)
          // Vite's live-reload script reloads the page whenever the connection drops (an iPhone does it at every screen lock): not on the phone.
          if (path === '/@vite/client') {
            res.setHeader('Content-Type', 'text/javascript')
            return res.end('export {}')
          }
        }

        try {
          if (path === '/api/remote/info' && req.method === 'GET') {
            if (!local) return json(res, 403, { error: 'laptop only' })
            const port = req.socket.localPort
            const phones = [...state.clients].filter((c) => c.role === 'phone').length
            return json(res, 200, { lan, enabled: state.enabled, pin, urls: lan ? addresses(port) : [], name: lan ? named(port) : '', phones })
          }
          if (path === '/api/remote/enable' && req.method === 'POST') {
            if (!local) return json(res, 403, { error: 'laptop only' })
            let body = ''
            for await (const c of req) body += c
            state.enabled = !!JSON.parse(body || '{}').on
            if (!state.enabled) broadcast({ type: 'off' })
            return json(res, 200, { enabled: state.enabled })
          }
          if (path === '/api/remote/events' && req.method === 'GET') {
            res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' })
            res.write(': connected\n\n')
            const client = { res, role: q.get('role') === 'phone' ? 'phone' : 'laptop' }
            state.clients.add(client)
            broadcast({ type: 'presence', phones: [...state.clients].filter((c) => c.role === 'phone').length })
            const ping = setInterval(() => res.write(': ping\n\n'), 20000)
            req.on('close', () => {
              clearInterval(ping)
              state.clients.delete(client)
              broadcast({ type: 'presence', phones: [...state.clients].filter((c) => c.role === 'phone').length })
            })
            return
          }
          if (path === '/api/remote/send' && req.method === 'POST') {
            let body = ''
            for await (const c of req) body += c
            const msg = JSON.parse(body || '{}')
            broadcast(msg)
            return json(res, 200, { ok: true })
          }
        } catch (e) {
          return json(res, 500, { error: String(e.message || e) })
        }
        next()
      })
    },
  }
}
