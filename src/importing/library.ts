import { normalized, personalId, type Personal } from '../data/personal'
import type { Question, Subject } from '../data/schema'
import type { Row } from './parse'
import { validate } from './parse'

export function signature(q: Question) {
  return JSON.stringify([
    q.type,
    normalized(q.prompt),
    q.snippet,
    q.table,
    'template' in q ? q.template : null,
    'options' in q ? q.options.map(normalized) : null,
    q.type === 'multiple' ? [...q.answer].sort((a, b) => a - b) : q.answer,
  ])
}
export function review(rows: Row[], available: Question[], excluded: Set<number>) {
  const existing = new Map(available.map((q) => [signature(q), q.id]))
  const seen = new Set<string>()
  return rows.map((row, index) => {
    const { q, error } = validate(row)
    const key = q ? signature(q) : ''
    const found = existing.get(key)
    const repeated = seen.has(key)
    const enabled = !!q && !excluded.has(index) && !repeated
    if (enabled) seen.add(key)
    return { index, row, q, error, found, repeated, enabled }
  })
}

export function prepare(
  personal: Personal,
  subject: Subject | undefined,
  name: string,
  items: ReturnType<typeof review>,
  collection: string,
) {
  const draft = structuredClone(personal)
  const id = subject?.id || personalId()
  if (!subject)
    draft.subjects.push({ id, title: name.trim(), color: 'purple', icon: 'book', description: '' })
  const topics = new Map(subject?.topics.map((t) => [normalized(t.title), t.id]))
  const ids: string[] = []
  let added = 0
  for (const { q, enabled, found, row } of items) {
    if (!enabled || !q) continue
    if (found) {
      ids.push(found)
      continue
    }
    const title = row.topic.trim() || 'Без темы'
    const key = normalized(title)
    let topic = topics.get(key)
    if (!topic) {
      topic = personalId()
      draft.topics.push({ id: topic, title, subject: id })
      topics.set(key, topic)
    }
    const question = { ...q, id: personalId(), topic }
    draft.questions.push(question)
    ids.push(question.id)
    added++
  }
  if (collection.trim() && ids.length)
    draft.collections.push({ id: personalId(), title: collection.trim(), subject: id, ids })
  return { draft, id, added }
}
