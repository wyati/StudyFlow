import { build } from 'vite'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
const { output } = await build({ mode: 'portable', logLevel: 'error' })
const chunks = output.filter((v) => v.type === 'chunk')
if (chunks.length !== 1) throw Error('Ожидался один модуль')
const assets = {}
for (const path of readdirSync('public', { recursive: true })) {
  const type = {
    '.svg': 'image/svg+xml',
    '.jpeg': 'image/jpeg',
    '.jpg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.avif': 'image/avif',
  }[extname(path).toLowerCase()]
  if (type)
    assets[path.replaceAll('\\', '/')] =
      'data:' + type + ';base64,' + readFileSync('public/' + path).toString('base64')
}
const css = output
  .filter((o) => o.fileName.endsWith('.css'))
  .map((o) => o.source)
  .join('\n')
  .replaceAll('../study.svg', assets['study.svg'])
const script = chunks[0].code.replace(/<\/script/gi, '<\\/script')
const html = readFileSync('index.html', 'utf8')
  .replace('./mark.svg', assets['mark.svg'])
  .replace('</head>', () => '<style>' + css + '</style></head>')
  .replace(
    /<script[^>]*><\/script>/,
    () =>
      '<script type="module">window.studyFlowAssets=' +
      JSON.stringify(assets).replaceAll('<', '\\u003c') +
      ';\n' +
      script +
      '</script>',
  )
writeFileSync('StudyFlow.html', html)
console.log('Готов файл StudyFlow.html')
