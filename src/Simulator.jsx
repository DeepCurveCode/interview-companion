// Editable go-to-market model, shared by every interview. Each interview sets its own
// starting values, region names and public anchors in content/<id>/interview.json under
// gtm.model. Inputs listed in model.public are shown as "public"; all the others are
// placeholders to replace with real numbers. Results are saved in the browser.
import React from 'react'

const INPUTS = [
  {
    group: 'Team and targets',
    items: [
      { key: 'aes', label: 'Account Executives', unit: '', def: 5, step: 1, min: 1 },
      { key: 'quota', label: 'New ARR quota per AE, per year', unit: '€', def: 180000, step: 10000, min: 0 },
      { key: 'myPct', label: 'My personal quota, as % of an AE quota', unit: '%', def: 25, step: 5, min: 0 },
      { key: 'italyPct', label: 'Share of the target from {A}', unit: '%', def: 50, step: 5, min: 0, max: 100 },
    ],
  },
  {
    group: 'Team deals (standard)',
    items: [
      { key: 'acv', label: 'Average yearly value per customer', unit: '€', def: 2000, step: 250, min: 1 },
      { key: 'win', label: 'Win rate: qualified opportunity to customer', unit: '%', def: 25, step: 1, min: 1, max: 100 },
      { key: 'qual', label: 'Leads that become qualified opportunities', unit: '%', def: 40, step: 5, min: 1, max: 100 },
    ],
  },
  {
    group: 'My deals (larger, multi-location)',
    items: [
      { key: 'acvBig', label: 'Average yearly value per larger deal', unit: '€', def: 9000, step: 1000, min: 1 },
      { key: 'winBig', label: 'Win rate on larger deals', unit: '%', def: 20, step: 1, min: 1, max: 100 },
    ],
  },
  {
    group: 'Growth',
    items: [
      { key: 'startArr', label: '{R} ARR at the start of the year', unit: '€', def: 1500000, step: 100000, min: 0 },
      { key: 'churn', label: 'ARR lost to churn in the year', unit: '%', def: 15, step: 1, min: 0, max: 100 },
      { key: 'expansion', label: 'ARR added by existing customers', unit: '%', def: 8, step: 1, min: 0 },
    ],
  },
  {
    group: 'Cost',
    items: [
      { key: 'costAe', label: 'Yearly cost of one AE, fully loaded', unit: '€', def: 85000, step: 5000, min: 0 },
      { key: 'costMe', label: 'Yearly cost of the Regional Lead', unit: '€', def: 150000, step: 5000, min: 0 },
      { key: 'marketing', label: 'Marketing and lead budget for the region', unit: '€', def: 150000, step: 10000, min: 0 },
      { key: 'margin', label: 'Gross margin on subscription', unit: '%', def: 80, step: 1, min: 1, max: 100 },
    ],
  },
  {
    group: 'Path to the company ambition',
    items: [
      { key: 'companyArr', label: 'Company ARR today', unit: '', def: 20000000, step: 1000000, min: 1 },
      { key: 'ambition', label: 'Company ARR ambition', unit: '', def: 100000000, step: 5000000, min: 1 },
      { key: 'years', label: 'Years to reach it', unit: 'yr', def: 4, step: 1, min: 1 },
      { key: 'seShare', label: '{R} share of that ARR', unit: '%', def: 12, step: 1, min: 0, max: 100 },
    ],
  },
]

// Presets move a few inputs relative to the interview's own starting values.
const PRESETS = {
  Cautious: (d) => ({ quota: Math.round((d.quota * 0.78) / 1000) * 1000, win: Math.max(1, d.win - 7), winBig: Math.max(1, d.winBig - 5), churn: d.churn + 5, expansion: Math.max(0, d.expansion - 3) }),
  Base: () => ({}),
  Ambitious: (d) => ({ quota: Math.round((d.quota * 1.28) / 1000) * 1000, win: d.win + 5, winBig: d.winBig + 5, churn: Math.max(0, d.churn - 5), expansion: d.expansion + 4 }),
}
const PRESET_KEYS = ['quota', 'win', 'winBig', 'churn', 'expansion']

