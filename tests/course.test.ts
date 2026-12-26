import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCatalog } from '../src/data/schema'
import { initial, lessons, scoreReading, theoryBudget } from '../src/course'
import content from '../src/course/content.json'
import { empty } from '../src/model'
import { blankPersonal } from '../src/data/personal'
import { decode, encode, planRestore } from '../src/backup/core'

const subject = 'oop-java'
const base = readCatalog({ version: 1, subjects: [subject] }, (p) =>
  JSON.parse(readFileSync('src/data/subjects/' + p, 'utf8')),
)
test('Каждый вопрос зачёта и лабораторных ведёт в урок с двумя разборами и четырьмя проверками', () => {
  assert.deepEqual(lessons.flatMap((l) => l.ids).sort(), base.questions.map((q) => q.id).sort())
  assert.deepEqual(
    lessons.map((l) => l.id),
    content.map((c) => c.id),
  )
  for (const c of content) {
    assert.equal(c.demos.length, 2)
    for (const d of c.demos) {
      assert.ok(d.lines.length >= 2)
      assert.ok(d.lines.every((line) => line.length === 3 && line.every(Boolean)))
    }
    assert.equal(c.exercises.length, 4)
    for (const [i, q] of c.exercises.entries()) {
      assert.equal(new Set(q.options).size, 3)
      assert.ok(q.options[q.correct] && q.explain && q.label)
      assert.equal(!!q.code?.includes('___'), i === 1 || i === 2)
    }
  }
})

test('План учитывает непрочитанную теорию один раз, чтение не засчитывает практику', () => {
  const data = empty()
  const queue = base.questions.filter((q) => lessons[0].ids.includes(q.id))
  assert.deepEqual([...theoryBudget(data, queue).values()], [5])
  const r = { ...initial(subject), read: true }
  data.readings[lessons[0].id] = r
  assert.equal(theoryBudget(data, queue).size, 0)
  assert.deepEqual(scoreReading(r), { read: true, quiz: 0, practice: 0, done: false })
})

test('Лекции, достижения и выделения восстанавливаются и объединяются без дублей', async () => {
  const data = empty()
  const library = blankPersonal()
  const q = base.questions[0]
  library.lectures.push({
    id: 'mine-lecture',
    title: 'Пример',
    body: 'Наследование',
    summary: '',
    subject,
    topic: q.topic,
    ids: [q.id],
  })
  const marks = [{ part: 'brief', offset: 0, text: 'Класс' }]
  data.readings.objects = {
    ...initial(subject),
    updated: 10,
    step: 2,
    read: true,
    marks,
    results: { predict: true, guided: true },
  }
  const file = await decode(await encode({ data, library }), base)
  const local = empty()
  local.readings.objects = {
    ...initial(subject),
    step: 3,
    updated: 20,
    marks,
    results: { solo: true, final: true },
  }
  const { state } = planRestore({ data: local, library: blankPersonal() }, file, base)
  assert.deepEqual(state.library.lectures, library.lectures)
  const record = state.data.readings.objects
  assert.deepEqual(record.marks, marks)
  assert.equal(record.step, 3)
  assert.equal(scoreReading(record).done, true)
})
