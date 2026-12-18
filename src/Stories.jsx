// "My customer stories": the user’s past negotiations, shared by every interview.
// The data lives in content/_shared/customer-stories.json (what the documents say) and their own
// account goes in each entry's `story` block. Shortlist and private notes stay in the browser.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { customerStories } from './content.js'

export const INDUSTRIES = [
  'Finance & leasing',
  'Insurance',
  'Energy & utilities',
  'Healthcare',
  'Public sector & research',
  'Manufacturing & industry',
  'Automotive',
  'Retail & distribution',
  'Telecommunications',
  'Media & publishing',
  'ISV & software',
  'IT services & partners',
  'Transport & logistics',
  'Hospitality, travel & leisure',
  'Gaming & betting',
  'Marketing & digital services',
  'Business services',
  'Construction & real estate',
  'Other',
]

const OUTCOMES = {
  won: 'Won',
  'partly won': 'Partly won',
  lost: 'Lost',
  stalled: 'Stalled',
  open: 'Open',
  unknown: 'Outcome unknown',
}
const OUTCOME_ORDER = ['won', 'partly won', 'lost', 'stalled', 'open', 'unknown']
const ROLES = { own: 'My deal', team: 'My team', support: 'Support' }
const THEMES = {
  'competitive-win': 'Competitive win',
  'lost-deal': 'Lost deal',
  'negotiation-pricing': 'Negotiation & pricing',
  'complex-licensing': 'Complex licensing',
  'partner-channel': 'Partner & channel',
  cloud: 'Cloud',
  'ai-data': 'AI & data',
  'team-leadership': 'Team leadership',
  coaching: 'Coaching',
  'difficult-customer': 'Difficult customer',
  turnaround: 'Turnaround',
  'strategic-deal': 'Strategic deal',
  'regulated-industry': 'Regulated industry',
  'public-tender': 'Public tender',
  'first-in-market': 'First in market',
}
const GROUPS = [
  ['industry', 'Industry'],
  ['outcome', 'Outcome'],
  ['role', 'Role'],
  ['era', 'Period'],
  ['none', 'No groups'],
]
const SORTS = [
  ['size', 'Largest first'],
  ['recent', 'Most recent first'],
  ['oldest', 'Oldest first'],
  ['name', 'Customer A–Z'],
]

const era = (s) => {
  const y = s.year || 0
  if (!y) return 'Year unknown'
  if (y <= 2016) return '2011–2016 · account manager'
  if (y <= 2020) return '2017–2020 · sales manager'
  return '2021–2026 · sales manager'
}

const groupKey = (s, by) =>
  by === 'industry' ? s.industry || 'Other' : by === 'outcome' ? OUTCOMES[s.outcome] || 'Outcome unknown' : by === 'role' ? ROLES[s.role] || 'Role unclear' : by === 'era' ? era(s) : 'All negotiations'

const groupOrder = (by) =>
  by === 'industry'
    ? INDUSTRIES
    : by === 'outcome'
      ? OUTCOME_ORDER.map((o) => OUTCOMES[o])
      : by === 'role'
        ? [...Object.values(ROLES), 'Role unclear']
        : by === 'era'
          ? ['2021–2026 · sales manager', '2017–2020 · sales manager', '2011–2016 · account manager', 'Year unknown']
          : ['All negotiations']

const haystack = (s) =>
  [s.customer, s.alias, s.industry, s.endUser, s.solution, s.partner, s.competitor, s.rep, s.summary, s.period, ...(s.products || []), ...(s.difficulties || []), ...(s.turningPoints || []), ...(s.themes || []).map((t) => THEMES[t] || t)]
    .join(' ')
    .toLowerCase()

