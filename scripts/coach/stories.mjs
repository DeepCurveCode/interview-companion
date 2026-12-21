// Story bank for the Coach (21/12/2026): for each question, the two or three past deals that fit it best, read from
// content/_shared/customer-stories.json, with the customer's name and the colleagues' names taken out.
// A question picks stories by the keywords below (English, Italian, Spanish), by the words it shares with a story,
// and by the stories chosen for that interview (storyPicks). Own deals, main stories and won deals come first.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

// a keyword is the start of a word: «negotiat» finds negotiate, negotiation, negotiating; a final dot means the whole word only («perso.»)
export const THEMES = {
  'competitive-win': ['competitor', 'competition', 'competitive', 'rival', 'beat', 'won against', 'displace', 'replace', 'switch from', 'win-back', 'win back', 'took the customer', 'concorrent', 'concorrenza', 'battut', 'strappat', 'competidor', 'competencia', 'ganamos a'],
  'lost-deal': ['lost', 'lose', 'losing', 'failure', 'fail', 'mistake', 'went wrong', "didn't win", 'did not win', 'regret', 'perso.', 'persa.', 'perse.', 'perdita', 'sconfitt', 'errore', 'fallim', 'sbagli', 'perdi', 'fracas', 'error'],
  'negotiation-pricing': ['negotiat', 'price', 'pricing', 'discount', 'margin', 'budget', 'cost', 'cheaper', 'expensive', 'objection', 'trattativ', 'negozia', 'prezz', 'scont', 'margin', 'costo', 'negocia', 'precio', 'descuento', 'presupuesto'],
  'partner-channel': ['partner', 'channel', 'reseller', 'integrator', 'alliance', 'ecosystem', 'agency', 'agencies', 'distributor', 'co-sell', 'canale', 'rivendit', 'integrator', 'alleanz', 'agenzi', 'canal', 'distribuid', 'socio', 'agencia'],
  cloud: ['cloud', 'migrat', 'iaas', 'paas', 'saas', 'data centre', 'data center', 'datacenter', 'consumption', 'hybrid', 'migrazion', 'nuvol', 'ibrid', 'migración', 'nube', 'híbrid'],
  'strategic-deal': ['biggest', 'largest', 'strategic', 'enterprise deal', 'multi-year', 'c-level', 'ceo', 'cfo', 'cio', 'cto', 'board', 'executive', 'million', 'il più grande', 'strategic', 'strategico', 'milion', 'el más grande', 'estratégic', 'millon'],
  'regulated-industry': ['regulat', 'compliance', 'gdpr', 'dora', 'ai act', 'security', 'sovereign', 'audit trail', 'normativ', 'conformità', 'sicurezza', 'sovran', 'regolament', 'cumplimiento', 'seguridad', 'soberan'],
  'public-tender': ['tender', 'public sector', 'government', 'rfp', 'rfi', 'gara', 'appalt', 'bando', 'pubblica amministrazione', 'consip', 'licitación', 'concurso', 'sector público', 'administración'],
  'difficult-customer': ['difficult', 'angry', 'unhappy', 'escalat', 'complain', 'conflict', 'pushback', 'tough', 'upset', 'difficil', 'arrabbiat', 'reclam', 'lament', 'difícil', 'enfadad', 'queja'],
  turnaround: ['turnaround', 'turn around', 'recover', 'rescue', 'saved', 'at risk', 'churn', 'stuck', 'stalled', 'recuper', 'salvat', 'rischio', 'bloccat', 'rescat', 'riesgo', 'atascad'],
  'ai-data': ['artificial intelligence', 'genai', 'gen ai', 'generative', 'machine learning', 'data', 'analytics', 'vector', 'gpu', 'model', 'llm', 'agent', 'bedrock', 'intelligenza artificiale', 'dati', 'inteligencia artificial', 'datos'],
  'team-leadership': ['team', 'hire', 'hiring', 'lead', 'leader', 'manager', 'people', 'struggl', 'motivat', 'squadra', 'gestire', 'assum', 'collaborat', 'equipo', 'liderar', 'contrat'],
  coaching: ['coach', 'mentor', 'develop', 'train', 'feedback', 'formar', 'crescer', 'sviluppar', 'desarroll', 'entrenar'],
  'first-in-market': ['first customer', 'first deal', 'first reference', 'first time', 'new product', 'launch', 'pioneer', 'from zero', 'from scratch', 'greenfield', 'new market', 'primo cliente', 'prima volta', 'lancio', 'da zero', 'nuovo mercato', 'primer cliente', 'lanzamiento', 'desde cero', 'nuevo mercado'],
  'complex-licensing': ['licen', 'audit', 'contract', 'renewal', 'subscription', 'contratt', 'rinnov', 'abbonament', 'contrato', 'renovación', 'suscripción'],
}
export const INDUSTRIES = {
  'Manufacturing & industry': ['manufactur', 'factory', 'factories', 'industrial', 'machinery', 'plant', 'production', 'procurement', 'supplier', 'fabbric', 'manifattur', 'industria', 'produzion', 'macchin', 'fornitor', 'fábrica', 'fabricant', 'proveedor'],
  Healthcare: ['health', 'hospital', 'clinic', 'pharma', 'life science', 'patient', 'sanità', 'ospedal', 'clinic', 'farma', 'salud', 'hospital', 'paciente'],
  'Finance & leasing': ['bank', 'financ', 'leasing', 'credit', 'payment', 'fintech', 'banca', 'banco', 'finanz', 'credito', 'crédito', 'pago'],
  Insurance: ['insur', 'claim', 'assicura', 'sinistr', 'polizz', 'seguro', 'aseguradora', 'siniestro'],
  'Retail & distribution': ['retail', 'fashion', 'luxury', 'store', 'shop', 'e-commerce', 'ecommerce', 'consumer', 'brand', 'moda', 'lusso', 'negozi', 'tienda', 'lujo', 'marca'],
  'Energy & utilities': ['energy', 'utilit', 'power plant', 'gas', 'electric', 'oil', 'energia', 'energía', 'elettric', 'eléctric'],
  'Transport & logistics': ['transport', 'logistic', 'shipping', 'airline', 'trasport', 'logistica', 'logística', 'spedizion'],
  Telecommunications: ['telco', 'telecom', 'operator', 'mobile operator', 'telecomunica', 'operador'],
  'Public sector & research': ['public sector', 'government', 'university', 'research', 'ministry', 'municipal', 'pubblic', 'ricerca', 'universit', 'comune', 'sector público', 'investigación'],
  'Media & publishing': ['media', 'publish', 'newspaper', 'broadcast', 'editori', 'giornal', 'televis', 'prensa'],
  'Hospitality, travel & leisure': ['hotel', 'travel', 'touris', 'hospitality', 'airline', 'booking', 'viagg', 'turism', 'viaje', 'hostel'],
  'ISV & software': ['software', 'isv', 'saas', 'software house', 'application vendor', 'vendor'],
  'IT services & partners': ['system integrator', 'consulting', 'it services', 'integrator', 'consulenz', 'consultor'],
  'Marketing & digital services': ['marketing', 'agency', 'agencies', 'digital agency', 'martech', 'agenzi', 'agencia'],
  'Construction & real estate': ['real estate', 'construction', 'property', 'building', 'immobili', 'costruz', 'edilizia', 'inmobiliari', 'construcción'],
  Automotive: ['automotive', 'car maker', 'cars', 'vehicle', 'automobil', 'veicol', 'vehículo'],
  'Gaming & betting': ['gaming', 'betting', 'casino', 'scommess', 'apuesta'],
}

