import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCatalog } from '../src/data/schema'
import { empty, points, type Attempt } from '../src/model'
import {
  studyDates,
  buildAgenda,
  shift,
  completion,
  forecast,
  asDate,
  estimate,
  agendaSchema,
  type Plan,
} from '../src/planner'
import { restore } from '../src/storage'
import { score } from '../src/questions/assess'
import { variantFor } from '../src/variants'
import { selection, scoped } from '../src/data/sources'
const read = (path: string) => JSON.parse(readFileSync('src/data/' + path, 'utf8'))
const { subjects, questions } = readCatalog(read('subjects.json'), (path) => read('subjects/' + path))
const today = '2026-12-21'
const week = [60, 60, 60, 60, 60, 0, 90]
test('Подборки не дублируют задания в плане и ограничивают расчёт готовности', () => {
  const data = empty()
  const [a, b, c] = questions
  const sets = [
    { id: 'mine-a', title: 'Тема 1', subject: 'economics', ids: [a.id, b.id] },
    { id: 'mine-b', title: 'Тема 2', subject: 'economics', ids: [b.id] },
  ]
  const scope = selection(sets, ['mine-a', 'mine-b'])
  sets[0].ids.push(c.id)
  const p = { ...plan(), scope }
  const schedule = buildAgenda(data, [p], week, questions, today).agenda
  data.agenda = agendaSchema.parse(schedule)
  assert.deepEqual(
    data.agenda.slots
      .filter((s) => !s.review)
      .flatMap((s) => s.ids)
      .sort(),
    [a.id, b.id].sort(),
  )
  assert.ok(data.agenda.slots.every((s) => !s.ids.includes(c.id)))
  data.events = [event(a.id, 'correct'), event(c.id, 'wrong')]
  const f = forecast(data, p, questions, today)
  assert.equal(f.seen, 50)
  assert.equal(f.accuracy, 100)
  assert.equal(scoped(questions, selection(sets, [])).length, 0)
})
function plan(subject = 0): Plan {
  const s = subjects[subject]
  return {
    id: s.id,
    subject: s.id,
    kind: 'Зачёт',
    start: today,
    created: asDate(today).getTime(),
    deadline: shift(today, 28),
    topics: s.topics.map((t) => t.id),
    days: week.map(() => true),
    review: 2,
    pace: 'auto',
    rule: 'accuracy',
    limit: 1,
    target: 80,
    manual: {},
  }
}
const event = (id: string, result: Attempt['result'], day = today): Attempt => ({
  session: 'a',
  id,
  result,
  subject: 'economics',
  date: asDate(day).getTime(),
  hint: false,
})
test('Все предметы, граница года, выходной, общий бюджет и повторение', () => {
  const plans = subjects.map((_, i) => plan(i))
  const { agenda, warnings } = buildAgenda(empty(), plans, week, questions, today)
  assert.deepEqual(warnings, [])
  assert.ok(agendaSchema.safeParse(agenda).success)
  const learning = agenda.slots.filter((s) => !s.review)
  assert.deepEqual(learning.flatMap((s) => s.ids).sort(), questions.map((q) => q.id).sort())
  const dates = studyDates(plans[0], week)
  assert.ok(!dates.includes('2026-12-26'))
  assert.ok(!dates.includes(plans[0].deadline))
  assert.ok(agenda.slots.every((s) => dates.includes(s.date)))
  for (const d of dates.slice(-2)) {
    const reviews = agenda.slots.filter((s) => s.date === d)
    assert.equal(reviews.length, plans.length)
    assert.ok(reviews.every((s) => s.review))
    assert.ok(reviews.reduce((sum, s) => sum + s.minutes, 0) <= week[(asDate(d).getDay() + 6) % 7])
  }
})
test('Темы, ручные даты, количество заданий и предупреждение о перегрузке', () => {
  const p = plan(1)
  p.review = 0
  p.pace = 'topics'
  p.limit = 2
  const schedule = () => buildAgenda(empty(), [p], week, questions, today)
  assert.equal(schedule().agenda.slots.length, Math.ceil(p.topics.length / 2))
  p.pace = 'questions'
  p.limit = 4
  assert.ok(
    schedule().agenda.slots.every(
      (s, i, a) => s.ids.length === 4 || (i === a.length - 1 && s.ids.length === 1),
    ),
  )
  p.pace = 'manual'
  p.topics = p.topics.slice(0, 2)
  p.manual = { [p.topics[0]]: shift(today, 1), [p.topics[1]]: today }
  assert.ok(
    schedule().agenda.slots[0].ids.every((id) => questions.find((q) => q.id === id)?.topic === p.topics[1]),
  )
  p.deadline = shift(today, 1)
  p.pace = 'minutes'
  p.limit = 2
  assert.ok(schedule().warnings.length)
})
test('Порог точности, досрочное решение и исправление ошибки', () => {
  const p = plan()
  const ids = questions.slice(0, 5).map((q) => q.id)
  const slot = { plan: p.id, date: shift(today, 2), ids, minutes: 5, review: false }
  const events = ids.map((id, i) => event(id, i === 0 ? 'wrong' : 'correct'))
  assert.ok(completion(slot, p, events).met)
  assert.ok(!completion({ ...slot, review: true }, p, events).met)
  assert.ok(!completion(slot, { ...p, rule: 'correct' }, events).met)
  assert.ok(completion(slot, p, [...events, event(ids[2], 'wrong', shift(today, 4))]).met)
  events.push(event(ids[0], 'correct'))
  assert.ok(completion(slot, { ...p, rule: 'correct' }, events).met)
})
test('Перенос сохраняет сделанное и не меняет план без подтверждения', () => {
  const p = plan(),
    state = empty()
  state.agenda = buildAgenda(state, [p], week, questions, today).agenda
  const first = state.agenda.slots[0]
  state.events = [event(first.ids[0], 'correct')]
  const before = JSON.stringify(state)
  const { agenda } = buildAgenda(state, [p], week, questions, shift(today, 1))
  assert.equal(JSON.stringify(state), before)
  assert.deepEqual(agenda.slots[0].ids, [first.ids[0]])
  assert.ok(agenda.slots.some((s) => s.date > today && s.ids.includes(first.ids[1])))
  assert.equal(forecast(state, p, questions, today).accuracy, 100)
  const restored = restore(before, new Set(questions.map((q) => q.id)))
  assert.deepEqual(restored.agenda, state.agenda)
})
test('Старое сохранение загружается с исходной тёмной темой и без планов', () => {
  const state = empty()
  const old = {
    ...state,
    agenda: undefined,
    settings: { ...state.settings, theme: undefined, noCode: undefined, font: 18 },
  }
  const restored = restore(JSON.stringify(old), new Set())
  assert.equal(restored.settings.theme, 'dark')
  assert.equal(restored.settings.font, 18)
  assert.equal(restored.settings.noCode, false)
  assert.deepEqual(restored.agenda, state.agenda)
})
test('У всех заданий Java есть равноценный вариант с выбором ответа', () => {
  const qs = questions.filter((q) => q.type === 'java')
  assert.equal(qs.length, 33)
  for (const q of qs) {
    const alt = variantFor(q, { alternate: [q.id] })
    assert.equal(alt.type, 'single')
    assert.equal(points(alt), points(q))
    assert.equal(score(alt, String(alt.answer))?.result, 'correct')
    assert.ok(estimate(q, true) < estimate(q, false))
  }
})
