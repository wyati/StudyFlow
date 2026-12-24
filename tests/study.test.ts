import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCatalog } from '../src/data/schema'
import { aggregate } from '../src/progress'
import { estimate } from '../src/planner'
import { adaptive, fit, intensive, practical, rank } from '../src/study'

const read = (path: string) => JSON.parse(readFileSync('src/data/' + path, 'utf8'))
const { questions } = readCatalog(read('subjects.json'), (path) => read('subjects/' + path))
test('Адаптивная тренировка сохраняет ошибки и не повторяет вопросы', () => {
  const id = questions.at(-1)!.id
  const progress = aggregate(
    [{ id, subject: 'oop-java', session: '1', date: 1, hint: false, result: 'wrong' }],
    2,
  )
  const pool = adaptive(questions, progress, 10)
  assert.equal(pool[0].id, id)
  assert.equal(new Set(pool.map((q) => q.id)).size, 10)
  assert.ok(pool.some((q) => q.difficulty === 'Сложный'))
})
test('Билет разделяет зачётные вопросы и практику, включая лабораторные', () => {
  for (const q of questions) assert.equal(practical(q), q.origin?.kind === 'exercise' || q.type === 'java')
})
test('Интенсив оставляет время на контроль по выбранным вопросам', () => {
  const cost = (q: (typeof questions)[number]) => estimate(q, false)
  for (const pool of [questions, questions.filter((q) => q.type === 'java')]) {
    for (const minutes of [5, 10, 20, 30, 60, 120]) {
      const plan = intensive(rank(pool, aggregate([])), cost, minutes)
      assert.ok(plan.minutes + plan.control <= minutes)
      if (!plan.items.length) assert.ok(pool.every((q) => Math.ceil(cost(q)) * 2 > minutes))
      else assert.ok(fit(plan.items, cost, plan.control).items.length)
    }
  }
})
