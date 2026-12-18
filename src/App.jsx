import React, { useEffect, useMemo, useRef, useState } from 'react'
import { interviews, customerStories } from './content.js'
import { useStore } from './store.js'
import Simulator from './Simulator.jsx'
import Stories from './Stories.jsx'
import Applications from './Applications.jsx'

const STATUSES = [
  { id: 'todo', label: 'To study' },
  { id: 'learning', label: 'In progress' },
  { id: 'done', label: 'Mastered' },
]

// Sidebar order is the same for every interview: Job search on top (all applications),
// then the interview prep: the role first, then the company (its section title is the
// company name), then everything about me.
const VIEWS = [
  { id: 'applications', label: 'Applications', group: 'job' },
  { id: 'gia', label: 'Aptitude test practice', group: 'job' },
  { id: 'position', label: 'Job position', group: 'top' },
  { id: 'company', label: 'Company', group: 'company' },
  { id: 'people', label: 'People', group: 'company' },
  { id: 'gtm', label: 'Go-to-market', group: 'company' },
  { id: 'today', label: 'Today', group: 'me' },
  { id: 'playbook', label: 'Questions & answers', group: 'me' },
  { id: 'results', label: 'Results & stories', group: 'me' },
  { id: 'stories', label: 'Customer stories', group: 'me' },
  { id: 'asks', label: 'Questions to ask', group: 'me' },
  { id: 'verify', label: 'Open points', group: 'me' },
  { id: 'round', label: 'Actual questions', group: 'me' },
  { id: 'notes', label: 'My notes', group: 'me' },
]

/* ---------- small helpers ---------- */

function Inline({ text }) {
  const parts = String(text).split(/(\*\*[^*]+\*\*)/g)
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  )
}

function Rich({ text, className = '' }) {
  if (!text) return null
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean)
  return (
    <div className={`rich ${className}`}>
      {blocks.map((block, i) => {
        const lines = block.split('\n')
        if (lines.every((l) => l.trim().startsWith('- '))) {
          return (
            <ul key={i}>
              {lines.map((l, j) => (
                <li key={j}>
                  <Inline text={l.trim().slice(2)} />
                </li>
              ))}
            </ul>
          )
        }
        return (
          <p key={i}>
            <Inline text={lines.join(' ')} />
          </p>
        )
      })}
    </div>
  )
}

const words = (text) => (text ? text.trim().split(/\s+/).length : 0)

function matches(question, query) {
  if (!query) return true
  const hay = [question.question, question.topic, question.answer, question.short, question.followup, ...question.keywords, ...question.keyMessages]
    .join(' ')
    .toLowerCase()
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => hay.includes(term))
}

function formatDate(iso) {
  if (!iso) return ''
  const d = new Date(`${iso}T12:00:00`)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
}

function StatusPicker({ value, onChange }) {
  return (
    <div className="status-picker" role="group" aria-label="Study status">
      {STATUSES.map((s) => (
        <button key={s.id} type="button" className={`status-btn ${s.id} ${value === s.id ? 'on' : ''}`} onClick={() => onChange(s.id)}>
          <span className="dot" />
          {s.label}
        </button>
      ))}
    </div>
  )
}

function Badge({ status }) {
  return status === 'approved' ? <span className="badge approved">Approved</span> : <span className="badge draft">Draft</span>
}

function Numbers({ items }) {
  if (!items?.length) return null
  return (
    <div className="chips">
      {items.map((n, i) => (
        <span className="chip" key={i}>
          <b>{n.value}</b>
          {n.label}
        </span>
      ))}
    </div>
  )
}

/* ---------- playbook card ---------- */

