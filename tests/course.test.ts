import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { readCatalog } from '../src/data/schema'
import webContent from '../src/course/web.json'
import {
  allLessons,
  lessonFor,
  webLessons,
  courses,
  initial,
  lessons,
  scoreReading,
  theoryBudget,
} from '../src/course'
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

const web = readCatalog({ version: 1, subjects: ['web-design'] }, (p) =>
  JSON.parse(readFileSync('src/data/subjects/' + p, 'utf8')),
)
test('Курсы имеют отдельные записи прогресса и полностью покрывают банк веб-дизайна', () => {
  assert.equal(webLessons.length, 20)
  assert.equal(new Set(allLessons.map((l) => l.id)).size, allLessons.length)
  for (const course of courses) {
    assert.deepEqual(
      course.groups.flatMap(([, a, b]) => course.lessons.slice(a, b)),
      course.lessons,
    )
  }
  for (const q of web.questions) {
    assert.equal(lessonFor(q)?.id, q.topic)
    assert.equal(lessonFor(q)?.subject, 'web-design')
  }
  const data = empty()
  data.readings.objects = { ...initial('oop-java'), read: true }
  assert.equal(theoryBudget(data, web.questions).size, webLessons.length)
  data.readings[webLessons[0].id] = { ...initial('web-design'), read: true }
  assert.equal(theoryBudget(data, web.questions).size, webLessons.length - 1)
})
test('Каждая тема HTML и CSS содержит два пошаговых примера и четыре задания с выбором', () => {
  assert.deepEqual(
    webContent.map((c) => c.id),
    webLessons.map((l) => l.id),
  )
  for (const c of webContent) {
    assert.ok(c.brief && c.why && c.how && c.trap)
    assert.equal(c.demos.length, 2)
    for (const d of c.demos) {
      assert.equal(d.lines.length, 3)
      assert.ok(d.lines.every((line) => line.length === 3 && line.every(Boolean)))
    }
    assert.equal(c.exercises.length, 4)
    for (const [i, q] of c.exercises.entries()) {
      assert.equal(q.options.length, 4)
      assert.equal(new Set(q.options).size, 4)
      assert.ok(q.options[q.correct] && q.explain && q.label)
      assert.equal(!!q.code.includes('___'), i === 1 || i === 2)
      if (q.code) assert.ok(q.tip)
    }
  }
})
