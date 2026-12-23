import { readFileSync, existsSync } from 'node:fs'
import { readCatalog } from '../src/data/schema'
import { reviewJava } from '../src/questions/assess'
const read = (file: string) => JSON.parse(readFileSync('src/data/' + file, 'utf8'))
const { subjects, questions } = readCatalog(read('subjects.json'), (path) => read('subjects/' + path))
for (const q of questions) {
  if (q.image && !existsSync('public/' + q.image.src)) throw Error('Нет изображения ' + q.image.src)
  if (q.type === 'java') {
    const r = reviewJava(q, q.answer)
    if (r.syntax.length || r.checks.some((c) => !c.ok)) throw Error(q.id + ': ' + JSON.stringify(r))
  }
}
console.log('Проверено предметов: ' + subjects.length + ', заданий: ' + questions.length)