function QuestionCard({ q, status, onStatus, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen)
  const [showRef, setShowRef] = useState(false)
  const [showVersions, setShowVersions] = useState(false)
  return (
    <article className={`card q-card ${q.status}`} id={q.id}>
      <header className="q-head">
        <div className="q-meta">
          <span className="q-num">{q.id.toUpperCase()}</span>
          <span className="q-topic">{q.topic}</span>
          <Badge status={q.status} />
          {q.expected && <span className="badge soft">Expected question</span>}
          <span className="q-time">{q.minutes}</span>
        </div>
        <h3 className="q-text">{q.question}</h3>
      </header>

      {q.draftNote && <p className="draft-note">{q.draftNote}</p>}

      <div className="q-grid">
        <section>
          <h4>Key messages</h4>
          <ul className="keylist">
            {q.keyMessages.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </section>
        <section>
          <h4>Numbers</h4>
          <Numbers items={q.numbers} />
        </section>
      </div>

      <section className="q-short">
        <h4>Quick review</h4>
        <Rich text={q.short} />
      </section>

      <button type="button" className="toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? 'Hide full answer' : 'Show full answer'}
        <span className="muted"> · {words(q.answer)} words</span>
      </button>
      {open && (
        <div className="answer">
          <Rich text={q.answer} />
          {q.followup && (
            <>
              <h4>If they dig deeper</h4>
              <Rich text={q.followup} />
            </>
          )}
        </div>
      )}

      {q.followups.length > 0 && (
        <section className="q-follow">
          <h4>Likely follow-ups</h4>
          <ul>
            {q.followups.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </section>
      )}

      {q.reference && (
        <>
          <button type="button" className="toggle minor" aria-expanded={showRef} onClick={() => setShowRef(!showRef)}>
            {showRef ? 'Hide long reference version' : 'Show long reference version'}
            <span className="muted"> · {words(q.reference)} words</span>
          </button>
          {showRef && (
            <div className="answer reference">
              <Rich text={q.reference} />
            </div>
          )}
        </>
      )}

      {q.versions?.length > 0 && (
        <>
          <button type="button" className="toggle minor" aria-expanded={showVersions} onClick={() => setShowVersions(!showVersions)}>
            {showVersions ? 'Hide earlier versions' : `Earlier versions (${q.versions.length})`}
          </button>
          {showVersions &&
            q.versions.map((v) => (
              <div className="answer reference" key={v.file}>
                <p className="muted small">{v.file}</p>
                <Rich text={v.answer} />
              </div>
            ))}
        </>
      )}

      <footer className="q-foot">
        <StatusPicker value={status} onChange={onStatus} />
        {q.confirmed && <span className="muted small">Confirmed {q.confirmed}</span>}
      </footer>
    </article>
  )
}

/* ---------- views ---------- */

function Today({ iv, progress, go }) {
  const sarah = iv.people[0]
  return (
    <>
      <section className="hero card">
        <p className="eyebrow">
          {iv.stage} · {formatDate(iv.date)}
        </p>
        <h1>
          {iv.company} <em>{iv.role}</em>
        </h1>
        <p className="lead">{iv.format}</p>
        <div className="hero-stats">
          <div>
            <b>{progress.approved}</b>
            <span>approved answers</span>
          </div>
          <div>
            <b>{progress.drafts}</b>
            <span>drafts</span>
          </div>
          <div>
            <b>
              {progress.done}/{progress.approved}
            </b>
            <span>mastered</span>
          </div>
          <div>
            <b>{progress.open}</b>
            <span>open points</span>
          </div>
        </div>
      </section>

      <section className="card">
        <h2>What they should remember</h2>
        <p className="muted small">{iv.mustRemember.source}</p>
        <ol className="remember">
          {iv.mustRemember.items.map((m, i) => (
            <li key={i}>{m}</li>
          ))}
        </ol>
      </section>

      <div className="two">
        <section className="card">
          <h2>{sarah.name}</h2>
          <p className="muted">{sarah.role}</p>
          <ul className="keylist">
            {sarah.priorities.slice(0, 4).map((p, i) => (
              <li key={i}>
                <b>{p.criterion}.</b> {p.signal}
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => go('people')}>
            Full profile
          </button>
        </section>
        <section className="card">
          <h2>Before the call</h2>
          <ul className="keylist">
            {iv.toVerify.slice(0, 4).map((v) => (
              <li key={v.id}>{v.text}</li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => go('verify')}>
            All open points
          </button>
        </section>
      </div>
    </>
  )
}

function Company({ iv, query }) {
  const q = query.toLowerCase()
  return (
    <>
      <h1 className="page-title">{iv.company}</h1>
      <p className="legend">
        <span className="tag fact">fact</span> public source or your documents
        <span className="tag inference">inference</span> reasoned from the facts
        <span className="tag hypothesis">hypothesis</span> to validate
        <span className="tag to-verify">to verify</span> not yet known
      </p>
      {iv.companyProfile.map((section, i) => {
        const items = section.items.filter((it) => !q || `${it.label} ${it.text}`.toLowerCase().includes(q))
        if (!items.length) return null
        return (
          <details className="card section" key={section.title} open={i < 2 || !!q}>
            <summary>
              <h2>{section.title}</h2>
              <span className="muted small">{items.length} items</span>
            </summary>
            {section.note && <p className="draft-note">{section.note}</p>}
            <dl className="facts">
              {items.map((it, j) => (
                <div className="fact-row" key={j}>
                  <dt>{it.label}</dt>
                  <dd>
                    {it.text}
                    <span className="fact-meta">
                      <span className={`tag ${it.tag.replace(' ', '-')}`}>{it.tag}</span>
                      {it.source}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
          </details>
        )
      })}
    </>
  )
}

const FIT = { strong: 'Strong match', partial: 'Partial: bridge it', gap: 'Gap' }

function Position({ iv, query, openQuestion }) {
  const pos = iv.position
  const [fit, setFit] = useState('all')
  if (!pos) return <p className="empty">No job position breakdown for this interview yet.</p>
  const q = query.toLowerCase()
  const reqs = pos.requirements.filter(
    (r) => (fit === 'all' || r.fit === fit) && (!q || `${r.jd} ${r.means} ${r.evidence}`.toLowerCase().includes(q)),
  )
  const count = (f) => pos.requirements.filter((r) => r.fit === f).length
  return (
    <>
      <p className="eyebrow">Job position</p>
      <h1 className="page-title">{pos.title}</h1>
      <p className="lead">{pos.summary}</p>

      <section className="card">
        <h2>Where the time goes</h2>
        <ul className="split">
          {pos.timeSplit.map((t) => (
            <li key={t.area}>
              <span className="split-label">
                <b>{t.area}</b>
                <span className="muted small">{t.covers}</span>
              </span>
              <span className="split-bar">
                <span style={{ width: `${(t.share / 35) * 100}%` }} />
              </span>
              <span className="split-num">~{t.share}%</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2>Their keywords</h2>
        <p className="muted small">The words the job description uses. Echo them where they are true for you.</p>
        {pos.keywords.map((k) => (
          <div className="kw-row" key={k.group}>
            <h4>{k.group}</h4>
            <div className="chips">
              {k.words.map((w) => (
                <span className="chip kw" key={w}>
                  {w}
                </span>
              ))}
            </div>
          </div>
        ))}
      </section>

      <h2 className="sub-title">Requirements and your experience</h2>
      <div className="filters">
        <div className="pills">
          <button type="button" className={`pill ${fit === 'all' ? 'on' : ''}`} onClick={() => setFit('all')}>
            All · {pos.requirements.length}
          </button>
          <button type="button" className={`pill ${fit === 'strong' ? 'on' : ''}`} onClick={() => setFit('strong')}>
            Strong · {count('strong')}
          </button>
          <button type="button" className={`pill ${fit === 'partial' ? 'on' : ''}`} onClick={() => setFit('partial')}>
            Partial · {count('partial')}
          </button>
        </div>
      </div>
      {reqs.map((r, i) => (
        <article className={`card req ${r.fit}`} key={i}>
          <div className="req-head">
            <p className="req-jd">“{r.jd}”</p>
            <span className={`fit ${r.fit}`}>{FIT[r.fit]}</span>
          </div>
          <dl className="req-body">
            <div>
              <dt>What it means</dt>
              <dd>{r.means}</dd>
            </div>
            <div>
              <dt>Your experience</dt>
              <dd>
                {r.evidence} <span className="src">{r.source}</span>
              </dd>
            </div>
            {r.bridge && (
              <div>
                <dt>{r.fit === 'strong' ? 'Say it' : 'Bridge'}</dt>
                <dd className="bridge">{r.bridge}</dd>
              </div>
            )}
          </dl>
          {r.used?.length > 0 && (
            <p className="used">
              <span className="muted small">Already in your answers:</span>
              {r.used.map((id) => (
                <button key={id} type="button" className="pill" onClick={() => openQuestion(id)}>
                  {id.toUpperCase()}
                </button>
              ))}
            </p>
          )}
        </article>
      ))}

      <section className="card">
        <h2>Who they don't want</h2>
        <dl className="facts">
          {pos.dontWant.map((x) => (
            <div className="fact-row" key={x.trait}>
              <dt>
                {x.trait}
                <span className="muted small block">{x.jd}</span>
              </dt>
              <dd>{x.antidote}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="two">
        <section className="card">
          <h2>Stakeholders</h2>
          <dl className="facts compact">
            {pos.stakeholders.map(([who, what]) => (
              <div className="fact-row" key={who}>
                <dt>{who}</dt>
                <dd>{what}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="card">
          <h2>Between the lines</h2>
          <p className="muted small">{pos.hidden.note}</p>
          <ul className="keylist">
            {pos.hidden.items.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ul>
        </section>
      </div>
      <p className="src">Source: {pos.source}</p>
    </>
  )
}

function GtmBlock({ b }) {
  const asCards = b.type === 'table' && b.columns.length >= 5
  return (
    <section className="card gtm-block">
      <header className="gtm-head">
        <h2>{b.title}</h2>
        <span className={`tag ${b.tag.replace(' ', '-')}`}>{b.tag}</span>
      </header>

      {b.type === 'lines' && (
        <ul className="say">
          {b.lines.map((l, j) => (
            <li key={j}>{l}</li>
          ))}
        </ul>
      )}

      {b.type === 'list' && (
        <ul className="keylist roomy">
          {b.items.map((it, j) => (
            <li key={j}>{it}</li>
          ))}
        </ul>
      )}

      {b.type === 'table' && asCards && (
        <div className="row-cards">
          {b.rows.map((row, j) => (
            <article className="row-card" key={j}>
              <h3>{row[0]}</h3>
              <dl>
                {row.slice(1).map((cell, k) => (
                  <div key={k}>
                    <dt>{b.columns[k + 1]}</dt>
                    <dd>{cell}</dd>
                  </div>
                ))}
              </dl>
            </article>
          ))}
        </div>
      )}

      {b.type === 'table' && !asCards && (
        <div className="table-wrap">
          <table className="roomy">
            <thead>
              <tr>
                {b.columns.map((c) => (
                  <th key={c}>{c}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {b.rows.map((row, j) => (
                <tr key={j}>
                  {row.map((cell, k) => (k === 0 ? <th key={k}>{cell}</th> : <td key={k}>{cell}</td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {b.type === 'accounts' && (
        <>
          <p className="acc-intro">{b.intro}</p>
          {b.industries.map((ind) => (
            <details className="industry" key={ind.name} open>
              <summary>
                <h3>{ind.name}</h3>
                <span className="muted small">
                  {ind.markets.map((m) => `${m.accounts.length} ${m.name}`).join(' · ')}
                </span>
              </summary>
              <p className="angle">{ind.angle}</p>
              {ind.proof && (
                <p className="proof">
                  <b>Your proof.</b> {ind.proof}
                </p>
              )}
              <div className="countries">
                {ind.markets.map((m) => (
                  <div key={m.name}>
                    <h4>{m.name}</h4>
                    <ul>
                      {m.accounts.map((acc) => (
                        <li key={acc.name}>
                          <b>{acc.name}</b>
                          <span>{acc.what}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </>
      )}

      {b.type === 'steps' && (
        <ol className="steps">
          {b.steps.map((st, j) => (
            <li key={j}>
              <span className="when">{st.when}</span>
              <div>
                <h3>{st.title}</h3>
                <p>{st.text}</p>
                {st.gate && (
                  <p className="gate">
                    <b>Gate.</b> {st.gate}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {b.note && <p className="gtm-note">{b.note}</p>}
      {b.links && (
        <ul className="links">
          {b.links.map(([label, url]) => (
            <li key={url}>
              <a href={url} target="_blank" rel="noreferrer">
                {label}
              </a>
            </li>
          ))}
        </ul>
      )}
      {b.proof && (
        <p className="proof">
          <b>Your proof.</b> {b.proof}
        </p>
      )}
      <p className="src">Source: {b.source}</p>
    </section>
  )
}

function Gtm({ iv, query, store, update }) {
  const g = iv.gtm
  const [chapter, setChapter] = useState(g?.chapters?.[0]?.id)
  if (!g) return <p className="empty">No go-to-market notes for this interview yet.</p>
  const q = query.toLowerCase()
  const searching = !!q
  const blocks = searching ? g.blocks.filter((b) => JSON.stringify(b).toLowerCase().includes(q)) : g.blocks.filter((b) => b.chapter === chapter)
  const current = g.chapters.find((c) => c.id === chapter)
  const pick = (id) => {
    setChapter(id)
    document.querySelector('.content')?.scrollTo({ top: 0 })
  }
  const index = g.chapters.findIndex((c) => c.id === chapter)
  const next = g.chapters[index + 1]
  return (
    <div className="gtm">
      <h1 className="page-title">{g.title}</h1>
      <p className="lead">{g.intro}</p>

      {!searching && (
        <nav className="chapters" aria-label="Go-to-market chapters">
          {g.chapters.map((c, i) => (
            <button key={c.id} type="button" className={chapter === c.id ? 'on' : ''} aria-current={chapter === c.id ? 'page' : undefined} onClick={() => pick(c.id)}>
              <span className="ch-num">{i + 1}</span>
              <span className="ch-text">
                <b>{c.label}</b>
                <span>{c.hint}</span>
              </span>
            </button>
          ))}
        </nav>
      )}

      {searching && <p className="muted">{blocks.length} sections match “{query}”.</p>}
      {!searching && chapter === 'numbers' && <Simulator values={store.sim || {}} onChange={(sim) => update((prev) => ({ ...prev, sim }))} model={g.model} company={iv.company} />}
      {blocks.map((b) => (
        <GtmBlock key={b.title} b={b} />
      ))}

      {!searching && next && (
        <button type="button" className="next-chapter" onClick={() => pick(next.id)}>
          <span className="muted small">Next</span>
          <b>{next.label}</b>
          <span className="muted small">{next.hint}</span>
        </button>
      )}
    </div>
  )
}

function People({ iv }) {
  return (
    <>
      <h1 className="page-title">People in the process</h1>
      {iv.people.map((p) => (
        <section className="card" key={p.name}>
          <p className="eyebrow">{p.stage}</p>
          <h2>{p.name}</h2>
          <p className="muted">{p.role}</p>

          <h4>Verified</h4>
          <ul className="sourced">
            {p.verified.map((v, i) => (
              <li key={i}>
                {v.text} <span className="src">{v.source}</span>
              </li>
            ))}
          </ul>

          <h4>Not verified</h4>
          <ul className="unverified">
            {p.unverified.map((u, i) => (
              <li key={i}>{u}</li>
            ))}
          </ul>

          {p.priorities.length > 0 && (
            <>
              <h4>What they are likely to score</h4>
              <dl className="facts">
                {p.priorities.map((x, i) => (
                  <div className="fact-row" key={i}>
                    <dt>{x.criterion}</dt>
                    <dd>{x.signal}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}

          {p.avoid.length > 0 && (
            <>
              <h4>Avoid</h4>
              <ul className="keylist avoid">
                {p.avoid.map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </>
          )}
        </section>
      ))}
    </>
  )
}

function Playbook({ iv, query, store, setStatus, focusId, setFocusId }) {
  const [topic, setTopic] = useState('All')
  const [statusFilter, setStatusFilter] = useState('all')
  const topics = ['All', ...new Set(iv.questions.map((q) => q.topic))]
  const list = iv.questions.filter(
    (q) =>
      (topic === 'All' || q.topic === topic) &&
      matches(q, query) &&
      (statusFilter === 'all' || (store.status[q.id] || 'todo') === statusFilter),
  )
  const current = list.find((q) => q.id === focusId) || list[0]
  const approved = iv.questions.filter((q) => q.status === 'approved').length
  return (
    <div className="qa">
      <header className="st-head">
        <div>
          <p className="eyebrow">{iv.company} · {iv.stage}</p>
          <h1 className="page-title">Questions &amp; answers</h1>
        </div>
        <div className="st-stats">
          <div>
            <b>{iv.questions.length}</b>
            <span>questions</span>
          </div>
          <div className="won">
            <b>{approved}</b>
            <span>approved answers</span>
          </div>
          <div>
            <b>{iv.questions.length - approved}</b>
            <span>drafts</span>
          </div>
          <div>
            <b>{iv.questions.filter((q) => store.status[q.id] === 'done').length}</b>
            <span>mastered</span>
          </div>
        </div>
      </header>
      <div className="filters">
        <div className="pills">
          {topics.map((t) => (
            <button key={t} type="button" className={`pill ${topic === t ? 'on' : ''}`} onClick={() => setTopic(t)}>
              {t}
            </button>
          ))}
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by study status">
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {list.length === 0 && <p className="empty">No question matches. Clear the search or the filters.</p>}
      {list.length > 0 && (
        <div className="qa-body">
          <ol className="qa-index">
            {list.map((q) => {
              const st = store.status[q.id] || 'todo'
              return (
                <li key={q.id}>
                  <button type="button" className={`qa-row ${current && current.id === q.id ? 'on' : ''} ${q.status}`} onClick={() => setFocusId(q.id)}>
                    <span className="qa-row-top">
                      <span className="q-num">{q.id.toUpperCase()}</span>
                      <span className="q-topic">{q.label || q.topic}</span>
                      <span className={`qa-dot ${st}`} title={STATUSES.find((s) => s.id === st)?.label} />
                    </span>
                    <span className="qa-q">{q.question}</span>
                    <span className="qa-row-foot">
                      <Badge status={q.status} />
                      {q.minutes && <span className="muted small">{q.minutes}</span>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ol>
          <div className="qa-detail">
            {current && <QuestionCard key={current.id} q={current} status={store.status[current.id] || 'todo'} onStatus={(s) => setStatus(current.id, s)} defaultOpen />}
          </div>
        </div>
      )}
    </div>
  )
}

function Results({ iv, query }) {
  const q = query.toLowerCase()
  const results = iv.results.filter((r) => !q || `${r.value} ${r.label} ${r.detail} ${r.group}`.toLowerCase().includes(q))
  const groups = [...new Set(results.map((r) => r.group))]
  return (
    <>
      <h1 className="page-title">Verified results &amp; stories</h1>
      <p className="muted">Every figure here comes from the CV you sent or from what you already declared. Use them exactly as written.</p>
      {groups.map((g) => (
        <section className="card" key={g}>
          <h2>{g}</h2>
          <div className="result-grid">
            {results
              .filter((r) => r.group === g)
              .map((r, i) => (
                <div className="result" key={i}>
                  <b>{r.value}</b>
                  <span className="r-label">{r.label}</span>
                  <span className="r-detail">{r.detail}</span>
                  <span className="src">{r.source}</span>
                </div>
              ))}
          </div>
        </section>
      ))}
      <h2 className="sub-title">Stories</h2>
      {iv.stories
        .filter((s) => !q || `${s.title} ${s.summary}`.toLowerCase().includes(q))
        .map((s) => (
          <section className="card story" key={s.title}>
            <p className="eyebrow">{s.period}</p>
            <h3>{s.title}</h3>
            <p>{s.summary}</p>
            <p className="why">
              <b>Why it matters here.</b> {s.why}
            </p>
            <span className="src">{s.source}</span>
          </section>
        ))}
    </>
  )
}

function Asks({ iv, store, toggle }) {
  return (
    <>
      <h1 className="page-title">Questions to ask</h1>
      <section className="card">
        <ul className="checks">
          {iv.asks.map((a, i) => {
            const id = `ask-${i}`
            return (
              <li key={id} className={store.checked[id] ? 'checked' : ''}>
                <label>
                  <input type="checkbox" checked={!!store.checked[id]} onChange={() => toggle(id)} />
                  <span>
                    <span className="ask-text">{a.text}</span>
                    <span className="muted small">{a.why}</span>
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </section>
      <section className="card">
        <h4>Closing line</h4>
        <p className="closing">{iv.asksClosing}</p>
      </section>
    </>
  )
}

function Verify({ iv, store, toggle }) {
  return (
    <>
      <h1 className="page-title">Open points</h1>
      <p className="muted">Things still to decide or check. Tick them off as you settle them.</p>
      <section className="card">
        <ul className="checks">
          {iv.toVerify.map((v) => (
            <li key={v.id} className={store.checked[v.id] ? 'checked' : ''}>
              <label>
                <input type="checkbox" checked={!!store.checked[v.id]} onChange={() => toggle(v.id)} />
                <span className="ask-text">{v.text}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Notes({ store, update, iv }) {
  const fileRef = useRef(null)
  const exportState = () => {
    const blob = new Blob([JSON.stringify(store, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${iv.id}-study-state.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const importState = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const data = JSON.parse(await file.text())
      update(() => ({ status: data.status || {}, checked: data.checked || {}, notes: data.notes || '', rounds: data.rounds || {}, sim: data.sim || {}, ...(data.log ? { log: data.log } : {}) }))
    } catch {
      alert('That file could not be read as a study-state export.')
    }
    e.target.value = ''
  }
  return (
    <>
      <h1 className="page-title">My notes</h1>
      <section className="card">
        <textarea
          className="notes"
          value={store.notes}
          onChange={(e) => update({ notes: e.target.value })}
          placeholder="Anything you want to keep at hand: phrases you like, things Sarah says, what to follow up…"
        />
        <p className="muted small">Saved automatically in this browser.</p>
      </section>
      <section className="card">
        <h4>Move your study state</h4>
        <p className="muted small">
          Statuses, ticked items, notes and the interview log are stored in the browser. The dev server and the single-file build keep separate storage, so export from one and
          import into the other.
        </p>
        <div className="row">
          <button type="button" className="btn" onClick={exportState}>
            Export
          </button>
          <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
            Import
          </button>
          <input ref={fileRef} type="file" accept="application/json" hidden onChange={importState} />
        </div>
      </section>
    </>
  )
}

/* ---------- study mode ---------- */

function Study({ iv, store, setStatus }) {
  const [filter, setFilter] = useState('all')
  const [includeDrafts, setIncludeDrafts] = useState(false)
  const [index, setIndex] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [hint, setHint] = useState(false)

  const deck = iv.questions.filter(
    (q) => (includeDrafts || q.status === 'approved') && (filter === 'all' || (store.status[q.id] || 'todo') === filter),
  )
  const safeIndex = Math.min(index, Math.max(deck.length - 1, 0))
  const q = deck[safeIndex]

  const move = (delta) => {
    if (!deck.length) return
    setIndex((safeIndex + delta + deck.length) % deck.length)
    setRevealed(false)
    setHint(false)
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return
      if (e.key === 'ArrowRight') move(1)
      else if (e.key === 'ArrowLeft') move(-1)
      else if (e.key === ' ') {
        e.preventDefault()
        setRevealed((r) => !r)
      } else if (e.key.toLowerCase() === 'h') setHint((h) => !h)
      else if (q && ['1', '2', '3'].includes(e.key)) setStatus(q.id, STATUSES[Number(e.key) - 1].id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <div className="study">
      <div className="filters">
        <div className="pills">
          <button type="button" className={`pill ${filter === 'all' ? 'on' : ''}`} onClick={() => { setFilter('all'); setIndex(0) }}>
            All
          </button>
          {STATUSES.map((s) => (
            <button key={s.id} type="button" className={`pill ${filter === s.id ? 'on' : ''}`} onClick={() => { setFilter(s.id); setIndex(0) }}>
              {s.label}
            </button>
          ))}
        </div>
        <label className="check-inline">
          <input type="checkbox" checked={includeDrafts} onChange={(e) => setIncludeDrafts(e.target.checked)} /> Include drafts
        </label>
      </div>

      {!q ? (
        <p className="empty">No card in this group.</p>
      ) : (
        <article className={`card study-card ${q.status}`}>
          <div className="q-meta">
            <span className="q-num">
              {safeIndex + 1} / {deck.length}
            </span>
            <span className="q-topic">{q.topic}</span>
            <Badge status={q.status} />
            <span className="q-time">{q.minutes}</span>
          </div>
          <h2 className="study-q">{q.question}</h2>

          {!revealed && (
            <div className="study-prompt">
              <p>Answer out loud, in your own words. Then check yourself.</p>
              {hint && (
                <ul className="keylist">
                  {q.keyMessages.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              )}
              <div className="row">
                <button type="button" className="btn" onClick={() => setRevealed(true)}>
                  Show answer
                </button>
                <button type="button" className="btn ghost" onClick={() => setHint(!hint)}>
                  {hint ? 'Hide hint' : 'Give me a hint'}
                </button>
              </div>
            </div>
          )}

          {revealed && (
            <div className="study-reveal">
              <div className="q-grid">
                <section>
                  <h4>Did you cover these?</h4>
                  <ul className="keylist">
                    {q.keyMessages.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </section>
                <section>
                  <h4>Numbers</h4>
                  <Numbers items={q.numbers} />
                </section>
              </div>
              <h4>Your answer</h4>
              <div className="answer">
                <Rich text={q.answer} />
                {q.followup && (
                  <>
                    <h4>If they dig deeper</h4>
                    <Rich text={q.followup} />
                  </>
                )}
              </div>
              <button type="button" className="btn ghost" onClick={() => setRevealed(false)}>
                Hide answer
              </button>
            </div>
          )}

          <footer className="q-foot">
            <StatusPicker value={store.status[q.id] || 'todo'} onChange={(s) => setStatus(q.id, s)} />
            <div className="row">
              <button type="button" className="btn ghost" onClick={() => move(-1)}>
                Previous
              </button>
              <button type="button" className="btn" onClick={() => move(1)}>
                Next
              </button>
            </div>
          </footer>
        </article>
      )}
      <p className="keys muted small">
        <kbd>Space</kbd> show or hide · <kbd>H</kbd> hint · <kbd>←</kbd> <kbd>→</kbd> previous, next · <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> status
      </p>
    </div>
  )
}

/* ---------- live mode ---------- */

function Live({ iv, query, setQuery }) {
  const inputRef = useRef(null)
  const [openId, setOpenId] = useState(null)
  useEffect(() => inputRef.current?.focus(), [])
  const approved = iv.questions.filter((q) => q.status === 'approved')
  const list = approved.filter((q) => matches(q, query))
  const pinned = iv.results.filter((r) => r.pin)
  return (
    <div className="live">
      <div className="live-main">
        <input
          ref={inputRef}
          className="live-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a keyword: berlin, coaching, mistake…"
          aria-label="Search answers"
        />
        <div className="live-topics">
          {approved.map((q) => (
            <button key={q.id} type="button" className="pill" onClick={() => { setQuery(''); setOpenId(q.id); document.getElementById(`live-${q.id}`)?.scrollIntoView({ block: 'start' }) }}>
              {q.label || q.topic}
            </button>
          ))}
        </div>
        {list.length === 0 && <p className="empty">Nothing approved matches “{query}”.</p>}
        {list.map((q) => (
          <article className="live-card" key={q.id} id={`live-${q.id}`}>
            <h3>{q.question}</h3>
            <Numbers items={q.numbers} />
            <Rich text={q.short} className="live-short" />
            {q.followups.length > 0 && (
              <button type="button" className="toggle minor" aria-expanded={openId === q.id} onClick={() => setOpenId(openId === q.id ? null : q.id)}>
                {openId === q.id ? 'Hide follow-ups' : 'Follow-ups'}
              </button>
            )}
            {openId === q.id && (
              <ul className="live-follow">
                {q.followups.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            )}
          </article>
        ))}
      </div>
      <aside className="live-side">
        <h4>Key numbers</h4>
        <ul className="side-numbers">
          {pinned.map((r, i) => (
            <li key={i}>
              <b>{r.value}</b>
              <span>{r.label}</span>
            </li>
          ))}
        </ul>
        <h4>Ask them</h4>
        <ol className="side-asks">
          {iv.asks.map((a, i) => (
            <li key={i}>{a.text}</li>
          ))}
        </ol>
        <h4>Close</h4>
        <p className="side-close">{iv.asksClosing}</p>
      </aside>
    </div>
  )
}

/* ---------- actual interview questions (filled in after each interview) ---------- */

const ROUNDS = ['Round 1', 'Round 2', 'Round 3', 'Final round']

const WENT = [
  { id: 'well', label: 'Went well' },
  { id: 'ok', label: 'Fine' },
  { id: 'improve', label: 'To improve' },
]

const EMPTY_ROUND = { interviewer: '', when: '', duration: '', theySaid: '', myQuestions: '', nextSteps: '', impressions: '' }

// One list of questions for the whole process; each question carries its round.
// Older saves kept one list per round: they are converted the first time they are read.
function readLog(store, iv) {
  if (store.log) return { questions: store.log.questions || [], rounds: store.log.rounds || {} }
  const questions = []
  const rounds = {}
  Object.entries(store.rounds || {}).forEach(([name, r]) => {
    const { questions: qs = [], ...details } = r
    qs.forEach((q) => questions.push({ ...q, round: name }))
    rounds[name] = details
  })
  if (!rounds[iv.stage]) rounds[iv.stage] = { ...EMPTY_ROUND, interviewer: iv.people[0]?.name || '', when: iv.date }
  return { questions, rounds }
}

function logToMarkdown(iv, log) {
  const lines = [`# ${iv.company}: actual interview questions`, '']
  const used = ROUNDS.filter((r) => log.questions.some((q) => q.round === r) || log.rounds[r])
  used.forEach((name) => {
    const d = { ...EMPTY_ROUND, ...(log.rounds[name] || {}) }
    lines.push(`## ${name}`, '')
    if (d.when) lines.push(`- Date: ${d.when}`)
    if (d.interviewer) lines.push(`- Interviewer: ${d.interviewer}`)
    if (d.duration) lines.push(`- Duration: ${d.duration}`)
    lines.push('')
    log.questions
      .filter((q) => q.round === name)
      .forEach((q, i) => {
        lines.push(`### ${i + 1}. ${q.question || '(question not written yet)'}`, '')
        if (q.went) lines.push(`- How it went: ${WENT.find((w) => w.id === q.went)?.label}`)
        if (q.prepared) lines.push(`- Prepared card: ${q.prepared.toUpperCase()}`)
        if (q.answer) lines.push('', '**What I answered**', '', q.answer)
        if (q.notes) lines.push('', '**Notes**', '', q.notes)
        lines.push('')
      })
    const block = (title, text) => text && lines.push(`### ${title}`, '', text, '')
    block('What they told me', d.theySaid)
    block('What I asked and their answers', d.myQuestions)
    block('Next steps', d.nextSteps)
    block('My impressions', d.impressions)
  })
  return lines.join('\n')
}

function Round({ iv, store, update }) {
  const log = readLog(store, iv)
  const [filter, setFilter] = useState('All')
  const [copied, setCopied] = useState(false)
  const save = (next) => update((prev) => ({ ...prev, log: { ...log, ...next } }))
  const setQuestion = (i, patch) => save({ questions: log.questions.map((q, j) => (j === i ? { ...q, ...patch } : q)) })
  const addQuestion = () =>
    save({ questions: [...log.questions, { round: filter === 'All' ? iv.stage : filter, question: '', answer: '', went: '', prepared: '', notes: '' }] })
  const removeQuestion = (i) => {
    if (window.confirm('Remove this question from the log?')) save({ questions: log.questions.filter((_, j) => j !== i) })
  }
  const move = (i, delta) => {
    const next = [...log.questions]
    const j = i + delta
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j], next[i]]
    save({ questions: next })
  }
  const details = filter === 'All' ? null : { ...EMPTY_ROUND, ...(log.rounds[filter] || {}) }
  const setDetails = (patch) => save({ rounds: { ...log.rounds, [filter]: { ...details, ...patch } } })
  const markdown = logToMarkdown(iv, log)
  const download = () => {
    const blob = new Blob([markdown], { type: 'text/markdown' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `${iv.company}_actual interview questions.md`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      download()
    }
  }
  const count = (r) => log.questions.filter((q) => q.round === r).length
  const visible = log.questions.map((q, i) => ({ q, i })).filter(({ q }) => filter === 'All' || q.round === filter)
  const field = (label, name, placeholder, rows = 4) => (
    <label className="field">
      <span>{label}</span>
      <textarea rows={rows} value={details[name]} placeholder={placeholder} onChange={(e) => setDetails({ [name]: e.target.value })} />
    </label>
  )
  return (
    <>
      <p className="eyebrow">After each interview</p>
      <h1 className="page-title">Actual questions</h1>
      <p className="muted">
        One list for the whole process. Write down the questions you were really asked and click the round each one belongs to. Everything is saved in
        this browser as you type; use the buttons at the bottom to keep a copy as a file.
      </p>

      <div className="filters">
        <div className="pills">
          <button type="button" className={`pill ${filter === 'All' ? 'on' : ''}`} onClick={() => setFilter('All')}>
            All · {log.questions.length}
          </button>
          {ROUNDS.map((r) => (
            <button key={r} type="button" className={`pill ${filter === r ? 'on' : ''}`} onClick={() => setFilter(r)}>
              {r}
              {count(r) > 0 ? ` · ${count(r)}` : ''}
            </button>
          ))}
        </div>
      </div>

      {visible.length === 0 && <p className="empty">No questions here yet. Add the first one below.</p>}
      {visible.map(({ q, i }, n) => (
        <article className="card log-q" key={i}>
          <div className="log-head">
            <span className="q-num">{n + 1}</span>
            <div className="pills round-pick" role="group" aria-label="Round">
              {ROUNDS.map((r) => (
                <button key={r} type="button" className={`pill ${q.round === r ? 'on' : ''}`} onClick={() => setQuestion(i, { round: r })}>
                  {r}
                </button>
              ))}
            </div>
            <div className="row tight">
              <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                ↑
              </button>
              <button type="button" className="icon-btn" onClick={() => move(i, 1)} disabled={i === log.questions.length - 1} aria-label="Move down">
                ↓
              </button>
              <button type="button" className="icon-btn" onClick={() => removeQuestion(i)} aria-label="Remove question">
                ✕
              </button>
            </div>
          </div>
          <label className="field">
            <span>The question, as it was asked</span>
            <textarea rows={2} value={q.question} onChange={(e) => setQuestion(i, { question: e.target.value })} />
          </label>
          <label className="field">
            <span>What I answered</span>
            <textarea rows={4} value={q.answer} onChange={(e) => setQuestion(i, { answer: e.target.value })} />
          </label>
          <div className="field-row">
            <div className="field">
              <span>How it went</span>
              <div className="pills">
                {WENT.map((w) => (
                  <button key={w.id} type="button" className={`pill went-${w.id} ${q.went === w.id ? 'on' : ''}`} onClick={() => setQuestion(i, { went: q.went === w.id ? '' : w.id })}>
                    {w.label}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              <span>Prepared card</span>
              <select value={q.prepared} onChange={(e) => setQuestion(i, { prepared: e.target.value })}>
                <option value="">Not prepared</option>
                {iv.questions.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id.toUpperCase()} · {p.question.slice(0, 60)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>Notes: their reaction, follow-ups, what I would change</span>
            <textarea rows={2} value={q.notes} onChange={(e) => setQuestion(i, { notes: e.target.value })} />
          </label>
        </article>
      ))}
      <button type="button" className="btn" onClick={addQuestion}>
        Add a question
      </button>

      {details ? (
        <>
          <h2 className="sub-title">{filter}: the rest of the conversation</h2>
          <section className="card">
            <div className="field-row">
              <label className="field">
                <span>Interviewer</span>
                <input type="text" value={details.interviewer} onChange={(e) => setDetails({ interviewer: e.target.value })} />
              </label>
              <label className="field">
                <span>Date</span>
                <input type="date" value={details.when} onChange={(e) => setDetails({ when: e.target.value })} />
              </label>
              <label className="field">
                <span>Duration</span>
                <input type="text" value={details.duration} placeholder="e.g. 35 minutes" onChange={(e) => setDetails({ duration: e.target.value })} />
              </label>
            </div>
            {field('What they told me', 'theySaid', 'The role, the team, the Revenue Director, the process, the salary range…')}
            {field('What I asked and their answers', 'myQuestions', 'Your questions and what they said.')}
            {field('Next steps', 'nextSteps', 'Who you meet next, when, any exercise or case to prepare.', 3)}
            {field('My impressions', 'impressions', 'How it felt, what worked, what to prepare better.', 3)}
          </section>
        </>
      ) : (
        <p className="muted small round-hint">Click a round above to add its interviewer, date, what they told you and the next steps.</p>
      )}

      <section className="card">
        <h4>Keep a copy</h4>
        <p className="muted small">
          Download the whole log as a Markdown file and save it in the interview folder, or copy it and paste it to Claude: it becomes part of the
          prepared material for the next round.
        </p>
        <div className="row">
          <button type="button" className="btn" onClick={download}>
            Download as Markdown
          </button>
          <button type="button" className="btn ghost" onClick={copy}>
            {copied ? 'Copied' : 'Copy to clipboard'}
          </button>
        </div>
      </section>
    </>
  )
}

/* ---------- CV viewer ---------- */

function CvViewer({ iv, onClose }) {
  const [zoom, setZoom] = useState(100)
  const step = (delta) => setZoom((z) => Math.min(300, Math.max(50, z + delta)))
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === '+' || e.key === '=') step(25)
      else if (e.key === '-') step(-25)
      else if (e.key === '0') setZoom(100)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="cv-overlay" role="dialog" aria-modal="true" aria-label={iv.cv?.label || 'CV'}>
      <header className="cv-bar">
        <div>
          <strong>{iv.cv?.label || 'CV'}</strong>
          <span className="muted small"> · {iv.cv?.file}</span>
        </div>
        <div className="row tight">
          <button type="button" className="icon-btn" onClick={() => step(-25)} aria-label="Zoom out">
            −
          </button>
          <button type="button" className="zoom-val" onClick={() => setZoom(100)} title="Reset zoom">
            {zoom}%
          </button>
          <button type="button" className="icon-btn" onClick={() => step(25)} aria-label="Zoom in">
            +
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Close
          </button>
        </div>
      </header>
      <div className="cv-scroll">
        <div className="cv-pages" style={{ width: `${zoom * 9}px` }}>
          {iv.cvPages.map((src, i) => (
            <img key={i} src={src} alt={`CV page ${i + 1}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

/* ---------- shell ---------- */

export default function App() {
  const [interviewId, setInterviewId] = useState(interviews[0]?.id)
  const iv = interviews.find((i) => i.id === interviewId) || interviews[0]
  const [store, update] = useStore(iv.id)
  const [view, setView] = useState('applications')
  const [mode, setMode] = useState('prepare')
  const [query, setQuery] = useState('')
  const [cvOpen, setCvOpen] = useState(false)
  const mainRef = useRef(null)

  const setStatus = (id, status) => update((prev) => ({ ...prev, status: { ...prev.status, [id]: status } }))
  const toggle = (id) => update((prev) => ({ ...prev, checked: { ...prev.checked, [id]: !prev.checked[id] } }))

  const progress = useMemo(() => {
    const approved = iv.questions.filter((q) => q.status === 'approved')
    return {
      approved: approved.length,
      drafts: iv.questions.length - approved.length,
      done: approved.filter((q) => store.status[q.id] === 'done').length,
      learning: approved.filter((q) => store.status[q.id] === 'learning').length,
      open: iv.toVerify.filter((v) => !store.checked[v.id]).length,
    }
  }, [iv, store])

  useEffect(() => {
    document.body.dataset.mode = mode
  }, [mode])

  const go = (v) => {
    setView(v)
    mainRef.current?.scrollTo({ top: 0 })
  }

  const [focusId, setFocusId] = useState(null)
  const openQuestion = (id) => {
    setQuery('')
    setFocusId(id)
    setView('playbook')
    mainRef.current?.scrollTo({ top: 0 })
  }

  const openInterview = (id) => {
    setInterviewId(id)
    setView('position')
    mainRef.current?.scrollTo({ top: 0 })
  }

  const onSearch = (value) => {
    setQuery(value)
    if (mode === 'prepare' && value && !['playbook', 'position', 'company', 'gtm', 'results', 'stories', 'applications', 'gia'].includes(view)) setView('playbook')
  }

  const pinned = iv.results.filter((r) => r.pin)

  return (
    <div className={`app mode-${mode}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">IC</span>
          <div>
            <strong>Interview Companion</strong>
            {interviews.length > 1 ? (
              <select value={iv.id} onChange={(e) => setInterviewId(e.target.value)} aria-label="Interview">
                {interviews.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.company} · {i.stage}
                  </option>
                ))}
              </select>
            ) : (
              <span className="muted small">
                {iv.company} · {iv.stage}
              </span>
            )}
          </div>
        </div>
        {mode !== 'live' && (
          <input
            className="search"
            type="search"
            value={query}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search questions, facts, numbers…"
            aria-label="Search"
          />
        )}
        <div className="modes" role="tablist" aria-label="Mode">
          {[
            ['prepare', 'Prepare'],
            ['study', 'Study'],
            ['live', 'Live interview'],
          ].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={mode === id} className={mode === id ? 'on' : ''} onClick={() => { setMode(id); setQuery('') }}>
              {label}
            </button>
          ))}
        </div>
      </header>

      {cvOpen && <CvViewer iv={iv} onClose={() => setCvOpen(false)} />}

      {mode === 'live' && <Live iv={iv} query={query} setQuery={setQuery} />}

      {mode === 'study' && (
        <main className="solo" ref={mainRef}>
          <Study iv={iv} store={store} setStatus={setStatus} />
        </main>
      )}

      {mode === 'prepare' && (
        <div className={`shell ${['stories', 'playbook', 'applications', 'gia'].includes(view) ? 'wide' : ''}`}>
          <nav className="sidebar" aria-label="Sections">
            {VIEWS.map((v, i) => (
              <React.Fragment key={v.id}>
                {v.group !== VIEWS[i - 1]?.group && (
                  <p className="side-group">{{ job: 'Job search', top: 'Interview prep', company: iv.company, me: 'Me' }[v.group]}</p>
                )}
                <button type="button" className={view === v.id ? 'on' : ''} onClick={() => go(v.id)}>
                  {v.label}
                  {v.id === 'playbook' && <span className="count">{iv.questions.length}</span>}
                  {v.id === 'stories' && customerStories.length > 0 && <span className="count">{customerStories.length}</span>}
                  {v.id === 'round' && readLog(store, iv).questions.length > 0 && <span className="count">{readLog(store, iv).questions.length}</span>}
                  {v.id === 'verify' && progress.open > 0 && <span className="count warn">{progress.open}</span>}
                </button>
              </React.Fragment>
            ))}
            <div className="sidebar-foot">
              {iv.cvPages.length > 0 && (
                <button type="button" className="cv-btn" onClick={() => setCvOpen(true)}>
                  View my CV
                  <span className="muted small">as sent to {iv.company}</span>
                </button>
              )}
              <p className="updated muted small">Content updated {iv.updated}</p>
            </div>
          </nav>

          <main className="content" ref={mainRef}>
            {view === 'gia' && <iframe className="gia-frame" title="GIA Trainer" src="./gia-trainer.html" />}
            {view === 'applications' && <Applications query={query} interviews={interviews} openInterview={openInterview} />}
            {view === 'today' && <Today iv={iv} progress={progress} go={go} />}
            {view === 'position' && <Position iv={iv} query={query} openQuestion={openQuestion} />}
            {view === 'company' && <Company iv={iv} query={query} />}
            {view === 'gtm' && <Gtm iv={iv} query={query} store={store} update={update} />}
            {view === 'people' && <People iv={iv} />}
            {view === 'playbook' && <Playbook iv={iv} query={query} store={store} setStatus={setStatus} focusId={focusId} setFocusId={setFocusId} />}
            {view === 'results' && <Results iv={iv} query={query} />}
            {view === 'stories' && <Stories query={query} />}
            {view === 'asks' && <Asks iv={iv} store={store} toggle={toggle} />}
            {view === 'round' && <Round iv={iv} store={store} update={update} />}
            {view === 'verify' && <Verify iv={iv} store={store} toggle={toggle} />}
            {view === 'notes' && <Notes iv={iv} store={store} update={update} />}
          </main>

          {!['stories', 'playbook', 'applications', 'gia'].includes(view) && <aside className="rail">
            <h4>Key numbers</h4>
            <ul className="side-numbers">
              {pinned.map((r, i) => (
                <li key={i}>
                  <b>{r.value}</b>
                  <span>{r.label}</span>
                </li>
              ))}
            </ul>
            <h4>Study progress</h4>
            <div className="bar" aria-label={`${progress.done} of ${progress.approved} mastered`}>
              <span className="done" style={{ width: `${(progress.done / Math.max(progress.approved, 1)) * 100}%` }} />
              <span className="learning" style={{ width: `${(progress.learning / Math.max(progress.approved, 1)) * 100}%` }} />
            </div>
            <p className="muted small">
              {progress.done} mastered · {progress.learning} in progress · {progress.approved - progress.done - progress.learning} to study
            </p>
          </aside>}
        </div>
      )}
    </div>
  )
}
