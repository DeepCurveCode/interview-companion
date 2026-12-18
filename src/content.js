// Loads every interview found in /content. One folder per interview:
//   content/<id>/interview.json        company, people, results, asks, open points
//   content/<id>/questions/*.md        one card per question (front matter + sections)
//   content/<id>/versions/*.md         earlier versions of approved answers, never deleted
//   content/<id>/cv/page-*.png         the CV that was sent, one image per page
import yaml from 'js-yaml'

const metas = import.meta.glob('../content/*/interview.json', { eager: true, import: 'default' })
const questionFiles = import.meta.glob('../content/*/questions/*.md', { eager: true, query: '?raw', import: 'default' })
const versionFiles = import.meta.glob('../content/*/versions/*.md', { eager: true, query: '?raw', import: 'default' })

const cvPages = import.meta.glob('../content/*/cv/*.{png,jpg,jpeg,webp}', { eager: true, import: 'default' })

const SECTION_KEYS = {
  'answer': 'answer',
  'if she digs deeper': 'followup',
  'if they dig deeper': 'followup',
  'if he digs deeper': 'followup',
  'short': 'short',
  'reference': 'reference',
}

function parseQuestion(raw, path) {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) return null
  const data = yaml.load(match[1]) || {}
  const sections = {}
  const parts = match[2].split(/^## +(.+)$/m)
  for (let i = 1; i < parts.length; i += 2) {
    const key = SECTION_KEYS[parts[i].trim().toLowerCase()]
    if (key) sections[key] = parts[i + 1].trim()
  }
  return {
    ...data,
    ...sections,
    numbers: (data.numbers || []).map(([value, label]) => ({ value, label })),
    keywords: data.keywords || [],
    keyMessages: data.keyMessages || [],
    followups: data.followups || [],
    file: path.split('/').pop(),
  }
}

// Material shared by every interview (not tied to one company):
//   content/_shared/customer-stories.json   my past negotiations, one entry each
const shared = import.meta.glob('../content/_shared/customer-stories.json', { eager: true, import: 'default' })
export const customerStories = Object.values(shared)[0] || []

const folderOf = (path) => path.split('/content/')[1].split('/')[0]

export const interviews = Object.entries(metas)
  .filter(([path]) => !folderOf(path).startsWith('_'))
  .map(([path, meta]) => {
    const folder = folderOf(path)
    const versions = Object.entries(versionFiles)
      .filter(([p]) => folderOf(p) === folder)
      .map(([p, raw]) => ({ ...parseQuestion(raw, p), file: p.split('/').pop() }))
      .filter(Boolean)
    const questions = Object.entries(questionFiles)
      .filter(([p]) => folderOf(p) === folder)
      .map(([p, raw]) => parseQuestion(raw, p))
      .filter(Boolean)
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((q) => ({ ...q, versions: versions.filter((v) => v.id === q.id) }))
    const cv = Object.entries(cvPages)
      .filter(([p]) => folderOf(p) === folder)
      .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
      .map(([, url]) => url)
    return { ...meta, questions, cvPages: cv }
  })
  .sort((a, b) => (a.order || 0) - (b.order || 0))

