import { test } from 'node:test'
import { scoped } from '../src/data/sources'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCatalog, questionSchema } from '../src/data/schema'
import { blankPersonal, combine } from '../src/data/personal'
import { setHistory, variantFor } from '../src/variants'
const read = (path: string) => JSON.parse(readFileSync('src/data/' + path, 'utf8'))
const original = readCatalog(read('subjects.json'), (path) => read('subjects/' + path))
test('Сохранения 2.1.1 загружаются без подборок и сохраняют родные идентификаторы', () => {
  const p = sample()
  const old = JSON.parse(JSON.stringify(p))
  delete old.collections
  const c = combine(original, old)
  assert.deepEqual(c.personal.collections, [])
  assert.deepEqual(scoped(c.questions, { kind: 'mine' }), p.questions)
  assert.equal(scoped(c.questions, { kind: 'base' }).length, 298)
})
test('Подборка принадлежит одному предмету и содержит уникальные ссылки', () => {
  const p = sample()
  const item = { id: 'mine-example', subject: 'economics', title: 'Тест', ids: ['econ-1', 'econ-1'] }
  p.collections = [item]
  assert.throws(() => combine(original, p))
  item.ids = ['econ-1', 'oop-1-exam']
  assert.throws(() => combine(original, p))
  item.ids = ['econ-1', p.questions[0].id]
  assert.equal(combine(original, p).personal.collections[0].ids.length, 2)
})
const q = questionSchema.parse({
  id: 'mine-first',
  topic: 'mine-topic',
  type: 'short',
  prompt: 'Вопрос',
  answer: ['Да'],
  difficulty: 'Средний',
  hint: '',
  explanation: '',
})
function sample() {
  const p = blankPersonal()
  p.topics.push({ id: q.topic, subject: original.subjects[0].id, title: 'Новая тема' })
  p.questions.push(q)
  return p
}
test('Тема дополняет готовый предмет и не меняет исходный банк', () => {
  const p = sample(),
    n = original.subjects[0].topics.length
  const c = combine(original, p)
  assert.equal(c.subjects[0].topics.length, n + 1)
  assert.equal(c.questions.length, 299)
  assert.equal(original.subjects[0].topics.length, n)
  assert.equal(original.questions.length, 298)
  p.deleted.push(q.topic)
  const trashed = combine(original, p)
  assert.equal(trashed.questions.length, 298)
  assert.deepEqual(trashed.byId[q.id], q)
  assert.equal(trashed.owners.get(q.topic)?.id, original.subjects[0].id)
})
test('Личные материалы не могут скрыть исходный вопрос или заменить его идентификатор', () => {
  const p = sample()
  p.deleted.push(original.questions[0].id)
  assert.throws(() => combine(original, p))
  p.deleted = []
  p.questions.push({ ...q, id: original.questions[0].id })
  assert.throws(() => combine(original, p))
})
test('Редактирование вопроса после занятия сохраняет прежнюю версию', () => {
  const later = { ...q, prompt: 'Правка' }
  const last = { ...q, prompt: 'Сейчас' }
  setHistory([
    { until: 100, question: q },
    { until: 200, question: later },
  ])
  assert.equal(variantFor(last, { start: 99 }).prompt, q.prompt)
  assert.equal(variantFor(last, { start: 101 }).prompt, later.prompt)
  assert.equal(variantFor(last, { start: 205 }).prompt, last.prompt)
  setHistory([])
})
