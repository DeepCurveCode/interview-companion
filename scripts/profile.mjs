// The person who uses the app: name, file names, folders, standing answers.
// profile.json (yours, not in git) wins; profile.example.json is the fallback, so the app starts with the demo person.
import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pick = ['profile.json', 'profile.example.json'].map((n) => join(APP_ROOT, n)).find(existsSync)
export const profile = pick ? JSON.parse(readFileSync(pick, 'utf8')) : {}
export const profileFile = pick || null

const expand = (p) => (p.startsWith('~/') ? join(homedir(), p.slice(2)) : p)
/** Absolute path of a folder or file named in profile.folders (relative paths are from the app folder). */
export const folder = (key, fallback) => {
  const p = expand((profile.folders || {})[key] || fallback)
  return isAbsolute(p) ? p : resolve(APP_ROOT, p)
}
export const CV_DIR = folder('cvs', 'data/CV & Cover Letter')
export const LEADS_DIR = folder('leads', 'data/Leads')
export const BRIEFS_DIR = folder('briefs', 'data/Briefs')
export const RULES_FILE = folder('cvRules', 'data/CV rules/CV_System_Instructions.md')
export const COMPANY_REF = folder('companyReference', 'data/Company reference.md')
export const LINKS_DIR = folder('linkedinLinks', 'data/LinkedIn links')
/** Optional markdown to-do file: the app adds one line there for each application sent. Empty = none. */
export const TODO_FILE = (profile.folders || {}).todo ? folder('todo', '') : null
/** Folder (inside the CV folder) where every saved cover letter keeps its previous version. */
export const VERSIONS = (profile.folders || {}).letterVersions || '_versions'
export const NAME = profile.name || 'Your Name'
export const PREFIX = profile.filePrefix || NAME.replace(/\s+/g, '_')
export const expandHome = expand
