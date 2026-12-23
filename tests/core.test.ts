import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCatalog, questionSchema, type Question } from '../src/data/schema'
import { reviewJava, reviewText, score, describe } from '../src/questions/assess'
import { aggregate, stats, summary, totals, track } from '../src/progress'
import { shuffled, type Attempt, type Session, points, empty } from '../src/model'
import { restore } from '../src/storage'
const read = (path: string) => JSON.parse(readFileSync('src/data/' + path, 'utf8'))
const { questions } = readCatalog(read('subjects.json'), (path) => read('subjects/' + path))
const get = <T extends Question['type']>(type: T) =>
  questions.find((q) => q.type === type)! as Extract<Question, { type: T }>
const known = new Set(questions.map((q) => q.id))
const sample = (result: Attempt['result'], s: number, hint = false): Attempt => ({
  result,
  id: questions[0].id,
  subject: 'economics',
  session: String(s),
  date: s * 1000,
  hint,
})
const day = 86400000
test('Банк уникален, все типы и эталоны присутствуют', () => {
  assert.equal(known.size, questions.length)
  assert.equal(new Set(questions.map((q) => q.type)).size, 10)
  for (const q of questions) {
    assert.ok(describe(q))
    assert.ok(points(q) > 0)
  }
})
test('Валидация границ, дубликатов, пропусков и вариантов', () => {
  assert.equal(questionSchema.safeParse({ ...get('single'), answer: 50 }).success, false)
  assert.equal(questionSchema.safeParse({ ...get('multiple'), answer: [0, 0] }).success, false)
  assert.equal(questionSchema.safeParse({ ...get('gaps'), template: '___' }).success, false)
  assert.throws(() => readCatalog({ version: 1, subjects: ['economics', 'economics'] }, () => null))
})
test('Охват исходных документов и сохранение номеров', () => {
  const econ = questions.filter((q) => q.origin?.kind === 'test')
  assert.deepEqual(
    econ.map((q) => q.origin!.number),
    Array.from({ length: 246 }, (_, i) => i + 1).filter((n) => n < 148 || n > 160),
  )
  for (const q of econ) {
    assert.equal(q.type, 'single')
    if (q.type === 'single') {
      assert.equal(q.options.length, 3)
      q.options.forEach((_, i) =>
        assert.equal(score(q, String(i))?.result, i === q.answer ? 'correct' : 'wrong'),
      )
    }
  }
  const topics = questions.filter((q) => q.origin?.kind === 'topic')
  assert.equal(topics.length, 8)
  for (const q of topics) {
    assert.equal(questions.filter((t) => t.topic === q.topic && t.origin?.kind === 'exercise').length, 4)
    if (q.type !== 'essay') throw Error()
    const r = reviewText(q, q.answer)
    assert.deepEqual(r.issues, [])
    assert.ok(
      r.checks.every((test) => test.ok),
      q.id,
    )
  }
})
test('Один вариант, несколько вариантов и штраф за лишнее', () => {
  assert.equal(score(get('single'), '0')?.result, 'correct')
  assert.equal(score(get('single'), '1')?.result, 'wrong')
  assert.equal(score(get('multiple'), ['3', '2', '0'])?.points, 1)
  assert.equal(score(get('multiple'), ['2'])?.points, 0.33)
  assert.equal(score(get('multiple'), ['1', '2'])?.points, 0)
})
test('Логический, короткий и точный вывод', () => {
  assert.equal(score(get('boolean'), '0')?.result, 'correct')
  assert.equal(score(get('short'), ' Java.Lang ')?.result, 'correct')
  assert.equal(score(get('output'), 'ABCD')?.result, 'correct')
  assert.equal(score(get('output'), 'A BCD')?.result, 'wrong')
})
test('Пропуски, порядок и пары', () => {
  assert.equal(score(get('gaps'), ['super', 'super'])?.result, 'correct')
  assert.equal(score(get('gaps'), ['Super', 'super'])?.result, 'partial')
  assert.equal(score(get('order'), ['0', '1', '2', '3', '4'])?.result, 'correct')
  assert.equal(score(get('order'), ['1', '0', '2', '3', '4'])?.result, 'wrong')
  assert.equal(score(get('match'), ['0', '1', '3', '2'])?.points, 0.5)
})
test('Синонимы, словоформы, опечатка, отрицание и ручное решение', () => {
  const q = get('essay')
  const r = reviewText(
    q,
    'ПОДКЛАСС расширяет суперкласс. Доступ protected и private ограничен. Конструктр вызывается через super.',
  )
  assert.ok(r.checks.every((c) => c.ok))
  assert.ok(reviewText(q, 'Подкласс не расширяет суперкласс').issues.length)
  assert.ok(reviewText(q, 'Конструкторы наследуются').issues.some((m) => m.includes('противоречие')))
  assert.equal(score(q, 'private protected extends super'), null)
})
test('Эталоны Java, варианты имён, комментарии, запрет и ошибки с номером строки', () => {
  for (const q of questions)
    if (q.type === 'java') {
      const r = reviewJava(q, q.answer)
      assert.deepEqual(r.syntax, [])
      assert.ok(r.checks.every((c) => c.ok))
      assert.equal(score(q, q.answer), null)
    }
  const q = questions.find((q) => q.id === 'oop-8-4')!
  if (q.type !== 'java') throw Error()
  assert.ok(
    reviewJava(
      q,
      'static String backwards(String x) {return new StringBuffer(x).reverse().toString();}',
    ).checks.every((c) => c.ok),
  )
  assert.ok(
    !reviewJava(
      q,
      '// static String backwards(String x) {return new StringBuffer(x).reverse().toString();}',
    ).checks.some((c) => c.ok),
  )
  assert.ok(
    reviewJava(q, 'static String backwards(String s){\nreturn s + ;\n}').syntax.some((s) =>
      s.startsWith('Строка 2'),
    ),
  )
  const banned = {
    ...q,
    criteria: [
      { title: 'Запрет', weight: 1, nodes: ['MethodInvocation'], tokens: ['reverse'], forbid: true },
    ],
  }
  assert.equal(reviewJava(banned, q.answer).checks[0].ok, false)
})
test('Устранение ошибки только в двух разных занятиях без подсказок', () => {
  const events = [sample('wrong', 1), sample('correct', 2), sample('correct', 2)]
  assert.ok(track(events).error)
  events.push(sample('correct', 3, true))
  assert.equal(track(events).streak, 0)
  events.push(sample('correct', 4), sample('correct', 5))
  assert.equal(track(events, 5100).error, false)
  assert.ok(track(events, 5100).learned)
  assert.equal(track(events).hints, 1)
})
test('Интервалы и повторения', () => {
  const events: Attempt[] = []
  for (const interval of [1, 3, 7, 14, 30, 30]) {
    events.push(sample('correct', events.length + 1))
    const state = track(events)
    assert.equal(state.due - state.last!, interval * day)
    assert.ok(track(events, state.due).overdue)
  }
  const state = track([...events, sample('partial', 8)])
  assert.ok(state.error && state.streak === 0)
  assert.equal(track([], 10).level, 'Не изучен')
})
test('Статистика попыток, уникальные вопросы и незаполненные ответы', () => {
  const events = [sample('partial', 1), sample('correct', 2)]
  const s: Session = {
    mode: 'practice',
    id: 's',
    subject: 'economics',
    pos: 0,
    start: 0,
    updated: 1,
    order: {},
    elapsed: 10000,
    ids: ['a', 'b', 'c'],
    answers: { a: { result: 'correct', points: 1 }, b: { result: 'partial', points: 0.5 } },
  }
  assert.deepEqual(stats(events, [s]), { count: 2, unique: 1, time: 10000, accuracy: 50 })
  assert.deepEqual(totals(s), { correct: 1, wrong: 0, partial: 1, skipped: 1, points: 1.5, accuracy: 33 })
  assert.equal(summary(questions, aggregate(events)).learned, 0)
})
test('Стабильные идентификаторы при добавлении и перестановке, повреждённые записи', () => {
  const data = { ...empty(), events: [sample('correct', 1), null, sample('correct', 2)], sessions: [null] }
  const state = restore(JSON.stringify(data), new Set(['new-question', ...known]))
  assert.equal(state.events.length, 2)
  const next = [{ ...questions[0], id: 'new-question' }, ...questions.toReversed()]
  assert.equal(summary(next, aggregate(state.events, 2000)).learned, 1)
  assert.throws(() => restore('{"version":2}', known))
})
test('Перемешивание не меняет исходный массив и состав', () => {
  const input = [...known]
  assert.deepEqual(shuffled(input, false), input)
  assert.deepEqual(new Set(shuffled(input)), known)
  assert.deepEqual(input, [...known])
})
