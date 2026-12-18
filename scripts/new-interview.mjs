// Creates a new interview from content/_template.
// Usage: npm run new -- "Company name" "Role title"
import { cpSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const [company, role = 'Role title'] = process.argv.slice(2)
if (!company) {
  console.error('Usage: npm run new -- "Company name" "Role title"')
  process.exit(1)
}
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'content')
const id = company.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const target = join(root, id)
if (existsSync(target)) {
  console.error(`content/${id} already exists. Nothing was changed.`)
  process.exit(1)
}
cpSync(join(root, '_template'), target, { recursive: true })
const file = join(target, 'interview.json')
const data = JSON.parse(readFileSync(file, 'utf8'))
const today = new Date().toISOString().slice(0, 10)
Object.assign(data, { id, company, role, date: today, updated: today, order: Date.now() })
data.position.title = role
writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
console.log(`Created content/${id}. It appears in the selector at the top of the app.`)
