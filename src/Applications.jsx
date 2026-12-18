import React, { useEffect, useMemo, useState } from 'react'

// Job search: every application, its files in "CV & Cover Letter", the analysis and the next step.
// Edits are written to content/_applications/<id>.json through the dev server (npm run dev).

export const APP_STATUSES = [
  { id: 'draft', label: 'To send' },
  { id: 'applied', label: 'Applied' },
  { id: 'contact', label: 'In touch' },
  { id: 'interview', label: 'Interview' },
  { id: 'offer', label: 'Offer' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'closed', label: 'Closed' },
]
const statusLabel = Object.fromEntries(APP_STATUSES.map((s) => [s.id, s.label]))
const ACTIVE = ['draft', 'applied', 'contact', 'interview', 'offer']

const SORTS = [
  { id: 'recent', label: 'Most recent' },
  { id: 'company', label: 'Company A–Z' },
  { id: 'status', label: 'Status' },
]

const today = () => new Date().toISOString().slice(0, 10)
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

function useSelected() {
  const KEY = 'interview-companion:applications-selected'
  const [id, setId] = useState(() => {
    try {
      return localStorage.getItem(KEY) || ''
    } catch {
      return ''
    }
  })
  const set = (v) => {
    setId(v)
    try {
      localStorage.setItem(KEY, v)
    } catch {
      /* storage unavailable */
    }
  }
  return [id, set]
}

