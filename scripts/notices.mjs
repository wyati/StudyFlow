import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, dirname } from 'node:path'

const seen = new Map()
function collect(name, from) {
  let root = from
  while (!existsSync(join(root, 'node_modules', name, 'package.json'))) {
    if (dirname(root) === root) return
    root = dirname(root)
  }
  const folder = realpathSync(join(root, 'node_modules', name))
  const pkg = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
  const id = pkg.name + ' ' + pkg.version
  if (seen.has(id)) return
  const files = readdirSync(folder).filter((n) => /^(license|licence|notice)(\.(md|txt))?$/i.test(n))
  seen.set(
    id,
    files.length ? files.map((n) => readFileSync(join(folder, n), 'utf8').trim()).join('\n') : pkg.license,
  )
  for (const dep of Object.keys(pkg.dependencies || {})) collect(dep, folder)
}
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
for (const name of [...Object.keys(pkg.dependencies), 'tailwindcss']) collect(name, process.cwd())
writeFileSync(
  'public/THIRD_PARTY.txt',
  [...seen.entries()]
    .sort()
    .map(([name, license]) => name + '\n\n' + license + '\n')
    .join('\n----------------\n\n'),
)
console.log('Включено лицензий зависимостей — ' + seen.size)
