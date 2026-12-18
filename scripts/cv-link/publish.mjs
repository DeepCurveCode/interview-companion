// CV link (opt-in: profile.cvLink.enabled): some forms ask for a link to the CV, not a file.
// Publishes one CV PDF on your own static website, deployed from a git repo on every push (profile.cvLink.siteRepo, baseUrl).
//   URL: <baseUrl>/cv/<random code>/<fileName>
//   - one link per application; a newer CV for the same application replaces the file and keeps the same link;
//   - not linked from the site; hide /cv/* from search engines on your host;
//   - «Remove the link» deletes the file from the site (a new push).
// State: content/_state/cv-links.json. Git commands run one at a time; the app never touches any other file of the site.
import { execFile } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { profile, expandHome } from '../profile.mjs'

const CL = profile.cvLink || {}
const SITE = expandHome(CL.siteRepo || join(homedir(), 'my-website'))
const BASE = String(CL.baseUrl || '').replace(/\/$/, '')
const NAME = CL.fileName || 'CV.pdf'
let chain = Promise.resolve()
const watching = new Set() // URLs being checked now (after a restart of the app, list() starts the check again)
const serial = (fn) => (chain = chain.then(fn, fn))
const git = (...args) => new Promise((ok, ko) => execFile('git', ['-C', SITE, ...args], { timeout: 120000 }, (e, out, err) => (e ? ko(new Error((err || e.message).trim().split('\n').pop())) : ok(String(out).trim()))))

export function cvLinks({ contentDir, cvDir }) {
  const file = join(contentDir, '_state', 'cv-links.json')
  const read = () => { try { return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {} } catch { return {} } }
  const write = (appId, rec) => { const all = read(); if (rec) all[appId] = rec; else delete all[appId]; writeFileSync(file, JSON.stringify(all, null, 2) + '\n'); return all[appId] || null }
  const okFile = (f) => typeof f === 'string' && /\.pdf$/i.test(f) && !f.includes('/') && !f.includes('..') && existsSync(join(cvDir, f))

  // the site folder must be clean outside public/cv/, so a push never carries your own unfinished work
  const clean = async () => {
    const dirty = (await git('status', '--porcelain')).split('\n').filter((l) => l && !l.slice(3).startsWith('public/cv/'))
    if (dirty.length) throw new Error(`The site folder ${SITE} has other unsaved changes: nothing was published`)
  }
  const push = async (msg) => { await git('commit', '-m', msg); await git('push', 'origin', 'main') }

  // after the push, your host builds the site (about 1–3 minutes): check the URL until it serves this file
  const watchLive = (appId, url, size, wantGone) => {
    if (watching.has(url)) return
    watching.add(url)
    const t0 = Date.now()
    const tick = async () => {
      const cur = read()[appId]
      if (!cur || cur.url !== url || !['publishing', 'removing'].includes(cur.status) || cur.status !== (wantGone ? 'removing' : 'publishing')) return watching.delete(url)
      try {
        const r = await fetch(url + '?t=' + Date.now(), { method: 'HEAD', cache: 'no-store' })
        const len = +(r.headers.get('content-length') || 0)
        if (!wantGone && r.ok && (!size || len === size)) { watching.delete(url); return write(appId, { ...cur, status: 'live', liveAt: new Date().toISOString() }) }
        if (wantGone && r.status === 404) { watching.delete(url); return write(appId, { ...cur, status: 'removed', removedAt: new Date().toISOString() }) }
      } catch { /* offline for a moment: try again */ }
      if (Date.now() - t0 > 10 * 60000) { watching.delete(url); return write(appId, { ...cur, status: 'error', error: wantGone ? 'The site still shows the file after 10 minutes' : 'The site did not show the file after 10 minutes: check the deploy on GitHub (Actions)' }) }
      setTimeout(tick, 10000)
    }
    setTimeout(tick, 20000)
  }

  return {
    list: () => {
      const all = read()
      Object.entries(all).forEach(([id, r]) => { if (r.status === 'publishing' && existsSync(join(cvDir, r.file))) watchLive(id, r.url, statSync(join(cvDir, r.file)).size, false); if (r.status === 'removing') watchLive(id, r.url, 0, true) })
      return all
    },
    publish: ({ appId, file: f }) => serial(async () => {
      if (!appId || !okFile(f)) throw new Error('Choose a CV PDF from CV & Cover Letter/')
      if (!existsSync(join(SITE, '.git'))) throw new Error(`The site folder ${SITE} is missing`)
      const was = read()[appId]
      const dir = was && was.dir && was.status !== 'removed' ? was.dir : randomBytes(5).toString('hex')
      const url = `${BASE}/cv/${dir}/${NAME}`
      await clean()
      await git('pull', '--ff-only', 'origin', 'main')
      mkdirSync(join(SITE, 'public', 'cv', dir), { recursive: true })
      copyFileSync(join(cvDir, f), join(SITE, 'public', 'cv', dir, NAME))
      await git('add', '--', `public/cv/${dir}/${NAME}`)
      const changed = (await git('status', '--porcelain', '--', `public/cv/${dir}`)).length > 0
      const rec = { file: f, dir, url, at: new Date().toISOString(), status: 'publishing' }
      if (!changed && was && was.status === 'live') return write(appId, { ...was, file: f })
      if (changed) await push('CV link update')
      write(appId, rec)
      watchLive(appId, url, statSync(join(cvDir, f)).size, false)
      return rec
    }),
    remove: ({ appId }) => serial(async () => {
      const was = read()[appId]
      if (!was || !was.dir) throw new Error('No link for this application')
      await clean()
      await git('pull', '--ff-only', 'origin', 'main')
      if (existsSync(join(SITE, 'public', 'cv', was.dir))) {
        await git('rm', '-r', '-q', '--', `public/cv/${was.dir}`)
        await push('CV link removed')
      }
      const rec = write(appId, { ...was, status: 'removing', at: new Date().toISOString() })
      watchLive(appId, was.url, 0, true)
      return rec
    }),
  }
}