export const customerKey = (name = '') =>
  name
    .toLowerCase()
    .replace(/\(.*?\)/g, '')
    .replace(/\b(s\.?p\.?a\.?|s\.?r\.?l\.?|spa|srl|group|gruppo|holding|italia|italy|ltd|plc)\b/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const hasStory = (s) => !!(s.story && (s.story.situation || s.story.short || s.story.action))

/* ---------- browser storage: shortlist and private notes, shared across interviews ---------- */

const KEY = 'interview-companion:customer-stories'
function readLocal() {
  try {
    return { star: {}, notes: {}, ...JSON.parse(localStorage.getItem(KEY) || '{}') }
  } catch {
    return { star: {}, notes: {} }
  }
}
function useLocal() {
  const [state, setState] = useState(readLocal)
  const update = useCallback((fn) => {
    setState((prev) => {
      const next = fn(prev)
      try {
        localStorage.setItem(KEY, JSON.stringify(next))
      } catch {
        /* storage unavailable: works for this session only */
      }
      return next
    })
  }, [])
  return [state, update]
}

/* ---------- markdown export, for review ---------- */

function toMarkdown(s, note) {
  const L = []
  L.push(`## ${s.customer}${s.solution ? ` — ${s.solution}` : ''}`)
  L.push('')
  L.push(`- **Industry:** ${s.industry}${s.endUser ? ` (end user: ${s.endUser})` : ''}`)
  L.push(`- **Size (approx.):** ${s.size || '—'}`)
  L.push(`- **Outcome:** ${OUTCOMES[s.outcome] || s.outcome || '—'}`)
  L.push(`- **Role:** ${ROLES[s.role] || s.role || '—'}${s.rep ? ` (rep: ${s.rep})` : ''}`)
  if (s.period) L.push(`- **Period:** ${s.period}`)
  if (s.partner) L.push(`- **Partner:** ${s.partner}`)
  if (s.competitor) L.push(`- **Competitor / alternative:** ${s.competitor}`)
  if (s.alias) L.push(`- **Say it without the name:** ${s.alias}`)
  if (s.summary) L.push('', s.summary)
  const list = (title, items) => {
    if (items && items.length) {
      L.push('', `**${title}**`, '')
      items.forEach((i) => L.push(`- ${i}`))
    }
  }
  list('Turning points', s.turningPoints)
  list('Difficulties', s.difficulties)
  list('How they were handled', s.handled)
  if (s.quotes && s.quotes.length) {
    L.push('', '**From the emails**', '')
    s.quotes.forEach((q) => L.push(`> «${q.text}» (${q.source})`, ''))
  }
  list('Questions to help you remember', s.prompts)
  list('To check', s.flags)
  if (note) L.push('', '**My notes**', '', note)
  return L.join('\n')
}

function download(name, text) {
  const blob = new Blob([text], { type: 'text/markdown' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/* ---------- pieces ---------- */

function Outcome({ value }) {
  return <span className={`outcome o-${(value || 'unknown').replace(' ', '-')}`}>{OUTCOMES[value] || 'Unknown'}</span>
}

function List({ title, items, kind = '' }) {
  if (!items || !items.length) return null
  return (
    <section className="st-block">
      <h4>{title}</h4>
      <ul className={`st-list ${kind}`}>
        {items.map((t, i) => (
          <li key={i}>{t.startsWith('Inference:') ? <><span className="tag inference">inference</span> {t.slice(10).trim()}</> : t}</li>
        ))}
      </ul>
    </section>
  )
}

function Detail({ s, local, update }) {
  const [showEvidence, setShowEvidence] = useState(false)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    setShowEvidence(false)
    setCopied(false)
  }, [s.id])
  const note = local.notes[s.id] || ''
  const story = s.story || {}
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toMarkdown(s, note))
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      download(`${s.id}.md`, toMarkdown(s, note))
    }
  }
  const meta = [
    ['Industry', s.industry],
    ['End user', s.endUser],
    ['Sold', s.solution],
    ['Size', s.size ? `${s.size} (approx.)` : ''],
    ['Role', `${ROLES[s.role] || s.role || '—'}${s.rep ? ` · rep ${s.rep}` : ''}`],
    ['Period', s.period],
    ['Partner', s.partner],
    ['Competitor', s.competitor],
  ].filter(([, v]) => v)

  return (
    <article className="st-detail" key={s.id}>
      <header className="st-d-head">
        <div>
          <p className="eyebrow">{s.industry}</p>
          <h2>{s.customer}</h2>
          {s.alias && (
            <p className="st-alias">
              <span className="muted small">Without the name:</span> “{s.alias}”
            </p>
          )}
        </div>
        <div className="st-d-actions">
          <Outcome value={s.outcome} />
          <button type="button" className={`star ${local.star[s.id] ? 'on' : ''}`} onClick={() => update((p) => ({ ...p, star: { ...p.star, [s.id]: !p.star[s.id] } }))} aria-pressed={!!local.star[s.id]} title="Shortlist">
            {local.star[s.id] ? '★' : '☆'}
          </button>
        </div>
      </header>

      <dl className="st-meta">
        {meta.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>

      {(s.products || []).length > 0 && (
        <div className="chips st-chips">
          {s.products.map((p) => (
            <span className="chip" key={p}>
              {p}
            </span>
          ))}
          {(s.themes || []).map((t) => (
            <span className="chip theme" key={t}>
              {THEMES[t] || t}
            </span>
          ))}
        </div>
      )}

      {s.summary && (
        <section className="st-block">
          <h4>What the documents say</h4>
          <p className="st-summary">{s.summary}</p>
        </section>
      )}
      <List title="Turning points" items={s.turningPoints} kind="steps" />
      <div className="st-two">
        <List title="Difficulties" items={s.difficulties} kind="hard" />
        <List title="How they were handled" items={s.handled} kind="ok" />
      </div>

      {(s.quotes || []).length > 0 && (
        <section className="st-block">
          <h4>From the emails</h4>
          {s.quotes.map((q, i) => (
            <blockquote className="st-quote" key={i}>
              «{q.text}»<cite>{q.source}</cite>
            </blockquote>
          ))}
        </section>
      )}

      <List title="Questions to help you remember" items={s.prompts} kind="ask" />

      <section className="st-block st-mine">
        <h4>Your story</h4>
        {hasStory(s) ? (
          <div className="st-star">
            {story.title && <h3>{story.title}</h3>}
            {[
              ['Situation', story.situation],
              ['Challenge', story.challenge],
              ['Action', story.action],
              ['Result', story.result],
              ['Lesson', story.lesson],
              ['30 seconds', story.short],
            ]
              .filter(([, v]) => v)
              .map(([k, v]) => (
                <p key={k}>
                  <b>{k}.</b> {v}
                </p>
              ))}
          </div>
        ) : (
          <p className="muted small">Not written yet. Jot down what you remember here; we will turn it into the story together.</p>
        )}
        <textarea
          className="st-note"
          value={note}
          placeholder="What you remember: the customer's problem, who decided, the hardest moment, what you did…"
          onChange={(e) => {
            const v = e.target.value
            update((p) => ({ ...p, notes: { ...p.notes, [s.id]: v } }))
          }}
        />
        <p className="muted small">Notes stay in this browser. Use “Export” to keep a copy.</p>
      </section>

      <List title="To check" items={s.flags} kind="flag" />

      <footer className="st-d-foot">
        <button type="button" className="toggle minor" onClick={copy}>
          {copied ? 'Copied' : 'Copy as Markdown'}
        </button>
        {(s.evidence || []).length > 0 && (
          <button type="button" className="toggle minor" onClick={() => setShowEvidence((v) => !v)}>
            {showEvidence ? 'Hide sources' : `Sources (${s.evidence.length})`}
          </button>
        )}
      </footer>
      {showEvidence && (
        <ul className="st-evidence">
          {s.evidence.map((e, i) => (
            <li key={i}>{e}</li>
          ))}
        </ul>
      )}
    </article>
  )
}