const STOP = new Set('yourself myself tell what which when where how why who the and for you your are was were did does with have has had can could would tell about from that this they them their there into will our just like describe explain give example time una uno per che con del della dei delle come cosa quando dove sono mi parli raccontami los las del por para como que cuando donde'.split(' '))
const words = (t) => [...new Set((t.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).filter((w) => !STOP.has(w)))]
// a keyword counts only at the start of a word («pers» is not inside «personal»); «AI» only in capitals, so the Italian «ai» does not count
const RX = new Map(), esc = (k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const has = (text, keys) => keys.some((k) => { let r = RX.get(k); if (!r) RX.set(k, (r = new RegExp(k.endsWith('.') ? `(?<![\\p{L}\\d])${esc(k.slice(0, -1))}(?![\\p{L}\\d])` : `(?<![\\p{L}\\d])${esc(k)}`, 'iu'))); return r.test(text) })
const AI = /(?<![\p{L}])AI(?![\p{L}])/u
// names out: the customer, the end user and the colleagues become «the customer» and «a colleague»
const GENERIC = new Set('spa s.p.a srl s.r.l sa sl ltd gmbh ag group gruppo grupo holding company italia italy spain españa the and of di de del della e y da'.split(' '))
const tokens = (name) => String(name || '').split(/[^\p{L}\d]+/u).filter((w) => w.length >= 3 && !GENERIC.has(w.toLowerCase()))
const rx = (ws) => ws.length ? new RegExp(`\\b(${ws.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'giu') : null
const scrub = (s, text) => { let t = String(text || ''); const c = rx([...tokens(s.customer), ...tokens(s.endUser)]), r = rx(tokens(s.rep)); if (c) t = t.replace(c, 'the customer'); if (r) t = t.replace(r, 'a colleague'); return t.replace(/(the customer[\s,.-]*){2,}/g, 'the customer ') }

let cache = { f: '', m: 0, L: [] }
const load = (content) => {
  const f = join(content, '_shared', 'customer-stories.json'); if (!existsSync(f)) return []
  const m = statSync(f).mtimeMs; if (cache.f === f && cache.m === m) return cache.L
  let L = []; try { L = JSON.parse(readFileSync(f, 'utf8')) } catch {}
  L = (Array.isArray(L) ? L : []).map((s) => ({ s, text: [s.alias, s.industry, s.solution, (s.products || []).join(' '), s.competitor, s.partner, scrub(s, s.summary), (s.difficulties || []).join(' '), (s.handled || []).join(' '), (s.themes || []).join(' ')].join(' ').toLowerCase() }))
  const df = {}; L.forEach((x) => (x.w = new Set(words(x.text))).forEach((w) => (df[w] = (df[w] || 0) + 1)))
  cache = { f, m, L, df }; return L
}

// the two or three stories for this question, as text for the Coach, or '' when none fits
export function storiesFor(content, question, picks = []) {
  const L = load(content); if (!L.length) return ''
  const q = ` ${question.toLowerCase()} `, themes = Object.keys(THEMES).filter((t) => has(q, THEMES[t]) || (t === 'ai-data' && AI.test(question))), inds = Object.keys(INDUSTRIES).filter((i) => has(q, INDUSTRIES[i]))
  const T = words(question), n = L.length, df = cache.df, lost = themes.includes('lost-deal')
  const top = L.map((x) => {
    const s = x.s, th = (s.themes || []).filter((t) => themes.includes(t)).length, ind = inds.includes(s.industry) ? 1 : 0
    const w = T.reduce((a, t) => a + (x.w.has(t) ? Math.log(1 + n / (df[t] || n)) : 0), 0)
    const fit = 3 * th + 2 * ind + w
    return { s, fit, score: fit + (picks.includes(s.id) ? 3 : 0) + (s.role === 'own' ? 1 : 0) + (s.tier === 'main' ? 1.5 : 0) + Math.min(2, Math.log10(1 + (Number(s.sizeK) || 0)) / 1.5) + ((s.handled || []).length ? 0.5 : 0) + (!lost && s.outcome === 'won' ? 1 : 0) + (lost && /lost|stalled/.test(s.outcome) ? 2 : 0) }
  }).filter((r) => r.fit >= 3 && (themes.length || inds.length)).sort((a, b) => b.score - a.score).slice(0, 3)
  if (!top.length) return ''
  const card = ({ s }) => [`- ${s.alias} (${s.industry}, ${s.period || s.year}) · ${s.role === 'own' ? 'her own deal' : s.role === 'team' ? 'a team deal: say «my team» or «we»' : 'she supported it'} · ${s.outcome} · ${s.size || 'size unknown'} (approximate)`,
    `  What: ${scrub(s, s.solution)}${s.competitor ? ` · Competitor: ${s.competitor}` : ''}${s.partner ? ` · Partner: ${s.partner}` : ''}`,
    `  Story: ${scrub(s, s.summary)}`, (s.difficulties || []).length ? `  Hard part: ${s.difficulties.map((d) => scrub(s, d)).join('; ')}` : '', (s.handled || []).length ? `  What she did: ${s.handled.map((d) => scrub(s, d)).join('; ')}` : ''].filter(Boolean).join('\n')
  return `<story_bank note="Past deals from her archive that may fit this question. Use one only if it really answers it and the prepared answers have nothing better. Describe the customer only as written here, never with a company name. Sizes are approximate: say «about». A team deal is «my team» or «we». Never invent a detail that is not here: no reason, lesson, result or feeling that is not written. Where one is missing, leave a gap for her in square brackets, such as [your lesson] or [why it was lost]. Never mention an archive, a file or a record.">\n${top.map(card).join('\n')}\n</story_bank>`
}
