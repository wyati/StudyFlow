import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { exportSet, parseSet, parseTable, parseLines, parseText, validate } from '../src/importing/parse'
import { review, prepare, signature } from '../src/importing/library'
import { readCatalog } from '../src/data/schema'
import { blankPersonal, combine } from '../src/data/personal'
import { points } from '../src/model'
const read = (file: string) => JSON.parse(readFileSync('src/data/' + file, 'utf8'))
const original = readCatalog(read('subjects.json'), (path) => read('subjects/' + path))
test('Текст без метаданных, альтернативный ответ и типы', () => {
  const rows = parseText(
    'Вопрос: Столица РФ?\nОтвет: Москва | г. Москва\n\nУтверждение\nОтвет: Неверно\nОбоснуйте ответ\nТип: Развёрнутый ответ\nОтвет: Пример',
  ).rows
  const [a, b, c] = rows.map((r) => validate(r).q!)
  assert.equal(a.points, 1)
  assert.equal(a.hint, '')
  assert.equal(a.explanation, '')
  assert.equal(a.difficulty, 'Средний')
  assert.deepEqual(a.answer, ['Москва', 'г. Москва'])
  assert.equal(b.answer, false)
  assert.equal(c.type, 'essay')
})
test('Нумерация вопросов не пересекается с красными ответами', () => {
  const lines = ['3) Выберите', '1) раз', '2) два', '3) три', '4) Следующий', '1) да', '2) нет'].map(
    (text, i) => ({ text, line: i + 1, red: [1, 3, 6].includes(i) }),
  )
  assert.deepEqual(
    parseLines(lines).rows.map((r) => validate(r).q?.answer),
    [[0, 2], 1],
  )
  const conflict = parseLines([...lines, { line: 8, text: 'Ответ: 1' }]).rows[1]
  assert.match(validate(conflict).error!, /расходятся/)
})
test('Порядок столбцов, пропуски и ошибочные значения Excel', () => {
  const rows = parseTable([
    { line: 1, cells: ['Ответ', 'Вариант B', 'Вариант A', 'Вопрос'] },
    { line: 5, cells: ['A,B', 'синий', 'белый', 'Цвета?'] },
    { line: 8, cells: ['A', 'неполный', '', 'Цвет?'] },
  ]).rows
  assert.deepEqual(validate(rows[0]).q?.answer, [0, 1])
  assert.equal(rows[1].line, 8)
  assert.ok(validate(rows[1]).error)
  assert.ok(validate({ ...rows[0], points: '-2' }).error)
  assert.ok(validate({ ...rows[0], answer: 'C' }).error)
  assert.throws(() => parseTable([]))
})
test('Повторная загрузка не создаёт дубликаты, добавление атомарно', () => {
  const saved = blankPersonal()
  const rows = parseText('Один?\nОтвет: 1\nОдин?\nОтвет: 1\nДва?').rows
  const items = review(rows, [], new Set())
  assert.equal(items[1].repeated, true)
  assert.equal(items[2].enabled, false)
  const { draft, id } = prepare(saved, undefined, 'Пример', items, 'Набор')
  assert.equal(saved.questions.length, 0)
  const next = combine(original, draft)
  assert.equal(draft.topics[0].title, 'Без темы')
  assert.equal(draft.questions.length, 1)
  assert.equal(draft.collections[0].subject, id)
  assert.deepEqual(draft.collections[0].ids, [draft.questions[0].id])
  assert.equal(review(rows, next.questions, new Set())[0].found, draft.questions[0].id)
  assert.equal(review(rows, [], new Set([0]))[1].enabled, true)
})
test('Обмен сохраняет задания и стоимость всего банка без истории и служебных идентификаторов', () => {
  for (const s of original.subjects) {
    const qs = original.questions.filter((q) => s.topics.some((t) => q.topic === t.id))
    const text = exportSet('Подборка', s.title, qs, (id) => s.topics.find((t) => t.id === id)!.title)
    const data = JSON.parse(text)
    for (const { question } of data.items)
      assert.ok(!('id' in question || 'origin' in question || 'topic' in question))
    const items = review(parseSet(text).rows, qs, new Set())
    for (const [i, item] of items.entries()) {
      assert.ok(item.found)
      assert.equal(signature(item.q!), signature(qs[i]))
      assert.equal(points(item.q!), points(qs[i]))
    }
  }
  assert.throws(() => parseSet('{"version":200}'))
})
