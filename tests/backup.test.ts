import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blankPersonal } from '../src/data/personal'
import { empty, type Session } from '../src/model'
import { encode, decode, planRestore, validate, type State } from '../src/backup/core'
import { indexHistory, variantFor } from '../src/variants'
const base = { subjects: [], questions: [] }
const blank = (): State => ({ data: empty(), library: blankPersonal() })
function fixture(start = 10, prompt = 'Столица Италии?', solution = 'Рим') {
  const state = blank()
  const p = state.library
  p.subjects.push({ id: 'mine-s', title: 'География', description: '', icon: 'book' })
  p.topics.push({ id: 'mine-t', title: 'Столицы', subject: 'mine-s' })
  const id = 'mine-q'
  p.questions.push({
    id,
    topic: 'mine-t',
    prompt,
    type: 'short',
    answer: [solution],
    hint: '',
    explanation: '',
    difficulty: 'Средний',
  })
  p.collections.push({ id: 'mine-c', title: 'Подборка', ids: [id], subject: 'mine-s' })
  const s: Session = {
    id: 's' + start,
    subject: 'mine-s',
    mode: 'practice',
    ids: [id],
    pos: 0,
    order: { [id]: [] },
    answers: { [id]: { value: solution, checked: true, result: 'correct' } },
    elapsed: 20,
    start,
    updated: start + 20,
  }
  state.data.sessions.push(s)
  state.data.events.push({
    session: s.id,
    subject: s.subject,
    id,
    date: start + 20,
    hint: false,
    result: 'correct',
  })
  state.data.favorites.push(id)
  return state
}
test('Проверка формата, версии и контрольной суммы', async () => {
  const state = fixture(),
    text = await encode(state)
  assert.deepEqual((await decode(text, base)).library, state.library)
  await assert.rejects(decode(text.replace('Италии', 'Испании'), base), /сумма/)
  await assert.rejects(decode(text.replace('"version":1', '"version":2'), base), /версия/)
  await assert.rejects(decode('{"format":"StudyFlow"}', base), /подборка/)
  await assert.rejects(decode(text.slice(0, 100), base), /повреждён/)
})
test('Объединение сохраняет историю разных редакций и не дублирует повторный импорт', async () => {
  const state = fixture(),
    other = fixture(40, 'Столица Испании?', 'Мадрид')
  const file = await decode(await encode(other), base)
  for (const prefer of [true, false]) {
    const result = planRestore(state, file, base, false, prefer)
    assert.equal(result.conflicts.length, 1)
    const { library: p, data: d } = result.state
    assert.equal(p.questions.length, 1)
    assert.equal(p.questions[0].prompt, prefer ? 'Столица Испании?' : 'Столица Италии?')
    const history = indexHistory(p.history)
    assert.deepEqual(
      d.sessions.map((s) => variantFor(p.questions[0], s, history).prompt),
      ['Столица Испании?', 'Столица Италии?'],
    )
    const repeated = planRestore(result.state, file, base, false, prefer).state
    assert.equal(repeated.data.events.length, 2)
    assert.equal(repeated.data.sessions.length, 2)
    assert.equal(repeated.data.favorites.length, 1)
    assert.deepEqual(repeated.library.history, p.history)
  }
})
test('Раздельный перенос материалов и прогресса сохраняет версии вопросов и корзину', async () => {
  const state = fixture()
  state.library.history.push({
    question: { ...state.library.questions[0], prompt: 'Первый вариант' },
    until: 15,
  })
  state.library.deleted.push('mine-c')
  const progress = await decode(await encode(state, 'progress'), base)
  const materials = await decode(await encode(state, 'materials'), base)
  assert.equal(progress.library, undefined)
  assert.equal(materials.data, undefined)
  assert.throws(() => planRestore(blank(), progress, base), /не хватает/)
  const partial = planRestore(blank(), materials, base).state
  const merged = planRestore(partial, progress, base).state
  assert.deepEqual(merged.library, state.library)
  assert.deepEqual(merged.data, state.data)
})
test('Нельзя потерять привязку истории при замене материалов', async () => {
  const state = fixture(),
    file = await decode(await encode(blank(), 'materials'), base)
  assert.throws(() => planRestore(state, file, base, true), /не хватает/)
  state.data.sessions[0].order['mine-q'] = [0]
  assert.throws(() => validate(state, base), /несовместимы/)
})
test('Старое сохранение без плана, режима Java и темы остаётся совместимым', async () => {
  const old = {
    ...empty(),
    agenda: undefined,
    settings: { ...empty().settings, theme: undefined, noCode: undefined },
  }
  const file = await decode(JSON.stringify(old), base)
  assert.deepEqual(planRestore(blank(), file, base).state.data, empty())
})