const BASE = Object.fromEntries(INPUTS.flatMap((g) => g.items.map((i) => [i.key, i.def])))

const eur = (n) => (Number.isFinite(n) ? `€${Math.round(n).toLocaleString('en-GB')}` : '–')
const num = (n, d = 0) => (Number.isFinite(n) ? n.toLocaleString('en-GB', { maximumFractionDigits: d, minimumFractionDigits: d }) : '–')
const pct = (n, d = 0) => (Number.isFinite(n) ? `${num(n, d)}%` : '–')

export function compute(v) {
  const teamTarget = v.aes * v.quota
  const myTarget = (v.quota * v.myPct) / 100
  const region = teamTarget + myTarget
  const team = {
    target: teamTarget,
    deals: teamTarget / v.acv,
    opps: teamTarget / v.acv / (v.win / 100),
    leads: teamTarget / v.acv / (v.win / 100) / (v.qual / 100),
    pipeline: teamTarget / (v.win / 100),
  }
  const me = {
    target: myTarget,
    deals: myTarget / v.acvBig,
    opps: myTarget / v.acvBig / (v.winBig / 100),
    pipeline: myTarget / (v.winBig / 100),
  }
  const customers = team.deals + me.deals
  const endArr = v.startArr * (1 - v.churn / 100) + (v.startArr * v.expansion) / 100 + region
  const cost = v.aes * v.costAe + v.costMe + v.marketing
  const cac = cost / customers
  const blendedAcv = region / customers
  return {
    team,
    me,
    region,
    customers,
    endArr,
    growth: v.startArr > 0 ? ((endArr - v.startArr) / v.startArr) * 100 : NaN,
    grossGrowth: v.startArr > 0 ? (region / v.startArr) * 100 : NaN,
    cost,
    costPerEuro: cost / region,
    cac,
    payback: cac / ((blendedAcv * (v.margin / 100)) / 12),
    myShare: (myTarget / region) * 100,
    seGoal: (v.ambition * v.seShare) / 100,
    companyCagr: (Math.pow(v.ambition / v.companyArr, 1 / v.years) - 1) * 100,
    seCagr: v.startArr > 0 ? (Math.pow((v.ambition * v.seShare) / 100 / v.startArr, 1 / v.years) - 1) * 100 : NaN,
    seShareToday: (v.startArr / v.companyArr) * 100,
    netAdd: endArr - v.startArr,
    italy: (region * v.italyPct) / 100,
    spain: (region * (100 - v.italyPct)) / 100,
  }
}

const GRID_ACV = [1500, 2000, 3000, 4500, 6000]
const GRID_WIN = [15, 20, 25, 30, 35]
const nearest = (list, x) => list.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a))