/* ---------- page ---------- */

export default function Stories({ query = '' }) {
  const [local, update] = useLocal()
  const [search, setSearch] = useState('')
  const [by, setBy] = useState('industry')
  const [sort, setSort] = useState('size')
  const [industry, setIndustry] = useState('')
  const [outcome, setOutcome] = useState('')
  const [role, setRole] = useState('')
  const [depth, setDepth] = useState('')
  const [theme, setTheme] = useState('')
  const [product, setProduct] = useState('')
  const [starred, setStarred] = useState(false)
  const [selected, setSelected] = useState(null)
  const [collapsed, setCollapsed] = useState({})

  const all = customerStories
  const products = useMemo(() => [...new Set(all.flatMap((s) => s.products || []))].sort(), [all])
  const themes = useMemo(() => Object.keys(THEMES).filter((t) => all.some((s) => (s.themes || []).includes(t))), [all])

  const terms = `${query} ${search}`.toLowerCase().split(/\s+/).filter(Boolean)
  const base = all.filter(
    (s) =>
      (!outcome || (outcome === 'other' ? ['open', 'unknown'].includes(s.outcome || 'unknown') : outcome === 'lost' ? ['lost', 'stalled'].includes(s.outcome) : outcome === 'won' ? ['won', 'partly won'].includes(s.outcome) : s.outcome === outcome)) &&
      (!role || s.role === role) &&
      (!depth || s.tier === depth) &&
      (!theme || (s.themes || []).includes(theme)) &&
      (!product || (s.products || []).includes(product)) &&
      (!starred || local.star[s.id]) &&
      terms.every((t) => haystack(s).includes(t)),
  )
  const industryCounts = INDUSTRIES.map((i) => [i, base.filter((s) => s.industry === i).length])
  const shown = base.filter((s) => !industry || s.industry === industry)

  // A customer with several negotiations stays together: ranked by its largest deal.
  const best = {}
  shown.forEach((s) => {
    const k = customerKey(s.customer)
    best[k] = Math.max(best[k] || 0, s.sizeK || 0)
  })
  const sorted = [...shown].sort((a, b) => {
    if (sort === 'size') {
      const ka = customerKey(a.customer)
      const kb = customerKey(b.customer)
      return best[kb] - best[ka] || ka.localeCompare(kb) || (b.sizeK || 0) - (a.sizeK || 0)
    }
    if (sort === 'recent') return (b.year || 0) - (a.year || 0) || (b.sizeK || 0) - (a.sizeK || 0)
    if (sort === 'oldest') return (a.year || 9999) - (b.year || 9999) || (b.sizeK || 0) - (a.sizeK || 0)
    return a.customer.localeCompare(b.customer)
  })
  const order = groupOrder(by)
  const groups = order.map((g) => [g, sorted.filter((s) => groupKey(s, by) === g)]).filter(([, l]) => l.length)

  const visible = groups.flatMap(([g, l]) => (collapsed[g] ? [] : l))
  const current = visible.find((s) => s.id === selected) || visible[0] || sorted[0]

  const stats = {
    total: all.length,
    main: all.filter((s) => s.tier === 'main').length,
    won: all.filter((s) => ['won', 'partly won'].includes(s.outcome)).length,
    lost: all.filter((s) => ['lost', 'stalled'].includes(s.outcome)).length,
    other: all.filter((s) => ['open', 'unknown'].includes(s.outcome || 'unknown')).length,
    written: all.filter(hasStory).length,
  }

  const exportShown = () =>
    download(
      'customer-stories.md',
      `# My customer stories\n\n${sorted.length} negotiations · exported from the Interview Companion\n\n` + sorted.map((s) => toMarkdown(s, local.notes[s.id])).join('\n\n---\n\n'),
    )

  const reset = () => {
    setSearch('')
    setIndustry('')
    setOutcome('')
    setRole('')
    setDepth('')
    setTheme('')
    setProduct('')
    setStarred(false)
  }
  const filtered = search || industry || outcome || role || depth || theme || product || starred

  if (!all.length) {
    return (
      <div className="stories">
        <h1 className="page-title">My customer stories</h1>
        <p className="empty">No negotiations loaded yet. They go in content/_shared/customer-stories.json.</p>
      </div>
    )
  }

  return (
    <div className="stories">
      <header className="st-head">
        <div>
          <p className="eyebrow">Shared by every interview</p>
          <h1 className="page-title">My customer stories</h1>
        </div>
        <div className="st-stats">
          <div>
            <b>{stats.total}</b>
            <span>negotiations</span>
          </div>
          <div>
            <b>{stats.main}</b>
            <span>with full detail</span>
          </div>
          <div className="won">
            <b>{stats.won}</b>
            <span>won</span>
          </div>
          <div className="lost">
            <b>{stats.lost}</b>
            <span>lost or stalled</span>
          </div>
          <div>
            <b>{stats.other}</b>
            <span>open or unknown</span>
          </div>
          <div>
            <b>{stats.written}</b>
            <span>stories written</span>
          </div>
          <button type="button" className="st-export" onClick={exportShown} title="Download the negotiations shown below as one Markdown file">
            <b>↓</b>
            <span>Export {sorted.length}</span>
          </button>
        </div>
      </header>

      <nav className="st-industries" aria-label="Industries">
        <button type="button" className={`ind ${!industry ? 'on' : ''}`} onClick={() => setIndustry('')}>
          All industries <b>{base.length}</b>
        </button>
        {industryCounts
          .filter(([, n]) => n > 0)
          .map(([i, n]) => (
            <button key={i} type="button" className={`ind ${industry === i ? 'on' : ''}`} onClick={() => setIndustry(industry === i ? '' : i)}>
              {i} <b>{n}</b>
            </button>
          ))}
      </nav>

      <div className="st-toolbar">
        <input className="st-search" type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Find a customer, product, partner, competitor…" aria-label="Search stories" />
        <div className="pills" role="group" aria-label="Outcome">
          {[
            ['', 'Any outcome'],
            ['won', 'Won'],
            ['lost', 'Lost / stalled'],
            ['other', 'Open / unknown'],
          ].map(([id, label]) => (
            <button key={id} type="button" className={`pill ${outcome === id ? 'on' : ''}`} onClick={() => setOutcome(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className="pills" role="group" aria-label="Role">
          {[
            ['', 'Any role'],
            ['own', 'My deals'],
            ['team', 'My team'],
          ].map(([id, label]) => (
            <button key={id} type="button" className={`pill ${role === id ? 'on' : ''}`} onClick={() => setRole(id)}>
              {label}
            </button>
          ))}
        </div>
        <button type="button" className={`pill star-pill ${starred ? 'on' : ''}`} onClick={() => setStarred((v) => !v)}>
          ★ Shortlist{Object.values(local.star).filter(Boolean).length ? ` (${Object.values(local.star).filter(Boolean).length})` : ''}
        </button>
      </div>

      <div className="st-toolbar second">
        <label className="st-select">
          <span>Group by</span>
          <select value={by} onChange={(e) => setBy(e.target.value)}>
            {GROUPS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="st-select">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            {SORTS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="st-select">
          <span>Theme</span>
          <select value={theme} onChange={(e) => setTheme(e.target.value)}>
            <option value="">Any</option>
            {themes.map((t) => (
              <option key={t} value={t}>
                {THEMES[t]}
              </option>
            ))}
          </select>
        </label>
        <label className="st-select">
          <span>Product</span>
          <select value={product} onChange={(e) => setProduct(e.target.value)}>
            <option value="">Any</option>
            {products.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="st-select">
          <span>Detail</span>
          <select value={depth} onChange={(e) => setDepth(e.target.value)}>
            <option value="">All</option>
            <option value="main">Full negotiations</option>
            <option value="short">Short entries</option>
          </select>
        </label>
        {filtered && (
          <button type="button" className="link st-reset" onClick={reset}>
            Clear filters
          </button>
        )}
      </div>

      <div className="st-body">
        <div className="st-list-col">
          {groups.length === 0 && <p className="empty">Nothing matches these filters.</p>}
          {groups.map(([g, list]) => (
            <section className="st-group" key={g}>
              {by !== 'none' && (
                <button type="button" className="st-group-head" onClick={() => setCollapsed((c) => ({ ...c, [g]: !c[g] }))} aria-expanded={!collapsed[g]}>
                  <span className="caret">{collapsed[g] ? '▸' : '▾'}</span>
                  {g}
                  <span className="count">{list.length}</span>
                </button>
              )}
              {!collapsed[g] &&
                list.map((s) => (
                  <button key={s.id} type="button" className={`st-row ${current && current.id === s.id ? 'on' : ''} ${s.tier === 'short' ? 'short' : ''}`} onClick={() => setSelected(s.id)}>
                    <span className="st-row-main">
                      <span className="st-name">
                        {local.star[s.id] && <span className="st-star-mini">★</span>}
                        {s.customer}
                        {hasStory(s) && <span className="st-written" title="Story written">✎</span>}
                      </span>
                      <span className="st-sol">{s.solution}</span>
                    </span>
                    <span className="st-row-side">
                      <span className="st-size">{s.size || '—'}</span>
                      <span className="st-row-tags">
                        <Outcome value={s.outcome} />
                        <span className={`role r-${s.role || 'x'}`}>{s.role === 'own' ? 'Mine' : s.role === 'team' ? 'Team' : s.role === 'support' ? 'Support' : '?'}</span>
                        {by !== 'industry' && <span className="muted small">{s.industry}</span>}
                      </span>
                    </span>
                  </button>
                ))}
            </section>
          ))}
        </div>
        <div className="st-detail-col">{current ? <Detail s={current} local={local} update={update} /> : <p className="empty">Pick a negotiation.</p>}</div>
      </div>
    </div>
  )
}