async function save(id, patch) {
  const res = await fetch(`/api/applications/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch) })
  if (!res.ok) throw new Error('save failed')
  return res.json()
}

function fileKind(name) {
  if (/cover[ _]?letter/i.test(name)) return 'Cover letter'
  if (/_CV_|CV_/.test(name)) return 'CV'
  return 'Other'
}

// Small markdown reader for the job description: headings, bullets, paragraphs.
function Markdown({ text }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  return (
    <div className="js-md">
      {blocks.map((b, i) => {
        if (b.startsWith('# ')) return <h3 key={i}>{b.slice(2)}</h3>
        if (b.startsWith('## ')) return <h4 key={i}>{b.slice(3)}</h4>
        const lines = b.split('\n')
        if (lines.every((l) => l.trim().startsWith('- ')))
          return (
            <ul key={i} className="st-list">
              {lines.map((l, j) => (
                <li key={j}>{l.trim().slice(2)}</li>
              ))}
            </ul>
          )
        return <p key={i}>{lines.join(' ')}</p>
      })}
    </div>
  )
}

function EditText({ value, onSave, placeholder, rows = 3 }) {
  const [v, setV] = useState(value || '')
  useEffect(() => setV(value || ''), [value])
  return (
    <textarea
      className="st-note js-edit"
      rows={rows}
      value={v}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== (value || '') && onSave(v)}
    />
  )
}

export default function Applications({ query = '', interviews = [], openInterview }) {
  const [apps, setApps] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [files, setFiles] = useState(null)
  const [status, setStatus] = useState('active')
  const [search, setSearch] = useState('')
  const [sort, setSort] = useState('recent')
  const [selected, setSelected] = useSelected()
  const [error, setError] = useState('')
  const [adding, setAdding] = useState(false)

  // Read the files again whenever the window gets focus, so changes made by Claude Code show up.
  useEffect(() => {
    const load = () => {
      fetch('/api/applications')
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((list) => {
          setApps(list)
          setLoaded(true)
        })
        .catch(() => {
          setLoaded(true)
          setError('Applications are read from files: start the app with npm run dev.')
        })
      fetch('/api/cv-files')
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then(setFiles)
        .catch(() => setFiles([]))
    }
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [])

  const patch = async (id, p) => {
    setApps((list) => list.map((a) => (a.id === id ? { ...a, ...p } : a)))
    try {
      await save(id, p)
      setError('')
    } catch {
      setError('Not saved: changes are written to file only while the app runs with npm run dev.')
    }
  }

  const filesOf = (a) =>
    (files || [])
      .filter((f) => (a.fileMatch || []).some((t) => f.name.includes(t)))
      .sort((x, y) => y.modified.localeCompare(x.modified))

  const q = (query || search).trim().toLowerCase()
  const counts = useMemo(() => {
    const c = { all: apps.length, active: apps.filter((a) => ACTIVE.includes(a.status)).length, toConfirm: apps.filter((a) => a.statusToConfirm).length, interviewed: apps.filter((a) => a.interviewed).length }
    APP_STATUSES.forEach((s) => (c[s.id] = apps.filter((a) => a.status === s.id).length))
    return c
  }, [apps])

  const shown = useMemo(() => {
    let list = apps
    if (status === 'active') list = list.filter((a) => ACTIVE.includes(a.status))
    else if (status === 'toConfirm') list = list.filter((a) => a.statusToConfirm)
    else if (status !== 'all') list = list.filter((a) => a.status === status)
    if (q) list = list.filter((a) => [a.company, a.role, a.notes, a.nextStep, a.location].join(' ').toLowerCase().includes(q))
    const order = Object.fromEntries(APP_STATUSES.map((s, i) => [s.id, i]))
    return [...list].sort((a, b) => {
      if (sort === 'company') return a.company.localeCompare(b.company) || (b.date || '').localeCompare(a.date || '')
      if (sort === 'status') return order[b.status] - order[a.status] || (b.date || '').localeCompare(a.date || '')
      return (b.date || '').localeCompare(a.date || '') || a.company.localeCompare(b.company)
    })
  }, [apps, status, q, sort])

  const current = shown.find((a) => a.id === selected) || shown[0]

  const addApplication = async (e) => {
    e.preventDefault()
    const form = new FormData(e.target)
    const company = String(form.get('company') || '').trim()
    const role = String(form.get('role') || '').trim()
    if (!company) return
    let id = slug(`${company} ${role}`)
    if (apps.some((a) => a.id === id)) id = `${id}-${Date.now() % 10000}`
    const app = {
      id, company, role, status: 'draft', statusToConfirm: false, date: today(), tier: '', match: null, location: '',
      nextStep: '', fileMatch: [company.replace(/\s+/g, '')], interviewId: '', folder: '', recruiter: { name: '', linkedin: '' },
      angle: '', roleFamily: '', keywords: [], strengths: [], gaps: [], positioning: '', outreach: '',
      history: [{ date: today(), event: 'Application created' }], notes: '',
    }
    setApps((list) => [app, ...list])
    setSelected(id)
    setStatus('active')
    setAdding(false)
    try {
      await save(id, app)
    } catch {
      setError('Not saved: changes are written to file only while the app runs with npm run dev.')
    }
  }

  const createInterview = async (a) => {
    try {
      const res = await fetch('/api/interviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company: a.company, role: a.role, applicationId: a.id }),
      })
      const { id } = await res.json()
      setApps((list) => list.map((x) => (x.id === a.id ? { ...x, interviewId: id } : x)))
      setError('Interview prep created. The page reloads to show it.')
      setTimeout(() => window.location.reload(), 900)
    } catch {
      setError('Could not create the interview prep: run the app with npm run dev.')
    }
  }

  return (
    <div className="stories applications">
      <div className="st-head">
        <div>
          <h1 className="page-title">Applications</h1>
          <p className="muted">Every application, its CV and cover letter, the analysis and the next step. Claude Code writes the same files.</p>
        </div>
        <div className="st-stats">
          <div>
            <b>{counts.all}</b>
            <span>applications</span>
          </div>
          <div className="won">
            <b>{counts.interviewed}</b>
            <span>reached an interview ({counts.all ? Math.round((counts.interviewed / counts.all) * 100) : 0}%)</span>
          </div>
          <div className="won">
            <b>{counts.interview}</b>
            <span>interviews in progress</span>
          </div>
          <div>
            <b>{counts.draft}</b>
            <span>to send</span>
          </div>
          <div className="lost">
            <b>{counts.toConfirm}</b>
            <span>status to confirm</span>
          </div>
          <button type="button" className="st-export" onClick={() => setAdding((v) => !v)}>
            <b>+</b>
            <span>new application</span>
          </button>
        </div>
      </div>

      {adding && (
        <form className="js-add" onSubmit={addApplication}>
          <input name="company" placeholder="Company" autoFocus />
          <input name="role" placeholder="Role" />
          <button type="submit" className="pill on">Add</button>
          <button type="button" className="pill" onClick={() => setAdding(false)}>Cancel</button>
        </form>
      )}

      <div className="st-toolbar">
        <input className="st-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search company, role, notes…" />
        <div className="pills">
          {[
            ['active', 'Active'],
            ['toConfirm', 'Status to confirm'],
            ...APP_STATUSES.map((s) => [s.id, s.label]),
            ['all', 'All'],
          ].map(([id, label]) => (
            <button key={id} type="button" className={`pill ${status === id ? 'on' : ''}`} onClick={() => setStatus(id)}>
              {label} <span className="muted small">{counts[id] ?? ''}</span>
            </button>
          ))}
        </div>
        <label className="st-select">
          Sort
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p className="js-error">{error}</p>}

      <div className="st-body js-body">
        <div className="st-list-col">
          <div className="st-group">
            {loaded && shown.length === 0 && <p className="muted" style={{ padding: 16 }}>No applications here.</p>}
            {shown.map((a) => (
              <button key={a.id} type="button" className={`st-row ${current?.id === a.id ? 'on' : ''}`} onClick={() => setSelected(a.id)}>
                <span className="st-row-main">
                  <span className="st-name">{a.company}</span>
                  <span className="st-sol">{a.role || 'Role not recorded'}</span>
                </span>
                <span className="st-row-side">
                  <span className={`outcome js-s-${a.status}`}>{statusLabel[a.status] || a.status}</span>
                  <span className="st-row-tags">
                    {a.statusToConfirm && <span className="js-confirm-mini" title="Status to confirm">?</span>}
                    {a.interviewed && <span className="role r-own">{a.roundReached ? `${a.roundReached.replace('Round ', 'R')} reached` : 'interviewed'}</span>}
                    {a.tier && <span className="role">{a.tier}-tier</span>}
                    <span className="muted small">{fmtDate(a.date)}</span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="st-detail-col">
          {current && (
            <Detail
              key={current.id}
              a={current}
              files={files === null ? null : filesOf(current)}
              patch={(p) => patch(current.id, p)}
              interviews={interviews}
              openInterview={openInterview}
              createInterview={() => createInterview(current)}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function Detail({ a, files, patch, interviews, openInterview, createInterview }) {
  const [event, setEvent] = useState('')
  const [showJd, setShowJd] = useState(false)
  const [copied, setCopied] = useState(false)
  const hasInterview = a.interviewId && interviews.some((i) => i.id === a.interviewId)
  const groups = ['CV', 'Cover letter', 'Other'].map((k) => [k, (files || []).filter((f) => fileKind(f.name) === k)]).filter(([, l]) => l.length)

  const addEvent = () => {
    if (!event.trim()) return
    patch({ history: [...(a.history || []), { date: today(), event: event.trim() }] })
    setEvent('')
  }

  return (
    <article className="st-detail">
      <div className="st-d-head">
        <div>
          <p className="eyebrow">{a.location || 'Location not recorded'}</p>
          <h2>{a.company}</h2>
          <p className="st-alias">{a.role || 'Role not recorded'}</p>
        </div>
        <div className="st-d-actions">
          <select className={`js-status js-s-${a.status}`} value={a.status} onChange={(e) => patch({ status: e.target.value, statusToConfirm: false, history: [...(a.history || []), { date: today(), event: `Status: ${statusLabel[e.target.value]}` }] })}>
            {APP_STATUSES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {a.statusToConfirm && (
        <p className="js-confirm">
          Status reconstructed from the CV files, not confirmed. Choose the real status above, or
          <button type="button" className="toggle minor" onClick={() => patch({ statusToConfirm: false })}>
            confirm “{statusLabel[a.status]}”
          </button>
        </p>
      )}

      <dl className="st-meta">
        <div>
          <dt>Date</dt>
          <dd>{fmtDate(a.date)}</dd>
        </div>
        <div>
          <dt>Tier · match</dt>
          <dd>
            <select className="js-inline" value={a.tier || ''} onChange={(e) => patch({ tier: e.target.value })}>
              <option value="">—</option>
              <option value="A">A-tier</option>
              <option value="B">B-tier</option>
              <option value="C">C-tier</option>
            </select>
            {a.match != null && <span className="js-match"> · {a.match}%</span>}
          </dd>
        </div>
        <div>
          <dt>Reached an interview</dt>
          <dd>
            <select className="js-inline" value={a.interviewed === true ? 'yes' : a.interviewed === false ? 'no' : ''} onChange={(e) => patch({ interviewed: e.target.value === '' ? null : e.target.value === 'yes' })}>
              <option value="">—</option>
              <option value="yes">Yes</option>
              <option value="no">No</option>
            </select>
          </dd>
        </div>
        <div>
          <dt>Round reached</dt>
          <dd>
            <select className="js-inline" value={a.roundReached || ''} onChange={(e) => patch({ roundReached: e.target.value, ...(e.target.value ? { interviewed: true } : {}) })}>
              <option value="">—</option>
              {['Round 1', 'Round 2', 'Round 3', 'Round 4', 'Final round'].map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </dd>
        </div>
        {a.roleFamily && (
          <div>
            <dt>Role family · angle</dt>
            <dd>
              {a.roleFamily}
              {a.angle && ` · ${a.angle}`}
            </dd>
          </div>
        )}
        {a.recruiter?.name && (
          <div>
            <dt>Recruiter</dt>
            <dd>{a.recruiter.name}</dd>
          </div>
        )}
      </dl>

      <section className="st-block">
        <h4>Next step</h4>
        <EditText value={a.nextStep} onSave={(v) => patch({ nextStep: v })} placeholder="What happens next, and who does it" rows={2} />
      </section>

      <section className="st-block">
        <h4>Files in “CV &amp; Cover Letter”</h4>
        {files === null && <p className="muted small">Loading…</p>}
        {files !== null && files.length === 0 && <p className="muted small">No files found for this application (or the app is not running with npm run dev).</p>}
        {groups.map(([kind, list]) => (
          <div key={kind} className="js-files">
            <p className="js-files-kind">{kind}</p>
            {list.map((f, i) => (
              <a key={f.name} className={`js-file ${i === 0 ? 'latest' : ''}`} href={`/cv-files/${encodeURIComponent(f.name)}`} target="_blank" rel="noreferrer">
                <span className="js-ext">{f.name.split('.').pop()}</span>
                <span className="js-fname">{f.name}</span>
                <span className="muted small">{fmtDate(f.modified)}</span>
              </a>
            ))}
          </div>
        ))}
      </section>

      {(hasInterview || a.status === 'interview') && (
        <section className="st-block js-interview">
          <h4>Interview prep</h4>
          {hasInterview ? (
            <button type="button" className="pill on" onClick={() => openInterview(a.interviewId)}>
              Open the interview prep for {a.company}
            </button>
          ) : (
            <button type="button" className="pill" onClick={createInterview}>
              Create the interview prep (Job position, Company, People…)
            </button>
          )}
          {a.folder && <p className="muted small">Working folder: {a.folder}</p>}
        </section>
      )}

      {a.positioning && (
        <section className="st-block">
          <h4>How to position myself</h4>
          <p className="st-summary">{a.positioning}</p>
        </section>
      )}

      {(a.strengths?.length > 0 || a.gaps?.length > 0) && (
        <div className="st-two">
          {a.strengths?.length > 0 && (
            <section className="st-block">
              <h4>What matches</h4>
              <ul className="st-list ok">
                {a.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </section>
          )}
          {a.gaps?.length > 0 && (
            <section className="st-block">
              <h4>Gaps and how to bridge them</h4>
              <ul className="st-list flag">
                {a.gaps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {a.keywords?.length > 0 && (
        <section className="st-block">
          <h4>ATS keywords from the job description</h4>
          <div className="chips">
            {a.keywords.map((k) => (
              <span key={k} className="chip kw">
                {k}
              </span>
            ))}
          </div>
        </section>
      )}

      {a.outreach && (
        <section className="st-block">
          <h4>LinkedIn message</h4>
          <div className="st-mine">
            <p style={{ whiteSpace: 'pre-wrap' }}>{a.outreach}</p>
          </div>
          <button
            type="button"
            className="toggle minor"
            onClick={() => {
              navigator.clipboard?.writeText(a.outreach)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? 'Copied' : 'Copy message'}
          </button>
        </section>
      )}

      {a.jd && (
        <section className="st-block">
          <button type="button" className="toggle minor" onClick={() => setShowJd((v) => !v)}>
            {showJd ? 'Hide the job description' : 'Show the job description'}
          </button>
          {showJd && <Markdown text={a.jd} />}
        </section>
      )}

      <section className="st-block">
        <h4>History</h4>
        <ul className="st-list steps">
          {(a.history || []).map((h, i) => (
            <li key={i}>
              <span className="muted small">{fmtDate(h.date)}</span> · {h.event}
            </li>
          ))}
        </ul>
        <div className="js-add-event">
          <input value={event} onChange={(e) => setEvent(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addEvent()} placeholder="Add an event: recruiter replied, call booked…" />
          <button type="button" className="pill" onClick={addEvent}>
            Add
          </button>
        </div>
      </section>

      <section className="st-block">
        <h4>My notes</h4>
        <EditText value={a.notes} onSave={(v) => patch({ notes: v })} placeholder="Anything to remember about this application" rows={4} />
      </section>
    </article>
  )
}