export default function Simulator({ values, onChange, model = {}, company = 'the company' }) {
  const R = model.region || 'The region'
  const A = model.marketA || 'market A'
  const B = model.marketB || 'market B'
  const DEFAULTS = { ...BASE, ...(model.defaults || {}) }
  const publicNotes = model.public || {}
  const text = (t) => t.replace('{R}', R).replace('{A}', A)
  const v = { ...DEFAULTS, ...values }
  const r = compute(v)
  const set = (key, raw) => {
    const n = raw === '' ? 0 : Number(raw)
    if (Number.isFinite(n)) onChange({ ...v, [key]: n })
  }
  const perAeMonth = (x) => x / v.aes / 12
  const rows = [
    ['New ARR target for the year', eur(r.team.target), eur(r.me.target), eur(r.region)],
    ['New customers needed', num(r.team.deals), num(r.me.deals, 1), num(r.customers)],
    ['Qualified opportunities needed', num(r.team.opps), num(r.me.opps), num(r.team.opps + r.me.opps)],
    ['Pipeline value needed', eur(r.team.pipeline), eur(r.me.pipeline), eur(r.team.pipeline + r.me.pipeline)],
    ['Pipeline coverage (pipeline ÷ target)', `${num(100 / v.win, 1)}×`, `${num(100 / v.winBig, 1)}×`, `${num((r.team.pipeline + r.me.pipeline) / r.region, 1)}×`],
    ['Leads needed', num(r.team.leads), '–', num(r.team.leads)],
    ['Deals per month', `${num(perAeMonth(r.team.deals), 1)} per AE`, num(r.me.deals / 12, 1), num(r.customers / 12, 1)],
    ['Qualified opportunities per month', `${num(perAeMonth(r.team.opps), 1)} per AE`, num(r.me.opps / 12, 1), num((r.team.opps + r.me.opps) / 12)],
  ]
  const curAcv = nearest(GRID_ACV, v.acv)
  const curWin = nearest(GRID_WIN, v.win)
  return (
    <section className="card sim" id="gtm-sim">
      <header className="gtm-head">
        <h2>Test the numbers: an editable model</h2>
        <span className="tag hypothesis">your assumptions</span>
      </header>
      <p className="muted">
        Change any input and the matrix recalculates. Inputs marked <span className="tag fact">public</span> come from the job description or from
        material {company} has published. All the others are placeholders: replace them with {company}'s real numbers as you learn them.
      </p>

      <div className="row sim-presets">
        {Object.keys(PRESETS).map((name) => (
          <button key={name} type="button" className="pill" onClick={() => onChange({ ...v, ...Object.fromEntries(PRESET_KEYS.map((k) => [k, DEFAULTS[k]])), ...PRESETS[name](DEFAULTS) })}>
            {name}
          </button>
        ))}
        <button type="button" className="pill" onClick={() => onChange({ ...DEFAULTS })}>
          Reset all
        </button>
      </div>

      <div className="sim-inputs">
        {INPUTS.map((g) => (
          <fieldset key={g.group}>
            <legend>{g.group}</legend>
            {g.items.map((i) => (
              <label key={i.key} className="sim-input">
                <span className="sim-label">
                  {text(i.label)}
                  <span className="sim-note">
                    <span className={`tag ${publicNotes[i.key] ? 'fact' : 'hypothesis'}`}>{publicNotes[i.key] ? 'public' : 'assumption'}</span>
                    {publicNotes[i.key] || ''}
                  </span>
                </span>
                <span className="sim-field">
                  <input type="number" value={v[i.key]} step={i.step} min={i.min} max={i.max} onChange={(e) => set(i.key, e.target.value)} />
                  <span className="unit">{i.unit}</span>
                </span>
              </label>
            ))}
          </fieldset>
        ))}
      </div>

      <h4>The matrix: what the target requires</h4>
      <div className="table-wrap">
        <table className="sim-table">
          <thead>
            <tr>
              <th>Per year</th>
              <th>Team ({v.aes} AEs)</th>
              <th>Me (player/coach)</th>
              <th>Region</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, a, b, c]) => (
              <tr key={label}>
                <th>{label}</th>
                <td>{a}</td>
                <td>{b}</td>
                <td>{c}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="sim-kpis">
        <div>
          <b>{pct(r.myShare, 1)}</b>
          <span>of the regional target is my own selling</span>
        </div>
        <div>
          <b>{eur(r.italy)}</b>
          <span>
            {A} · {eur(r.spain)} {B}
          </span>
        </div>
        <div>
          <b>{eur(r.endArr)}</b>
          <span>region ARR at year end ({pct(r.growth)} net growth)</span>
        </div>
        <div>
          <b>{pct(r.grossGrowth)}</b>
          <span>new ARR as % of starting ARR</span>
        </div>
        <div>
          <b>{eur(r.cost)}</b>
          <span>sales and marketing cost for the year</span>
        </div>
        <div>
          <b>€{num(r.costPerEuro, 2)}</b>
          <span>spent per €1 of new ARR</span>
        </div>
        <div>
          <b>{eur(r.cac)}</b>
          <span>cost to acquire one customer</span>
        </div>
        <div>
          <b>{num(r.payback, 1)} months</b>
          <span>to pay back that cost</span>
        </div>
      </div>

      <h4>Path to the company ambition: what {R} could be</h4>
      <div className="sim-kpis">
        <div>
          <b>{eur(r.seGoal)}</b>
          <span>
            {R} ARR if it is {pct(v.seShare)} of the ambition
          </span>
        </div>
        <div>
          <b>{num(r.seGoal / v.acv)}</b>
          <span>customers that means, at {eur(v.acv)} a year each</span>
        </div>
        <div>
          <b>{pct(r.seCagr)}</b>
          <span>yearly growth the region needs for {v.years} years (company: {pct(r.companyCagr)})</span>
        </div>
        <div>
          <b>{r.netAdd > 0 ? `${num((r.seGoal - v.startArr) / r.netAdd, 1)} years` : 'never'}</b>
          <span>to get there at this year's net pace of {eur(r.netAdd)}</span>
        </div>
      </div>
      <div className="table-wrap">
        <table className="sim-table">
          <thead>
            <tr>
              <th>If {R} is…</th>
              {[5, 10, 15, 20, 25].map((sh) => (
                <th key={sh}>{sh}%</th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>ARR at the ambition</th>
              {[5, 10, 15, 20, 25].map((sh) => (
                <td key={sh}>{eur((v.ambition * sh) / 100)}</td>
              ))}
            </tr>
            <tr>
              <th>Customers at {eur(v.acv)} a year</th>
              {[5, 10, 15, 20, 25].map((sh) => (
                <td key={sh}>{num((v.ambition * sh) / 100 / v.acv)}</td>
              ))}
            </tr>
            <tr>
              <th>Multiple of the region's ARR today</th>
              {[5, 10, 15, 20, 25].map((sh) => (
                <td key={sh}>{v.startArr > 0 ? `${num((v.ambition * sh) / 100 / v.startArr, 1)}×` : '–'}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="gtm-note">
        Reasoning behind the share, all hypothetical. {company} does not publish revenue by region. With your starting ARR input, {R} is{' '}
        {pct(r.seShareToday, 1)} of the company today. {model.shareReasoning || ''}
      </p>

      <h4>Sensitivity: qualified opportunities each AE needs per month</h4>
      <p className="muted small">By average yearly value (rows) and win rate (columns), at the quota per AE above. The outlined cell is closest to your inputs.</p>
      <div className="table-wrap">
        <table className="sim-table grid">
          <thead>
            <tr>
              <th>Value ↓ · Win rate →</th>
              {GRID_WIN.map((w) => (
                <th key={w}>{w}%</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {GRID_ACV.map((a) => (
              <tr key={a}>
                <th>{eur(a)}</th>
                {GRID_WIN.map((w) => {
                  const opps = v.quota / a / (w / 100) / 12
                  const load = opps > 40 ? 'high' : opps > 20 ? 'mid' : 'low'
                  return (
                    <td key={w} className={`${load} ${a === curAcv && w === curWin ? 'current' : ''}`}>
                      {num(opps)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Shading: light is up to 20 opportunities a month, medium up to 40, dark above 40, which is roughly two or more new qualified conversations every
        working day for one AE.
      </p>

      <p className="gtm-note">
        How to read it. The model is simple on purpose: target = AEs × quota, plus my own quota as a share of an AE's; customers = target ÷ yearly value;
        opportunities = customers ÷ win rate; pipeline = target ÷ win rate. Year-end ARR = starting ARR − churn + expansion + new ARR. It ignores ramp-up
        of new hires, seasonality and the timing of deals within the year, so real first-year revenue is lower than the ARR shown.
      </p>
      <p className="src">Source: {model.source || 'Editable model. All values are assumptions until replaced with real data.'}</p>
    </section>
  )
}
